"use client";

import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { CopyButton } from "./CopyButton";

function extractText(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node && typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return extractText(props?.children);
  }
  return "";
}

const components: Components = {
  pre({ node, children, ...rest }) {
    void node;
    const text = extractText(children);
    return (
      <div className="group relative my-3 max-w-full">
        <pre {...rest} className="max-w-full overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 text-sm">
          {children}
        </pre>
        <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <CopyButton text={text} label="Copy" />
        </div>
      </div>
    );
  },
  code({ node, className, children, ...rest }) {
    void node;
    return (
      <code className={className} {...rest}>
        {children}
      </code>
    );
  },
  table({ node, children, ...rest }) {
    void node;
    return (
      <div className="my-3 max-w-full overflow-x-auto rounded-lg border border-white/10">
        <table {...rest} className="w-full min-w-max border-collapse text-sm">
          {children}
        </table>
      </div>
    );
  },
  th({ node, children, ...rest }) {
    void node;
    return (
      <th {...rest} className="border-b border-white/10 bg-white/5 px-3 py-1.5 text-left font-medium">
        {children}
      </th>
    );
  },
  td({ node, children, ...rest }) {
    void node;
    return (
      <td {...rest} className="border-b border-white/5 px-3 py-1.5">
        {children}
      </td>
    );
  },
  a({ node, children, ...rest }) {
    void node;
    return (
      <a {...rest} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline underline-offset-2 hover:text-sky-300">
        {children}
      </a>
    );
  },
};

export function Markdown({ content }: { content: string }) {
  return (
    <div className="markdown-body max-w-full break-words text-[0.95rem] leading-7">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
