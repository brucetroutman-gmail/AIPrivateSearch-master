 
 
import { Ollama } from 'ollama';
import { logger } from '../../../../shared/utils/logger.mjs';
import { getModelMaxContext } from '../utils/modelCapabilities.mjs';

// Ollama structured output: the judge must reply with exactly these three integers. Without it
// the judge often writes an explanation, runs past num_predict and leaves the run unscored.
const SCORE_SCHEMA = {
  type: 'object',
  properties: {
    accuracy: { type: 'integer', enum: [1, 2, 3] },
    relevance: { type: 'integer', enum: [1, 2, 3] },
    organization: { type: 'integer', enum: [1, 2, 3] }
  },
  required: ['accuracy', 'relevance', 'organization']
};
// The judge's reply is its single most likely grade per criterion, so a near tie (P(2) = 0.47,
// P(3) = 0.52 on one L3 answer) flipped the total by 29 points between machines, runs and
// near-identical answers. The total uses the expected grade instead, 1·P(1) + 2·P(2) + 3·P(3),
// from the token probabilities at each grade digit (Ollama 0.12.11 or later).
const SCORE_TOP_LOGPROBS = 5;
const SCORE_CRITERIA = ['accuracy', 'relevance', 'organization'];
const SHORT_ANSWER_WORDS = 15;
const SCORE_MAX_TOKENS = 200;
// The judge runs at temperature 0 with a fixed seed so the same answer gets the same score
// on every run (a 0.1 temperature let a good answer score 96 or 100 on repeat runs).
const SCORE_TEMPERATURE = 0;
const SCORE_SEED = 42;
// Context sizes tried for the judge, smallest first. Ollama refuses a prompt larger than
// num_ctx ("request (N tokens) exceeds the available context size"), and 12 chunks plus a
// long answer can pass 8192.
const SCORE_CONTEXT_STEPS = [8192, 16384, 32768];
// Conservative token estimate: English prose runs about 4 characters per token; markdown,
// numbers and tables run closer to 3.
const CHARS_PER_TOKEN = 3;

class ScoringService {
  constructor() {
    this.ollama = new Ollama({ host: 'http://localhost:11434' });
  }

  async score(query, answer, scoreModel, context = 2048, chunks = null) {
    try {
      logger.log('Starting scoring process');
      
      if (!scoreModel) {
        throw new Error('Score model is required for scoring');
      }

      // Fix A: show the judge the full retrieved chunk set (capped to protect context),
      // not just the first 5, so its "unavailable-but-present" rule can actually fire.
      const MAX_SCORING_CHUNKS = 12;
      const chunkText = (c) => (typeof c === 'string' ? c : c.excerpt || c.content || '');
      const sourceSection = chunks && chunks.length
        ? `\nSOURCE DOCUMENTS (retrieved chunks):\n${chunks.slice(0, MAX_SCORING_CHUNKS).map((c, i) => `[${i+1}] ${chunkText(c)}`.trim()).join('\n---\n')}\n`
        : '';

      const scoringPrompt = `Evaluate this answer using a 1-3 scale where:
1 = Poor/Incorrect
2 = Adequate/Mostly correct  
3 = Excellent/Completely correct

Query: ${query}
${sourceSection}
Answer: ${answer}

IMPORTANT RULES:
- If the answer is fewer than 15 words, or is a non-answer (e.g. "yes", "no", a single word, or clearly incomplete), score Accuracy=1 and Relevance=1.
- If source documents are provided, check whether the answer correctly reflects what is in those sources. An answer claiming information is unavailable when the sources clearly contain it must score Accuracy=1.${sourceSection ? '\n- Base your Accuracy score on whether the answer matches the source documents above.' : ''}

Rate each criterion (1-3):
- accuracy: factual correctness
- relevance: addresses the query
- organization: clear structure

Respond with only this JSON object and nothing else:
{"accuracy": <1-3>, "relevance": <1-3>, "organization": <1-3>}`;

      const numCtx = await this.pickScoreContext(scoreModel, scoringPrompt, chunks && chunks.length ? 8192 : context);

      const res = await this.ollama.chat({
        model: scoreModel,
        messages: [{ role: 'user', content: scoringPrompt }],
        stream: false,
        think: false,
        format: SCORE_SCHEMA,
        logprobs: true,
        top_logprobs: SCORE_TOP_LOGPROBS,
        options: {
          temperature: SCORE_TEMPERATURE,
          seed: SCORE_SEED,
          num_ctx: numCtx,
          num_predict: SCORE_MAX_TOKENS
        }
      });

      logger.log('Scoring model response received, parsing');
      const scores = this.parseScores(res.message?.content || '', res.done_reason);
      scores.expected = ScoringService.expectedGrades(res.logprobs);
      scores.total = ScoringService.weightedTotal(scores.expected.accuracy, scores.expected.relevance, scores.expected.organization);

      // The prompt's short-answer rule, enforced in code: the judge has been observed to give
      // a 3-word answer 100%.
      this.applyShortAnswerGuard(scores, answer, query, chunks);

      // Fix B: deterministic refusal guard. The LLM judge has been observed to award a
      // perfect score to answers that claim "no information" even when the retrieved
      // chunks plainly contain the answer. This override does not trust the judge: if the
      // answer is a refusal AND the chunks contain the query's key terms, force A=1, R=1.
      this.applyRefusalGuard(scores, query, answer, chunks);

      logger.log('Scoring completed successfully');
      
      return {
        scores,
        metrics: {
          model: res.model,
          total_duration: res.total_duration,
          load_duration: res.load_duration,
          prompt_eval_count: res.prompt_eval_count,
          prompt_eval_duration: res.prompt_eval_duration,
          eval_count: res.eval_count,
          eval_duration: res.eval_duration,
          context_size: numCtx,
          temperature: SCORE_TEMPERATURE,
          seed: SCORE_SEED,
          max_tokens: SCORE_MAX_TOKENS
        }
      };
    } catch (error) {
      logger.error('Error in scoring method:', error.message);
      
      return {
        scores: {
          accuracy: null,
          relevance: null,
          organization: null,
          total: null,
          overallComments: `Scoring error: ${error.message}`,
          error: error.message
        },
        metrics: null
      };
    }
  }

  /**
   * Deterministic override for refusal/"no information" answers.
   *
   * The LLM judge cannot be relied on to follow its own "unavailable-but-present"
   * rule, so this method enforces it with no model involvement:
   *   - If the answer is a refusal ("there is no information", "not in the provided
   *     sources", "cannot find", etc.), AND
   *   - the retrieved chunks contain the significant terms of the query,
   * then the answer is factually wrong (the data was there) and we clamp
   * Accuracy=1 and Relevance=1, recomputing the weighted total to match.
   *
   * Organization is left untouched — a well-formatted refusal is still well-formatted.
   * Mutates `scores` in place.
   */
  applyRefusalGuard(scores, query, answer, chunks) {
    try {
      if (!scores || scores.accuracy === null) return; // nothing parsed; leave as-is
      if (!chunks || !chunks.length) return;            // no sources to contradict a refusal

      // Strip the appended "--- Source Documents" footer before measuring the answer, so a
      // long source list can't inflate the length and the length gate reflects real content.
      const answerText = String(answer || '').split(/\n+---\n+\*\*Source Documents/i)[0];

      // Length gate: a genuine refusal is short ("there is no information ...").
      // A long answer that merely opens with a refusal-sounding hedge (e.g. "the documents
      // do not contain a single consolidated comparison, however ...") and then answers
      // correctly must NOT be clamped — let the judge score the substantive content.
      // Observed true refusals are <150 chars; false-positive hedges run into the thousands.
      const REFUSAL_MAX_LEN = 400;
      if (answerText.trim().length > REFUSAL_MAX_LEN) return;

      const refusalPatterns = [
        /there (?:is|are|was|were) no (?:information|data|mention|record|details?)/i,
        // "there are no <X> provided/found/available in the sources" — X is any noun phrase,
        // e.g. "there are no durable power of attorney documents provided in the given sources".
        /there (?:is|are|was|were) no\b[^.?!]*\b(?:provided|found|available|present|mentioned|listed|included)\b[^.?!]*\b(?:sources?|documents?|context|data|records?)\b/i,
        /\bno (?:information|data|mention|records?|details?)\b.*\b(?:available|found|provided|in the (?:sources?|documents?|context))/i,
        /(?:does|do|did) not (?:contain|include|have|mention|provide)/i,
        /(?:is|are) not (?:available|present|found|mentioned) in the (?:provided )?(?:sources?|documents?|context)/i,
        /(?:cannot|can't|could not|couldn't|unable to) (?:find|locate|determine|answer)/i,
        /\bnot (?:specified|stated|provided|mentioned)\b/i,
        /no (?:relevant )?(?:information|details?) (?:about|regarding|on)\b/i
      ];
      const isRefusal = refusalPatterns.some((re) => re.test(answerText));
      if (!isRefusal) return;

      // Build the combined chunk text to test whether the sources actually held the answer.
      const chunkText = (c) => (typeof c === 'string' ? c : c.excerpt || c.content || '');
      const haystack = chunks.map(chunkText).join(' \n ').toLowerCase();
      if (!haystack.trim()) return;

      // Significant query terms: drop stopwords and short tokens so we test real content words.
      const STOP = new Set(['the','a','an','and','or','of','to','in','on','for','is','are','was','were',
        'what','which','who','whom','whose','when','where','why','how','does','do','did','find','show',
        'list','about','with','that','this','these','those','from','by','at','as','it','its','their',
        'has','have','had','be','been','being','can','could','would','should','will','shall','may','might']);
      const terms = (query || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s'-]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !STOP.has(t));

      if (terms.length === 0) return;

      const present = terms.filter((t) => haystack.includes(t));
      const coverage = present.length / terms.length;

      // Require that most of the meaningful query terms appear in the sources before
      // concluding the refusal is wrong. Threshold is conservative to avoid false clamps.
      if (coverage < 0.6) return;

      logger.log(`[RefusalGuard] Refusal answer contradicted by sources ` +
        `(term coverage ${present.length}/${terms.length}). Clamping Accuracy=1, Relevance=1.`);

      scores.accuracy = 1;
      scores.relevance = 1;
      if (scores.expected) { scores.expected.accuracy = 1; scores.expected.relevance = 1; }
      scores.total = ScoringService.weightedTotal(1, 1, scores.expected ? scores.expected.organization : (scores.organization || 1));
      scores.overallComments = (scores.overallComments ? scores.overallComments + ' | ' : '') +
        'RefusalGuard: answer claimed information was unavailable but sources contained the query terms.';
    } catch (error) {
      logger.error('[RefusalGuard] error (left judge scores unchanged):', error.message);
    }
  }

  // Smallest context step that holds the prompt plus the reply, never below `minimum` and never
  // above the model's native maximum. Too large even at the top step is an error that says so.
  async pickScoreContext(scoreModel, prompt, minimum) {
    const needed = Math.ceil(prompt.length / CHARS_PER_TOKEN) + SCORE_MAX_TOKENS + 256;
    const modelMax = await getModelMaxContext(scoreModel);
    const steps = [minimum, ...SCORE_CONTEXT_STEPS].filter(n => n >= minimum && n <= modelMax).sort((a, b) => a - b);
    const fit = steps.find(n => n >= needed);
    if (!fit) {
      throw new Error(`scoring prompt needs about ${needed} tokens, more than the largest scoring context (${steps[steps.length - 1] || modelMax}) for "${scoreModel}"; the answer or sources are too long to score`);
    }
    if (fit > minimum) logger.log(`[Scoring] prompt ~${needed} tokens: num_ctx ${fit}`);
    return fit;
  }

  // Parse the judge's JSON reply ({accuracy, relevance, organization}, each 1-3) and compute
  // the weighted total (Accuracy 4x, Relevance 3x, Organization 1x; max 24). Anything else
  // throws, so score() reports it as a scoring error instead of a silent or guessed score.
  parseScores(text, doneReason = null) {
    logger.log('Raw scoring text:', text);
    let parsed;
    try {
      parsed = JSON.parse(String(text).trim());
    } catch {
      const raw = String(text || '').replace(/\s+/g, ' ').trim();
      const why = doneReason === 'length' ? ' (reply cut off at the token limit)' : '';
      throw new Error(`scorer reply is not valid JSON${why}: ${raw ? JSON.stringify(raw.slice(0, 200)) : 'empty reply'}`);
    }
    const pick = (name) => {
      const v = parsed && parsed[name];
      if (!Number.isInteger(v) || v < 1 || v > 3) {
        throw new Error(`scorer reply has no valid ${name} (expected 1, 2 or 3, got ${JSON.stringify(v)})`);
      }
      return v;
    };
    const accuracy = pick('accuracy');
    const relevance = pick('relevance');
    const organization = pick('organization');
    const scoreObj = {
      accuracy, relevance, organization,
      total: ScoringService.weightedTotal(accuracy, relevance, organization),
      overallComments: 'Grades from model JSON response; total from expected grades'
    };
    logger.log(`Parsed scores: A=${accuracy}, R=${relevance}, O=${organization} -> ${scoreObj.total}%`);
    return scoreObj;
  }

  // Expected grade (1-3, two decimals) per criterion from the reply's token log probabilities:
  // at the digit after each `"criterion":`, the probabilities of 1, 2 and 3 among the top tokens,
  // renormalised. Throws when the probabilities are missing (Ollama older than 0.12.11) rather
  // than falling back to the greedy grade.
  static expectedGrades(logprobs) {
    if (!Array.isArray(logprobs) || logprobs.length === 0) {
      throw new Error('scorer reply has no token probabilities (logprobs); Ollama 0.12.11 or later is required');
    }
    const expected = {};
    let text = '';
    for (const t of logprobs) {
      const key = /"(accuracy|relevance|organization)"\s*:\s*$/.exec(text);
      if (key && /^\s*[123]\s*$/.test(t.token) && !(key[1] in expected)) {
        const p = { 1: 0, 2: 0, 3: 0 };
        for (const alt of t.top_logprobs || []) {
          const d = String(alt.token).trim();
          if (d in p) p[d] += Math.exp(alt.logprob);
        }
        const sum = p[1] + p[2] + p[3];
        if (!(sum > 0)) throw new Error(`scorer token probabilities have no 1-3 grade for ${key[1]}`);
        expected[key[1]] = Math.round(((p[1] + 2 * p[2] + 3 * p[3]) / sum) * 100) / 100;
      }
      text += t.token;
    }
    const missing = SCORE_CRITERIA.filter(k => !(k in expected));
    if (missing.length) throw new Error(`scorer token probabilities missing for ${missing.join(', ')}`);
    return expected;
  }

  static weightedTotal(accuracy, relevance, organization) {
    return Math.round(((4 * accuracy) + (3 * relevance) + (1 * organization)) / 24 * 100);
  }

  // Answers under SHORT_ANSWER_WORDS words (excluding the appended source list and "(Source N)"
  // citations) get Accuracy=1 and Relevance=1, as the prompt requires, UNLESS they give a
  // specific detail taken from the sources: a number or date, or a name (a capitalised word that
  // is not the first word of a sentence) that is not in the question and does appear in the
  // retrieved chunks. So "Michael Johnson's CDL expires on 2026-03-20." keeps its score, while
  // "Love and war." or "Yes." is still clamped. Without chunks the detail only has to be absent
  // from the question. Mutates `scores`.
  applyShortAnswerGuard(scores, answer, query = '', chunks = null) {
    if (!scores || scores.accuracy == null) return;
    const answerText = String(answer || '')
      .split(/\n+---\n+\*\*Source Documents/i)[0]
      .replace(/\((?:sources?|see)\b[^)]*\)/gi, ' ');
    const words = answerText.trim().split(/\s+/).filter(Boolean);
    if (words.length >= SHORT_ANSWER_WORDS) return;

    const detail = ScoringService.specificDetail(answerText, query, chunks);
    if (detail) {
      scores.overallComments += ` | ShortAnswerGuard: ${words.length} word(s) but gives a specific detail from the sources ("${detail}"), so the judge's score stands.`;
      logger.log(`[ShortAnswerGuard] ${words.length}-word answer kept: specific detail "${detail}"`);
      return;
    }
    scores.accuracy = 1;
    scores.relevance = 1;
    if (scores.expected) { scores.expected.accuracy = 1; scores.expected.relevance = 1; }
    scores.total = ScoringService.weightedTotal(1, 1, scores.expected ? scores.expected.organization : scores.organization);
    scores.overallComments += ` | ShortAnswerGuard: ${words.length} word(s), under ${SHORT_ANSWER_WORDS}, with no specific detail from the sources.`;
    logger.log(`[ShortAnswerGuard] ${words.length}-word answer: Accuracy=1, Relevance=1 -> ${scores.total}%`);
  }

  // The first number/date or mid-sentence capitalised word in `answerText` that is not in the
  // question and (when chunks are given) appears in the chunks; null if there is none.
  static specificDetail(answerText, query, chunks) {
    const queryLower = String(query || '').toLowerCase();
    const chunkText = Array.isArray(chunks) && chunks.length
      ? chunks.map(c => (typeof c === 'string' ? c : c.excerpt || c.content || '')).join(' \n ').toLowerCase()
      : null;
    const inSources = (token) => chunkText === null || chunkText.includes(token.toLowerCase());
    const notInQuery = (token) => !queryLower.includes(token.toLowerCase());
    const candidates = [];
    for (const m of answerText.matchAll(/\d[\d.,:/-]*\d|\d/g)) candidates.push(m[0]);
    for (const sentence of answerText.split(/[.!?]\s+/)) {
      const tokens = sentence.trim().split(/\s+/).slice(1);
      for (const raw of tokens) {
        const t = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/'s$/i, '');
        if (t.length >= 2 && /^\p{Lu}/u.test(t)) candidates.push(t);
      }
    }
    return candidates.find(t => notInQuery(t) && inSources(t)) || null;
  }

}

export default ScoringService;