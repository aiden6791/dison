import native from "../../../../examples/NativeDiscord.ts?raw";
import panel from "../../../../examples/ControlPanel.ts?raw";

export const examples = [
  { id: "native", title: "NativeDiscord.ts", code: native.trimEnd() },
  {
    id: "config",
    title: "dison.yml",
    code: `# Merge into the existing .runtime/dison.yml.
# Replace the guild ID with your test guild.
commandGuildId: "123456789012345678"
pluginGrants:
  NativeDiscord:
    - discord.interaction.reply
  ControlPanel:
    - discord.interaction.reply`,
  },
  { id: "panel", title: "ControlPanel.ts", code: panel.trimEnd() },
] as const;

export const installers = [
  {
    id: "posix",
    label: "macOS / Linux",
    shell: "Terminal",
    code: `git clone https://github.com/aiden6791/dison.git
cd dison
./installer.sh
./dison.sh start --mock`,
    status: "./dison.sh status",
    stop: "./dison.sh stop",
  },
  {
    id: "windows",
    label: "Windows",
    shell: "Command Prompt",
    code: `git clone https://github.com/aiden6791/dison.git
cd dison
installer.cmd
dison.cmd start --mock`,
    status: "dison.cmd status",
    stop: "dison.cmd stop",
  },
] as const;
