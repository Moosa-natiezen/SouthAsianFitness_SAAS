/**
 * Test stub for remark-gfm.
 *
 * remark-gfm is ESM-only and only affects markdown parsing, which the Jest
 * suite does not assert on (see the react-markdown stub). It returns an
 * identity plugin so the remark call site stays exercised.
 */
export default function remarkGfm() {
  return (tree: unknown) => tree;
}
