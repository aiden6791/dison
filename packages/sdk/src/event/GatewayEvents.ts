import type { GatewayEventSnapshot } from "@dison/protocol";

import { EventType } from "./EventType.js";

type MemberData = Extract<GatewayEventSnapshot, { type: "guildMemberAdd" | "guildMemberRemove" }>;
type GuildData = Extract<GatewayEventSnapshot, { type: "guildCreate" | "guildDelete" }>;

export class MessageDeleteEvent {
  public constructor(
    private readonly snapshot: Extract<GatewayEventSnapshot, { type: "messageDelete" }>,
  ) {}

  public getType(): EventType.MessageDelete {
    return EventType.MessageDelete;
  }

  public getMessageId(): string {
    return this.snapshot.id;
  }

  public getChannelId(): string {
    return this.snapshot.channelId;
  }

  public getGuildId(): string | null {
    return this.snapshot.guildId;
  }
}

abstract class MemberEvent {
  public constructor(private readonly snapshot: MemberData) {}

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getUserId(): string {
    return this.snapshot.userId;
  }

  public getUsername(): string | null {
    return this.snapshot.username;
  }
}

export class GuildMemberAddEvent extends MemberEvent {
  public getType(): EventType.GuildMemberAdd {
    return EventType.GuildMemberAdd;
  }
}

export class GuildMemberRemoveEvent extends MemberEvent {
  public getType(): EventType.GuildMemberRemove {
    return EventType.GuildMemberRemove;
  }
}

abstract class GuildEvent {
  public constructor(private readonly snapshot: GuildData) {}

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getName(): string {
    return this.snapshot.name;
  }
}

export class GuildCreateEvent extends GuildEvent {
  public getType(): EventType.GuildCreate {
    return EventType.GuildCreate;
  }
}

export class GuildDeleteEvent extends GuildEvent {
  public getType(): EventType.GuildDelete {
    return EventType.GuildDelete;
  }
}

export class VoiceStateUpdateEvent {
  public constructor(
    private readonly snapshot: Extract<GatewayEventSnapshot, { type: "voiceStateUpdate" }>,
  ) {}

  public getType(): EventType.VoiceStateUpdate {
    return EventType.VoiceStateUpdate;
  }

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getUserId(): string {
    return this.snapshot.userId;
  }

  public getOldChannelId(): string | null {
    return this.snapshot.oldChannelId;
  }

  public getChannelId(): string | null {
    return this.snapshot.channelId;
  }
}

type ReactionData = Extract<
  GatewayEventSnapshot,
  { type: "messageReactionAdd" | "messageReactionRemove" }
>;

abstract class ReactionEvent {
  public constructor(private readonly snapshot: ReactionData) {}

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getChannelId(): string {
    return this.snapshot.channelId;
  }

  public getMessageId(): string {
    return this.snapshot.messageId;
  }

  public getUserId(): string {
    return this.snapshot.userId;
  }

  public getEmoji(): string {
    return this.snapshot.emoji;
  }
}

export class MessageReactionAddEvent extends ReactionEvent {
  public getType(): EventType.MessageReactionAdd {
    return EventType.MessageReactionAdd;
  }
}

export class MessageReactionRemoveEvent extends ReactionEvent {
  public getType(): EventType.MessageReactionRemove {
    return EventType.MessageReactionRemove;
  }
}

export class GuildMemberUpdateEvent {
  public constructor(
    private readonly snapshot: Extract<GatewayEventSnapshot, { type: "guildMemberUpdate" }>,
  ) {}

  public getType(): EventType.GuildMemberUpdate {
    return EventType.GuildMemberUpdate;
  }

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getUserId(): string {
    return this.snapshot.userId;
  }

  public getDisplayName(): string {
    return this.snapshot.displayName;
  }
}

export class ChannelUpdateEvent {
  public constructor(
    private readonly snapshot: Extract<GatewayEventSnapshot, { type: "channelUpdate" }>,
  ) {}

  public getType(): EventType.ChannelUpdate {
    return EventType.ChannelUpdate;
  }

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getChannelId(): string {
    return this.snapshot.channelId;
  }

  public getName(): string {
    return this.snapshot.name;
  }
}

export function createGatewayEvent(
  snapshot: GatewayEventSnapshot,
):
  | MessageDeleteEvent
  | GuildMemberAddEvent
  | GuildMemberRemoveEvent
  | GuildCreateEvent
  | GuildDeleteEvent
  | VoiceStateUpdateEvent
  | MessageReactionAddEvent
  | MessageReactionRemoveEvent
  | GuildMemberUpdateEvent
  | ChannelUpdateEvent {
  switch (snapshot.type) {
    case "messageDelete":
      return new MessageDeleteEvent(snapshot);
    case "guildMemberAdd":
      return new GuildMemberAddEvent(snapshot);
    case "guildMemberRemove":
      return new GuildMemberRemoveEvent(snapshot);
    case "guildCreate":
      return new GuildCreateEvent(snapshot);
    case "guildDelete":
      return new GuildDeleteEvent(snapshot);
    case "voiceStateUpdate":
      return new VoiceStateUpdateEvent(snapshot);
    case "messageReactionAdd":
      return new MessageReactionAddEvent(snapshot);
    case "messageReactionRemove":
      return new MessageReactionRemoveEvent(snapshot);
    case "guildMemberUpdate":
      return new GuildMemberUpdateEvent(snapshot);
    case "channelUpdate":
      return new ChannelUpdateEvent(snapshot);
  }
}
