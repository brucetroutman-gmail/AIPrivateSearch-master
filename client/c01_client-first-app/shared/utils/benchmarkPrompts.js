// The prompts every Benchmark run uses (collection editor Benchmark, Benchmark All,
// Process + Benchmark All). Classic script: sets window.GENERIC_BENCHMARK_PROMPTS.
// They are collection-agnostic and cover fact / analysis / creative query shapes.
// Scores from everyday AI Search runs keep refining the recommendation after the benchmark.
window.GENERIC_BENCHMARK_PROMPTS = Object.freeze([
  'What are the main topics covered in these documents?',
  'List the key facts or entities mentioned across these documents.',
  'Compare and contrast the main ideas found in these documents.',
  'Summarize the most important information in this collection.'
]);
