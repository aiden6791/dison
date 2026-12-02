import type { MemberSnapshot } from "@dison/protocol";

import { PermissionSet } from "../permission/Permission.js";
import { User } from "../user/User.js";

export class GuildMember {
  public constructor(private readonly snapshot: MemberSnapshot) {}

  public getId(): string {
    return this.snapshot.id;
  }

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getDisplayName(): string {
    return this.snapshot.displayName;
  }

  public getUser(): User {
    return new User(this.snapshot.id, this.snapshot.bot, this.snapshot.username);
  }

  public getRoleIds(): readonly string[] {
    return [...this.snapshot.roleIds];
  }

  public getPermissions(): PermissionSet {
    return new PermissionSet(this.snapshot.permissions);
  }
}
