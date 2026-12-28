# 여러 봇과 음성 재생 사용법

운영 폴더(`dison.yml`과 `.env`가 있는 폴더)를 기준으로 설명해요. 설정을 바꾼 뒤에는 DISON을 껐다가 다시 켜세요.

> 여기 나온 기능은 `main`에 아직 없을 수 있어요. 쓰고 있는 버전에 해당 코드가 들어 있는지 먼저 확인하세요.

## 플러그인마다 다른 봇 쓰기

`.env`에 `DISCORD_TOKEN_플러그인이름`을 추가하면 그 플러그인은 자기 봇으로 동작해요.

```dotenv
DISCORD_TOKEN=기본_봇_토큰
DISCORD_TOKEN_RADIO=라디오_봇_토큰
DISCORD_TOKEN_MY_NEWS=뉴스_봇_토큰
```

- 플러그인 이름은 대문자로 쓰고, 하이픈(`-`)은 밑줄(`_`)로 바꿔요. `my-news`는 `DISCORD_TOKEN_MY_NEWS`예요.
- 전용 토큰이 없는 플러그인은 `DISCORD_TOKEN`의 봇을 써요.
- 토큰이 같으면 연결도 하나만 만들어요.
- 슬래시 명령어를 쓰려면 봇을 모두 서버에 초대하고 `dison.yml`에 `commandGuildId`를 넣으세요. 초대하지 않은 봇이 있으면 로그에 경고가 남아요.
- `.env`는 공개 저장소에 올리지 마세요.

## 음성 채널에서 소리 틀기

HTTPS로 받을 수 있는 음원이나 방송 주소를 음성 채널에서 틀 수 있어요. 봇은 소리만 보내고 화면은 보여 주지 못해요.

### 1. 준비

- `libopus`가 포함된 `ffmpeg`를 설치하세요. DISON이 못 찾으면 `.env`에 `DISON_FFMPEG=/전체/경로/ffmpeg`를 넣으세요.
- 봇에게 음성 채널의 채널 보기, 연결, 말하기 권한을 주세요.

### 2. 권한과 채널 허용

`dison.yml`에 아래 내용을 합치세요. 이미 있는 항목은 새로 만들지 말고 그 안에 추가하세요. ID는 자기 서버와 음성 채널 ID로 바꾸세요.

```yaml
intents: [Guilds, GuildVoiceStates]
commandGuildId: "123456789012345678"
pluginGrants:
  Radio:
    - discord.interaction.reply
    - discord.voice.play
voiceChannels:
  Radio:
    - guildId: "123456789012345678"
      channelId: "234567890123456789"
```

`voiceChannels`에 없는 채널에는 들어가지 않아요.

### 3. 플러그인

`plugins/Radio.ts`로 저장하고 ID와 주소를 바꾸세요. `/radio`를 치면 틀고, 다시 치면 꺼요.

```ts
/**
 * @name Radio
 * @version 1.0.0
 * @api 1
 * @permission discord.interaction.reply
 * @permission discord.voice.play
 */
import { Command, PluginBase } from "@dison/sdk";
import type { ActionContext } from "@dison/sdk";

const guildId = "123456789012345678";
const channelId = "234567890123456789";
const url = "https://example.com/live.m3u8";

class RadioCommand extends Command {
  public constructor(private readonly plugin: PluginBase) {
    super("radio", "라디오 켜기/끄기");
  }

  public async execute(context: ActionContext): Promise<void> {
    const voice = this.plugin.getVoicePlayer();
    try {
      if (await voice.stop()) {
        await context.reply("껐어요.");
        return;
      }
      await voice.play(guildId, channelId, url);
      await context.reply("틀었어요.");
    } catch {
      await context.reply("틀지 못했어요. 권한과 채널 설정을 확인하세요.");
    }
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getCommandManager().register(new RadioCommand(this));
  }
}
```

| 메서드                          | 설명                                          |
| ------------------------------- | --------------------------------------------- |
| `play(guildId, channelId, url)` | 채널에 들어가 재생해요. 연결되면 바로 끝나요. |
| `stop()`                        | 끄고 나가요. 틀고 있던 게 있으면 `true`예요.  |
| `isPlaying()`                   | 지금 틀고 있는지 알려줘요.                    |

- 소리가 끝나거나 플러그인이 꺼지거나 다시 불러와지면 봇이 채널에서 나가요.
- 봇 하나는 서버마다 한 채널에서만 틀 수 있어요. 같은 봇을 쓰는 다른 플러그인이 틀고 있으면 요청이 거절돼요.
- 재생해도 되는 음원인지, 해당 서비스의 약관을 확인하세요.

## 알아 두면 좋은 동작

- **명령어가 겹칠 때:** 바로 거절하지 않고 차례를 최대 10초 기다려요. 그래도 처리하지 못하면 거절돼요.
- **터미널 창을 닫을 때:** macOS와 Linux에서는 DISON이 정리하고 종료해요.
- **`Core lock exists`가 나올 때:** 이미 켜진 DISON이 있는지 먼저 확인하세요. 강제 종료 때문에 남은 게 확실할 때만 `runtime/core.lock`을 지우세요.
