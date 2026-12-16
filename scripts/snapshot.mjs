// Snapshot of every B holder (SPV9K21….b-faktory::B) from the Hiro API, minus the
// excluded wallets. Run: node scripts/snapshot.mjs -> snapshot/holders.json, snapshot/excluded.json
// Then scripts/gen-contract.mjs hardcodes holders of >= 100 B into the contract.
import fs from "node:fs";

const API = process.env.STACKS_API || "https://api.hiro.so";
const TOKEN = "SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory";
const ASSET = `${TOKEN}::B`;

// Not eligible. Reason shown next to each.
export const EXCLUDED = {
  // white-hat bots (Rapha): they bought B back for the community after the hack
  SP22A5S8P4F56H6ND2XZDSYTJ3VWXP8BERX2CGG2E: "white-hat bot A",
  SP22PWGQRHTTYS3V22EP2FZ98NNN4R5JTK0NW82F2: "white-hat bot B",
  SP2SD2W4AQF4G6AA8HH0WV5HAHRP2KY2P0ZZDDGWC: "white-hat bot C",
  // wallets that drained the FAKFUN / B pools (add-liquidity rounding loops)
  SP100P8RJVYPQNKA5D67VDC7WV5CFE11Z19Q1ZA8T: "hacker",
  SP3T69E8BSP2XNQ6WKBGGY06CC382FFNBF6591VA6: "hacker",
  SP1PHQEEWGEEH2WA1Y21TP481597WKHC7JNDS6XHC: "hacker",
  SPTW93WAB5AGTJRDDNGHXPWQAW1YT8XAD5SXZE6Q: "hacker",
  SPQ7QEPBGNNZTFKVWW697YR00005G7Q0NGNDVK4E: "hacker",
  SP0A7JGEHEVGEWKWE6TK65A23V2JVE8Y6K9Y4FPJ: "hacker",
  SP33K1VV384NC97T9CX5J0XR7V5AF96JDZ4SCW12D: "hacker",
  SP3JVVC4BCXNE58Z655ST72T08H99DWRYJ0WAKH42: "hacker",
  SP1202DRPN7M3EBS9G0ZFZG8C1DD5Q7Q2RAF01TWR: "hacker",
  SP1RZBPS3ACD89EJRQECDFZBG1TK092XY0QX8EJK: "hacker",
  SP26PZG61DH667XCX51TZNBHXM4HG4M6B2HWVM47V: "hacker",
  // pools, deployer, and the community multisig itself
  "SP102V8P0F7JX67ARQ77WEA3D3CFB5XW39REDT0AM.amm-vault-v2-01": "ALEX pool vault",
  "SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory-pool": "old B pool (drained)",
  SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22: "B deployer",
  SM2JTZ2DHHQFS6J3KVFTPCV72MCN0C03J2ZH6K039: "B community multisig",
};

async function get(url) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url);
    if (r.ok) return r.json();
    await new Promise((s) => setTimeout(s, 2000 * (i + 1)));
  }
  throw new Error("fetch failed " + url);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tipBefore = (await get(`${API}/v2/info`)).stacks_tip_height;
  const all = [];
  let total = 0, supply = 0n;
  for (let off = 0; ; off += 200) {
    const page = await get(`${API}/extended/v1/tokens/ft/${ASSET}/holders?limit=200&offset=${off}`);
    total = page.total; supply = BigInt(page.total_supply);
    all.push(...page.results);
    if (page.results.length < 200) break;
  }
  const tipAfter = (await get(`${API}/v2/info`)).stacks_tip_height;
  const sum = all.reduce((s, r) => s + BigInt(r.balance), 0n);
  console.log(`holders ${all.length}/${total}, sum ${sum}, supply ${supply}, tip ${tipBefore}..${tipAfter}`);
  if (all.length !== total) throw new Error("holder count mismatch");
  if (sum !== supply) throw new Error(`balances do not add up to supply (diff ${supply - sum})`);

  const excluded = [], eligible = [];
  for (const r of all) {
    const bal = BigInt(r.balance);
    if (bal === 0n) continue;
    if (EXCLUDED[r.address]) excluded.push({ who: r.address, amount: bal.toString(), reason: EXCLUDED[r.address] });
    else eligible.push({ who: r.address, amount: bal.toString() });
  }
  eligible.sort((a, b) => (BigInt(b.amount) > BigInt(a.amount) ? 1 : BigInt(b.amount) < BigInt(a.amount) ? -1 : a.who < b.who ? -1 : 1));
  const eligibleSum = eligible.reduce((s, e) => s + BigInt(e.amount), 0n);
  const exclSum = excluded.reduce((s, e) => s + BigInt(e.amount), 0n);
  const meta = { token: ASSET, tipBefore, tipAfter, holders: all.length, eligible: eligible.length, eligibleSum: eligibleSum.toString(), excludedSum: exclSum.toString(), supply: supply.toString(), takenAt: new Date().toISOString() };
  fs.writeFileSync("snapshot/holders.json", JSON.stringify({ meta, eligible }, null, 1));
  fs.writeFileSync("snapshot/excluded.json", JSON.stringify(excluded, null, 1));
  console.log(JSON.stringify(meta, null, 1));
  console.log("excluded:", excluded.map((e) => `${e.reason} ${(Number(e.amount) / 1e14).toFixed(2)}M`).join(", "));
}
