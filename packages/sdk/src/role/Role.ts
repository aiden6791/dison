import type { RoleSnapshot } from "@dison/protocol";

import { PermissionSet } from "../permission/Permission.js";

export class Role {
  public constructor(private readonly snapshot: RoleSnapshot) {}

  public getId(): string {
    return this.snapshot.id;
  }

  public getGuildId(): string {
    return this.snapshot.guildId;
  }

  public getName(): string {
    return this.snapshot.name;
  }

  public getColor(): number {
    return this.snapshot.color;
  }

  public getPermissions(): PermissionSet {
    return new PermissionSet(this.snapshot.permissions);
  }
}
