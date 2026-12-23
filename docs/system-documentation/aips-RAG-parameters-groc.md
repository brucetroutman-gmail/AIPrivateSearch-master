**Updated view** with granite4.2:3b used as the **LLM-as-judge** for scoring responses (not as a primary answering model).

### 1. Answering models (gemma4:12b, ministral-3:8b, qwen3.5:4b)

These still follow the earlier guidance. Prioritize grounded, low-variance answers for fact-style queries and allow more synthesis for analysis queries.

| Parameter | Fact / extract / list | Analysis / synthesis | Notes |
|-----------|-----------------------|----------------------|-------|
| **temperature** | 0.0–0.2 | 0.3–0.6 | Drop further if the model still drifts from the retrieved text. Gemma 4’s official card prefers 1.0; many RAG setups still override to the low end for strict grounding. |
| **top_p** | 0.9 | 0.9–0.95 | Secondary lever. |
| **top_k** | 20–40 | model default / recommended | Gemma 4 official is 64; Qwen often prefers ~20. |
| **num_ctx** | 8K–16K+ | same or larger | Must fit system prompt + retrieved chunks + history + room for the answer. Set explicitly—Ollama’s default is frequently far below the model’s 256K native window. |
| **num_predict** | 512–1024 | 1024–2048+ | Cap it so answers stay usable. |

Qwen3.5:4b thinks by default. For pure RAG fact answers many people force non-thinking mode so the model stays closer to the provided context.

### 2. Judge model (granite4.2:3b) — scoring responses

This is the important distinction. Granite 4.2’s own recommendation is temperature=1.0 and top_p=0.95 across tasks (including reasoning). For **LLM-as-judge** work, however, the practical consensus is the opposite: use the lowest temperature the model will accept (ideally 0) so scores are stable and reproducible.

Recommended starting point for the judge:

- **temperature**: 0.0 (or 0.1 if 0 causes issues). Consistency matters more than the model’s general-chat recommendation.
- **top_p**: 0.9–0.95 (or leave near default).
- **top_k**: 20–40 (or model default).
- **num_ctx**: 4K–16K is usually enough. The judge prompt typically contains the original query, the retrieved context (or a summary of it), the candidate answer, and the scoring rubric. 128K native context gives plenty of headroom.
- **num_predict**: 512–1024 for a score + short justification. Raise to 2048 if you want longer reasoning traces. (Thinking mode on Granite prefers a larger budget, often cited around 8192, but you can usually turn thinking off for scoring.)
- **seed**: Set a fixed seed so repeated evaluations of the same answer produce the same score.

Additional judge-specific practices:

- Prefer structured output (JSON with fields such as score, reasoning, criteria) so you can parse results reliably.
- Disable or minimize thinking mode if the model supports it—the reasoning tokens add latency and cost without usually improving a simple scoring task.
- Include the retrieved context in the judge prompt when scoring faithfulness/groundedness; omit it when scoring pure answer relevance or style.
- Temperature 0 does not eliminate all variance (especially on borderline cases), so for critical evaluations you can still run the judge 3 times and take the majority or average.

### 3. Embedding side (nomic-embed-text)

Unchanged: keep chunks well under the model’s effective context (aim for ≤1000–1500 tokens). Pass `num_ctx: 8192` on embed calls if your Ollama install defaults lower, and use the required `search_document:` / `search_query:` prefixes.

### Practical split for your pipeline

- **Answering path**: low-to-moderate temperature + explicit large-enough `num_ctx` sized to your retrieval top-k.
- **Scoring path** (granite4.2:3b): temperature 0, modest `num_predict`, fixed seed, structured output.

The single biggest silent failure mode on the answering side remains an undersized `num_ctx` that truncates the retrieved chunks. On the judging side the biggest failure mode is temperature left at the model’s general-chat default (1.0), which makes scores noisier than they need to be.