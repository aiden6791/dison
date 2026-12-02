import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

export const languages = ["en", "ja", "ko", "ru", "es"] as const;
export type Locale = (typeof languages)[number];
export type Localized = readonly [string, string, string, string, string];

const translations: Record<string, readonly string[]> = {
  "Skip to content": [
    "本文へ移動",
    "본문으로 이동",
    "Перейти к содержанию",
    "Ir al contenido"
  ],
  "Install": [
    "インストール",
    "설치",
    "Установка",
    "Instalar"
  ],
  "SDK": [
    "SDK",
    "SDK",
    "SDK",
    "SDK"
  ],
  "Docs": [
    "ドキュメント",
    "문서",
    "Документация",
    "Documentación"
  ],
  "API reference": [
    "API リファレンス",
    "API 레퍼런스",
    "Справочник API",
    "Referencia API"
  ],
  "Menu": [
    "メニュー",
    "메뉴",
    "Меню",
    "Menú"
  ],
  "Close": [
    "閉じる",
    "닫기",
    "Закрыть",
    "Cerrar"
  ],
  "Language": [
    "言語",
    "언어",
    "Язык",
    "Idioma"
  ],
  "One bot. Independent plugins.": [
    "1つのボット。独立したプラグイン。",
    "하나의 봇. 독립적인 플러그인.",
    "Один бот. Независимые плагины.",
    "Un bot. Plugins independientes."
  ],
  "An object-oriented Discord plugin framework built on discord.js. Write TypeScript or JavaScript plugins without managing another bot connection.": [
    "discord.js を基盤とするオブジェクト指向の Discord プラグインフレームワーク。別のボット接続を管理せずに TypeScript や JavaScript で開発できます。",
    "discord.js 기반 객체지향 Discord 플러그인 프레임워크. 별도의 봇 연결 없이 TypeScript 또는 JavaScript로 개발하세요.",
    "Объектно-ориентированный фреймворк плагинов Discord на базе discord.js. Разрабатывайте на TypeScript или JavaScript без отдельного подключения бота.",
    "Framework de plugins de Discord orientado a objetos, basado en discord.js. Desarrolla en TypeScript o JavaScript sin gestionar otra conexión del bot."
  ],
  "Get started": [
    "はじめる",
    "시작하기",
    "Начать",
    "Empezar"
  ],
  "Documentation": [
    "ドキュメント",
    "문서",
    "Документация",
    "Documentación"
  ],
  "The plugin SDK": [
    "プラグイン SDK",
    "플러그인 SDK",
    "SDK плагинов",
    "SDK de plugins"
  ],
  "Focus on plugin logic. DISON manages the runtime.": [
    "プラグインのロジックに集中。ランタイムは DISON が管理します。",
    "플러그인 로직에 집중하세요. 런타임은 DISON이 관리합니다.",
    "Сосредоточьтесь на логике плагина. DISON управляет средой выполнения.",
    "Céntrate en la lógica del plugin. DISON gestiona el entorno de ejecución."
  ],
  "SDK reference": [
    "SDK リファレンス",
    "SDK 레퍼런스",
    "Справочник SDK",
    "Referencia SDK"
  ],
  "Plugin lifecycle": [
    "プラグインライフサイクル",
    "플러그인 생명주기",
    "Жизненный цикл плагина",
    "Ciclo de vida del plugin"
  ],
  "Load, enable and disable independent plugins with dependency ordering.": [
    "依存関係の順序に従って独立したプラグインをロード、有効化、無効化します。",
    "의존성 순서에 따라 독립 플러그인을 로드하고 활성화·비활성화합니다.",
    "Загрузка, включение и отключение независимых плагинов с учётом зависимостей.",
    "Carga, activa y desactiva plugins independientes según sus dependencias."
  ],
  "Discord integration": [
    "Discord 連携",
    "Discord 연동",
    "Интеграция Discord",
    "Integración con Discord"
  ],
  "Use native discord.js builders and scoped remote operations.": [
    "discord.js のネイティブビルダーとスコープ付きリモート操作を使用します。",
    "discord.js 네이티브 빌더와 범위가 제한된 원격 작업을 사용합니다.",
    "Нативные построители discord.js и удалённые операции с ограниченной областью.",
    "Usa constructores nativos de discord.js y operaciones remotas de ámbito limitado."
  ],
  "Commands and events": [
    "コマンドとイベント",
    "명령어 및 이벤트",
    "Команды и события",
    "Comandos y eventos"
  ],
  "Typed listeners, prefix and slash commands, buttons, selects and modals.": [
    "型付きリスナー、プレフィックス・スラッシュコマンド、ボタン、選択メニュー、モーダル。",
    "타입 기반 리스너, 접두사·슬래시 명령어, 버튼, 선택 메뉴, 모달.",
    "Типизированные слушатели, префиксные и слеш-команды, кнопки, списки и модальные окна.",
    "Listeners tipados, comandos de prefijo y barra, botones, selectores y modales."
  ],
  "Plugin utilities": [
    "プラグインユーティリティ",
    "플러그인 유틸리티",
    "Утилиты плагина",
    "Utilidades del plugin"
  ],
  "Persistent configuration and data, scheduled tasks, services and logging.": [
    "永続的な設定とデータ、タスク、サービス、ログ。",
    "영구 설정 및 데이터, 예약 작업, 서비스, 로그.",
    "Постоянное хранение настроек и данных, задачи, сервисы и журналирование.",
    "Configuración y datos persistentes, tareas programadas, servicios y registros."
  ],
  "Plugin formats": [
    "プラグイン形式",
    "플러그인 형식",
    "Форматы плагинов",
    "Formatos de plugins"
  ],
  "Develop with single files or directories, then distribute .dison archives.": [
    "単一ファイルまたはディレクトリで開発し、.dison アーカイブで配布します。",
    "단일 파일 또는 디렉터리로 개발하고 .dison 아카이브로 배포합니다.",
    "Разработка в отдельных файлах или каталогах и распространение архивов .dison.",
    "Desarrolla con archivos individuales o directorios y distribuye archivos .dison."
  ],
  "Runtime management": [
    "ランタイム管理",
    "런타임 관리",
    "Управление средой выполнения",
    "Gestión del entorno de ejecución"
  ],
  "Revalidate and reload workers, recover from crashes and inspect runtime state.": [
    "ワーカーの再検証・再ロード、障害復旧、実行状態の確認。",
    "Worker 재검증·재로드, 장애 복구 및 실행 상태 조회.",
    "Повторная проверка и перезагрузка воркеров, восстановление после сбоев и просмотр состояния.",
    "Revalida y recarga workers, recupera fallos y consulta el estado."
  ],
  "Build, run and distribute your plugins.": [
    "プラグインのビルド、実行、配布。",
    "플러그인 빌드, 실행 및 배포.",
    "Сборка, запуск и распространение плагинов.",
    "Compila, ejecuta y distribuye plugins."
  ],
  "Read README": [
    "README を読む",
    "README 읽기",
    "Читать README",
    "Leer README"
  ],
  "Releases": [
    "リリース",
    "릴리스",
    "Релизы",
    "Versiones"
  ],
  "Source builds are available. Public npm packages and a stable release have not been published. Live Discord QA remains pending.": [
    "ソースからビルドできます。公開 npm パッケージと安定版は未公開です。実際の Discord 環境での検証は未完了です。",
    "소스 빌드를 사용할 수 있습니다. 공개 npm 패키지와 안정 버전은 미출시이며 실제 Discord 검증은 남아 있습니다.",
    "Доступна сборка из исходников. Публичные npm-пакеты и стабильный релиз ещё не опубликованы. Проверка в реальном Discord не завершена.",
    "Disponible la compilación desde el código fuente. Los paquetes npm públicos y la versión estable aún no se han publicado. Falta la validación en Discord real."
  ],
  "GitHub releases": [
    "GitHub リリース",
    "GitHub 릴리스",
    "Релизы GitHub",
    "Versiones de GitHub"
  ],
  "Roadmap": [
    "ロードマップ",
    "로드맵",
    "Дорожная карта",
    "Hoja de ruta"
  ],
  "Installation": [
    "インストール",
    "설치",
    "Установка",
    "Instalación"
  ],
  "Build from source using the included installer. Requires Node.js 22.12+ within Node 22, npm and Git.": [
    "付属のインストーラーでソースからビルドします。Node.js 22.12 以上の 22 系、npm、Git が必要です。",
    "제공된 설치기로 소스에서 빌드합니다. Node.js 22.12 이상(22 계열), npm, Git이 필요합니다.",
    "Сборка из исходников с помощью установщика. Требуются Node.js 22.12+ серии 22, npm и Git.",
    "Compila desde el código fuente con el instalador incluido. Requiere Node.js 22.12+ de la serie 22, npm y Git."
  ],
  "Download source": [
    "ソースをダウンロード",
    "소스 다운로드",
    "Скачать исходники",
    "Descargar código fuente"
  ],
  "Installation guide": [
    "インストールガイド",
    "설치 가이드",
    "Руководство по установке",
    "Guía de instalación"
  ],
  "No global pnpm installation required. npm packages are not published yet.": [
    "pnpm のグローバルインストールは不要です。npm パッケージは未公開です。",
    "pnpm 전역 설치는 필요하지 않습니다. npm 패키지는 아직 공개되지 않았습니다.",
    "Глобальная установка pnpm не нужна. npm-пакеты пока не опубликованы.",
    "No hace falta instalar pnpm globalmente. Los paquetes npm aún no están publicados."
  ],
  "Operating system": [
    "OS",
    "운영체제",
    "Операционная система",
    "Sistema operativo"
  ],
  "Terminal": [
    "ターミナル",
    "터미널",
    "Терминал",
    "Terminal"
  ],
  "Command Prompt": [
    "コマンドプロンプト",
    "명령 프롬프트",
    "Командная строка",
    "Símbolo del sistema"
  ],
  "Copy installation commands": [
    "インストールコマンドをコピー",
    "설치 명령어 복사",
    "Копировать команды установки",
    "Copiar comandos de instalación"
  ],
  "In another terminal": [
    "別のターミナルで",
    "다른 터미널에서",
    "В другом терминале",
    "En otra terminal"
  ],
  "Mock mode needs no Discord token. For live mode, configure .runtime/.env and dison.yml.": [
    "モックモードに Discord トークンは不要です。実接続には .runtime/.env と dison.yml を設定してください。",
    "Mock 모드에는 Discord 토큰이 필요 없습니다. 실제 연결은 .runtime/.env와 dison.yml을 설정하세요.",
    "Для mock-режима токен Discord не нужен. Для реального подключения настройте .runtime/.env и dison.yml.",
    "El modo mock no necesita token de Discord. Para la conexión real, configura .runtime/.env y dison.yml."
  ],
  "Live setup": [
    "実環境の設定",
    "실제 연결 설정",
    "Настройка подключения",
    "Configuración real"
  ],
  "Plugin example": [
    "プラグイン例",
    "플러그인 예제",
    "Пример плагина",
    "Ejemplo de plugin"
  ],
  "Copy plugin example": [
    "プラグイン例をコピー",
    "플러그인 예제 복사",
    "Копировать пример плагина",
    "Copiar ejemplo de plugin"
  ],
  "Native discord.js builders, with DISON handling the plugin lifecycle.": [
    "discord.js のネイティブビルダーを利用し、ライフサイクルは DISON が管理します。",
    "discord.js 네이티브 빌더를 사용하고 생명주기는 DISON이 관리합니다.",
    "Нативные построители discord.js; жизненным циклом управляет DISON.",
    "Constructores nativos de discord.js; DISON gestiona el ciclo de vida."
  ],
  "View example": [
    "例を見る",
    "예제 보기",
    "Открыть пример",
    "Ver ejemplo"
  ],
  "Copy": [
    "コピー",
    "복사",
    "Копировать",
    "Copiar"
  ],
  "Copied": [
    "コピーしました",
    "복사됨",
    "Скопировано",
    "Copiado"
  ],
  "Copy failed": [
    "コピーできませんでした",
    "복사 실패",
    "Ошибка копирования",
    "Error al copiar"
  ],
  "Copy code": [
    "コードをコピー",
    "코드 복사",
    "Копировать код",
    "Copiar código"
  ],
  "Architecture": [
    "アーキテクチャ",
    "아키텍처",
    "Архитектура",
    "Arquitectura"
  ],
  "One Core owns the discord.js client and token. Plugin workers use the SDK and scoped IPC. Process isolation is not a security sandbox.": [
    "1つの Core が discord.js クライアントとトークンを管理します。ワーカーは SDK とスコープ付き IPC を利用します。プロセス分離はセキュリティサンドボックスではありません。",
    "하나의 Core가 discord.js 클라이언트와 토큰을 관리합니다. Worker는 SDK와 범위 제한 IPC를 사용합니다. 프로세스 분리는 보안 샌드박스가 아닙니다.",
    "Один Core владеет клиентом и токеном discord.js. Воркеры используют SDK и ограниченный IPC. Разделение процессов не является песочницей безопасности.",
    "Un Core posee el cliente y el token de discord.js. Los workers usan el SDK e IPC con ámbito limitado. El aislamiento de procesos no es un sandbox de seguridad."
  ],
  "Read the architecture": [
    "設計を読む",
    "아키텍처 읽기",
    "Читать об архитектуре",
    "Leer la arquitectura"
  ],
  "Architecture diagram": [
    "構成図",
    "구성도",
    "Схема архитектуры",
    "Diagrama de arquitectura"
  ],
  "Validated JSON-RPC / IPC": [
    "検証済み JSON-RPC / IPC",
    "검증된 JSON-RPC / IPC",
    "Проверяемый JSON-RPC / IPC",
    "JSON-RPC / IPC validado"
  ],
  "Setup, prerequisites and troubleshooting": [
    "セットアップ、前提条件、トラブルシューティング",
    "설치, 요구사항 및 문제 해결",
    "Установка, требования и устранение неполадок",
    "Instalación, requisitos y solución de problemas"
  ],
  "Events, commands and plugin utilities": [
    "イベント、コマンド、ユーティリティ",
    "이벤트, 명령어 및 유틸리티",
    "События, команды и утилиты",
    "Eventos, comandos y utilidades"
  ],
  "Scripts, directories and archives": [
    "スクリプト、ディレクトリ、アーカイブ",
    "스크립트, 디렉터리, 아카이브",
    "Скрипты, каталоги и архивы",
    "Scripts, directorios y archivos"
  ],
  "CLI reference": [
    "CLI リファレンス",
    "CLI 레퍼런스",
    "Справочник CLI",
    "Referencia CLI"
  ],
  "Build, pack, run and reload": [
    "ビルド、パック、実行、再ロード",
    "빌드, 패키징, 실행, 재로드",
    "Сборка, упаковка, запуск и перезагрузка",
    "Compilar, empaquetar, ejecutar y recargar"
  ],
  "Runtime, IPC and worker lifecycle": [
    "ランタイム、IPC、ワーカーのライフサイクル",
    "런타임, IPC 및 Worker 생명주기",
    "Среда выполнения, IPC и жизненный цикл воркеров",
    "Entorno de ejecución, IPC y ciclo de vida de workers"
  ],
  "Security": [
    "セキュリティ",
    "보안",
    "Безопасность",
    "Seguridad"
  ],
  "Capabilities and trusted plugins": [
    "権限と信頼できるプラグイン",
    "권한 및 신뢰된 플러그인",
    "Разрешения и доверенные плагины",
    "Capacidades y plugins de confianza"
  ],
  "Open source under Apache License 2.0.": [
    "Apache License 2.0 のオープンソース。",
    "Apache License 2.0 오픈소스.",
    "Открытый код под лицензией Apache 2.0.",
    "Código abierto bajo la licencia Apache 2.0."
  ],
  "License": [
    "ライセンス",
    "라이선스",
    "Лицензия",
    "Licencia"
  ],
  "Search classes and methods": [
    "クラス・メソッドを検索",
    "클래스 및 메서드 검색",
    "Поиск классов и методов",
    "Buscar clases y métodos"
  ],
  "No matching API.": [
    "一致する API がありません。",
    "일치하는 API가 없습니다.",
    "API не найден.",
    "No hay API coincidentes."
  ],
  "API index": [
    "API 一覧",
    "API 목록",
    "Индекс API",
    "Índice de API"
  ],
  "Methods and signatures": [
    "メソッドとシグネチャ",
    "메서드 및 시그니처",
    "Методы и сигнатуры",
    "Métodos y firmas"
  ],
  "Usage": [
    "使用例",
    "사용 예제",
    "Пример использования",
    "Ejemplo de uso"
  ],
  "Source": [
    "ソース",
    "소스",
    "Исходный код",
    "Código fuente"
  ],
  "Scope and requirements": [
    "スコープと要件",
    "범위 및 요구사항",
    "Область и требования",
    "Ámbito y requisitos"
  ],
  "Public API of the current SDK. Signatures use TypeScript; identifiers and examples are shared across languages.": [
    "現行 SDK の公開 API。シグネチャは TypeScript で、識別子とコード例は全言語共通です。",
    "현재 SDK의 공개 API입니다. 시그니처는 TypeScript이며 식별자와 코드는 모든 언어에서 동일합니다.",
    "Публичный API текущего SDK. Сигнатуры на TypeScript; идентификаторы и примеры общие для всех языков.",
    "API pública del SDK actual. Firmas en TypeScript; los identificadores y ejemplos son comunes a todos los idiomas."
  ],
  "Pre-alpha API. Live Discord verification is pending. Internal worker methods are excluded.": [
    "プレアルファ API。実際の Discord での検証は未完了です。ワーカー内部用メソッドは対象外です。",
    "프리알파 API입니다. 실제 Discord 검증은 남아 있으며 Worker 내부 메서드는 제외합니다.",
    "API pre-alpha. Проверка в реальном Discord не завершена. Внутренние методы воркера исключены.",
    "API pre-alpha. Falta la validación en Discord real. Se excluyen los métodos internos del worker."
  ],
  "Lifecycle": [
    "ライフサイクル",
    "생명주기",
    "Жизненный цикл",
    "Ciclo de vida"
  ],
  "Events": [
    "イベント",
    "이벤트",
    "События",
    "Eventos"
  ],
  "Commands": [
    "コマンド",
    "명령어",
    "Команды",
    "Comandos"
  ],
  "Resources": [
    "リソース",
    "리소스",
    "Ресурсы",
    "Recursos"
  ],
  "Messages and builders": [
    "メッセージとビルダー",
    "메시지 및 빌더",
    "Сообщения и построители",
    "Mensajes y constructores"
  ],
  "Utilities": [
    "ユーティリティ",
    "유틸리티",
    "Утилиты",
    "Utilidades"
  ],
  "Permissions": [
    "権限",
    "권한",
    "Разрешения",
    "Permisos"
  ],
  "External guides are currently in English.": [
    "外部ガイドは現在英語です。",
    "외부 가이드는 현재 영어로 제공됩니다.",
    "Внешние руководства пока на английском.",
    "Las guías externas están actualmente en inglés."
  ]
};

export function localize(value: Localized, locale: Locale): string {
  return value[languages.indexOf(locale)] ?? value[0];
}

function initialLocale(): Locale {
  const value = new URL(window.location.href).searchParams.get("lang");
  return languages.find((language) => language === value) ?? "en";
}

const Context = createContext<{ locale: Locale; setLocale: (locale: Locale) => void; t: (key: string) => string }>({
  locale: "en",
  setLocale: (): void => { throw new Error("Missing locale provider"); },
  t: (key: string): string => key,
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale);
  useEffect(() => {
    document.documentElement.lang = locale;
    const url = new URL(window.location.href);
    if (locale === "en") {
      url.searchParams.delete("lang");
    } else {
      url.searchParams.set("lang", locale);
    }
    window.history.replaceState(window.history.state, "", url);
  }, [locale]);

  function t(key: string): string {
    return locale === "en" ? key : translations[key]?.[languages.indexOf(locale) - 1] ?? key;
  }

  return <Context.Provider value={{ locale, setLocale, t }}>{children}</Context.Provider>;
}

export function useLocale() {
  return useContext(Context);
}
