import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";
import voters from "../snapshot/voters.json";

const C = "b-blocks-vote";
const top = voters[0].who; // biggest eligible holder
const second = voters[1].who;
const outsider = "SP100P8RJVYPQNKA5D67VDC7WV5CFE11Z19Q1ZA8T"; // hacker, not in snapshot

const terms = (simnet.callReadOnlyFn(C, "get-terms", [], top).result as any).value as string;
const v = (yes: boolean, t = terms) => [Cl.bool(yes), Cl.stringAscii(t)];

describe("b-blocks-vote", () => {
  it("counts points, blocks double votes, outsiders and late votes", () => {
    expect(simnet.callReadOnlyFn(C, "get-points", [Cl.principal(top)], top).result).toBeUint(BigInt(voters[0].amount));
    expect(simnet.callPublicFn(C, "vote", v(true), outsider).result).toBeErr(Cl.uint(100));
    expect(simnet.callPublicFn(C, "vote", v(true, terms + " "), top).result).toBeErr(Cl.uint(103));
    expect(simnet.callPublicFn(C, "vote", v(true), top).result).toBeOk(expect.anything());
    expect(simnet.callPublicFn(C, "vote", v(false), top).result).toBeErr(Cl.uint(101));
    expect(simnet.callPublicFn(C, "vote", v(false), second).result).toBeOk(expect.anything());
    const mid = simnet.callReadOnlyFn(C, "get-result", [], top).result as any;
    expect(mid.value.passed).toBeBool(false);
    expect(mid.value.yes).toBeUint(BigInt(voters[0].amount));
    expect(mid.value.no).toBeUint(BigInt(voters[1].amount));
    simnet.mineEmptyBurnBlocks(1008);
    expect(simnet.callPublicFn(C, "vote", v(true), voters[2].who).result).toBeErr(Cl.uint(102));
    const end = simnet.callReadOnlyFn(C, "get-result", [], top).result as any;
    expect(end.value.ended).toBeBool(true);
    const yesWins = BigInt(voters[0].amount) > BigInt(voters[1].amount);
    const quorum = BigInt(voters[0].amount) + BigInt(voters[1].amount) >= BigInt(end.value.quorum.value);
    expect(end.value.passed).toBeBool(yesWins && quorum);
  });
});
