import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";
import voters from "../snapshot/voters.json";

const C = "b-blocks-vote";
const [top, second, third] = voters.map((x) => x.who); // 8.62%, 8.22%, 7.63% of points
const outsider = "SP100P8RJVYPQNKA5D67VDC7WV5CFE11Z19Q1ZA8T"; // hacker, not in snapshot

const terms = (simnet.callReadOnlyFn(C, "get-terms", [], top).result as any).value as string;
const v = (yes: boolean, t = terms) => [Cl.bool(yes), Cl.stringAscii(t)];
const result = () => (simnet.callReadOnlyFn(C, "get-result", [], top).result as any).value;

describe("b-blocks-vote (objection vote)", () => {
  it("blocks outsiders, wrong terms, double and late votes", () => {
    expect(simnet.callReadOnlyFn(C, "get-points", [Cl.principal(top)], top).result).toBeUint(BigInt(voters[0].amount));
    expect(simnet.callPublicFn(C, "vote", v(true), outsider).result).toBeErr(Cl.uint(100));
    expect(simnet.callPublicFn(C, "vote", v(true, terms + " "), top).result).toBeErr(Cl.uint(103));
    expect(simnet.callPublicFn(C, "vote", v(true), top).result).toBeOk(expect.anything());
    expect(simnet.callPublicFn(C, "vote", v(false), top).result).toBeErr(Cl.uint(101));
    simnet.mineEmptyBurnBlocks(1008);
    expect(simnet.callPublicFn(C, "vote", v(true), second).result).toBeErr(Cl.uint(102));
  });

  it("goes ahead when nobody votes", () => {
    expect(result().passed).toBeBool(false); // not ended yet
    simnet.mineEmptyBurnBlocks(1008);
    expect(result().blocked).toBeBool(false);
    expect(result().passed).toBeBool(true);
  });

  it("goes ahead when NO is under 10% of points, even with no YES", () => {
    expect(simnet.callPublicFn(C, "vote", v(false), second).result).toBeOk(expect.anything());
    simnet.mineEmptyBurnBlocks(1008);
    expect(result().passed).toBeBool(true);
  });

  it("is blocked when NO beats YES and reaches 10%", () => {
    simnet.callPublicFn(C, "vote", v(true), top);
    simnet.callPublicFn(C, "vote", v(false), second);
    simnet.callPublicFn(C, "vote", v(false), third);
    expect(result().blocked).toBeBool(true);
    simnet.mineEmptyBurnBlocks(1008);
    expect(result().passed).toBeBool(false);
  });

  it("is blocked when NO beats YES with over 10%, even with lots of YES", () => {
    simnet.callPublicFn(C, "vote", v(false), second);
    simnet.callPublicFn(C, "vote", v(false), third);
    simnet.callPublicFn(C, "vote", v(false), voters[3].who); // NO 22.69%
    simnet.callPublicFn(C, "vote", v(true), top);
    simnet.callPublicFn(C, "vote", v(true), voters[4].who);
    simnet.callPublicFn(C, "vote", v(true), voters[5].who); // YES 19.61%
    simnet.mineEmptyBurnBlocks(1008);
    expect(result().passed).toBeBool(false); // NO beat YES with over 10%
  });
});
