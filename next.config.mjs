import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// A saved recap is only trusted by the code that made it.
const build = createHash('sha1');
for (const file of ['src/core.js', 'src/engine.js', 'src/ideas.js', 'src/recap.js', 'src/sites.js', 'public/legends.bin']) build.update(readFileSync(file));

export default {
  env: { BUILD: build.digest('hex').slice(0, 10) },
  outputFileTracingIncludes: { '/**': ['./public/legends.bin', './src/league-gothic.ttf', './src/page.css'] },
};
