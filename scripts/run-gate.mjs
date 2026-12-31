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
import { fileURLToPath, pathToFileURL } from "node:url";
import { accepts, EXIT_TO_STATUS } from "./gate.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROFILES = ["development", "release"];

/** Pure. null (spawn failure or signal) is never a verdict; unknown exits are NOT_A_VERDICT. */
export function gateExit(profile, evaluatorExit) {
  if (!PROFILES.includes(profile) || evaluatorExit === null || evaluatorExit === undefined) return 2;
  const status = EXIT_TO_STATUS[evaluatorExit] ?? "NOT_A_VERDICT";
  const ok = accepts(profile, status);
  process.stdout.write(`${profile} gate: ${status} ${ok ? "accepted" : "rejected"}\n`);
  return ok ? 0 : 1;
}

function main(argv) {
  const [profile, ...extra] = argv.slice(2);
  if (!PROFILES.includes(profile) || extra.length) {
    process.stderr.write("usage: run-gate.mjs <development|release>\n");
    return 2;
  }
  const r = spawnSync(process.execPath, [path.join(HERE, "standards.mjs"), "maintain", path.join(HERE, "..")], { stdio: "inherit" });
  return gateExit(profile, r.status);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv));
