export const Permission = {
  Administrator: 1n << 3n,
  ManageChannels: 1n << 4n,
  ManageGuild: 1n << 5n,
  ViewChannel: 1n << 10n,
  SendMessages: 1n << 11n,
  ManageMessages: 1n << 13n,
  EmbedLinks: 1n << 14n,
  Connect: 1n << 20n,
  Speak: 1n << 21n,
  ManageRoles: 1n << 28n,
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

  public toString(): string {
    return this.bits.toString();
  }
}
