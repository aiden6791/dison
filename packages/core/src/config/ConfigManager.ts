import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
const schema = z.object({
  version:z.literal(1),
  startupTimeoutMs:z.number().int().positive().max(300000),
  shutdownTimeoutMs:z.number().int().positive().max(300000),
  requestTimeoutMs:z.number().int().positive().max(300000),
  maxRestarts:z.number().int().nonnegative().max(100),
  restartWindowMs:z.number().int().positive(),
  logRetentionDays:z.number().int().positive(),
  intents:z.array(z.enum(['Guilds','GuildMembers','GuildModeration','GuildExpressions','GuildIntegrations','GuildWebhooks','GuildInvites','GuildVoiceStates','GuildPresences','GuildMessages','GuildMessageReactions','GuildMessageTyping','DirectMessages','DirectMessageReactions','DirectMessageTyping','MessageContent','GuildScheduledEvents','AutoModerationConfiguration','AutoModerationExecution','GuildMessagePolls','DirectMessagePolls'])).refine(v=>new Set(v).size===v.length)
}).strict();
export type CoreConfig = z.infer<typeof schema>;
export class ConfigManager {
  constructor(private readonly root:string){}
  async load():Promise<CoreConfig>{
    const source=await readFile(resolve(this.root,'dison.yml'),'utf8');
    try { return schema.parse(parse(source,{maxAliasCount:0})); }
    catch { throw new Error('Invalid dison.yml configuration'); }
  }
}
