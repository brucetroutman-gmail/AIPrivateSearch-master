// Print this machine's recommender scores for one collection (no prompts, answers or credentials).
//   node tools/recommender-scores.mjs [collection]        (default: Sample_Law-Office)
// Used by test plan D6: run it before and after a scored AI Search and compare `runs` and the
// settings (ctx, topK, temp, tokens), which only the Benchmark may change.
import fs from 'fs';

const collection = process.argv[2] || 'Sample_Law-Office';
const dir = '/Users/Shared/AIPrivateSearch/recommender/';
const file = fs.existsSync(dir) ? fs.readdirSync(dir).find(name => /^recommender-.*\.json$/.test(name)) : null;
if (!file) {
  console.error(`No recommender-<PcCode>.json in ${dir} (nothing has been benchmarked or scored on this Mac yet)`);
  process.exit(1);
}
// The path is the fixed recommender folder plus a file name found in it.
// eslint-disable-next-line security/detect-non-literal-fs-filename
const data = JSON.parse(fs.readFileSync(dir + file, 'utf8'));
const rows = Object.entries(data.scores || {}).filter(([key]) => key.startsWith(`${collection}|`));
if (rows.length === 0) console.log(`No scores recorded for ${collection} in ${file}`);
for (const [key, v] of rows) {
  console.log(key, '| runs', v.runs, '| avg', (v.sumScore / v.runs).toFixed(1),
    '| ctx', v.contextSize, 'topK', v.topK, 'temp', v.temperature, 'tokens', v.tokenLimit);
}
