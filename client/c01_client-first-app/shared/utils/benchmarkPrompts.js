// The generic prompts. Classic script: sets window.GENERIC_USER_PROMPTS ({ name, prompt }) and
// window.GENERIC_BENCHMARK_PROMPTS (the prompt strings).
// - Every Benchmark run uses them (collection editor Benchmark, Benchmark All, Process +
//   Benchmark All). Scores from everyday AI Search runs keep refining the recommendation.
// - They are also each sample collection's user prompts in config/user-prompts.json, and the
//   User Prompts dropdown on AI Search and Search offers them for a collection that has no
//   prompts of its own. Keep the two lists in step.
window.GENERIC_USER_PROMPTS = Object.freeze([
  Object.freeze({ name: 'GEN-Main topics', prompt: 'What are the main topics covered in these documents?' }),
  Object.freeze({ name: 'GEN-Key facts', prompt: 'List the key facts or entities mentioned across these documents.' }),
  Object.freeze({ name: 'GEN-Summary', prompt: 'Summarize the most important information in this collection.' })
]);
window.GENERIC_BENCHMARK_PROMPTS = Object.freeze(window.GENERIC_USER_PROMPTS.map(p => p.prompt));
