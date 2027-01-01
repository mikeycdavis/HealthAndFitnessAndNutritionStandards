/**
 * #73 (ST-17): the FE-12 acceptance gate is part of the pipeline CI actually runs.
 * Red-first: before scripts/run-gate.mjs exists and ci/run-checks.sh invokes it, every test here fails.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFile(path.join(REPO, p), "utf8");

test("the pipeline CI runs ends in the gate, and the gate is the release profile", async () => {
  const stages = [...(await read("ci/run-checks.sh")).matchAll(/^ {2}"([a-z-]+)\|([^|]+)\|/gm)].map(([, name, command]) => ({ name, command }));
  const last = stages.at(-1);
  assert.equal(last.name, "gate", "the final stage is the FE-12 acceptance gate, after maintain");
  assert.equal(stages.at(-2).name, "maintain");
  assert.equal(last.command, "npm run gate");
  const pkg = JSON.parse(await read("package.json"));
  assert.equal(pkg.scripts.gate, "node scripts/run-gate.mjs release");
});

test("the workflow reaches the gate only through ci/run-checks.sh, not a second copy of the stage list", async () => {
  const wf = await read(".github/workflows/ci.yml");
  assert.match(wf, /bash ci\/run-checks\.sh/);
  assert.doesNotMatch(wf, /gate\.mjs|run-gate/, "no parallel path to the gate in the workflow");
});

test("expected verdicts: only COMPLIANT passes the release gate; every other evaluator exit is refused", async () => {
  const { gateExit } = await import("../scripts/run-gate.mjs");
  assert.equal(gateExit("release", 0), 0);
  for (const code of [1, 3, 4, 5, 6, 2, 127, null]) assert.notEqual(gateExit("release", code), 0, `exit ${code}`);
  assert.equal(gateExit("development", 4), 0, "development still tolerates NOT_EVALUATED");
  assert.equal(gateExit("release", null), 2, "an evaluator that did not run is an invocation error, never a pass");
});

test("a set that distinguishes COMPLIANT from COMPLIANT_WITH_EXCEPTIONS cannot be satisfied by a bare exit 0", async () => {
  const { gateExit } = await import("../scripts/run-gate.mjs");
  const narrowed = { development: ["COMPLIANT", "COMPLIANT_WITH_EXCEPTIONS", "NOT_EVALUATED"], release: ["COMPLIANT"] };
  assert.equal(gateExit("release", 0, narrowed), 2, "ambiguous exit 0 is refused, as scripts/gate.mjs refuses it");
  assert.equal(gateExit("development", 0, narrowed), 0, "a set that lists both is unambiguous");
});

test("real path: the gate runs the pack's own maintain and accepts this repository", () => {
  const r = spawnSync(process.execPath, ["scripts/run-gate.mjs", "release"], { cwd: REPO, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /release gate: COMPLIANT accepted/);
});

test("an unknown profile or extra argument is an invocation error", () => {
  for (const args of [["staging"], [], ["release", "extra"]]) {
    const r = spawnSync(process.execPath, ["scripts/run-gate.mjs", ...args], { cwd: REPO, encoding: "utf8" });
    assert.equal(r.status, 2, JSON.stringify(args));
  }
});
