// Jest setup is executed in CommonJS mode, so this is required for compatibility.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require("@testing-library/jest-dom");

// The user store is a module singleton; reset it so one test's session does
// not leak into the next file's assertions.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { setUserState } = require("./lib/user-state");

afterEach(() => {
  setUserState(null);
});

// jsdom has no fetch. Components that reach for it should get a benign
// resolved response instead of a "fetch is not defined" alert in the DOM.
if (typeof globalThis.fetch === "undefined") {
  globalThis.fetch = () =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: async () => ({}),
      text: async () => "",
    });
}
