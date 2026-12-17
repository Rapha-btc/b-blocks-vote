// Fills contracts/b-blocks-vote.template.clar with snapshot/holders.json (>= 100 B only).
import fs from "node:fs";
const MIN = 100n * 100000000n; // 100 B
const h = JSON.parse(fs.readFileSync("snapshot/holders.json"));
// Contracts and the burn address can never call `vote` (bounty mxqjnwp5, finding 4), so they are left out.
const CANNOT_VOTE = (who) => who.includes(".") || who === "SP000000000000000000002Q6VF78";
const rows = h.eligible.filter((e) => BigInt(e.amount) >= MIN && !CANNOT_VOTE(e.who));
const total = rows.reduce((s, e) => s + BigInt(e.amount), 0n);
const lines = rows.map((e) => `{ who: '${e.who}, points: u${e.amount} }`);
const chunks = [];
for (let i = 0; i < lines.length; i += 200) chunks.push(`(map load (list\n${lines.slice(i, i + 200).join("\n")}))`);
const src = fs.readFileSync("contracts/b-blocks-vote.template.clar", "utf8")
  .replaceAll("__SNAPSHOT_BLOCK__", String(h.meta.tipBefore))
  .replace("__TOTAL_POINTS__", total.toString())
  .replace("__HOLDERS__", String(rows.length))
  .replace("__SNAPSHOT__", chunks.join("\n"));
fs.writeFileSync("contracts/b-blocks-vote.clar", src);
fs.writeFileSync("snapshot/voters.json", JSON.stringify(rows, null, 1));
console.log(`${rows.length} voters, ${Number(total) / 1e14}M B, ${src.length} bytes`);
