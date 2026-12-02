export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Params = { [key: string]: Json };

export interface Request {
  jsonrpc: "2.0";
  id: string;
  method: string;
  params: Params;
}

export type Notification = Omit<Request, "id">;

export type Response = {
  jsonrpc: "2.0";
  id: string;
} & ({ result: Json } | { error: { code: number; message: string } });

export type Envelope = Request | Notification | Response;

export interface UserDTO {
  id: string;
  username: string;
  bot: boolean;
}

export interface GuildDTO {
  id: string;
  name: string;
}

export interface MessageDTO {
  id: string;
  channelId: string;
  guildId: string | null;
  content: string;
  author: UserDTO;
}
