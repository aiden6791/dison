import readme from "../../../../README.md?raw";
import license from "../../../../LICENSE?raw";
import readmeDocs from "../../../../README-DOCS.md?raw";
import websiteReadme from "../../README.md?raw";

const files = import.meta.glob<string>("../../../../docs/**/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});

export const documents: Record<string, string> = {
  "README.md": readme,
  LICENSE: license,
  "README-DOCS.md": readmeDocs,
  "apps/website/README.md": websiteReadme,
  ...Object.fromEntries(
    Object.entries(files).map(([path, body]) => [path.replace("../../../../", ""), body]),
  ),
};

export const documentGroups = [
  {
    title: "docs.groups.learn",
    paths: [
      "guides/start.md",
      "guides/development.md",
      "guides/architecture.md",
      "guides/devtools.md",
      "guides/security.md",
    ],
  },
  {
    title: "docs.groups.guides",
    paths: [
      "README.md",
      "README-DOCS.md",
      "apps/website/README.md",
      "docs/INSTALLATION.md",
      "docs/RUNNING.md",
      "docs/DEVTOOLS.md",
      "docs/ARCHITECTURE.md",
      "docs/DEVELOPMENT.md",
      "docs/CODE_STYLE.md",
      "docs/ROADMAP.md",
      "docs/LIVE-QA.md",
      "docs/RELEASE-CHECKLIST.md",
    ],
  },
  {
    title: "docs.groups.specifications",
    paths: Object.keys(documents)
      .filter((path) => path.startsWith("docs/specification/"))
      .sort(),
  },
  {
    title: "docs.groups.decisions",
    paths: Object.keys(documents)
      .filter((path) => path.startsWith("docs/adr/"))
      .sort(),
  },
  {
    title: "docs.groups.engineering",
    paths: Object.keys(documents)
      .filter((path) => /^docs\/(qa|tasks)\//.test(path))
      .sort(),
  },
  { title: "docs.groups.license", paths: ["LICENSE"] },
];

export function documentTitle(path: string): string {
  if (path === "README.md") return "Overview";
  if (path === "LICENSE") return "Apache License 2.0";
  return documents[path]?.match(/^#\s+(.+)$/m)?.[1] ?? path.split("/").pop() ?? path;
}

export function documentHref(path: string, anchor = ""): string {
  return "#docs/" + path + (anchor ? "~" + encodeURIComponent(anchor) : "");
}

export function headingId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

export function resolveDocumentLink(target: string, current: string): string | undefined {
  if (
    target === "#api" ||
    target.startsWith("#api/") ||
    target === "#docs" ||
    target.startsWith("#docs/")
  )
    return target;
  if (target.startsWith("#")) return documentHref(current, target.slice(1));
  const prefix = "https://github.com/aiden6791/dison/blob/main/";
  const local = target.startsWith(prefix) ? target.slice(prefix.length) : target;
  if (/^[a-z][a-z0-9+.-]*:/i.test(local)) return /^https?:\/\//i.test(local) ? local : undefined;
  if (local.startsWith("//")) return undefined;
  const [name = "", anchor = ""] = local.split("#", 2);
  const parts = (
    target.startsWith(prefix) || name.startsWith("/")
      ? name
      : current.split("/").slice(0, -1).concat(name).join("/")
  ).split("/");
  const normalized: string[] = [];
  for (const part of parts) {
    if (part === "..") normalized.pop();
    else if (part && part !== ".") normalized.push(part);
  }
  const path = normalized.join("/");
  return Object.hasOwn(documents, path) ||
    /^guides\/(start|development|architecture|devtools|security)\.md$/.test(path)
    ? documentHref(path, anchor)
    : prefix + path + (anchor ? "#" + anchor : "");
}

export function markdownHeadings(body: string) {
  let fenced = false;
  return body.split(/\r?\n/).flatMap((line) => {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      return [];
    }
    const match = !fenced && line.match(/^(#{1,6})\s+(.+)$/);
    return match && match[1] && match[2]
      ? [{ level: match[1].length, title: match[2], id: headingId(match[2]) }]
      : [];
  });
}
