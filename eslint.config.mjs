import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Aceternal components are vendored source (installed via the shadcn CLI).
// They use the "latest ref" and reset-on-change patterns on purpose; keep
// them close to upstream instead of rewriting them to satisfy these rules.
const VENDORED = [
  "components/chapter-rail.tsx",
  "components/fit-title.tsx",
  "components/notification-stack.tsx",
  "components/pinned-steps.tsx",
  "components/running-head.tsx",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: VENDORED,
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Installed agent skills, not app code.
    ".agents/**",
    ".claude/**",
  ]),
]);

export default eslintConfig;
