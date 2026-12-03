import type { ReactNode } from "react";
import { CopyButton } from "@/components/CopyButton";
import { documentHref, headingId, resolveDocumentLink } from "@/content/documents";

function inline(text: string, path: string): ReactNode[] {
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\([^\s)]+\))/g;
  return text
    .split(pattern)
    .filter(Boolean)
    .map((part, index) => {
      if (part.startsWith("`") && part.endsWith("`"))
        return <code key={index}>{part.slice(1, -1)}</code>;
      if (part.startsWith("**") && part.endsWith("**"))
        return <strong key={index}>{inline(part.slice(2, -2), path)}</strong>;
      if (part.startsWith("*") && part.endsWith("*"))
        return <em key={index}>{inline(part.slice(1, -1), path)}</em>;
      const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (link?.[1] && link[2]) {
        const href = resolveDocumentLink(link[2], path);
        return href ? (
          <a key={index} href={href}>
            {inline(link[1], path)}
          </a>
        ) : (
          link[1]
        );
      }
      return part;
    });
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
const tableRule = (line: string) =>
  /^\s*\|?\s*:?-{3,}/.test(line) && cells(line).every((cell) => /^:?-{3,}:?$/.test(cell));

export function MarkdownDocument({
  body,
  path,
  language = "en",
}: {
  body: string;
  path: string;
  language?: string;
}) {
  // React renders text, not untrusted HTML. README's decorative HTML header is already provided by the site.
  const cleaned = body
    .replace(/<p align="center">[\s\S]*?<\/p>/g, "")
    .replace(/<\/?details>/g, "")
    .replace(/<summary>(.*?)<\/summary>/g, "### $1");
  const lines = cleaned.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const key = i++;
    if (!line.trim()) continue;
    const fence = line.match(/^\s*```(.*)$/);
    if (fence) {
      const code: string[] = [];
      while (i < lines.length && !/^\s*```/.test(lines[i] ?? "")) code.push(lines[i++] ?? "");
      if (i < lines.length) i++;
      const value = code.join("\n");
      blocks.push(
        <div className="doc-code" key={key}>
          <div className="doc-code-head">
            <span>{fence[1]?.trim() || "Text"}</span>
            <CopyButton value={value} />
          </div>
          <pre tabIndex={0}>
            <code>{value}</code>
          </pre>
        </div>,
      );
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading?.[1] && heading[2]) {
      const title = heading[2];
      const id = headingId(title);
      const Tag = heading[1].length <= 2 ? "h2" : heading[1].length === 3 ? "h3" : "h4";
      blocks.push(
        <Tag key={key} id={id}>
          <a className="doc-anchor" href={documentHref(path, id)}>
            {inline(title, path)}
          </a>
        </Tag>,
      );
      continue;
    }
    if (/^\s*([-*_])\1\1+\s*$/.test(line)) {
      blocks.push(<hr key={key} />);
      continue;
    }
    if (line.includes("|") && tableRule(lines[i] ?? "")) {
      i++;
      const head = cells(line),
        rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").includes("|") && (lines[i] ?? "").trim())
        rows.push(cells(lines[i++] ?? ""));
      blocks.push(
        <div className="doc-table" key={key}>
          <table>
            <thead>
              <tr>
                {head.map((cell, j) => (
                  <th key={j}>{inline(cell, path)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, j) => (
                <tr key={j}>
                  {row.map((cell, k) => (
                    <td key={k}>{inline(cell, path)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const item = line.match(/^\s*([-+*]|\d+\.)\s+(.+)$/);
    if (item?.[1] && item[2]) {
      const ordered = /\d/.test(item[1]);
      const values = [item[2]];
      while (i < lines.length) {
        const next = (lines[i] ?? "").match(/^\s*([-+*]|\d+\.)\s+(.+)$/);
        if (!next?.[1] || !next[2] || /\d/.test(next[1]) !== ordered) break;
        values.push(next[2]);
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag key={key}>
          {values.map((value, j) => (
            <li key={j}>{inline(value, path)}</li>
          ))}
        </Tag>,
      );
      continue;
    }
    if (line.startsWith(">")) {
      blocks.push(<blockquote key={key}>{inline(line.replace(/^>\s?/, ""), path)}</blockquote>);
      continue;
    }
    const paragraph = [line];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !/^(#|>|\s*```|\s*[-+*]\s|\s*\d+\.\s|\s*\|)/.test(lines[i] ?? "")
    )
      paragraph.push(lines[i++] ?? "");
    blocks.push(<p key={key}>{inline(paragraph.join(" "), path)}</p>);
  }
  return (
    <div className="doc-prose" lang={language}>
      {blocks}
    </div>
  );
}
