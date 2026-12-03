export const fullName = "Discord Integration and Service Orchestration Network";

export const repository = "https://github.com/aiden6791/dison";
export const source = `${repository}/blob/main`;

export const navigation = [
  { label: "nav.install", href: "#install" },
  { label: "nav.sdk", href: "#sdk" },
  { label: "nav.api", href: "#api" },
  { label: "nav.docs", href: "#docs" },
  { label: "nav.github", href: repository },
] as const;

export const documentation = [
  {
    label: "install.title",
    detail: "docs.installText",
    href: "#docs/guides/start.md",
  },
  {
    label: "docs.developerGuide",
    detail: "docs.sdkText",
    href: "#docs/guides/development.md",
  },
  {
    label: "feature.formats",
    detail: "docs.formatsText",
    href: "#docs/docs/specification/PLUGIN.md",
  },
  {
    label: "docs.cli",
    detail: "docs.cliText",
    href: "#docs/guides/devtools.md",
  },
  {
    label: "architecture.title",
    detail: "docs.architectureText",
    href: "#docs/guides/architecture.md",
  },
  {
    label: "docs.security",
    detail: "docs.securityText",
    href: "#docs/guides/security.md",
  },
] as const;

export const modules = [
  {
    title: "feature.lifecycle",
    description: "feature.lifecycleText",
    api: "PluginBase · Listener",
  },
  {
    title: "feature.discord",
    description: "feature.discordText",
    api: "Dison.getDiscord()",
  },
  {
    title: "feature.commands",
    description: "feature.commandsText",
    api: "Command · Event · InteractionHandler",
  },
  {
    title: "feature.utilities",
    description: "feature.utilitiesText",
    api: "Config · PluginData · TaskScheduler",
  },
  {
    title: "feature.formats",
    description: "feature.formatsText",
    api: "Script · Directory · Archive",
  },
  {
    title: "feature.runtime",
    description: "feature.runtimeText",
    api: "CLI · Reload · Recovery",
  },
] as const;
