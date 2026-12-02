export class User {
  public constructor(
    private readonly id: string,
    private readonly bot: boolean,
    private readonly username: string | null = null,
  ) {}

  public getId(): string {
    return this.id;
  }

  public isBot(): boolean {
    return this.bot;
  }

  public getUsername(): string | null {
    return this.username;
  }
}
