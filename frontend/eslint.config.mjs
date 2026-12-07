import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Jest tests deliberately use require() to re-import modules after
    // jest.resetModules(), which ESM static imports cannot express.
    files: ["__tests__/**/*.{ts,tsx}", "test-stubs/**/*.{ts,tsx}", "jest.setup.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    // React Compiler advisory rules. Components here intentionally mirror
    // cache/subscription state into React state inside effects (hydration-safe
    // cache seeding, realtime run status). Inline useSyncExternalStore rewrites
    // are tracked separately, so surface these as warnings rather than gating
    // CI on them.
    files: ["**/*.{ts,tsx}"],
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
