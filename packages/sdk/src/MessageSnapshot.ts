export interface MessageSnapshot {
  readonly id: string;
  readonly channelId: string;
  readonly authorId: string;
  readonly authorBot?: boolean;
  readonly content: string;
}
