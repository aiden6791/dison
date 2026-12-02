export interface MessageSnapshot {
  readonly id: string;
  readonly channelId: string;
  readonly authorId: string;
  readonly authorBot?: boolean;
  readonly authorUsername?: string;
  readonly guildId?: string | null;
  readonly content: string;
}
