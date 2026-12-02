import type { Localized } from "./i18n.js";

export interface ApiEntry {
  id: string;
  group: string;
  title: string;
  file: string;
  description: Localized;
  methods: readonly { signature: string; description: Localized }[];
  example: string;
  requirements: Localized;
}

export const apiEntries: readonly ApiEntry[] = [
  {
    id: "plugin-base",
    group: "Lifecycle",
    title: "PluginBase",
    file: "PluginBase.ts",
    description: [
      "Abstract base of every plugin. Core creates the instance and manages its lifecycle.",
      "全プラグインの抽象基底クラス。Core がインスタンスとライフサイクルを管理します。",
      "모든 플러그인의 추상 기반 클래스. Core가 인스턴스와 생명주기를 관리합니다.",
      "Абстрактный базовый класс плагина. Core управляет экземпляром и его жизненным циклом.",
      "Clase base abstracta de cada plugin. Core crea la instancia y gestiona su ciclo de vida.",
    ],
    methods: [
      {
        signature: "protected onLoad(): void | Promise<void>",
        description: [
          "Initialize configuration before enabling.",
          "有効化前に設定を初期化します。",
          "활성화 전 설정을 초기화합니다.",
          "Инициализация настроек перед включением.",
          "Inicializa la configuración antes de activar.",
        ],
      },
      {
        signature: "protected onEnable(): void | Promise<void>",
        description: [
          "Register listeners, commands and services here.",
          "ここでリスナー、コマンド、サービスを登録します。",
          "리스너, 명령어 및 서비스를 여기서 등록합니다.",
          "Регистрация слушателей, команд и сервисов.",
          "Registra listeners, comandos y servicios aquí.",
        ],
      },
      {
        signature: "protected onDisable(): void | Promise<void>",
        description: [
          "Persist final state after scheduled tasks are drained.",
          "タスク停止後に最終状態を保存します。",
          "예약 작업 종료 후 최종 상태를 저장합니다.",
          "Сохранение состояния после завершения задач.",
          "Persiste el estado final tras detener las tareas.",
        ],
      },
      {
        signature:
          "getEventManager(): EventManager\ngetCommandManager(): ActionManager\ngetInteractionManager(): ActionManager",
        description: [
          "Access generation-local registrations. Both action getters share one manager.",
          "世代内の登録管理。コマンドとインタラクションは同じマネージャーです。",
          "세대별 등록 관리. 두 Action getter는 같은 관리자입니다.",
          "Доступ к регистрации текущего поколения. Оба метода действий возвращают один менеджер.",
          "Accede a registros de la generación. Ambos getters de acciones comparten un gestor.",
        ],
      },
      {
        signature:
          "getScheduler(): TaskScheduler\ngetConfig(): Config\ngetData(): PluginData\ngetLogger(): PluginLogger\ngetServiceManager(): ServiceManager",
        description: [
          "Access plugin utilities owned by the current worker.",
          "現在のワーカーが所有するユーティリティを取得します。",
          "현재 Worker 소유의 유틸리티에 접근합니다.",
          "Доступ к утилитам текущего воркера.",
          "Accede a las utilidades del worker actual.",
        ],
      },
    ],
    example:
      'import { PluginBase } from "@dison/sdk";\n\nexport default class Main extends PluginBase {\n  protected async onLoad(): Promise<void> {\n    await this.getConfig().setDefault("language", "en");\n  }\n\n  protected async onEnable(): Promise<void> {\n    await this.getLogger().info("Enabled");\n  }\n}',
    requirements: [
      "Do not call internal lifecycle methods or instantiate runtime managers manually.",
      "内部ライフサイクルメソッドを呼び出したり、管理クラスを手動生成したりしないでください。",
      "내부 생명주기 메서드를 직접 호출하거나 런타임 관리자를 생성하지 마세요.",
      "Не вызывайте внутренние методы жизненного цикла и не создавайте менеджеры вручную.",
      "No invoques métodos internos del ciclo de vida ni crees gestores manualmente.",
    ],
  },
  {
    id: "events",
    group: "Events",
    title: "Listener / Event / EventManager",
    file: "event/Event.ts",
    description: [
      "Typed event subscriptions using standard TypeScript decorators.",
      "標準 TypeScript デコレーターによる型付きイベント購読。",
      "표준 TypeScript 데코레이터 기반 타입 이벤트 구독.",
      "Типизированные подписки через стандартные декораторы TypeScript.",
      "Suscripciones tipadas con decoradores estándar de TypeScript.",
    ],
    methods: [
      {
        signature: "@Event({ type: EventType, priority?: number })",
        description: [
          "Decorate a public instance method. Higher integer priority runs first within the worker.",
          "公開インスタンスメソッドを装飾。整数の優先度が高い順に実行します。",
          "공개 인스턴스 메서드에 적용하며 Worker 내 높은 정수 우선순위부터 실행합니다.",
          "Декоратор публичного метода экземпляра. Больший целый приоритет выполняется первым.",
          "Decora un método público de instancia. La prioridad entera mayor se ejecuta primero.",
        ],
      },
      {
        signature: "EventManager.registerListener(listener: Listener): void",
        description: [
          "Register a Listener subclass during onEnable; duplicate listeners are rejected.",
          "onEnable 中に Listener のサブクラスを登録。重複は拒否します。",
          "onEnable에서 Listener 하위 클래스를 등록하며 중복은 거부합니다.",
          "Регистрация подкласса Listener в onEnable; дубликаты отклоняются.",
          "Registra una subclase de Listener en onEnable; se rechazan duplicados.",
        ],
      },
    ],
    example:
      'import { Event, EventType, Listener } from "@dison/sdk";\nimport type { MessageCreateEvent } from "@dison/sdk";\n\nclass Welcome extends Listener {\n  @Event({ type: EventType.MessageCreate, priority: 10 })\n  public async onMessage(event: MessageCreateEvent) {\n    if (event.getMessage().getContent() === "!hello") {\n      await event.getMessage().reply("Hello");\n    }\n  }\n}\n// Inside onEnable:\n// this.getEventManager().registerListener(new Welcome());',
    requirements: [
      "Maximum 128 handlers per worker. Events cannot be canceled; delivery depends on configured Gateway intents. Reply requires discord.message.reply.",
      "1ワーカーにつき最大128ハンドラー。イベントはキャンセル不可。配信は Gateway Intents に依存し、返信には discord.message.reply が必要です。",
      "Worker당 최대 128개 핸들러. 이벤트 취소 불가, 수신은 Gateway Intents에 의존하며 응답에는 discord.message.reply 권한이 필요합니다.",
      "До 128 обработчиков на воркер. События нельзя отменить; доставка зависит от Gateway Intents. Ответ требует discord.message.reply.",
      "Hasta 128 handlers por worker. Los eventos no se cancelan; la entrega depende de Gateway Intents. Responder requiere discord.message.reply.",
    ],
  },
  {
    id: "event-types",
    group: "Events",
    title: "EventType / GatewayEvent",
    file: "event/GatewayEvents.ts",
    description: [
      "Seven supported gateway event snapshots, each with a typed getType().",
      "7種類の Gateway イベントスナップショット。各クラスは型付き getType() を持ちます。",
      "7개 Gateway 이벤트 스냅샷을 지원하며 각각 타입 기반 getType()을 제공합니다.",
      "Семь снимков событий Gateway с типизированным getType().",
      "Siete snapshots de eventos Gateway con getType() tipado.",
    ],
    methods: [
      {
        signature: "MessageCreateEvent.getMessage(): Message",
        description: [
          "Read the incoming message and reply within its scope.",
          "受信メッセージを取得し、そのスコープ内で返信します。",
          "수신 메시지를 조회하고 해당 범위에서 응답합니다.",
          "Получение сообщения и ответ в его области.",
          "Lee el mensaje entrante y responde dentro de su ámbito.",
        ],
      },
      {
        signature:
          "MessageDeleteEvent.getMessageId(): string\ngetChannelId(): string\ngetGuildId(): string | null",
        description: [
          "Deleted message identifiers only.",
          "削除されたメッセージの識別子のみ。",
          "삭제된 메시지 식별자만 제공합니다.",
          "Только идентификаторы удалённого сообщения.",
          "Solo identificadores del mensaje eliminado.",
        ],
      },
      {
        signature:
          "GuildMemberAddEvent / GuildMemberRemoveEvent\ngetGuildId(): string\ngetUserId(): string\ngetUsername(): string | null",
        description: [
          "Member join and leave snapshots.",
          "メンバーの参加・退出スナップショット。",
          "멤버 가입 및 탈퇴 스냅샷.",
          "Снимки входа и выхода участника.",
          "Snapshots de entrada y salida de miembros.",
        ],
      },
      {
        signature: "GuildCreateEvent / GuildDeleteEvent\ngetGuildId(): string\ngetName(): string",
        description: [
          "Bot joins or leaves a guild.",
          "ボットのギルド参加・退出。",
          "봇의 Guild 가입 또는 탈퇴.",
          "Вход и выход бота из сервера.",
          "Entrada o salida del bot de un servidor.",
        ],
      },
      {
        signature:
          "VoiceStateUpdateEvent.getGuildId(): string\ngetUserId(): string\ngetOldChannelId(): string | null\ngetChannelId(): string | null",
        description: [
          "Voice channel transition; null means no channel.",
          "ボイスチャンネルの移動。null は未接続です。",
          "음성 채널 이동이며 null은 채널 미접속입니다.",
          "Смена голосового канала; null означает отсутствие канала.",
          "Cambio de canal de voz; null indica ausencia de canal.",
        ],
      },
    ],
    example:
      "@Event({ type: EventType.GuildMemberAdd })\npublic async onJoin(event: GuildMemberAddEvent) {\n  console.log(event.getUserId());\n}",
    requirements: [
      "Voice updates cover channel changes only. Additional events may be dropped while dispatch is busy. Only MessageCreate supports direct message reply.",
      "ボイスイベントはチャンネル移動のみ。処理中の追加イベントは破棄される場合があります。直接返信は MessageCreate のみ。",
      "음성 이벤트는 채널 이동만 지원합니다. 처리 중 추가 이벤트는 누락될 수 있으며 직접 메시지 응답은 MessageCreate만 지원합니다.",
      "Голосовые события только при смене канала. При занятости диспетчера события могут отбрасываться. Прямой ответ только для MessageCreate.",
      "Los eventos de voz solo cubren cambios de canal. Pueden descartarse eventos si el dispatcher está ocupado. Solo MessageCreate permite respuesta directa.",
    ],
  },
  {
    id: "commands",
    group: "Commands",
    title: "Command / InteractionHandler / ActionManager",
    file: "command/Command.ts",
    description: [
      "Register prefix and guild slash commands or component submission handlers.",
      "プレフィックス・ギルドスラッシュコマンドとコンポーネント送信ハンドラーを登録します。",
      "접두사·Guild 슬래시 명령어 또는 컴포넌트 제출 핸들러를 등록합니다.",
      "Регистрация префиксных и серверных слеш-команд и обработчиков компонентов.",
      "Registra comandos de prefijo y barra del servidor, o handlers de componentes.",
    ],
    methods: [
      {
        signature:
          "new Command(name: string, description: string, options?: readonly CommandOption[], opensModal = false)",
        description: [
          "Abstract base; subclass and call super. CommandOption types are string, integer and boolean; required options first.",
          "抽象基底クラス。継承して super を呼びます。型は string、integer、boolean。必須オプションを先に指定します。",
          "추상 기반 클래스. 상속 후 super 호출. 옵션 타입은 string, integer, boolean이며 필수 옵션이 앞에 옵니다.",
          "Абстрактный класс; наследуйте и вызывайте super. Типы string, integer, boolean; обязательные параметры первыми.",
          "Clase abstracta; hereda y llama a super. Tipos string, integer y boolean; primero las opciones obligatorias.",
        ],
      },
      {
        signature:
          'new InteractionHandler(kind: "button" | "select" | "modal", customId: string, opensModal = false)',
        description: [
          "Bind a component ID to its handler. Modal submit cannot open a modal.",
          "コンポーネントIDをハンドラーに関連付けます。モーダル送信からの再表示は不可。",
          "컴포넌트 ID에 핸들러를 연결합니다. 모달 제출에서 새 모달을 열 수 없습니다.",
          "Связывает ID компонента с обработчиком. Отправка модального окна не открывает другое.",
          "Asocia un ID de componente a su handler. Un envío modal no abre otro modal.",
        ],
      },
      {
        signature:
          "execute(context: ActionContext): void | Promise<void>\ngetDefinition(): ActionDefinition",
        description: [
          "Implement execute in the subclass. Definitions are returned as copies.",
          "サブクラスで execute を実装。定義はコピーで返ります。",
          "하위 클래스에서 execute를 구현하며 정의는 복사본으로 반환됩니다.",
          "Реализуйте execute в подклассе. Определение возвращается копией.",
          "Implementa execute en la subclase. Las definiciones se devuelven como copia.",
        ],
      },
      {
        signature:
          "ActionManager.register(handler: Command | InteractionHandler): void\nregisterAll(handlers: readonly Handler[]): void",
        description: [
          "Register during onEnable, with unique kind/name pairs.",
          "onEnable 中に登録。種類と名前の組み合わせは一意です。",
          "onEnable 중 등록. 종류와 이름 조합은 고유해야 합니다.",
          "Регистрация в onEnable с уникальными парами типа и имени.",
          "Registra en onEnable con pares tipo/nombre únicos.",
        ],
      },
    ],
    example:
      'class Ping extends Command {\n  constructor() {\n    super("ping", "Ping", [\n      { name: "count", description: "Count", type: "integer", required: true },\n    ]);\n  }\n  async execute(context: ActionContext) {\n    await context.reply(String(context.getOption("count") ?? 1));\n  }\n}',
    requirements: [
      "Up to 64 actions per worker; slash command synchronization requires commandGuildId. Prefix ! uses positional args. Reply grants differ for messages and interactions.",
      "1ワーカー最大64アクション。スラッシュ同期には commandGuildId が必要です。! コマンドは位置引数。返信権限はメッセージとインタラクションで異なります。",
      "Worker당 최대 64개 Action. 슬래시 동기화에는 commandGuildId가 필요하며 ! 명령은 위치 인자를 사용합니다. 응답 권한은 종류별로 다릅니다.",
      "До 64 действий на воркер. Для синхронизации слеш-команд нужен commandGuildId. Префикс ! использует позиционные аргументы. Разрешения на ответы различаются.",
      "Hasta 64 acciones por worker. La sincronización slash requiere commandGuildId. El prefijo ! usa argumentos posicionales. Los permisos de respuesta son distintos.",
    ],
  },
  {
    id: "action-context",
    group: "Commands",
    title: "ActionContext",
    file: "command/ActionContext.ts",
    description: [
      "Invocation snapshot and response API, provided by the runtime.",
      "ランタイムが提供する呼び出しスナップショットと応答 API。",
      "런타임이 전달하는 호출 스냅샷과 응답 API.",
      "Снимок вызова и API ответа, предоставляемые средой выполнения.",
      "Snapshot de la invocación y API de respuesta proporcionados por el runtime.",
    ],
    methods: [
      {
        signature:
          'getKind(): "message" | "slash" | "button" | "select" | "modal"\ngetName(): string\ngetUserId(): string\ngetChannelId(): string\ngetGuildId(): string | null',
        description: [
          "Identify the current invocation and its source.",
          "現在の呼び出しと発生元を特定します。",
          "현재 호출과 발생 위치를 식별합니다.",
          "Определение текущего вызова и источника.",
          "Identifica la invocación y su origen.",
        ],
      },
      {
        signature:
          "getOption(name: string): OptionValue | null\ngetArgs(): readonly string[]\ngetValues(): readonly string[]\ngetField(id: string): string | null",
        description: [
          "Read named slash options, prefix arguments, select values or modal fields.",
          "名前付きオプション、位置引数、選択値、モーダル入力を取得。",
          "슬래시 옵션, 접두사 인자, 선택값 또는 모달 필드를 읽습니다.",
          "Чтение слеш-параметров, аргументов, выбранных значений и полей.",
          "Lee opciones slash, argumentos, valores seleccionados o campos modales.",
        ],
      },
      {
        signature:
          "reply(content: MessageInput): Promise<void>\nshowModal(modal: JsonBuilder): Promise<void>",
        description: [
          "Send a validated reply or show a modal as the initial response.",
          "検証された返信または初回応答としてモーダルを表示。",
          "검증된 응답을 보내거나 첫 응답으로 모달을 표시합니다.",
          "Отправка проверенного ответа или модального окна как первого ответа.",
          "Envía una respuesta validada o muestra un modal como respuesta inicial.",
        ],
      },
    ],
    example:
      'await context.reply({ content: "Hello" });\n// In a slash/button/select handler registered with opensModal = true:\n// await context.showModal(modal);',
    requirements: [
      "discord.message.reply for prefix, discord.interaction.reply for interactions. Modal handlers need opensModal and must acknowledge before Discord's deadline. Custom IDs must belong to the same plugin.",
      "プレフィックスは discord.message.reply、インタラクションは discord.interaction.reply。モーダル表示には opensModal と期限内の応答が必要。同じプラグインのIDのみ。",
      "접두사는 discord.message.reply, Interaction은 discord.interaction.reply. 모달은 opensModal과 기한 내 응답이 필요하며 같은 플러그인의 ID만 허용합니다.",
      "Для префикса discord.message.reply, для взаимодействий discord.interaction.reply. Для модального окна нужны opensModal и своевременный ответ. ID должен принадлежать плагину.",
      "discord.message.reply para prefijo y discord.interaction.reply para interacciones. El modal requiere opensModal y respuesta a tiempo. Los IDs deben pertenecer al mismo plugin.",
    ],
  },
  {
    id: "dison",
    group: "Resources",
    title: "Dison / DiscordAdapter",
    file: "discord/DiscordAdapter.ts",
    description: [
      "Static resource facade and native discord.js-backed adapter.",
      "静的リソースファサードと discord.js ベースのアダプター。",
      "정적 리소스 Facade 및 discord.js 기반 Adapter.",
      "Статический фасад ресурсов и адаптер на базе discord.js.",
      "Fachada estática de recursos y adaptador basado en discord.js.",
    ],
    methods: [
      {
        signature: "Dison.getDiscord(): DiscordAdapter",
        description: [
          "Return the shared adapter; this is not a raw Client.",
          "共有アダプターを取得。生の Client ではありません。",
          "공유 Adapter를 반환하며 원본 Client가 아닙니다.",
          "Общий адаптер, не исходный Client.",
          "Devuelve el adaptador compartido, no el Client original.",
        ],
      },
      {
        signature:
          "Dison.getGuild(id: string): Promise<Guild | null>\nDison.getChannel(id: string): Promise<Channel | null>\nDison.getUser(id: string): Promise<User | null>\nDison.getMember(id: string): Promise<GuildMember | null>\nDison.getRole(id: string): Promise<Role | null>",
        description: [
          "Cached snapshots; missing or inaccessible resources return null. Text channels use TextChannel.",
          "キャッシュのスナップショット。未取得・アクセス不可なら null。テキストは TextChannel。",
          "캐시 스냅샷이며 없거나 접근 불가하면 null. 텍스트 채널은 TextChannel입니다.",
          "Снимки из кеша; недоступный ресурс возвращает null. Текстовые каналы — TextChannel.",
          "Snapshots de caché; recursos ausentes o inaccesibles devuelven null. Canales de texto: TextChannel.",
        ],
      },
      {
        signature:
          "DiscordAdapter.getResource(kind: ResourceKind, id: string): Promise<ResourceSnapshot | null>",
        description: [
          "Kind: guild, channel, user, member or role. Requires discord.resource.read.",
          "種類は guild、channel、user、member、role。discord.resource.read が必要。",
          "종류: guild, channel, user, member, role. discord.resource.read 필요.",
          "Тип guild, channel, user, member или role. Требуется discord.resource.read.",
          "Tipo guild, channel, user, member o role. Requiere discord.resource.read.",
        ],
      },
      {
        signature:
          "DiscordAdapter.channels.send(channelId: string, content: MessageInput): Promise<string>",
        description: [
          "Send to a cached guild text/announcement channel; returns message ID. Requires discord.channel.send.",
          "ギルドのキャッシュ済みテキスト・アナウンスチャンネルへ送信。メッセージIDを返す。discord.channel.send が必要。",
          "캐시된 Guild 텍스트·공지 채널에 전송하고 메시지 ID를 반환. discord.channel.send 필요.",
          "Отправка в кешированный текстовый канал или канал объявлений. Возвращает ID сообщения. Требуется discord.channel.send.",
          "Envía a un canal de texto o anuncios en caché; devuelve ID del mensaje. Requiere discord.channel.send.",
        ],
      },
      {
        signature:
          "DiscordAdapter.messages.fetch(channelId: string, messageId: string): Promise<FetchedMessage | null>",
        description: [
          "Fetch message metadata and content through Discord; requires discord.message.read and bot view/history permissions. REST errors can reject.",
          "Discord からメタデータと内容を取得。discord.message.read と閲覧・履歴権限が必要。REST エラーは reject する場合があります。",
          "Discord에서 메시지 정보와 내용을 조회. discord.message.read 및 봇의 보기·기록 권한 필요. REST 오류는 reject될 수 있습니다.",
          "Получение метаданных и текста через Discord. Нужны discord.message.read и права просмотра/истории. Ошибки REST могут отклонить Promise.",
          "Consulta metadatos y contenido en Discord. Requiere discord.message.read y permisos de vista/historial. Errores REST pueden rechazar la promesa.",
        ],
      },
    ],
    example:
      'import { Dison } from "@dison/sdk";\nimport { EmbedBuilder } from "discord.js";\n\nconst discord = Dison.getDiscord();\nawait discord.channels.send(channelId, {\n  embeds: [new EmbedBuilder().setTitle("Hello")],\n});',
    requirements: [
      "Use only inside an active message/action/event invocation. Current guild and invoking user scope; no unrestricted REST. Resource quota: 16 operations per invocation.",
      "有効なイベント・アクション内でのみ使用。現在のギルドと呼び出し元ユーザーの範囲。無制限REST不可。1呼び出し16操作まで。",
      "활성 메시지·Action·이벤트 범위에서만 사용. 현재 Guild와 호출 사용자로 제한되며 무제한 REST 불가. 호출당 16개 작업.",
      "Только в активном вызове события или действия. Область текущего сервера и пользователя; нет произвольного REST. До 16 операций на вызов.",
      "Solo dentro de una invocación activa. Ámbito del servidor y usuario actuales; sin REST arbitrario. Hasta 16 operaciones por invocación.",
    ],
  },
  {
    id: "guild-resources",
    group: "Resources",
    title: "Guild / GuildMember / Role / User",
    file: "guild/GuildMember.ts",
    description: [
      "Read-only snapshot objects; getters do not issue network requests.",
      "読み取り専用スナップショット。getter は通信を行いません。",
      "읽기 전용 스냅샷. getter는 네트워크 요청을 하지 않습니다.",
      "Снимки только для чтения; геттеры не выполняют сетевые запросы.",
      "Snapshots de solo lectura; los getters no hacen peticiones de red.",
    ],
    methods: [
      {
        signature: "Guild.getId(): string\nGuild.getName(): string",
        description: [
          "Guild identity and name.",
          "ギルドのIDと名前。",
          "Guild ID 및 이름.",
          "ID и имя сервера.",
          "ID y nombre del servidor.",
        ],
      },
      {
        signature:
          "GuildMember.getId(): string\ngetGuildId(): string\ngetDisplayName(): string\ngetUser(): User\ngetRoleIds(): readonly string[]\ngetPermissions(): PermissionSet",
        description: [
          "Member identity, roles and guild-level permissions.",
          "メンバーの識別子、ロール、ギルドレベルの権限。",
          "멤버 식별자, 역할 및 Guild 수준 권한.",
          "ID участника, роли и серверные разрешения.",
          "Identidad del miembro, roles y permisos del servidor.",
        ],
      },
      {
        signature:
          "Role.getId(): string\ngetGuildId(): string\ngetName(): string\ngetColor(): number\ngetPermissions(): PermissionSet",
        description: [
          "Role metadata and permission bits.",
          "ロール情報と権限ビット。",
          "역할 메타데이터와 권한 비트.",
          "Метаданные роли и биты разрешений.",
          "Metadatos del rol y bits de permisos.",
        ],
      },
      {
        signature: "User.getId(): string\nisBot(): boolean\ngetUsername(): string | null",
        description: [
          "User identity and cached username.",
          "ユーザーIDとキャッシュ済みユーザー名。",
          "사용자 식별자 및 캐시된 사용자 이름.",
          "ID пользователя и имя из кеша.",
          "Identidad del usuario y nombre en caché.",
        ],
      },
    ],
    example:
      "const member = await Dison.getMember(userId);\nconst roles = member?.getRoleIds() ?? [];",
    requirements: [
      "Acquisition needs discord.resource.read; no role mutation, kick or ban. Snapshots may be stale.",
      "取得には discord.resource.read が必要。ロール変更・キック・BAN 非対応。スナップショットは古い場合があります。",
      "조회에는 discord.resource.read 필요. 역할 변경, 추방, 차단은 미지원. 스냅샷은 오래된 상태일 수 있습니다.",
      "Получение требует discord.resource.read. Изменение ролей, кик и бан не поддерживаются. Снимки могут устареть.",
      "La consulta requiere discord.resource.read. No admite modificar roles, expulsar ni banear. Los snapshots pueden estar desactualizados.",
    ],
  },
  {
    id: "channels",
    group: "Resources",
    title: "Channel / TextChannel",
    file: "channel/Channel.ts",
    description: [
      "Channel snapshot and text-channel send operation.",
      "チャンネルスナップショットとテキスト送信。",
      "채널 스냅샷 및 텍스트 채널 전송.",
      "Снимок канала и отправка текста.",
      "Snapshot del canal y envío a canales de texto.",
    ],
    methods: [
      {
        signature:
          'Channel.getId(): string\ngetName(): string\ngetGuildId(): string\ngetType(): "text" | "voice" | "other"',
        description: [
          "Read identity, guild and simplified channel type.",
          "ID、ギルド、簡易チャンネル種別。",
          "ID, Guild 및 단순화된 채널 유형.",
          "ID, сервер и упрощённый тип канала.",
          "Identidad, servidor y tipo simplificado de canal.",
        ],
      },
      {
        signature: "TextChannel.sendMessage(content: MessageInput): Promise<string>",
        description: [
          "Send a validated payload and return the message ID.",
          "検証済みペイロードを送信し、メッセージIDを返す。",
          "검증된 페이로드를 전송하고 메시지 ID 반환.",
          "Отправка проверенных данных и возврат ID сообщения.",
          "Envía contenido validado y devuelve el ID del mensaje.",
        ],
      },
    ],
    example:
      'const channel = await Dison.getChannel(channelId);\nif (channel instanceof TextChannel) {\n  await channel.sendMessage("Hello");\n}',
    requirements: [
      "Requires discord.channel.send, active guild scope and bot ViewChannel/SendMessages. Voice and thread-specific operations are not provided.",
      "discord.channel.send、有効なギルドスコープ、ボットの ViewChannel/SendMessages が必要。ボイス・スレッド操作は未提供。",
      "discord.channel.send, 활성 Guild 범위 및 봇 ViewChannel/SendMessages 필요. 음성·스레드 전용 작업은 미지원.",
      "Требуются discord.channel.send, активная область сервера и права ViewChannel/SendMessages. Голосовые операции и ветки не поддерживаются.",
      "Requiere discord.channel.send, ámbito activo del servidor y ViewChannel/SendMessages. No ofrece operaciones específicas de voz o hilos.",
    ],
  },
  {
    id: "permissions",
    group: "Resources",
    title: "Permission / PermissionSet",
    file: "permission/Permission.ts",
    description: [
      "Guild-level permission bit masks using bigint.",
      "bigint によるギルドレベル権限ビットマスク。",
      "bigint 기반 Guild 수준 권한 비트마스크.",
      "Маски серверных разрешений на bigint.",
      "Máscaras de permisos del servidor con bigint.",
    ],
    methods: [
      {
        signature:
          "new PermissionSet(bits: string)\nhas(permission: bigint, checkAdministrator = true): boolean\ntoString(): string",
        description: [
          "Decimal bit string; has checks all requested bits, treating Administrator as an override by default.",
          "10進ビット文字列。has は全指定ビットを確認し、既定で Administrator を優先します。",
          "10진수 비트 문자열. has는 요청 비트를 모두 확인하며 기본적으로 Administrator를 우선합니다.",
          "Десятичная строка битов; has проверяет все биты и по умолчанию учитывает Administrator.",
          "Cadena decimal de bits; has comprueba todos los bits y aplica Administrator por defecto.",
        ],
      },
      {
        signature:
          "Permission.Administrator / ManageChannels / ManageGuild / ViewChannel / SendMessages / ManageMessages / EmbedLinks / Connect / Speak / ManageRoles / ModerateMembers",
        description: [
          "Supported constant subset; native discord.js permission constants may also be used as bigint.",
          "対応する定数の一部。discord.js の bigint 権限定数も使用可能。",
          "지원 상수 목록. discord.js bigint 권한 상수도 사용할 수 있습니다.",
          "Поддерживаемые константы; можно применять bigint-константы discord.js.",
          "Subconjunto de constantes; también se pueden usar constantes bigint de discord.js.",
        ],
      },
    ],
    example:
      'if (member?.getPermissions().has(Permission.ManageGuild)) {\n  console.log("Guild manager");\n}',
    requirements: [
      "Does not calculate per-channel overrides or grant DISON capabilities. Operator grants are separate.",
      "チャンネル単位の上書きや DISON 権限付与は行いません。運用者の権限設定は別です。",
      "채널별 권한 덮어쓰기 계산이나 DISON 권한 부여는 하지 않습니다. 운영자 Grant와 별개입니다.",
      "Не вычисляет переопределения канала и не выдаёт возможности DISON. Разрешения оператора отдельны.",
      "No calcula overrides por canal ni concede capacidades DISON. Los permisos del operador son independientes.",
    ],
  },
  {
    id: "message",
    group: "Messages and builders",
    title: "Message / MessageInput / MessageBuilder",
    file: "message/Message.ts",
    description: [
      "Receive message snapshots and compose bounded replies with native or legacy builders.",
      "メッセージスナップショットを受信し、ネイティブまたは既存ビルダーで返信を構築。",
      "메시지 스냅샷 수신 및 네이티브·기존 빌더로 제한된 응답 구성.",
      "Получение снимков сообщений и построение ограниченных ответов нативными или прежними билдерами.",
      "Recibe snapshots y construye respuestas limitadas con constructores nativos o anteriores.",
    ],
    methods: [
      {
        signature:
          "Message.getId(): string\ngetChannelId(): string\ngetGuildId(): string | null\ngetContent(): string\ngetAuthor(): User",
        description: [
          "Snapshot getters; author username can be null.",
          "スナップショットの getter。ユーザー名は null の場合があります。",
          "스냅샷 getter이며 작성자 이름은 null일 수 있습니다.",
          "Геттеры снимка; имя автора может быть null.",
          "Getters del snapshot; el nombre del autor puede ser null.",
        ],
      },
      {
        signature: "Message.reply(content: MessageInput): Promise<void>",
        description: [
          "Reply with text or content/embeds/components. Requires discord.message.reply.",
          "文字列または content/embeds/components で返信。discord.message.reply が必要。",
          "문자열 또는 content/embeds/components로 응답. discord.message.reply 필요.",
          "Ответ текстом или content/embeds/components. Требуется discord.message.reply.",
          "Responde con texto o content/embeds/components. Requiere discord.message.reply.",
        ],
      },
      {
        signature:
          "MessageBuilder.setContent(content: string): this\naddEmbed(embed: JsonBuilder | EmbedPayload): this\naddRow(row: JsonBuilder | ActionRowPayload): this\nbuild(): ReplyPayload",
        description: [
          "Compose a validated plain payload; discord.js builders are accepted through toJSON().",
          "検証済みのプレーンペイロードを構築。discord.js の toJSON() に対応。",
          "검증된 일반 페이로드 구성. discord.js toJSON() 지원.",
          "Построение проверенных данных; билдеры discord.js принимаются через toJSON().",
          "Construye datos validados; admite constructores discord.js mediante toJSON().",
        ],
      },
    ],
    example:
      'import { EmbedBuilder } from "discord.js";\nawait message.reply({\n  embeds: [new EmbedBuilder().setTitle("Hello")],\n});',
    requirements: [
      "Text limit 2000, up to 10 embeds with 6000 total text characters, up to 5 component rows. Mentions suppressed. Unsupported native builder fields are rejected.",
      "本文2000文字、埋め込み最大10件・合計6000文字、行最大5件。メンション抑制。未対応フィールドは拒否。",
      "본문 2000자, Embed 최대 10개·전체 텍스트 6000자, 컴포넌트 최대 5행. 멘션 억제. 미지원 필드는 거부.",
      "Текст до 2000, до 10 embeds и 6000 символов суммарно, до 5 рядов. Упоминания подавляются. Неподдерживаемые поля отклоняются.",
      "Texto hasta 2000, 10 embeds y 6000 caracteres totales, 5 filas. Se suprimen menciones. Se rechazan campos no admitidos.",
    ],
  },
  {
    id: "builders",
    group: "Messages and builders",
    title: "Native / legacy builders",
    file: "component/Builders.ts",
    description: [
      "Prefer native discord.js builders. Existing DISON builders remain compatible; these signatures describe the legacy DISON classes.",
      "discord.js のネイティブビルダーを推奨。既存 DISON ビルダーも互換性を維持します。以下は既存クラスのシグネチャです。",
      "discord.js 네이티브 빌더를 우선 사용하세요. 기존 DISON 빌더도 호환되며 아래는 기존 클래스 시그니처입니다.",
      "Предпочтительны нативные билдеры discord.js. Старые классы DISON совместимы; ниже их сигнатуры.",
      "Se recomiendan los constructores nativos de discord.js. Los anteriores de DISON siguen siendo compatibles; sus firmas aparecen abajo.",
    ],
    methods: [
      {
        signature:
          "EmbedBuilder.setTitle(title: string): this\nsetDescription(description: string): this\nsetColor(color: number): this\naddField(name: string, value: string, inline = false): this\nsetFooter(text: string): this\nsetTimestamp(date?: Date): this\ntoJSON(): EmbedPayload",
        description: [
          "Legacy embed builder; native builder footer takes an object instead.",
          "既存の埋め込みビルダー。ネイティブの footer はオブジェクトを取ります。",
          "기존 Embed 빌더. 네이티브 footer는 객체를 받습니다.",
          "Старый embed-билдер; нативный footer принимает объект.",
          "Constructor embed anterior; el footer nativo recibe un objeto.",
        ],
      },
      {
        signature:
          "new ButtonBuilder(id: string, label: string)\nsetStyle(style: 1 | 2 | 3 | 4): this\nsetDisabled(disabled = true): this\ntoJSON(): ButtonPayload",
        description: [
          "Non-link button with registered custom ID.",
          "登録済みカスタムIDのリンクなしボタン。",
          "등록된 custom ID를 사용하는 링크 없는 버튼.",
          "Кнопка без ссылки с зарегистрированным ID.",
          "Botón sin enlace con ID registrado.",
        ],
      },
      {
        signature:
          "new StringSelectMenuBuilder(id: string)\naddOption(label: string, value: string, description?: string): this\nsetRange(min: number, max: number): this\nsetPlaceholder(placeholder: string): this\ntoJSON(): SelectPayload",
        description: [
          "String select with unique values, up to 25 options.",
          "値が一意の文字列選択。最大25項目。",
          "고유값을 갖는 문자열 선택 메뉴. 최대 25개 옵션.",
          "Строковый список с уникальными значениями, до 25 вариантов.",
          "Selector de cadenas con valores únicos, hasta 25 opciones.",
        ],
      },
      {
        signature:
          "ActionRowBuilder.add(...components: (ButtonBuilder | StringSelectMenuBuilder)[]): this\ntoJSON(): ActionRowPayload",
        description: [
          "One select or up to five buttons per row.",
          "1行に選択メニュー1件、またはボタン最大5件。",
          "한 행에 선택 메뉴 1개 또는 버튼 최대 5개.",
          "Один список или до пяти кнопок в ряду.",
          "Un selector o hasta cinco botones por fila.",
        ],
      },
      {
        signature:
          "new TextInputBuilder(id: string, label: string)\nsetStyle(style: 1 | 2): this\nsetRequired(required: boolean): this\nsetRange(min: number, max: number): this\ntoJSON(): TextInputPayload",
        description: [
          "Text field for a modal, up to 4000 characters.",
          "モーダル用テキスト入力。最大4000文字。",
          "모달 텍스트 입력. 최대 4000자.",
          "Текстовое поле модального окна, до 4000 символов.",
          "Campo de texto modal, hasta 4000 caracteres.",
        ],
      },
      {
        signature:
          "new ModalBuilder(id: string, title: string)\naddInput(input: TextInputBuilder): this\ntoJSON(): ModalPayload",
        description: [
          "One to five text inputs with unique IDs.",
          "一意のIDを持つ1〜5件の入力。",
          "고유 ID의 텍스트 입력 1~5개.",
          "От одного до пяти полей с уникальными ID.",
          "De uno a cinco campos con IDs únicos.",
        ],
      },
    ],
    example:
      'import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";\nconst row = new ActionRowBuilder<ButtonBuilder>().addComponents(\n  new ButtonBuilder().setCustomId("panel:edit").setLabel("Edit").setStyle(ButtonStyle.Primary),\n);\nawait context.reply({ content: "Choose", components: [row] });',
    requirements: [
      "Use registered IDs owned by the same plugin. Native discord.js 14.19.3 is provided by Core. Attachments, link buttons and Components V2 are not supported by this adapter.",
      "同じプラグインの登録IDのみ。Core は discord.js 14.19.3 を提供。添付、リンクボタン、Components V2 は非対応。",
      "같은 플러그인 등록 ID만 사용. Core에서 discord.js 14.19.3 제공. 첨부, 링크 버튼, Components V2 미지원.",
      "Только ID своего плагина. Core предоставляет discord.js 14.19.3. Вложения, кнопки-ссылки и Components V2 не поддерживаются.",
      "IDs del mismo plugin. Core proporciona discord.js 14.19.3. No admite adjuntos, botones de enlace ni Components V2.",
    ],
  },
  {
    id: "scheduler",
    group: "Utilities",
    title: "Task / TaskScheduler / TaskHandler",
    file: "scheduler/TaskScheduler.ts",
    description: [
      "Generation-owned fixed-delay task scheduling.",
      "ワーカー世代に属する固定遅延タスクのスケジュール。",
      "Worker 세대별 고정 지연 작업 스케줄링.",
      "Планирование задач поколения с фиксированной задержкой.",
      "Planificación de tareas de la generación con retardo fijo.",
    ],
    methods: [
      {
        signature: "Task.run(): void | Promise<void>",
        description: [
          "Implement the abstract task body.",
          "抽象タスクの処理を実装します。",
          "추상 작업 본문을 구현합니다.",
          "Реализуйте тело абстрактной задачи.",
          "Implementa el cuerpo de la tarea abstracta.",
        ],
      },
      {
        signature:
          "TaskScheduler.schedule(task: Task, delayMs: number, repeatMs?: number): TaskHandler",
        description: [
          "Schedule once or repeat after completion. delayMs ≥ 1, repeatMs ≥ 10; integers in milliseconds.",
          "単発または処理終了後に反復。delayMs は1以上、repeatMs は10以上のミリ秒整数。",
          "한 번 실행 또는 완료 후 반복. delayMs 1 이상, repeatMs 10 이상의 밀리초 정수.",
          "Однократно или повтор после завершения. Целые миллисекунды: delayMs от 1, repeatMs от 10.",
          "Una vez o repetir al finalizar. Enteros en milisegundos: delayMs desde 1 y repeatMs desde 10.",
        ],
      },
      {
        signature: "TaskHandler.cancel(): void\nisActive(): boolean",
        description: [
          "Cancel pending repetition; running work is not forcibly interrupted.",
          "反復をキャンセル。実行中の処理は強制中断しません。",
          "예약 반복 취소. 실행 중 작업은 강제 중단하지 않습니다.",
          "Отмена повторов; выполняемая задача не прерывается принудительно.",
          "Cancela repeticiones; no interrumpe forzosamente una tarea en curso.",
        ],
      },
    ],
    example:
      'class Tick extends Task {\n  run() { console.log("tick"); }\n}\n// Inside onEnable:\n// this.getScheduler().schedule(new Tick(), 1000, 5000);',
    requirements: [
      "Maximum 64 tasks, no overlap per task. Rejected tasks are canceled; disable drains tasks. No Discord event scope in scheduled tasks.",
      "最大64タスク。各タスクは重複実行せず、失敗時に停止。無効化前に終了を待ちます。Discord イベントスコープなし。",
      "최대 64개 작업, 동일 작업 중첩 없음. 실패 시 취소되고 비활성화 전 종료 대기. Discord 이벤트 범위 없음.",
      "До 64 задач, без перекрытия одной задачи. Ошибка отменяет задачу; отключение ждёт завершения. Нет области события Discord.",
      "Hasta 64 tareas, sin solapamiento por tarea. Un fallo cancela la tarea; se espera al desactivar. Sin ámbito de evento Discord.",
    ],
  },
  {
    id: "storage",
    group: "Utilities",
    title: "Config / PluginData",
    file: "storage/PluginData.ts",
    description: [
      "Asynchronous plugin-local JSON configuration and persistent data.",
      "非同期のプラグイン固有 JSON 設定・永続データ。",
      "비동기 플러그인별 JSON 설정 및 영구 데이터.",
      "Асинхронные JSON-настройки и постоянные данные плагина.",
      "Configuración JSON asíncrona y datos persistentes del plugin.",
    ],
    methods: [
      {
        signature: "get(key: string): Promise<Json>",
        description: [
          "Read a value; absent keys return null.",
          "値を取得。未設定キーは null。",
          "값을 조회하며 없는 키는 null.",
          "Читает значение; отсутствующий ключ — null.",
          "Lee un valor; las claves ausentes devuelven null.",
        ],
      },
      {
        signature:
          "set(key: string, value: Json): Promise<void>\ndelete(key: string): Promise<void>",
        description: [
          "Persist or remove one key.",
          "キーを保存または削除。",
          "한 키를 저장 또는 삭제합니다.",
          "Сохраняет или удаляет ключ.",
          "Persiste o elimina una clave.",
        ],
      },
      {
        signature: "setDefault(key: string, value: Json): Promise<Json>",
        description: [
          "Set only if absent, returning the existing or newly stored value.",
          "未設定時のみ保存し、既存または新しい値を返します。",
          "값이 없을 때만 설정하고 기존 또는 새 값을 반환합니다.",
          "Устанавливает только при отсутствии; возвращает сохранённое значение.",
          "Establece solo si falta y devuelve el valor existente o nuevo.",
        ],
      },
    ],
    example:
      'await this.getConfig().setDefault("language", "en");\nconst starts = await this.getData().get("starts");\nawait this.getData().set("starts", typeof starts === "number" ? starts + 1 : 1);',
    requirements: [
      "Separate files plugin-data/<name>/config.json and data.json; 256 KiB each, keys 1–128 ASCII letters/digits/._-. Writes serialize and survive reload.",
      "plugin-data/<name>/config.json と data.json に分離。各256 KiB。キーは1〜128文字のASCII英数字・._-。書き込みは直列化され、再ロード後も保持。",
      "plugin-data/<name>/config.json과 data.json 분리. 각각 256 KiB, 키는 ASCII 영숫자·._- 1~128자. 쓰기는 직렬화되며 Reload 후 유지됩니다.",
      "Отдельные config.json и data.json в plugin-data/<name>/, по 256 КиБ. Ключи 1–128 ASCII букв/цифр/._-. Записи последовательны и переживают перезагрузку.",
      "Archivos config.json y data.json separados en plugin-data/<name>/, 256 KiB cada uno. Claves ASCII de 1–128 letras/dígitos/._-. Escrituras serializadas y persistentes tras recarga.",
    ],
  },
  {
    id: "services",
    group: "Utilities",
    title: "ServiceManager",
    file: "service/ServiceManager.ts",
    description: [
      "Local objects and dependency-scoped cross-worker JSON services.",
      "ローカルオブジェクトと依存関係に限定したワーカー間 JSON サービス。",
      "로컬 객체 및 의존성 범위의 Worker 간 JSON 서비스.",
      "Локальные объекты и JSON-сервисы между воркерами по зависимостям.",
      "Objetos locales y servicios JSON entre workers limitados por dependencias.",
    ],
    methods: [
      {
        signature:
          "register<T extends object>(name: string, provider: T): void\nget<T extends object>(name: string): T | null\nunregister(name: string): boolean",
        description: [
          "Worker-local objects; no network or IPC.",
          "ワーカー内オブジェクト。通信・IPC は行いません。",
          "Worker 내부 객체. 네트워크 또는 IPC 없음.",
          "Объекты внутри воркера, без сети и IPC.",
          "Objetos locales del worker, sin red ni IPC.",
        ],
      },
      {
        signature: "provide(name: string, handler: ServiceHandler): void",
        description: [
          "Register a JSON handler during onEnable. Handler receives method and input and returns Json or Promise<Json>.",
          "onEnable 中に JSON ハンドラーを登録。method と input を受け取り Json または Promise<Json> を返す。",
          "onEnable에서 JSON 핸들러 등록. method·input을 받아 Json 또는 Promise<Json> 반환.",
          "Регистрация JSON-обработчика в onEnable. Получает method и input, возвращает Json или Promise<Json>.",
          "Registra un handler JSON en onEnable. Recibe method e input y devuelve Json o Promise<Json>.",
        ],
      },
      {
        signature:
          "call(plugin: string, name: string, method: string, input?: Json): Promise<Json>",
        description: [
          "Invoke a declared dependency's service from an active invocation.",
          "有効な呼び出し中に宣言済み依存プラグインのサービスを実行。",
          "활성 호출에서 선언된 의존 플러그인의 서비스를 실행합니다.",
          "Вызов сервиса объявленной зависимости в активном вызове.",
          "Invoca el servicio de una dependencia declarada desde una invocación activa.",
        ],
      },
    ],
    example:
      '// Provider: onEnable\nthis.getServiceManager().provide("counter", (method, input) => {\n  if (method === "double" && typeof input === "number") return input * 2;\n  throw new Error("Invalid request");\n});\n// Consumer in an event/command, with depend: [Provider]\n// await this.getServiceManager().call("Provider", "counter", "double", 6);',
    requirements: [
      "64 local objects, 32 remote services per worker. Target must be in depend or softdepend. Busy providers reject calls; nested remote calls and inherited Discord scopes are unavailable.",
      "ローカル64件、リモート32件。depend または softdepend が必要。処理中のサービスは拒否し、ネスト呼び出し・Discord スコープ継承なし。",
      "Worker당 로컬 64개·원격 32개. depend 또는 softdepend 필요. 사용 중 Provider는 거부하며 중첩 원격 호출 및 Discord 범위 상속 없음.",
      "64 локальных и 32 удалённых сервиса. Цель в depend или softdepend. Занятый провайдер отклоняет вызов; вложенные вызовы и наследование Discord-области недоступны.",
      "64 objetos locales y 32 servicios remotos. El destino debe estar en depend o softdepend. Proveedores ocupados rechazan llamadas; sin llamadas remotas anidadas ni ámbito Discord heredado.",
    ],
  },
  {
    id: "logger",
    group: "Utilities",
    title: "PluginLogger / RpcError",
    file: "logger/PluginLogger.ts",
    description: [
      "Core-managed logging and typed IPC failures.",
      "Core 管理のログと型付き IPC エラー。",
      "Core 관리 로그 및 타입 IPC 오류.",
      "Логирование Core и типизированные ошибки IPC.",
      "Registro gestionado por Core y errores IPC tipados.",
    ],
    methods: [
      {
        signature:
          "PluginLogger.info(message: string): Promise<void>\nwarn(message: string): Promise<void>\nerror(message: string): Promise<void>",
        description: [
          "Write a plugin-prefixed log at the specified level.",
          "指定レベルでプラグイン名付きログを記録。",
          "지정 레벨에 플러그인 이름이 붙은 로그를 기록합니다.",
          "Запись с префиксом имени плагина на указанном уровне.",
          "Escribe un registro con prefijo del plugin y nivel indicado.",
        ],
      },
      {
        signature: "RpcError / ErrorCode",
        description: [
          "Inspect error.code for permission, validation, timeout or transport errors. Ordinary local validation may throw Error.",
          "error.code で権限・検証・タイムアウト・通信エラーを確認。ローカル検証は Error を投げる場合があります。",
          "error.code로 권한, 검증, 시간 초과, 전송 오류를 구분. 로컬 검증은 Error를 던질 수 있습니다.",
          "error.code различает ошибки разрешений, проверки, тайм-аута и транспорта. Локальная проверка может бросать Error.",
          "error.code distingue permisos, validación, timeout y transporte. La validación local puede lanzar Error.",
        ],
      },
    ],
    example:
      'await this.getLogger().info("Enabled");\ntry {\n  await context.reply("OK");\n} catch (error) {\n  await this.getLogger().warn("Reply failed");\n}',
    requirements: [
      "Log messages are bounded to 2000 characters; Core applies existing redaction. Do not log credentials or interaction tokens.",
      "ログは2000文字まで。Core の既存マスキングを適用。認証情報やトークンを記録しないでください。",
      "로그는 2000자 제한, Core 기존 마스킹 적용. 인증정보·Interaction 토큰은 기록하지 마세요.",
      "До 2000 символов на запись, Core применяет маскирование. Не журналируйте токены и учётные данные.",
      "Hasta 2000 caracteres por registro; Core aplica redacción. No registres credenciales ni tokens de interacción.",
    ],
  },
];
