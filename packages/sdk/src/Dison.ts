import { isSnowflake, parseResourceSnapshot } from "@dison/protocol";
import type { ResourceKind, ResourceSnapshot } from "@dison/protocol";

import { Channel, TextChannel } from "./channel/Channel.js";
import { GuildMember } from "./guild/GuildMember.js";
import { Role } from "./role/Role.js";
import { Guild } from "./guild/Guild.js";
import { requestResource } from "./runtime/context.js";
import { User } from "./user/User.js";

export class Dison {
  private static async getResource(
    kind: ResourceKind,
    id: string,
  ): Promise<ResourceSnapshot | null> {
    if (!isSnowflake(id)) {
      throw new Error("Invalid resource ID");
    }
    const response = await requestResource("resource.get", { kind, id });
    if (response === null) {
      return null;
    }
    const result = parseResourceSnapshot(response);
    if (result.kind !== kind || result.id !== id) {
      throw new Error("Resource response mismatch");
    }
    return result;
  }

  public static async getGuild(id: string): Promise<Guild | null> {
    const value = await this.getResource("guild", id);
    return value?.kind === "guild" ? new Guild(value) : null;
  }

  public static async getChannel(id: string): Promise<Channel | null> {
    const value = await this.getResource("channel", id);
    if (value?.kind !== "channel") {
      return null;
    }
    return value.channelType === "text" ? new TextChannel(value) : new Channel(value);
  }

  public static async getMember(id: string): Promise<GuildMember | null> {
    const value = await this.getResource("member", id);
    return value?.kind === "member" ? new GuildMember(value) : null;
  }

  public static async getRole(id: string): Promise<Role | null> {
    const value = await this.getResource("role", id);
    return value?.kind === "role" ? new Role(value) : null;
  }

  public static async getUser(id: string): Promise<User | null> {
    const value = await this.getResource("user", id);
    return value?.kind === "user" ? new User(value.id, value.bot, value.username) : null;
  }
}
