/**
 * Static boundary, compliance exclusion, dependency hygiene, and secret/leak scanner.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8"));

// 1. Zero runtime dependencies
assert.equal(pkgJson.dependencies, undefined, "package.json must have zero runtime dependencies");
assert.equal(pkgJson.license, "MIT");
assert.equal(pkgJson.peerDependenciesMeta?.react?.optional, true);
assert.equal(pkgJson.peerDependenciesMeta?.["react-dom"]?.optional, true);
assert.equal(pkgJson.peerDependenciesMeta?.["lucide-react"]?.optional, true);

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

// 2. Core files must have zero React / Next / DOM / external imports
const coreFiles = walk(path.join(pkgRoot, "src", "core"));
for (const file of coreFiles) {
  const src = fs.readFileSync(file, "utf8");
  for (const bad of ['"react"', "'react'", '"next', "'next", "lucide-react", "window.", "document.", "dispatchOpenInquiry", "process.env"]) {
    assert.equal(src.includes(bad), false, `Forbidden token "${bad}" in core file ${file}`);
  }
}

// 3. No parent-application coupling, secrets, or local URLs anywhere in src/ or dist/
const secretPatterns = [
  /ADMIN_[A-Z_]+/,
  /DATABASE_URL/,
  /localhost:3000/,
  /\/api\/calculator/,
  /dispatchOpenInquiry/,
  /hamyartashilat/i,
  /process\.env/,
  /calculateScoreTransferLoan/,
  /IrrSolverStatus/,
  /computeInterestRates/,
];

for (const subdir of ["src", "dist"]) {
  const dir = path.join(pkgRoot, subdir);
  for (const file of walk(dir)) {
    if (!/\.(ts|tsx|js|mjs|cjs|css|d\.ts)$/.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const pat of secretPatterns) {
      assert.equal(pat.test(text), false, `Pattern ${pat} matched in ${file}`);
    }
    // score_transfer string may exist ONLY in validation.ts / validation.js runtime compliance guard
    const isValidation = /validation\.(ts|js|d\.ts)$/.test(file);
    if (!isValidation) {
      assert.equal(/score_transfer/i.test(text), false, `Unexpected score_transfer reference in ${file}`);
    }
  }
}

// 4. Verify React UI exports exclude score_transfer completely
const presetsSrc = fs.readFileSync(path.join(pkgRoot, "src", "react", "presets.ts"), "utf8");
assert.equal(/score_transfer/i.test(presetsSrc), false);
const dtsCore = fs.readFileSync(path.join(pkgRoot, "dist", "esm", "core", "loan-math.d.ts"), "utf8");
assert.equal(/score_transfer/i.test(dtsCore), false);
assert.equal(/calculateScoreTransferLoan/.test(dtsCore), false);

console.log(`PASS compliance-and-leak-check: ${coreFiles.length} core files + all src/ & dist/ clean.`);
