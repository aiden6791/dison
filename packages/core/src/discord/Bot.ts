import { Client, Events, GatewayIntentBits } from "discord.js";
import type { Message } from "discord.js";

import type { Logger } from "../logger/Logger.js";
import type { PluginManager } from "../plugin/PluginManager.js";

export class Bot {
  private readonly client: Client;
  private readonly queue: Message[] = [];
  private active = false;
  private processing = false;

  public constructor(
    private readonly token: string,
    intents: readonly string[],
    private readonly plugins: PluginManager,
    private readonly logger: Logger,
  ) {
    this.client = new Client({
      intents: intents.map((intent) => {
        const value = GatewayIntentBits[intent as keyof typeof GatewayIntentBits];

        if (typeof value !== "number") {
          throw new Error("Unsupported gateway intent");
        }
        return value;
      }),
    });

    this.client.on(Events.MessageCreate, (message) => {
      if (!this.active || message.author.bot) {
        return;
      }

      if (this.queue.length >= 128) {
        void this.logger.write("warn", "Message queue capacity exceeded").catch(() => {});
        return;
      }

      this.queue.push(message);
      void this.drain();
    });

    this.client.on(Events.Error, () => {
      void this.logger.write("error", "Discord client error").catch(() => {});
    });
  }

  public async connect(timeout: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      await Promise.race([
        new Promise<void>((resolve, reject) => {
          this.client.once(Events.ClientReady, () => resolve());
          void this.client.login(this.token).catch(reject);
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Gateway startup timeout")), timeout);
        }),
      ]);
    } catch {
      this.close();
      throw new Error("Discord gateway connection failed");
    } finally {
      clearTimeout(timer);
    }
  }

  public activate(): void {
    this.active = true;
  }

  public close(): void {
    this.active = false;
    this.queue.length = 0;
    this.client.destroy();
  }

  private async drain(): Promise<void> {
    if (this.processing) {
      return;
    }

    this.processing = true;

    try {
      while (this.active && this.queue.length > 0) {
        const message = this.queue.shift();
        if (!message) {
          break;
        }

        try {
          await this.plugins.dispatchMessage(
            {
              id: message.id,
              channelId: message.channelId,
              authorId: message.author.id,
              authorBot: message.author.bot,
              content: message.content,
            },
            async (content) => {
              if (!this.active) {
                throw new Error("Gateway stopping");
              }

              await message.reply({ content, allowedMentions: { parse: [], repliedUser: false } });
            },
          );
        } catch {
          await this.logger.write("error", "Discord message dispatch failed").catch(() => {});
        }
      }
    } finally {
      this.processing = false;
    }
  }
}
