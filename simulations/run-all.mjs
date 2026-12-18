// node simulations/run-all.mjs  -> runs every sim-*.mjs, prints a pass/fail table
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const dir = new URL('.', import.meta.url).pathname;
const sims = fs.readdirSync(dir).filter((f) => /^sim-.*\.mjs$/.test(f)).sort();
const rows = [];
for (const f of sims) {
  const p = spawnSync('node', [`${dir}${f}`], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, QUIET: '1' }, encoding: 'utf8', timeout: 1_200_000 });
  const name = f.replace(/^sim-|\.mjs$/g, '');
  const res = JSON.parse(fs.readFileSync(`${dir}results/${name}.json`, 'utf8'));
  const passed = res.checks.filter((c) => c.pass).length;
  rows.push({ scenario: name, status: res.status, checks: `${passed}/${res.checks.length}`, stxer: res.urls.join(' ') });
  if (res.status !== 'passed') console.error(p.stdout.slice(-1500), p.stderr.slice(-1500));
}
console.table(rows);
fs.writeFileSync(`${dir}results/summary.json`, JSON.stringify(rows, null, 2) + '\n');
process.exitCode = rows.every((r) => r.status === 'passed') ? 0 : 1;
