# Discord management adapter

The Core delegates to discord.js. In addition to read/send, Dison.getDiscord() exposes messages.edit/delete, channels.create/rename/delete, roles.create/rename/delete, members.addRole/removeRole/kick/ban and webhooks.create/delete. Creation returns IDs; other mutations return void. Only bot-authored messages are editable; roles are created without permissions. Webhook creation returns an ID, never its token. Deletion is limited to bot-owned webhooks.

Each mutation requires both a manifest permission and operator grant: discord.message.manage, discord.channel.manage, discord.role.manage, discord.member.manage or discord.webhook.manage. The current invocation must identify a non-bot cached member of the current guild. Both actor and bot require the corresponding Discord permissions, including channel visibility where applicable; role and member hierarchy and role permission subsets are checked. Cached membership/permissions can be stale; Discord REST also enforces bot-side authorization. No arbitrary REST or raw client. Channel operations support text, voice and categories; only empty categories can be deleted. Message and webhook operations also support announcement channels. No bulk moderation, webhook token access or webhook execution. Mutations are real Discord side effects in live mode; use a dedicated test guild. Mock IPC tests do not prove live behavior.

## Extended operations

- members.timeout(userId, durationMs) accepts positive milliseconds up to 28 days or null to clear; members.unban(userId) is guild-local. Requires discord.member.manage and the corresponding actor/bot permissions. Timeout enforces member hierarchy and denies administrators.
- messages.react/unreact(channelId, messageId, emoji) requires discord.message.react, actor/bot view and history permission, and AddReactions for add. Only text channels and the bot's own reaction removal are supported.
- threads.create(channelId, name), archive(threadId, archived), delete(threadId) support cached public threads in text channels. Create requires CreatePublicThreads; management requires ManageThreads and parent visibility. No private threads.
- channels.create(guildId, name, "category") and channels.move(channelId, categoryId) use discord.channel.manage. Move preserves existing permission overwrites; destination visibility and ManageChannels are checked on both sides. Empty categories only for delete.
- permissions.getChannel(channelId) returns the invoking member's effective cached channel permissions (discord.resource.read). permissions.setRole(roleId, mask) requires discord.role.manage, hierarchy, actor/bot possession of all requested bits, and rejects Administrator and unknown bits. No arbitrary channel overwrite edits. The SDK PermissionSet adds hasAny, missing and toBigInt. These are not DISON capability grants.

All operations require active invocation scope; live verification is still required.

## Read and send authorization

Message fetch, channel send and channel snapshots require a cached non-bot invoking member and both actor and bot visibility. Fetch additionally requires ReadMessageHistory for both; send requires SendMessages for both. Cache misses deny access instead of falling back to bot authority. Background events without a cached human member cannot use these operations. Cached permission checks are not a proof of current live authorization; Discord REST enforces the bot's permissions, not the actor's.
