<p align="center">
  <img src="apps/website/public/wordmark.png" alt="DISON by NEWLINES" width="340" />
</p>

<p align="center">
  <strong>TypeScriptとJavaScriptのためのDiscordプラグインフレームワーク</strong><br />
  discord.jsベース
</p>

<p align="center">
  <a href="https://github.com/aiden6791/dison/actions/workflows/ci.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/installer.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/installer.yml/badge.svg?branch=main" alt="Installer" /></a>
  <a href="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml"><img src="https://github.com/aiden6791/dison/actions/workflows/consumer-install.yml/badge.svg?branch=main" alt="Package compatibility" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-3c685d" alt="Apache 2.0" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.ko.md">한국어</a> · <b>日本語</b>
</p>

<p align="center">
  <a href="#インストール">インストール</a> ·
  <a href="#クイックスタート">クイックスタート</a> ·
  <a href="#機能">機能</a> ·
  <a href="#ドキュメント">ドキュメント</a> ·
  <a href="https://github.com/aiden6791/dison/releases">リリース</a>
</p>

---

**DISON**(Discord Integration and Service Orchestration Network)は、1つのDiscord Botで独立したプラグインを複数動かします。オブジェクト指向のSDK、ライフサイクル管理、依存関係の解決、ランタイム用ツールを提供し、Discordとのやり取りは[discord.js](https://discord.js.org/)に任せます。

## インストール

npmを含む[Node.js 22.12以上(22.x)](https://nodejs.org/)とGitが必要です。

**macOS / Linux** · [installer.sh](installer.sh)

```bash
git clone https://github.com/aiden6791/dison.git
cd dison
./installer.sh
./dison.sh start --mock
```

**Windows (コマンドプロンプト)** · [installer.cmd](installer.cmd)

```bat
git clone https://github.com/aiden6791/dison.git
cd dison
installer.cmd
dison.cmd start --mock
```

インストーラーは、バージョンを固定した依存関係でランタイムをビルドし、`.runtime/`を作成します。mockモードでは、pnpmのグローバルインストールもDiscordトークンも不要です。

[ソースをダウンロード](https://github.com/aiden6791/dison/archive/refs/heads/main.zip) · [インストールガイド](docs/INSTALLATION.md)

> 現在はソースからインストールできます。公開npmパッケージと安定版はまだありません。

## クイックスタート

`.runtime/plugins/Hello.ts`を作成します。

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

プラグインが要求する権限を`.runtime/dison.yml`に追加します。

```yaml
pluginGrants:
  Hello:
    - discord.message.reply
```

`.runtime/.env`に`DISCORD_TOKEN`を設定し、ランタイム設定でGuilds、GuildMessages、MessageContentの各インテントを有効にします。Discord Developer PortalでもMessage Contentインテントを有効にしてください。mockランタイムを止めてから`--mock`なしで起動し、テスト用サーバーで`!hello`を送信します。実際のDiscord環境での検証はまだ終わっていないため、テスト専用のBotを使ってください。

<details>
<summary>ランタイムのコマンド</summary>

macOS/Linuxでは`./dison.sh`、Windowsでは`dison.cmd`に続けて実行します。

| コマンド        | 説明                                           |
| --------------- | ---------------------------------------------- |
| `start`         | ランタイムをフォアグラウンドで起動             |
| `status`        | Coreとプラグインの状態を確認                   |
| `plugin list`   | プラグインの一覧                               |
| `plugin reload` | インストール済みプラグインをまとめて再読み込み |
| `stop`          | ランタイムを停止                               |

</details>

## 機能

- **discord.jsをそのまま利用**: discord.jsのビルダー、定数、型をDISON SDKと一緒に使えます。Discordへのアクセスは、範囲を限定したアダプターを通します。
- **プラグインAPI**: ライフサイクルフック、型付きイベント、コマンド、スラッシュコマンドのオプション、インタラクション処理。
- **プラグイン用ツール**: スケジューラー、入れ子のJSON/YAML設定、条件付きのアトミックなトランザクションに対応したSQLite/PostgreSQLキーバリューストレージ、サービス、ログ。
- **プラグインの配布**: 単一ファイルのスクリプト、コンパイル済みフォルダー、持ち運べる`.dison`アーカイブ。
- **ランタイム管理**: 独立したワーカー、依存関係に沿った起動順、再読み込み、回数を制限した自動復旧、明示的な権限。

[SDKリファレンス](docs/specification/SDK.md) · [ストレージ](docs/specification/STORAGE.md) · [Discordアダプター](docs/specification/DISCORD-ADAPTER.md) · [discord.jsの例](examples/NativeDiscord.ts) · [インタラクティブパネルの例](examples/ControlPanel.ts)

## 構成

```mermaid
flowchart TD
    Discord["Discord"] <--> Core["DISON Core / discord.js"]
    CLI["CLI"] --> Core
    Core <-->|IPC| A["Plugin A"]
    Core <-->|IPC| B["Plugin B"]
    Core <-->|IPC| C["Plugin C"]
```

Botの接続は1つのCoreが担当します。プラグインはそれぞれ別のワーカーで動き、検証済みのIPCで通信します。アダプターが対応するのは決められたDiscord操作だけで、Client全体を自由に使えるわけではありません。プロセスの分離はセキュリティサンドボックスではないため、信頼できるプラグインだけをインストールしてください。

## ドキュメント

| ドキュメント                                   | 内容                         |
| ---------------------------------------------- | ---------------------------- |
| [インストール](docs/INSTALLATION.md)           | セットアップと問題の解決     |
| [SDK](docs/specification/SDK.md)               | プラグイン開発               |
| [プラグイン形式](docs/specification/PLUGIN.md) | メタデータとパッケージ化     |
| [CLI](docs/specification/CLI.md)               | ランタイムと開発用のコマンド |
| [構成](docs/ARCHITECTURE.md)                   | ランタイムの設計             |
| [セキュリティ](docs/specification/SECURITY.md) | 権限と信頼モデル             |
| [ロードマップ](docs/ROADMAP.md)                | 開発とリリースの範囲         |

<details>
<summary>開発への参加とソースからのビルド</summary>

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
```

このリポジトリではpnpmを使います。パッケージのインストールはnpmとpnpmの両方でテストしています。[コード規約](docs/CODE_STYLE.md)と[ウェブサイトのソース](apps/website/)も参照してください。ウェブサイトには、英語、日本語、韓国語、ロシア語、スペイン語で検索できるAPIリファレンスがあります。`pnpm website:dev`を実行し、メニューからAPIリファレンスを開いてください。

</details>

## ライセンス

[Apache License 2.0](LICENSE).

<p align="center">
  <sub>NEWLINESが開発しています</sub>
</p>
