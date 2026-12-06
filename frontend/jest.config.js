// Next's Jest preset requires CommonJS, and eslint forbids require() without this explicit justification.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextJest = require("next/jest");

const createJestConfig = nextJest({
  dir: "./",
});

module.exports = createJestConfig({
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    // react-markdown is ESM-only (Next transforms it at build time). Jest uses
    // a plain-text stub so the suite does not need to transform that graph.
    "^react-markdown$": "<rootDir>/test-stubs/react-markdown.tsx",
    "^remark-gfm$": "<rootDir>/test-stubs/remark-gfm.ts",
    "^@trigger.dev/react-hooks$": "<rootDir>/test-stubs/trigger-react-hooks.ts",
  },
  modulePathIgnorePatterns: ["<rootDir>/.next/"],
});
