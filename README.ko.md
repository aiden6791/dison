<p align="center">
  <img src="apps/website/public/wordmark.png" alt="DISON by NEWLINES" width="340" />
</p>

<p align="center">
  <strong>TypeScript와 JavaScript로 만드는 Discord 플러그인 프레임워크</strong><br />
  discord.js 기반
</p>

<p align="center">
  <a href="https://github.com/aiden6791/dison/actions/workflows/ci.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/installer.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/installer.yml/badge.svg?branch=main" alt="Installer" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml/badge.svg?branch=main" alt="Package compatibility" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-3c685d" alt="Apache 2.0" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>한국어</b> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="#설치">설치</a> ·
  <a href="#빠른-시작">빠른 시작</a> ·
  <a href="#기능">기능</a> ·
  <a href="#문서">문서</a> ·
  <a href="https://github.com/aiden6791/dison/releases">릴리스</a>
</p>

---

**DISON**(Discord Integration and Service Orchestration Network)은 Discord 봇 하나에서 서로 독립된 플러그인을 여러 개 실행해요. 객체지향 SDK, 생명주기 관리, 의존성 해결, 런타임 도구를 제공하고, Discord와 주고받는 일은 [discord.js](https://discord.js.org/)에 맡겨요.

## 설치

npm이 포함된 [Node.js 22.12 이상(22.x)](https://nodejs.org/)과 Git이 필요해요.

**macOS / Linux** · [installer.sh](installer.sh)

```bash
git clone https://github.com/aiden6791/dison.git
cd dison
./installer.sh
./dison.sh start --mock
```

**Windows (명령 프롬프트)** · [installer.cmd](installer.cmd)

```bat
git clone https://github.com/aiden6791/dison.git
cd dison
installer.cmd
dison.cmd start --mock
```

설치 스크립트가 고정된 버전의 의존성으로 런타임을 빌드하고 `.runtime/`을 만들어요. mock 모드에는 pnpm 전역 설치도 Discord 토큰도 필요 없어요.

[소스 내려받기](https://github.com/aiden6791/dison/archive/refs/heads/main.zip) · [설치 안내](docs/INSTALLATION.md)

> 지금은 소스로 설치할 수 있어요. 공개 npm 패키지와 안정 버전은 아직 없어요.

## 빠른 시작

`.runtime/plugins/Hello.ts`를 만들어요.

```ts
/**
 * @name Hello
 * @version 1.0.0
 * @api 1
 * @permission discord.message.reply
 */
import { EmbedBuilder } from "discord.js";
import { Event, EventType, Listener, PluginBase } from "@dison/sdk";
import type { MessageCreateEvent } from "@dison/sdk";

class HelloListener extends Listener {
  @Event({ type: EventType.MessageCreate })
  public async onMessage(event: MessageCreateEvent): Promise<void> {
    const message = event.getMessage();

    if (message.getContent() === "!hello") {
      await message.reply({
        embeds: [new EmbedBuilder().setTitle("Hello from DISON")],
      });
    }
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getEventManager().registerListener(new HelloListener());
  }
}
```

플러그인이 요청한 권한을 `.runtime/dison.yml`에 추가해요.

```yaml
pluginGrants:
  Hello:
    - discord.message.reply
```

`.runtime/.env`에 `DISCORD_TOKEN`을 넣고, 런타임 설정에서 Guilds, GuildMessages, MessageContent 인텐트를 켜요. Discord 개발자 포털에서도 Message Content 인텐트를 켜야 해요. mock 런타임을 끈 다음 `--mock` 없이 다시 시작하고, 테스트 서버에서 `!hello`를 보내 보세요. 실제 Discord 환경 검증은 아직 끝나지 않았으니 테스트 전용 봇을 쓰세요.

<details>
<summary>런타임 명령어</summary>

macOS/Linux는 `./dison.sh`, Windows는 `dison.cmd` 뒤에 붙여서 실행해요.

| 명령어          | 설명                               |
| --------------- | ---------------------------------- |
| `start`         | 런타임을 포그라운드로 시작         |
| `status`        | Core와 플러그인 상태 확인          |
| `plugin list`   | 플러그인 목록                      |
| `plugin reload` | 설치된 플러그인 전체 다시 불러오기 |
| `stop`          | 런타임 종료                        |

</details>

## 기능

- **discord.js 그대로 사용**: discord.js의 빌더, 상수, 타입을 DISON SDK와 함께 써요. Discord 접근은 범위가 정해진 어댑터를 거쳐요.
- **플러그인 API**: 생명주기 훅, 타입이 있는 이벤트, 명령어, 슬래시 옵션, 인터랙션 처리.
- **플러그인 도구**: 스케줄러, 중첩 JSON/YAML 설정, 조건부 원자적 트랜잭션을 지원하는 SQLite/PostgreSQL 키-값 저장소, 서비스, 로그.
- **플러그인 배포**: 파일 하나짜리 스크립트, 컴파일된 폴더, 옮기기 쉬운 `.dison` 압축 파일.
- **런타임 관리**: 플러그인별 독립 워커, 의존성 순서, 다시 불러오기, 횟수가 제한된 자동 복구, 명시적 권한.

[SDK 문서](docs/specification/SDK.md) · [저장소](docs/specification/STORAGE.md) · [Discord 어댑터](docs/specification/DISCORD-ADAPTER.md) · [discord.js 예제](examples/NativeDiscord.ts) · [인터랙티브 패널 예제](examples/ControlPanel.ts)

## 구조

```mermaid
flowchart TD
    Discord["Discord"] <--> Core["DISON Core / discord.js"]
    CLI["CLI"] --> Core
    Core <-->|IPC| A["Plugin A"]
    Core <-->|IPC| B["Plugin B"]
    Core <-->|IPC| C["Plugin C"]
```

봇 연결은 Core 하나가 맡아요. 플러그인은 각자 다른 워커에서 돌고, 검증된 IPC로 통신해요. 어댑터는 정해진 Discord 기능만 지원하고, Client 전체를 열어주지는 않아요. 프로세스를 나눴다고 해서 보안 샌드박스는 아니니, 믿을 수 있는 플러그인만 설치하세요.

## 문서

| 문서                                          | 내용                 |
| --------------------------------------------- | -------------------- |
| [설치](docs/INSTALLATION.md)                  | 설치와 문제 해결     |
| [SDK](docs/specification/SDK.md)              | 플러그인 개발        |
| [여러 봇과 음성](docs/BOT-FEATURES.ko.md)     | 봇별 토큰, 소리 재생 |
| [플러그인 형식](docs/specification/PLUGIN.md) | 메타데이터와 패키징  |
| [CLI](docs/specification/CLI.md)              | 런타임·개발 명령어   |
| [구조](docs/ARCHITECTURE.md)                  | 런타임 설계          |
| [보안](docs/specification/SECURITY.md)        | 권한과 신뢰 모델     |
| [로드맵](docs/ROADMAP.md)                     | 개발과 출시 범위     |

<details>
<summary>기여와 소스 빌드</summary>

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
```

이 저장소는 pnpm을 써요. 패키지 설치는 npm과 pnpm 둘 다로 테스트해요. [코드 규칙](docs/CODE_STYLE.md)과 [웹사이트 소스](apps/website/)도 참고하세요. 웹사이트에는 영어, 일본어, 한국어, 러시아어, 스페인어로 검색할 수 있는 API 문서가 있어요. `pnpm website:dev`를 실행하고 메뉴에서 API 문서를 여세요.

</details>

## 라이선스

[Apache License 2.0](LICENSE).

<p align="center">
  <sub>NEWLINES가 만들어요</sub>
</p>
