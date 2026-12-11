import "server-only";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

// Raw HTML in records is dropped: remark-rehype ignores it unless told otherwise.
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeStringify);

const CITE = /(\(?)(inputs\/[^\s,;()<>|`]+?\.md(?:#\d{1,2}:\d{2}:\d{2})?)(\)?)/g;

/** Render record markdown to HTML. Citations to inputs are shown quietly. */
export function renderMarkdown(md: string): string {
  const html = String(processor.processSync(md));
  return html.replace(CITE, (_m, open: string, cite: string, close: string) => {
    const time = cite.split("#")[1];
    const file = cite.split("#")[0].split("/").pop();
    return `${open}<span class="cite" title="${cite}">${time ? `${time}` : file}</span>${close}`;
  });
}
