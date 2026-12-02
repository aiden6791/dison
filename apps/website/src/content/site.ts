export const fullName = "Discord Integration and Service Orchestration Network";

export const repository = "https://github.com/aiden6791/dison";
export const source = `${repository}/blob/main`;

export const navigation = [
  { label: "Install", href: "#install" },
  { label: "Docs", href: "#docs" },
  { label: "Releases", href: "#releases" },
  { label: "GitHub", href: repository },
] as const;

export const documentation = [
  { label: "Getting started", href: `${source}/docs/RUNNING.md` },
  { label: "SDK specification", href: `${source}/docs/specification/SDK.md` },
  { label: "CLI reference", href: `${source}/docs/specification/CLI.md` },
] as const;
