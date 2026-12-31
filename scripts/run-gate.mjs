/**
 * Runs the pack's own evaluation (`standards maintain`) once and passes its exit code through the
 * FE-12 acceptance gate. One evaluation, one external acceptance set; this file adds no evaluator
 * and no acceptance rule of its own.
 *
 * Usage:  node scripts/run-gate.mjs <development|release>
 *   exit 0 accepted, 1 rejected, 2 invocation error or evaluator did not run
 */
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { accepts, EXIT_TO_STATUS, loadAcceptanceSets } from "./gate.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROFILES = ["development", "release"];

/** Pure. null (spawn failure or signal) is never a verdict; unknown exits are NOT_A_VERDICT. */
export function gateExit(profile, evaluatorExit, sets = loadAcceptanceSets()) {
  if (!PROFILES.includes(profile) || evaluatorExit === null || evaluatorExit === undefined) return 2;
  // Exit 0 is ambiguous (COMPLIANT vs COMPLIANT_WITH_EXCEPTIONS). Same refusal as scripts/gate.mjs: if the set
  // distinguishes the two, a bare exit code cannot be accepted.
  if (evaluatorExit === 0 && Object.hasOwn(sets, profile) && sets[profile].includes("COMPLIANT") !== sets[profile].includes("COMPLIANT_WITH_EXCEPTIONS")) {
    process.stderr.write(`run-gate: exit 0 is ambiguous for profile '${profile}' (its set distinguishes COMPLIANT from COMPLIANT_WITH_EXCEPTIONS)\n`);
    return 2;
  }
  const status = EXIT_TO_STATUS[evaluatorExit] ?? "NOT_A_VERDICT";
  const ok = accepts(profile, status, sets);
  process.stdout.write(`${profile} gate: ${status} ${ok ? "accepted" : "rejected"} (working-tree self-maintenance evaluation; release identity is not established by this stage)\n`);
  return ok ? 0 : 1;
}

function main(argv) {
  const [profile, ...extra] = argv.slice(2);
  if (!PROFILES.includes(profile) || extra.length) {
    process.stderr.write("usage: run-gate.mjs <development|release>\n");
    return 2;
  }
  const r = spawnSync(process.execPath, [path.join(HERE, "standards.mjs"), "maintain", path.join(HERE, "..")], { stdio: "inherit" });
  if (r.status === null) process.stderr.write(`run-gate: evaluator did not run (${r.error?.message ?? `signal ${r.signal}`})\n`);
  return gateExit(profile, r.status);
}

// Run when invoked as this script. Matching on the file name, not a realpath comparison, so a symlinked or
// 8.3-named checkout cannot make the entry guard false and let the stage exit 0 without evaluating.
if (path.basename(process.argv[1] ?? "") === "run-gate.mjs") process.exit(main(process.argv));
