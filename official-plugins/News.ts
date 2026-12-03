/**
 * @name News
 * @version 1.0.0
 * @api 1
 * @author NEWLINES
 * @permission discord.background.send
 */
import { PluginBase, Task } from "@dison/sdk";

interface Story {
  id: number;
  title: string;
  url: string;
}

type Fetcher = typeof fetch;

async function boundedJson(fetcher: Fetcher, url: string): Promise<unknown> {
  const response = await fetcher(url, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || !response.body) {
    throw new Error("News source unavailable");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) {
        break;
      }
      size += part.value.length;
      if (size > 256 * 1024) {
        throw new Error("News source too large");
      }
      chunks.push(part.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

export class NewsSource {
  public constructor(private readonly fetcher: Fetcher = fetch) {}

  public async latest(): Promise<Story> {
    const base = "https://hacker-news.firebaseio.com/v0/";
    const ids = await boundedJson(this.fetcher, base + "newstories.json");
    if (!Array.isArray(ids) || !Number.isSafeInteger(ids[0]) || ids[0] <= 0) {
      throw new Error("Invalid news list");
    }
    const raw = await boundedJson(this.fetcher, base + "item/" + ids[0] + ".json");
    if (
      !raw ||
      typeof raw !== "object" ||
      !("id" in raw) ||
      raw.id !== ids[0] ||
      !("title" in raw) ||
      typeof raw.title !== "string" ||
      !raw.title.trim()
    ) {
      throw new Error("Invalid news item");
    }
    return {
      id: ids[0] as number,
      title: raw.title.slice(0, 300),
      url: "https://news.ycombinator.com/item?id=" + ids[0],
    };
  }
}

export class PollNews extends Task {
  public constructor(
    private readonly plugin: PluginBase,
    private readonly source = new NewsSource(),
  ) {
    super();
  }

  public async run(): Promise<void> {
    const config = this.plugin.getConfig();
    if ((await config.get("enabled")) !== true) {
      return;
    }
    const guildId = await config.get("guildId");
    const channelId = await config.get("channelId");
    if (typeof guildId !== "string" || typeof channelId !== "string" || !guildId || !channelId) {
      return;
    }
    try {
      const story = await this.source.latest();
      if ((await this.plugin.getStorage().get("lastStory")) === story.id) {
        return;
      }
      await this.plugin.getBackgroundMessenger().send(guildId, channelId, {
        content: story.title + "\n" + story.url,
      });
      await this.plugin.getStorage().set("lastStory", story.id);
    } catch {
      await this.plugin.getLogger().warn("News poll or delivery failed; will retry next interval");
    }
  }
}

export default class Main extends PluginBase {
  protected async onEnable(): Promise<void> {
    await this.getConfig().setDefaults({ enabled: false, guildId: "", channelId: "" });
    await this.getStorage().migrate(1, [{ op: "set", key: "schemaVersion", value: 1 }]);
    this.getScheduler().schedule(new PollNews(this), 1000, 900000);
  }
}
