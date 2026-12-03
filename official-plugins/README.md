# Official reference plugins

These TypeScript DocBlock plugins are opt-in reference implementations. Copy individual files into a disposable runtime's plugins directory or package them with `dison devtools makeplugin`. DevTools itself remains an installed local CLI toolkit, not a privileged worker. Nothing is loaded automatically by installing DISON.

- News: fixed Hacker News API source, bounded fetch, 15-minute polling, persistent last-story ID. Disabled by default. Delivery is at-least-once: a crash after send and before storage may duplicate a story.
- Welcome: configured guild and channel, join event, configurable greeting. No default channel.
- Moderation: timeout or clear timeout, actor permission check plus Core authorization and hierarchy.
- Statistics: per-guild observed message count, SQL migration, transaction and scheduler heartbeat.
- ControlPanel: buttons, string select, modal, explicit defer/edit/follow-up.

Use a dedicated test guild only. Configure manifest grants and background destinations in dison.yml:

```yaml
pluginGrants:
  News: [discord.background.send]
  Welcome: [discord.background.send]
  Moderation:
    - discord.interaction.reply
    - discord.message.reply
    - discord.resource.read
    - discord.member.manage
  Statistics: [discord.interaction.reply, discord.message.reply]
  ControlPanel: [discord.interaction.reply, discord.message.reply]
backgroundChannels:
  News:
    - guildId: "11111111111111111"
      channelId: "22222222222222222"
  Welcome:
    - guildId: "11111111111111111"
      channelId: "22222222222222222"
```

Replace example IDs. Configure News and Welcome through their respective plugin config files; News requires enabled: true, guildId and channelId. Grant GuildMembers for Welcome, GuildMessages and MessageContent for message statistics or prefix commands. Keep Discord bot credentials outside the repository. Real Discord behavior and live external API availability are separate QA gates.

The News fetcher is separately testable with deterministic fixture responses. The mock integration suite intentionally keeps live network polling disabled; live Hacker News and Discord availability are not certified by mock tests.
