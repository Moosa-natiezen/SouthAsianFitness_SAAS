/**
 * Test stub for react-markdown.
 *
 * react-markdown ships ESM-only and pulls in a large remark/mdast graph that
 * Jest cannot transform without slowing the suite down considerably. The
 * components under test only need the surrounding chrome (buttons, status
 * text), so this renders the markdown source as plain text instead.
 */
export default function ReactMarkdown({ children }: { children?: React.ReactNode }) {
  return <div>{children}</div>;
}
