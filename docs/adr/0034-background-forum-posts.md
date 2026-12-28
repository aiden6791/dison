# ADR 0034 — Scheduled posts in an approved forum

An operator can select a guild forum as an existing background message destination. Core uses discord.js to create a new post with the supplied message. The first line of text supplies the title (up to 100 characters). The return value identifies the created post. The existing plugin grant, exact guild/channel allowlist, bot permission checks, send limits and mention suppression apply. Forums requiring a tag are outside the supported subset. Text and announcement destinations continue to receive ordinary messages.
