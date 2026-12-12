/**
 * npm run findings:check — fails if content/findings.md uses an unknown
 * placeholder or types a number outside a placeholder.
 */
import { readFileSync } from "node:fs";
import { checkFindings, PLACEHOLDERS } from "../lib/findings/placeholders";

const file = "content/findings.md";
const problems = checkFindings(readFileSync(file, "utf8"));
if (problems.length === 0) {
  console.log(`${file}: OK (${Object.keys(PLACEHOLDERS).length} placeholders available).`);
} else {
  for (const p of problems) console.error(`${file}:${p.line}  ${p.message}`);
  console.error(`\n${problems.length} problem${problems.length === 1 ? "" : "s"}. Available placeholders are listed in lib/findings/placeholders.ts.`);
  process.exit(1);
}
