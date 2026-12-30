import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const oraclePath = path.resolve(__dirname, "..", "tests", "audit-oracle.py");
const extraArgs = process.argv.slice(2);

const candidates =
  process.platform === "win32"
    ? [
        ["python3", []],
        ["python", []],
        ["py", ["-3"]],
      ]
    : [
        ["python3", []],
        ["python", []],
      ];

function canRunPython310(cmd, prefixArgs) {
  const probe = spawnSync(
    cmd,
    [...prefixArgs, "-c", "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)"],
    { stdio: "ignore", shell: false }
  );
  return !probe.error && probe.status === 0;
}

const selected = candidates.find(([cmd, prefixArgs]) => canRunPython310(cmd, prefixArgs));

if (!selected) {
  const labels = candidates.map(([cmd, args]) => [cmd, ...args].join(" ")).join(", ");
  console.error(`Error: No usable Python 3.10+ interpreter found (tried: ${labels}).`);
  process.exit(1);
}

const [cmd, prefixArgs] = selected;
const result = spawnSync(cmd, [...prefixArgs, oraclePath, ...extraArgs], {
  stdio: "inherit",
  shell: false,
});

if (result.error) {
  console.error(`Error launching ${cmd}: ${result.error.message}`);
  process.exit(1);
}

if (typeof result.status === "number") {
  process.exit(result.status);
}

console.error(`Oracle terminated unexpectedly by signal: ${result.signal ?? "unknown"}`);
process.exit(1);
