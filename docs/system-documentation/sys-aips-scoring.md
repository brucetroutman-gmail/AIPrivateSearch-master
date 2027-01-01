# AIPrivateSearch Scoring System

**Version**: 22.61

---

## Overview

The scoring system rates an AI answer with a second local Ollama model (the **judge**). It is optional. Scores are used in two places:

- The collection **Benchmark** (Collections editor and Bulk Operations), which scores every run and feeds the model recommender.
- **AI Search**, when **Score answers** is checked (Hybrid Search and AI Document Chat answers only).

Code: `lib/services/ScoringService.mjs`, called from `routes/search.mjs` and `routes/multiSearch.mjs`.

---

## How It Works

1. A search runs through `POST /api/search` and produces an answer from the search model.
2. If scoring is on and a score model is given, `ScoringService.score()` sends the judge the query, the answer and (when available) the retrieved source chunks.
3. The judge returns a JSON object with Accuracy, Relevance and Organization (each 1 to 3), enforced by Ollama structured output. Settings: temperature 0, fixed `seed` 42 (the same answer gets the same score on repeat runs), `num_predict` 200, thinking off. `num_ctx` is the smallest of 8192 / 16384 / 32768 (capped at the model's maximum) that holds the prompt, estimated at 3 characters per token; with no sources the floor is 2048. A prompt too large for 32768 is a scoring error. Large prompts are slow: a 9,000-token prompt took about 4 minutes with `granite4.2:3b` on the dev Mac, close to the 5-minute request timeout.
4. The service parses the JSON, computes each criterion's expected grade from the reply's token probabilities (below), applies the deterministic short-answer and refusal guards, and computes a weighted percentage from the expected grades.

### What the judge sees
| Part | Detail |
|------|--------|
| Query | The query as searched (after any query improvement) |
| Source chunks | Up to 12 retrieved chunks, with display markup removed. The judge context is sized to the prompt (see step 3 above): at least 8192 with chunks, at least the requested context (2048 from the search route) without |
| Answer | See below |
| Rules in the prompt | Under 15 words, or a non-answer: Accuracy = 1 and Relevance = 1. An answer that says information is unavailable when the sources contain it: Accuracy = 1 |

### Which text is scored
| Search type | Text scored |
|-------------|-------------|
| Hybrid Search, AI Document Chat (RAG) | **Only the model's answer.** The server-appended source links and truncation notes are excluded (`answerOnly`), so a long list of links cannot make a non-answer look substantial |
| Line Search, Document Search, direct model answer | The full response text |

Chunks are passed to the judge for RAG methods. For other document methods the first 8 result excerpts are used as chunks.

---

## Scoring Criteria

| Criterion | Weight | Scale | What it measures |
|-----------|--------|-------|-----------------|
| Accuracy | 4 | 1-3 | Factual correctness; whether the answer matches the sources |
| Relevance | 3 | 1-3 | How directly the answer addresses the query |
| Organization | 1 | 1-3 | Clarity and structure |

Scale: 1 = poor or incorrect, 2 = adequate or mostly correct, 3 = excellent or completely correct.

---

## Weighted Score Calculation

```
Weighted Score % = round((accuracy×4 + relevance×3 + organization×1) / 24 × 100)
```

Maximum is 24 points (100%). Minimum is 8 points (33%).

| Accuracy | Relevance | Organization | Weighted % |
|----------|-----------|--------------|------------|
| 3 | 3 | 3 | 100% |
| 3 | 3 | 1 | 92% |
| 3 | 1 | 3 | 75% |
| 2 | 2 | 2 | 67% |
| 1 | 3 | 1 | 58% |
| 1 | 1 | 3 | 42% |
| 1 | 1 | 1 | 33% |

> Earlier versions of this document and the User Guide gave weights 3/2/1 over 18. The code uses 4/3/1 over 24.

### Expected grades (v22.61)

The grades in the formula are **expected grades**, not the judge's single reply. The judge call asks Ollama for token log probabilities (`logprobs`, `top_logprobs` 5; Ollama 0.12.11 or later). At the digit after each `"accuracy":`, `"relevance":` and `"organization":`, the probabilities of 1, 2 and 3 are renormalised and the expected grade is 1·P(1) + 2·P(2) + 3·P(3), kept to two decimals. So a judge that is torn between 2 and 3 on accuracy (P(2) 0.47, P(3) 0.52) gives 2.51 and the answer about 88%, where the reply alone gave 96% on one machine and 67% on another. A reply without token probabilities is a scoring error, not a fall-back to the whole grades.

Why: with whole grades, a near tie flipped accuracy and relevance together and moved the total by 29 points (96% ↔ 67%) between machines, between runs on one machine (Ollama's prompt cache shifts the probabilities slightly) and between near-identical answers. Re-scoring saved D-002/D-003 answers on the dev Mac: L3 gemma4:12b D-002 96% on the dev Mac and 67% on the mini, expected 88%; two near-identical M3 qwen3.5:4b answers 96% and 67% on the mini, expected 94% and 93%. Expected grades make the score steadier; they do not make a weak judge more accurate (granite4.2:3b still gave a fully correct L3 answer about 64%).

The JSON reply's whole grades are still returned and saved (`AccurateScore`, `RelevantScore`, `OrganizedScore` are integers); the expected grades are returned as `scores.expected` and shown on Test Collections. So a saved row can read 2/3/2 with 88%. The short-answer and refusal guards set both the whole and the expected Accuracy and Relevance to 1.

---

## Parsing

The judge call uses Ollama structured output (`format` = a JSON schema), so the reply is `{"accuracy": n, "relevance": n, "organization": n}` with each value 1, 2 or 3. `parseScores()` reads that JSON. Any other reply (not JSON, a missing or out-of-range value, a reply cut off at the token limit) is a scoring error: `total` is `null` and `error` / `overallComments` carry the reason and the start of the reply. There is no guessed or substitute score.

Before v22.16 the judge answered in free text and often wrote an explanation past `num_predict`; those runs had no score, so wrong answers dropped out of the averages.

## Short-answer guard

`applyShortAnswerGuard()` enforces the prompt's rule in code: an answer under 15 words (not counting the appended source list or "(Source N)" citations) gets Accuracy = 1 and Relevance = 1, and the total is recalculated, **unless it gives a specific detail from the sources**: a number or date, or a name (a capitalised word that is not the first word of a sentence) that is not in the question and appears in the retrieved chunks. Then the judge's score stands.

- Kept: "Michael Johnson's CDL expires on 2026-03-20 (Source 2)." (until v22.57 this correct answer scored 38%).
- Clamped: "Love and war.", "Yes.", "Michael Johnson's CDL expires soon.", or a short answer whose date is not in the sources.

## Refusal guard

The judge sometimes rates "there is no information" answers highly even when the sources contain the answer. `applyRefusalGuard()` enforces the rule without the model. It sets Accuracy = 1 and Relevance = 1 (and recalculates the total) when all of these hold:

1. Source chunks were supplied.
2. The answer (without the source-link footer) is 400 characters or shorter.
3. The answer matches a refusal pattern ("there is no information", "does not contain", "cannot find", "not specified", and similar).
4. At least 60% of the query's significant words (3+ letters, stop words removed) appear in the chunks.

Organization is left as the judge gave it. A comment is added to `overallComments`. Long answers that open with a hedge and then answer are not clamped.

---

## Enabling Scoring

1. Open **AI Search**.
2. Check **Score answers**.
3. Pick a **Score Model** (separate from the search models).
4. Search. Each Hybrid Search and AI Document Chat answer ends with its score.

Score models are the entries in `models-list.json` with category `score`.

---

## Benchmark and the recommender

The Benchmark runs the 3 generic prompts (the same for every collection) on each chosen model through `/api/search` with scoring on and `searchType` set to `auto`, so the Query Intelligence layer picks Hybrid Search (fact queries) or AI Document Chat (analysis and creative queries) for each prompt and may reword the prompt. Results are recorded in the machine-local recommender store (`/Users/Shared/AIPrivateSearch/recommender/recommender-<PcCode>.json`). It stores running totals only: no prompts, answers or chunks.

| Stored | Detail |
|--------|--------|
| Resource data | Per model digest and loaded context: run count, max and summed resident MB (from Ollama `/api/ps`) |
| Score data | Per collection and model: run count, summed, min and max weighted score |
| Settings used | contextSize, topK, temperature, tokenLimit (most recent run wins) |

Interactive searches add resource data. Scores come from the Benchmark and from AI Search runs with **Score answers** on (Hybrid Search and AI Document Chat only; Smart Search returns passages with no generated answer and is not scored). A scored AI Search run adds its score to the `collection|model` running total but does not change the stored contextSize/topK/temperature/tokenLimit: only the Benchmark writes those.

### When a model is recommended (`lib/utils/modelRecommender.mjs`)
A model is eligible for a collection when **both** hold:
- At least **2 scored runs** on that collection.
- At least one context **proven to fit**: at least 2 observed runs at that context with a worst-case resident size within **0.65 × this machine's RAM**.

The top 2 eligible models by average score are recommended. Only models Ollama still has installed are considered.

### Cold start
If a collection has no eligible models, the recommender falls back to a machine-wide ranking: each model's average score across all collections (weighted by run count), filtered to models with a proven-fit context. The AI Search page labels these "top models across all collections". With no data at all, nothing is recommended.

### Context advice
`GET /api/recommender/context` compares a requested context with the largest proven-fit context for the model. AI Search shows ✓ when it fits and ⚠ when it will be clamped.

---

## Use Cases

- **Model comparison**: score the same prompts with different search models and compare the percentages.
- **Baseline**: record a score for a collection and prompt set, and re-check it after model updates.
- **Method comparison**: score Hybrid Search against AI Document Chat for the same query.
- **Prompt tuning**: change system prompts or temperature and compare.

---

## Scoring in the Database (tester only)

The test harness pages can save results to the remote MySQL test database, which is available only to the tester account. Scoring columns:

| Field | Description |
|-------|-------------|
| AccurateScore | 1-3 accuracy grade (the judge's reply) |
| RelevantScore | 1-3 relevance grade (the judge's reply) |
| OrganizedScore | 1-3 organization grade (the judge's reply) |
| WeightedScore-pct | Weighted percentage from the expected grades (v22.61; before, from the whole grades) |
| ModelName-score | Judge model |
| Duration-score-s | Time to score |
| EvalTokensPerSecond-score | Judge throughput |

End-user searches and the Benchmark never write to this database.

---

## Performance Impact

Scoring adds a second model pass, and may also load the judge model if it is not resident. Time depends on the judge model and hardware. I did not measure it for this version; measure it on your machine.

---

## Interpreting Results

Scores are the judge model's opinion, and small judges are noisy. Use them to compare models or settings on the same prompts, not as an absolute measure.

| Weighted % | Rough reading |
|------------|---------------|
| 90-100% | Judge found it accurate, relevant and organized |
| 75-89% | Minor issues in one area |
| 60-74% | Gaps but usable |
| 42-59% | Accuracy or relevance judged poor |
| 33-41% | Judged to fail the query |
