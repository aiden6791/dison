export const fullName = "Discord Integration and Service Orchestration Network";

export const repository = "https://github.com/aiden6791/dison";
export const source = `${repository}/blob/main`;

export const navigation = [
  { label: "Install", href: "#install" },
  { label: "SDK", href: "#sdk" },
  { label: "API reference", href: "#api" },
  { label: "Docs", href: "#docs" },
  { label: "GitHub", href: repository },
] as const;

export const documentation = [
  {
    label: "Installation",
    detail: "Setup, prerequisites and troubleshooting",
    href: `${source}/docs/INSTALLATION.md`,
  },
  {
    label: "SDK reference",
    detail: "Events, commands and plugin utilities",
    href: `${source}/docs/specification/SDK.md`,
  },
  {
    label: "Plugin formats",
    detail: "Scripts, directories and archives",
    href: `${source}/docs/specification/PLUGIN.md`,
  },
  {
    label: "CLI reference",
    detail: "Build, pack, run and reload",
    href: `${source}/docs/specification/CLI.md`,
  },
  {
    label: "Architecture",
    detail: "Runtime, IPC and worker lifecycle",
    href: `${source}/docs/ARCHITECTURE.md`,
  },
  {
    label: "Security",
    detail: "Capabilities and trusted plugins",
    href: `${source}/docs/specification/SECURITY.md`,
  },
] as const;
