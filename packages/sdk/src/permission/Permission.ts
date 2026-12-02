export const Permission = {
  KickMembers: 1n << 1n,
  BanMembers: 1n << 2n,
  Administrator: 1n << 3n,
  ManageChannels: 1n << 4n,
  ManageGuild: 1n << 5n,
  AddReactions: 1n << 6n,
  ViewChannel: 1n << 10n,
  SendMessages: 1n << 11n,
  ManageMessages: 1n << 13n,
  EmbedLinks: 1n << 14n,
  ReadMessageHistory: 1n << 16n,
  Connect: 1n << 20n,
  Speak: 1n << 21n,
  ManageRoles: 1n << 28n,
  ManageWebhooks: 1n << 29n,
  ManageThreads: 1n << 34n,
  CreatePublicThreads: 1n << 35n,
  SendMessagesInThreads: 1n << 38n,
  ModerateMembers: 1n << 40n,
} as const;

export class PermissionSet {
  private readonly bits: bigint;

  public constructor(bits: string) {
    if (!/^\d{1,30}$/.test(bits)) {
      throw new Error("Invalid permissions");
    }
    this.bits = BigInt(bits);
  }

  public has(permission: bigint, checkAdministrator = true): boolean {
    if (permission < 0n) {
      throw new Error("Invalid permission mask");
    }
    return (
      (checkAdministrator && (this.bits & Permission.Administrator) !== 0n) ||
      (this.bits & permission) === permission
    );
  }

  public hasAny(permission: bigint, checkAdministrator = true): boolean {
    if (permission < 0n) {
      throw new Error("Invalid permission mask");
    }
    return (
      permission !== 0n &&
      ((checkAdministrator && this.has(Permission.Administrator, false)) ||
        (this.bits & permission) !== 0n)
    );
  }

  public missing(permission: bigint, checkAdministrator = true): bigint {
    if (permission < 0n) {
      throw new Error("Invalid permission mask");
    }
    return checkAdministrator && this.has(Permission.Administrator, false)
      ? 0n
      : permission & ~this.bits;
  }

  public toBigInt(): bigint {
    return this.bits;
  }

  public toString(): string {
    return this.bits.toString();
  }
}
