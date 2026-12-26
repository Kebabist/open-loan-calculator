import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");
const distDir = path.join(pkgRoot, "dist");

// Resolve tsc either locally or from parent repo workspace node_modules
function resolveTsc() {
  const candidates = [
    path.join(pkgRoot, "node_modules", "typescript", "bin", "tsc"),
    path.join(pkgRoot, "..", "node_modules", "typescript", "bin", "tsc"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Could not locate TypeScript compiler (typescript/bin/tsc).");
}

const tscBin = resolveTsc();

fs.rmSync(distDir, { recursive: true, force: true });

execFileSync(process.execPath, [tscBin, "-p", path.join(pkgRoot, "tsconfig.esm.json")], {
  stdio: "inherit",
});
execFileSync(process.execPath, [tscBin, "-p", path.join(pkgRoot, "tsconfig.cjs.json")], {
  stdio: "inherit",
});

// Mark module format explicitly inside dist/esm and dist/cjs
fs.writeFileSync(
  path.join(distDir, "esm", "package.json"),
  JSON.stringify({ type: "module" }, null, 2) + "\n"
);
fs.writeFileSync(
  path.join(distDir, "cjs", "package.json"),
  JSON.stringify({ type: "commonjs" }, null, 2) + "\n"
);

// Copy standalone stylesheet
fs.copyFileSync(
  path.join(pkgRoot, "src", "styles", "calculator.css"),
  path.join(distDir, "styles.css")
);

// Verify excluded compliance symbol does not exist in emitted JS or DTS
const complianceForbidden = [
  "calculateScoreTransferLoan",
  "IrrSolverStatus",
  "computeInterestRates",
];

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(js|d\.ts)$/.test(entry.name)) out.push(full);
  }
  return out;
}

for (const file of walkFiles(distDir)) {
  const content = fs.readFileSync(file, "utf8");
  for (const symbol of complianceForbidden) {
    if (content.includes(symbol)) {
      throw new Error(`Compliance check failed: forbidden symbol "${symbol}" found in ${file}`);
    }
  }
}

console.log("Built open-loan-calculator (ESM + CJS + DTS + styles.css) cleanly.");
