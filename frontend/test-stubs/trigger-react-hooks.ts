/**
 * Test stub for @trigger.dev/react-hooks.
 *
 * The published package is ESM-only (and pulls in nanoid's ESM build), which
 * Jest cannot parse without transforming the whole dependency graph. Component
 * tests never exercise background runs, so this reports "no run yet" instead.
 */
export function useRealtimeRun() {
  return { run: undefined, error: undefined };
}
