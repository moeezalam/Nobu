# Nobu Phase 1 — Shell, Chat, Models Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A runnable Electron app named Nobu with the original app's window shell, sidebar, chat view, composer, model picker, multi-provider streaming chat, persistence, themes, fonts, and the General / Appearance / Models settings pages.

**Architecture:** Electron main process owns storage, secrets and all model calls (Vercel AI SDK v7); a sandboxed React renderer talks to it only through a typed `window.nobu` API exposed by the preload script. Chats are JSON files in the data folder; settings in `settings.json`; API keys encrypted with Electron `safeStorage`.

**Tech Stack:** Electron 45.8, electron-vite 6.0, Vite 8.4, React 19.3, TypeScript 7.0, Tailwind CSS 4.3 (`@tailwindcss/vite`), Zustand 5.1, React Router 8.5, AI SDK `ai` 7.1 + `@ai-sdk/anthropic` 4.0 / `@ai-sdk/openai` 4.0 / `@ai-sdk/google` 4.0 / `@ai-sdk/openai-compatible` 3.0, zod 4.6, react-markdown 10 + remark-gfm 4 + remark-math 6 + rehype-katex 7, Shiki 4.6, lucide-react, Radix UI (`radix-ui` 1.9), nanoid 6, Vitest 5.1 + jsdom 31 + Testing Library 16, Playwright 1.66 (`_electron`). Package manager: **npm** (pnpm 10 blocks Electron's install script by default). Versions are the npm "latest" on 2026-12-18.

**Spec:** `docs/superpowers/specs/2026-12-18-nobu-design.md` (sections 5, 7.1–7.4, 7.6 items 1–2 and 6, 7.10 rows General/Appearance/Models, 8, 9, Appendix A).

## Global Constraints

- App name "Nobu" everywhere; no Anthropic name, logo, icons, fonts or code in the repo.
- Licence MIT; every dependency MIT/Apache-2.0/BSD/ISC/OFL.
- API keys live only in the main process and `secrets.bin`; never in the renderer, `settings.json`, logs, or IPC payloads going to the renderer.
- No telemetry, no network calls except to providers the user configured.
- Renderer: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; strict CSP in `index.html`.
- Colour and size tokens: exact values from spec Appendix A, exposed as `--nobu-*` CSS variables, light/dark switched by `data-mode` on `<html>`.
- Fonts (builder's call within the approved "lookalike" decision): UI sans **Inter Variable**, voice serif **Source Serif 4 Variable** (assistant replies + greeting), mono **JetBrains Mono Variable**, plus **Atkinson Hyperlegible Next** and **OpenDyslexic**; all via `@fontsource*` packages bundled offline.
- Data folder: `app.getPath('userData')` unless env `NOBU_DATA_DIR` is set (tests).
- Mock provider (`kind: 'mock'`) exists only when env `NOBU_MOCK_PROVIDER=1`.
- Windows 11 first; no code path may assume Windows only (use `path`, `process.platform` checks).
- Deferred to Phase 2 (spec 7.4 "PDFs as text"): PDF attachments. Phase 1 accepts images and text files only.
- Only `src/main/index.ts`, `src/main/ipc.ts` and files named `*-electron.ts` may import `electron`; every other `src/main` module stays importable under Vitest in plain Node.

## Review Focus

1. Provider fails mid-stream (bad key, model removed, network drop) → assistant message keeps partial text, shows the error and a Retry button; chat file stays valid. *Test in Task 5.*
2. App quits or crashes while a reply streams → on restart the message shows as stopped with its partial text, never a broken chat file. *Tests in Tasks 2 and 5.*
3. Ollama / LM Studio not running or returning zero models → Models page says it can't reach the server at the configured URL; model picker shows an empty state linking to Settings → Models. *Tests in Tasks 4 and 11.*
4. Model output with raw HTML or `javascript:` links → HTML is shown as text, only `http(s):`/`mailto:` links are clickable and open in the system browser. *Test in Task 9.*
5. Oversized attachment (text file > 512 KB, image > 10 MB) or image sent to a non-vision model → clear inline error / note, nothing silently dropped. *Tests in Tasks 5 and 10.*

---

## File Structure

```
nobu/
  package.json  electron.vite.config.ts  tsconfig.json  tsconfig.node.json
  tsconfig.web.json  vitest.config.ts  playwright.config.ts
  LICENSE  README.md  .gitignore
  src/shared/types.ts         domain types (Chat, Message, Part, Settings, ProviderConfig…)
  src/shared/api.ts           NobuApi interface + IPC channel names
  src/shared/tree.ts          message-tree helpers (active path, siblings)
  src/main/index.ts           app lifecycle, window, wiring
  src/main/paths.ts           data folder layout
  src/main/store/json-file.ts atomic JSON read/write
  src/main/store/chat-store.ts
  src/main/store/settings-store.ts
  src/main/secrets.ts
  src/main/providers/catalog.ts     capability catalog
  src/main/providers/defaults.ts    seeded provider configs
  src/main/providers/registry.ts    build LanguageModel, list/test models
  src/main/providers/reasoning.ts   per-provider "extended thinking" options
  src/main/providers/mock.ts        mock model (env-gated)
  src/main/chat/prompt.ts           instructions assembly
  src/main/chat/to-model-messages.ts
  src/main/chat/engine.ts           streaming, stop, regenerate, titles
  src/main/attachments.ts           copy/validate attachment files
  src/main/ipc.ts                   ipcMain handlers
  src/preload/index.ts              contextBridge → window.nobu
  src/renderer/index.html
  src/renderer/src/main.tsx  App.tsx  routes.tsx
  src/renderer/src/styles/tokens.css  fonts.css  app.css
  src/renderer/src/lib/theme.ts  api.ts
  src/renderer/src/state/chats.ts  settings.ts  stream.ts
  src/renderer/src/components/  TitleBar Sidebar ChatRow ChatView MessageList
      MessageItem Markdown CodeBlock ReasoningBlock Composer ModelPicker
      AttachmentChip EmptyState NobuMark
  src/renderer/src/settings/  SettingsLayout GeneralPage AppearancePage ModelsPage
  tests/unit/…  tests/renderer/…  tests/e2e/smoke.spec.ts
```

---

### Task 1: Project scaffold, window, repo

**Files:**
- Create: `package.json`, `electron.vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `vitest.config.ts`, `.gitignore`, `LICENSE`, `README.md`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/index.html`, `src/renderer/src/main.tsx`, `src/renderer/src/App.tsx`
- Test: `tests/unit/sanity.test.ts`

**Interfaces:**
- Produces: npm scripts `dev` (electron-vite dev), `build` (electron-vite build), `start` (electron-vite preview), `test` (vitest run), `typecheck` (`tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tsconfig.web.json`), `e2e` (`npm run build && playwright test`). Build output `out/main/index.js`, `out/preload/index.js`, `out/renderer/index.html`.

- [ ] **Step 1:** `git init` in `nobu/`; `.gitignore` = `node_modules/ out/ dist/ test-results/ playwright-report/ *.log`. Commit the existing `docs/` (spec + this plan) first: `git add docs && git commit -m "docs: add Nobu design spec and phase 1 plan"`.
- [ ] **Step 2:** `npm init -y`, set `"name": "nobu"`, `"main": "./out/main/index.js"`, `"type": "module"`, `"license": "MIT"`. Install exact versions from the Tech Stack line (runtime deps vs devDeps as usual; `electron`, `electron-vite`, `vite`, `typescript`, `vitest`, `@playwright/test`, `jsdom`, `@testing-library/react`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss` are devDeps). If `tsc` from TypeScript 7.0 fails to run on this machine, pin `typescript@5.9` instead and note it in README.
- [ ] **Step 3:** `electron.vite.config.ts`: `main` and `preload` sections default; `renderer` with `react()` and `tailwindcss()` plugins, alias `@shared` → `src/shared`, `@renderer` → `src/renderer/src`. Same `@shared` alias for main/preload.
- [ ] **Step 4:** `src/main/index.ts`: single-instance lock; `BrowserWindow` 1200×800, min 760×520, `titleBarStyle: 'hidden'`, on Windows/Linux `titleBarOverlay: { color: '#00000000', symbolColor: '#0b0b0b', height: 40 }`, macOS `trafficLightPosition: { x: 14, y: 14 }`; `webPreferences: { preload, contextIsolation: true, sandbox: true, nodeIntegration: false }`; deny `window.open` and route http(s) to `shell.openExternal`; block in-app navigation away from the app URL. Verify `titleBarOverlay`/`setTitleBarOverlay` exist in `node_modules/electron/electron.d.ts` before use.
- [ ] **Step 5:** `index.html` CSP: `default-src 'self'; img-src 'self' data: blob: nobu-file:; style-src 'self' 'unsafe-inline'; font-src 'self' data: nobu-file:; script-src 'self'; connect-src 'self'` (dev mode adds the Vite websocket via electron-vite's default handling). `App.tsx` renders the text "Nobu".
- [ ] **Step 6:** `vitest.config.ts`: two projects — `unit` (`tests/unit/**`, environment `node`) and `renderer` (`tests/renderer/**`, environment `jsdom`), same aliases. `tests/unit/sanity.test.ts` asserts `1 + 1 === 2`.
- [ ] **Step 7:** Run `npm test` → 1 passed; `npm run typecheck` → exit 0; `npm run build` → exit 0 and `out/main/index.js` exists; `npm run dev` opens a window showing "Nobu" (screenshot or manual check).
- [ ] **Step 8:** `LICENSE` MIT ("Copyright (c) 2026 Nobu contributors"); README: one paragraph + `npm install`, `npm run dev`. Commit `chore: scaffold Nobu electron app`.

---

### Task 2: Domain types, message tree, chat storage

**Files:**
- Create: `src/shared/types.ts`, `src/shared/tree.ts`, `src/main/paths.ts`, `src/main/store/json-file.ts`, `src/main/store/chat-store.ts`
- Test: `tests/unit/tree.test.ts`, `tests/unit/chat-store.test.ts`

**Interfaces:**
- Produces (`src/shared/types.ts`):
  ```ts
  export type ProviderKind = 'anthropic' | 'openai' | 'google' | 'openai-compatible' | 'ollama' | 'mock'
  export interface ModelCapabilities { vision: boolean; tools: boolean; reasoning: boolean; contextWindow?: number }
  export interface ModelInfo { id: string; label: string; capabilities: ModelCapabilities; override?: Partial<ModelCapabilities> }
  export interface ProviderConfig { id: string; kind: ProviderKind; name: string; baseURL?: string; enabled: boolean; models: ModelInfo[] }
  export interface ProviderView extends ProviderConfig { hasKey: boolean; needsKey: boolean }
  export interface ModelRef { providerId: string; modelId: string }
  export type Part =
    | { type: 'text'; text: string }
    | { type: 'reasoning'; text: string }
    | { type: 'image'; mediaType: string; path: string }          // absolute path inside data folder
    | { type: 'file'; name: string; mediaType: string; text: string }
  export type MessageStatus = 'streaming' | 'done' | 'stopped' | 'error'
  export interface Message { id: string; role: 'user' | 'assistant'; parentId: string | null; parts: Part[]; createdAt: number; modelRef?: ModelRef; status?: MessageStatus; error?: string }
  export interface Chat { id: string; title: string; createdAt: number; updatedAt: number; mode: 'chat'; pinned: boolean; modelRef: ModelRef | null; instructions: string; reasoning: boolean; messages: Message[]; activeLeafId: string | null }
  export interface ChatSummary { id: string; title: string; updatedAt: number; pinned: boolean; mode: 'chat' }
  export type ThemeMode = 'light' | 'dark' | 'system'
  export type ChatFont = 'default' | 'system' | 'dyslexic' | 'atkinson'
  export type UiScale = 0.9 | 1 | 1.1 | 1.25
  export interface Settings { version: 1; profile: { fullName: string; callName: string }; personalInstructions: string; notifications: boolean; appearance: { theme: ThemeMode; chatFont: ChatFont; uiScale: UiScale; customFonts: { sans?: string; serif?: string; mono?: string } }; providers: ProviderConfig[]; defaultModel: ModelRef | null; baseSystemPrompt: string }
  export type DeepPartial<T> = { [K in keyof T]?: T[K] extends (infer U)[] ? U[] : T[K] extends object ? DeepPartial<T[K]> : T[K] }
  export type StreamEvent = { chatId: string; messageId: string } & (
    | { type: 'text-delta'; text: string } | { type: 'reasoning-delta'; text: string }
    | { type: 'done' } | { type: 'stopped' } | { type: 'error'; message: string } | { type: 'title'; title: string })
  export interface SendInput { chatId: string; parentId: string | null; parts: Part[]; modelRef: ModelRef }
  ```
- Produces (`src/shared/tree.ts`): `activePath(messages: Message[], leafId: string | null): Message[]` (root→leaf; `null` leaf → empty), `siblings(messages: Message[], id: string): Message[]` (same `parentId`, sorted by `createdAt`), `latestLeaf(messages: Message[], fromId: string): string` (follow newest child repeatedly).
- Produces (`src/main/paths.ts`, no electron import): `dataPaths(root: string): { root; settings; secrets; chatsDir; chatFile(id: string): string; attachmentsDir(chatId: string): string; fontsDir; logsDir }`. (`resolveDataRoot()` — env `NOBU_DATA_DIR` else `app.getPath('userData')` — lives in `src/main/index.ts`, Task 6.)
- Produces (`src/main/store/json-file.ts`): `readJson<T>(file: string): Promise<T | null>` (missing → `null`; unparsable → throws `CorruptFileError` with path), `writeJsonAtomic(file: string, data: unknown): Promise<void>` (write `file.tmp-<rand>` then `rename`; creates parent dirs).
- Produces (`src/main/store/chat-store.ts`): `class ChatStore { constructor(paths: ReturnType<typeof dataPaths>, log?: (msg: string) => void); list(): Promise<ChatSummary[]>; get(id: string): Promise<Chat | null>; save(chat: Chat): Promise<void>; delete(id: string): Promise<void>; search(q: string): Promise<ChatSummary[]>; recoverInterrupted(): Promise<number> }`

- [ ] **Step 1: Write failing tests**
  - `tree.test.ts`: messages u1→a1, u1→a2 (regen, newer), a2→u2. `activePath(m, 'u2')` ids = `['u1','a2','u2']`; `siblings(m,'a1')` ids = `['a1','a2']`; `latestLeaf(m,'u1')` = `'u2'`; `activePath(m, null)` = `[]`.
  - `chat-store.test.ts` (temp dir via `fs.mkdtemp`): save two chats with `updatedAt` 1 and 2 → `list()` ids `[2's id, 1's id]`, pinned flag carried; `get(unknown)` → `null`; `delete` removes file and `list()` shrinks; `search('banana')` matches a chat whose title lacks it but a text part contains "Banana" (case-insensitive); a hand-written corrupt `chats/bad.json` is skipped by `list()` and reported through `log` (assert log called with a string containing `bad.json`); after `save`, no `*.tmp-*` files remain in `chatsDir`; `recoverInterrupted()` turns every `status: 'streaming'` message into `'stopped'`, keeps its text, returns the count (Review Focus 2).
- [ ] **Step 2:** Run `npx vitest run tests/unit/tree.test.ts tests/unit/chat-store.test.ts` → FAIL (modules missing).
- [ ] **Step 3:** Implement the five files to the interfaces above. `list()` reads each file in `chatsDir`; `search` is a linear scan over title + text parts.
- [ ] **Step 4:** Re-run → PASS.
- [ ] **Step 5:** Commit `feat: chat storage and message tree`.

---

### Task 3: Settings and secrets

**Files:**
- Create: `src/main/store/settings-store.ts`, `src/main/secrets.ts`, `src/main/secrets-electron.ts`, `src/main/providers/defaults.ts`
- Test: `tests/unit/settings-store.test.ts`, `tests/unit/secrets.test.ts`

**Interfaces:**
- Consumes: `dataPaths`, `readJson`, `writeJsonAtomic`, `Settings`, `ProviderConfig`.
- Produces:
  - `defaultProviders(): ProviderConfig[]` — ids/kinds/baseURLs: `anthropic`/`anthropic`; `openai`/`openai`; `google`/`google`; `openrouter`/`openai-compatible`/`https://openrouter.ai/api/v1`; `ollama`/`ollama`/`http://localhost:11434`; `lmstudio`/`openai-compatible`/`http://localhost:1234/v1`. All `enabled: false`, `models: []`, except `ollama` and `lmstudio` `enabled: true`.
  - `defaultSettings(): Settings` — `profile` empty strings, `personalInstructions: ''`, `notifications: true`, theme `'system'`, chatFont `'default'`, `uiScale: 1`, `customFonts: {}`, `providers: defaultProviders()`, `defaultModel: null`, `baseSystemPrompt: 'You are Nobu, a helpful assistant. Answer clearly and accurately. Use Markdown for formatting.'`.
  - `class SettingsStore { constructor(paths); get(): Promise<Settings>; update(patch: DeepPartial<Settings>): Promise<Settings>; setProviders(p: ProviderConfig[]): Promise<Settings> }` — `update` deep-merges objects, replaces arrays; `DeepPartial` exported from `src/shared/types.ts`.
  - `interface Encryptor { isAvailable(): boolean; encrypt(s: string): Buffer; decrypt(b: Buffer): string }`; `electronEncryptor(): Encryptor` in `src/main/secrets-electron.ts` (wraps `safeStorage.isEncryptionAvailable/encryptString/decryptString`); `class SecretStore { constructor(file: string, enc: Encryptor); get(key: string): Promise<string | null>; set(key: string, value: string | null): Promise<void>; has(key: string): Promise<boolean> }`. Provider keys use key `provider/<providerId>`.
- [ ] **Step 1: Failing tests**
  - Settings: missing file → `get()` equals `defaultSettings()`; `update({ appearance: { theme: 'dark' } })` keeps `chatFont: 'default'`; persisted (new store instance reads `'dark'`); a file missing the `notifications` field is filled with the default on read.
  - Secrets (fake encryptor that base64s + reverses): `set('provider/openai','sk-test-123')` → `get` returns it; raw file bytes do not contain `sk-test-123`; `set(key,null)` removes; `isAvailable() === false` → `set` rejects with message containing `"encryption unavailable"`.
- [ ] **Step 2:** Run both → FAIL.
- [ ] **Step 3:** Implement. Secrets file format: JSON map `{ [key]: base64(encrypt(value)) }` written with `writeJsonAtomic`.
- [ ] **Step 4:** Run → PASS. Commit `feat: settings and encrypted secrets`.

---

### Task 4: Provider registry and capability catalog

**Files:**
- Create: `src/main/providers/catalog.ts`, `src/shared/capabilities.ts`, `src/main/providers/registry.ts`, `src/main/providers/reasoning.ts`, `src/main/providers/mock.ts`
- Test: `tests/unit/catalog.test.ts`, `tests/unit/registry.test.ts`

**Interfaces:**
- Consumes: `SettingsStore`, `SecretStore`, `ProviderConfig`, `ModelRef`.
- Produces:
  - `capabilitiesFor(kind: ProviderKind, modelId: string): ModelCapabilities` in `catalog.ts`; `effectiveCapabilities(m: ModelInfo): ModelCapabilities` (override wins) in `src/shared/capabilities.ts` (used by main and renderer).
  - `reasoningOptions(kind: ProviderKind, enabled: boolean): Record<string, unknown> | undefined` — returns the `providerOptions` object for `streamText`; `undefined` when disabled or kind unsupported; for `mock` returns `{ mock: { reasoning: true } }`.
  - `createMockModel(): LanguageModel` — streams `"Echo: " + <last user text>` in 3 chunks, plus one reasoning chunk `"thinking…"` when `providerOptions.mock.reasoning === true`.
  - `class ProviderRegistry { constructor(deps: { settings: SettingsStore; secrets: SecretStore; fetch?: typeof fetch; mock?: boolean }); views(): Promise<ProviderView[]>; languageModel(ref: ModelRef): Promise<LanguageModel>; listRemoteModels(providerId: string): Promise<ModelInfo[]>; test(providerId: string): Promise<{ ok: true; modelCount: number } | { ok: false; error: string }> }`
- [ ] **Step 1: Verify APIs before coding (record findings as comments in the files):** in `node_modules/@ai-sdk/*/dist/index.d.ts` confirm factory names `createAnthropic`, `createOpenAI`, `createGoogleGenerativeAI`, `createOpenAICompatible` (confirmed 2026-12-18: `createOpenAICompatible({ baseURL, name, apiKey?, headers? })`); find the reasoning option keys for each (Anthropic `thinking`, OpenAI `reasoningEffort`, Google `thinkingConfig` are *likely, unverified*). Confirm model-list endpoints from each provider's docs (likely, unverified: Anthropic `GET https://api.anthropic.com/v1/models` with `x-api-key` + `anthropic-version: 2023-06-01`; OpenAI `GET /v1/models`; Google `GET https://generativelanguage.googleapis.com/v1beta/models`; OpenRouter `GET /models` with `architecture.input_modalities` and `supported_parameters`; Ollama `GET /api/tags`; LM Studio `GET /v1/models`).
- [ ] **Step 2: Failing tests**
  - Catalog table test: `('anthropic','claude-sonnet-4-5')` → vision, tools, reasoning true; `('openai','gpt-4o-mini')` → vision+tools, reasoning false; `('openai','o3')` → reasoning true; `('google','gemini-2.5-flash')` → all true; `('ollama','llama3.2:3b')` → tools true, vision false; `('ollama','llava:7b')` → vision true; `('openai-compatible','some-unknown-model')` → all false. `effectiveCapabilities` with `override: { tools: false }` → tools false.
  - Registry with injected `fetch` stub: Ollama `/api/tags` → `{models:[{name:'llama3.2:3b'}]}` → `listRemoteModels('ollama')` returns one `ModelInfo` id `llama3.2:3b` with catalog capabilities; Ollama `fetch` rejecting `ECONNREFUSED` → `test('ollama')` = `{ ok:false, error }` where error contains `"Can't reach Ollama at http://localhost:11434"` (Review Focus 3); Ollama returning `{models:[]}` → `{ ok:true, modelCount:0 }`; `languageModel({providerId:'openai',...})` with no key → rejects `"Add an API key for OpenAI in Settings → Models"`; `views()` reports `hasKey` from secrets, `needsKey` false for ollama/lmstudio/mock; `mock: true` adds provider `mock` with model `mock-echo`; `mock` absent → no `mock` provider.
- [ ] **Step 3:** Run → FAIL. Implement. Ollama models use `createOpenAICompatible({ name: 'ollama', baseURL: baseURL + '/v1' })`. Catalog is an ordered list of `{ match: RegExp; caps }` per kind with a text-only fallback.
- [ ] **Step 4:** Run → PASS. Commit `feat: provider registry and model catalog`.

---

### Task 5: Prompt assembly, message conversion, chat engine

**Files:**
- Create: `src/main/chat/prompt.ts`, `src/main/chat/to-model-messages.ts`, `src/main/chat/engine.ts`, `src/main/attachments.ts`
- Test: `tests/unit/prompt.test.ts`, `tests/unit/to-model-messages.test.ts`, `tests/unit/engine.test.ts`, `tests/unit/attachments.test.ts`, `tests/unit/helpers/mock-model.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `buildInstructions(s: Settings, chat: Chat): string` — sections joined by `\n\n`, in spec 7.6 order (Phase 1 subset): base prompt; `<personal_instructions>…</personal_instructions>` if non-empty, preceded by `The user's name is <callName or fullName>.` when set; `<chat_instructions>…</chat_instructions>` if non-empty. Later phases insert memory/project/folder sections between personal and chat.
  - `toModelMessages(path: Message[], caps: ModelCapabilities, readFile: (p: string) => Promise<Uint8Array>): Promise<ModelMessage[]>` — text parts → text; `file` parts → text `<file name="X">\n…\n</file>`; `image` parts → image part when `caps.vision`, else text `[Image "<basename>" omitted: this model can't read images]`; `reasoning` parts dropped; assistant messages with status `error` and no text skipped.
  - `importAttachment(src: string, chatId: string, paths): Promise<Part>` — images (`png/jpg/jpeg/gif/webp`) ≤ 10 MB copied to `attachmentsDir(chatId)`; text-like files (by extension list: txt md json csv ts tsx js py c cpp h java go rs html css xml yaml yml toml ini log sql sh ps1) ≤ 512 KB read as `file` part; anything else / too big rejects with `AttachmentError` message `"<name> is too large (max 10 MB)"`, `"(max 512 KB)"` or `"<name>: unsupported file type"`.
  - `class ChatEngine { constructor(deps: { chats: ChatStore; settings: SettingsStore; registry: ProviderRegistry; emit: (e: StreamEvent) => void; persistEveryMs?: number }); send(input: SendInput): Promise<{ userMessageId: string; assistantMessageId: string }>; regenerate(chatId: string, userMessageId: string): Promise<{ assistantMessageId: string }>; stop(chatId: string): void; idle(chatId: string): Promise<void> }`
- Behaviour fixed by spec: `streamText({ model, instructions, messages, abortSignal, providerOptions })` (v7 uses `instructions`; `system` is deprecated — confirmed 2026-12-18); consume `fullStream`: `text-delta` → `.text`, `reasoning-delta` → `.text`, `error` part → error. Persist the assistant message every `persistEveryMs` (default 1000) and at end. Title: after the first assistant reply completes, `generateText` with prompt `Write a title of at most 6 words for this conversation. Reply with the title only.\n\nUser: <first 500 chars>\nAssistant: <first 500 chars>`; trim quotes; on failure use first 40 chars of the user text; emit `title`.
- [ ] **Step 1: Test helper** `tests/unit/helpers/mock-model.ts`: `mockModel(chunks: string[], opts?: { failAfter?: number; delayMs?: number })` returning `new MockLanguageModelV4({ doStream: async () => ({ stream: simulateReadableStream({ chunks: [...] }) }) })` from `ai/test` / `ai`, emitting provider parts `text-start {id}`, `text-delta {id, delta}`, `text-end {id}`, `finish {finishReason: {unified:'stop', raw: undefined}, usage: {inputTokens:{total:1,noCache:1,cacheRead:undefined,cacheWrite:undefined}, outputTokens:{total:1,text:1,reasoning:undefined}}}`; `failAfter` inserts an `error` part after N deltas.
- [ ] **Step 2: Failing tests**
  - `prompt.test.ts`: default settings + empty chat → exactly the base prompt; with personal instructions "Be brief" and callName "Moe" → contains `The user's name is Moe.` before `<personal_instructions>`; chat instructions appear last.
  - `to-model-messages.test.ts`: image part with `vision:false` → text containing `can't read images`; with `vision:true` → an image content part with `mediaType`; file part → text wrapped in `<file name="notes.md">`.
  - `attachments.test.ts`: 600 KB `.txt` rejects `(max 512 KB)`; 11 MB `.png` rejects `(max 10 MB)`; `.exe` rejects `unsupported file type`; small `.md` returns `file` part with its text (Review Focus 5).
  - `engine.test.ts` (registry stub returning mock models): `send` emits `text-delta`s whose concatenation is `"Hello world"` then `done`; saved chat has user + assistant messages, assistant `status:'done'`, `activeLeafId` = assistant id; `title` event fires with the generated title. `failAfter: 1` → events end with `error`, saved assistant has `status:'error'`, its partial text, and `error` message (Review Focus 1). `stop()` during a 50 ms-per-chunk stream → `stopped` event, `status:'stopped'`, partial text kept. `regenerate` creates a second assistant sibling under the same user message and moves `activeLeafId` to it. Edit-resend: `send` with `parentId` = parent of an existing user message creates a sibling user message.
- [ ] **Step 3:** Run → FAIL. Implement the four modules.
- [ ] **Step 4:** Run → PASS. Commit `feat: chat engine with streaming, stop, regenerate, titles`.

---

### Task 6: IPC, preload API, main wiring

**Files:**
- Create: `src/shared/api.ts`, `src/main/guards.ts`, `src/main/ipc.ts`, `src/renderer/src/lib/api.ts`
- Modify: `src/main/index.ts`, `src/preload/index.ts`
- Test: `tests/unit/ipc.test.ts`

**Interfaces:**
- Produces (`src/shared/api.ts`):
  ```ts
  export interface NobuApi {
    chats: { list(): Promise<ChatSummary[]>; get(id: string): Promise<Chat | null>; create(): Promise<Chat>; update(id: string, patch: Partial<Pick<Chat, 'title' | 'pinned' | 'modelRef' | 'instructions' | 'reasoning' | 'activeLeafId'>>): Promise<Chat>; delete(id: string): Promise<void>; search(q: string): Promise<ChatSummary[]> }
    chat: { send(i: SendInput): Promise<{ userMessageId: string; assistantMessageId: string }>; regenerate(chatId: string, userMessageId: string): Promise<{ assistantMessageId: string }>; stop(chatId: string): Promise<void>; onEvent(cb: (e: StreamEvent) => void): () => void }
    settings: { get(): Promise<Settings>; update(p: DeepPartial<Settings>): Promise<Settings> }
    providers: { list(): Promise<ProviderView[]>; save(p: ProviderConfig): Promise<ProviderView[]>; setKey(id: string, key: string | null): Promise<ProviderView[]>; test(id: string): Promise<{ ok: true; modelCount: number } | { ok: false; error: string }>; refreshModels(id: string): Promise<ProviderView[]> }
    files: { pickAttachments(chatId: string): Promise<{ parts: Part[]; errors: string[] }>; importFont(slot: 'sans' | 'serif' | 'mono'): Promise<Settings>; fileUrl(absPath: string): string }
    app: { platform: NodeJS.Platform; setTitleBarTheme(mode: 'light' | 'dark'): Promise<void>; openExternal(url: string): Promise<void> }
  }
  export const IPC = { /* one string constant per method, e.g. chatsList: 'chats:list', … , chatEvent: 'chat:event' */ } as const
  ```
- `src/main/ipc.ts`: `registerIpc(deps: { chats; settings; registry; engine; secrets; paths; win: () => BrowserWindow | null }): void`. `settings:get` strips nothing (no keys in settings by design); `providers:*` return `ProviderView[]` only. `app:openExternal` accepts only `http:`, `https:`, `mailto:`. Images are served through a custom protocol `nobu-file://` registered in main that only serves files under the data folder (reject paths outside after `path.resolve`).
- `src/main/guards.ts` (no electron import): `isAllowedExternal(url: string): boolean`, `resolveDataFile(root: string, requested: string): string | null`.
- Notifications: in `src/main/index.ts`, the engine's `emit` wrapper shows an Electron `Notification` ("Nobu replied" + chat title) on `done` when `settings.notifications` is true and the window is not focused.
- [ ] **Step 1: Failing test** `ipc.test.ts` (imports `src/main/guards.ts`): `isAllowedExternal` → true for `https://a.b`, `mailto:x@y.z`; false for `javascript:alert(1)`, `file:///C:/x`. `resolveDataFile(root, requested)` → `null` for `..\\..\\Windows\\win.ini` and for an absolute path outside root; path inside root returned normalized.
- [ ] **Step 2:** Run → FAIL. Implement `api.ts`, `guards.ts`, `ipc.ts`, preload `contextBridge.exposeInMainWorld('nobu', api)` built from `ipcRenderer.invoke` + `ipcRenderer.on(IPC.chatEvent)`, main wiring (create stores, run `chats.recoverInterrupted()` on start, `protocol.handle('nobu-file', …)`), renderer `lib/api.ts` exporting `export const nobu = window.nobu` with a `declare global` type.
- [ ] **Step 3:** Run tests → PASS; `npm run typecheck` → exit 0. Commit `feat: typed IPC bridge`.

---

### Task 7: Tokens, fonts, themes

**Files:**
- Create: `src/renderer/src/styles/tokens.css`, `fonts.css`, `app.css`, `src/renderer/src/lib/theme.ts`
- Test: `tests/renderer/theme.test.ts`

**Interfaces:**
- Produces:
  - CSS variables (all from spec Appendix A): `--nobu-gray-0…900` (35 steps), `--nobu-clay`, `--nobu-clay-strong`, `--nobu-brand-icon`; semantic, defined for `[data-mode=light]` and `[data-mode=dark]`: `--nobu-surface-0..3`, `--nobu-surface-popover`, `--nobu-surface-sidebar`, `--nobu-text-primary|secondary|muted`, `--nobu-fill-primary|primary-hover|secondary|secondary-hover|ghost-hover|ghost-selected|disabled|card|card-hover`, `--nobu-border`, `--nobu-composer-ring`, `--nobu-shadow-popover`, status bg/border colours; sizes `--nobu-radius: .5rem`, `--nobu-radius-composer: .875rem`, `--nobu-h-control: 2rem`, font sizes and weights from Appendix A. Font stacks `--nobu-font-sans`, `--nobu-font-serif`, `--nobu-font-mono`.
  - Tailwind v4 `@theme` in `app.css` mapping these to utilities (`bg-surface-1`, `text-primary`, `font-voice`, `rounded-composer`, …).
  - `applyTheme(mode: ThemeMode, mql?: MediaQueryList): () => void` — sets `document.documentElement.dataset.mode` to `light|dark`; for `system` follows `prefers-color-scheme` and updates on change; returns unsubscribe. Calls `nobu.app.setTitleBarTheme` with the resolved mode.
  - `applyScale(scale: UiScale): void` — sets `--nobu-rem-scale` and root `font-size: calc(16px * scale)`.
  - `applyFonts(chatFont: ChatFont, custom: Settings['appearance']['customFonts'], fileUrl: (p: string) => string): void` — `default` → Inter/Source Serif 4/JetBrains Mono; `system` → `system-ui` stack (serif stays Source Serif 4); `dyslexic` → OpenDyslexic for sans+serif; `atkinson` → Atkinson Hyperlegible Next for sans+serif; any custom slot overrides via injected `@font-face { font-family: 'NobuCustom<Slot>'; src: url(nobu-file://…) }`.
- [ ] **Step 1: Accent scale values:** before writing tokens, extract the remaining `--cds-role-*` / colour-scale hexes from the installed app stylesheet with a throwaway script **kept outside the repo** (spec Appendix A note), and paste the values into `tokens.css` under "status colours".
- [ ] **Step 2: Failing test** `theme.test.ts` (jsdom, stub `matchMedia`): `applyTheme('dark')` → `data-mode="dark"`; `applyTheme('system')` with dark media → `dark`, then firing a change to light → `light`; unsubscribe stops updates; `applyFonts('dyslexic', {}, f)` sets `--nobu-font-sans` containing `OpenDyslexic`; custom serif path produces a `<style>` containing `nobu-file://` and `NobuCustomSerif`; `applyScale(1.25)` sets root font-size `20px`.
- [ ] **Step 3:** Run → FAIL. Implement CSS + `theme.ts`; import `@fontsource-variable/inter`, `@fontsource-variable/source-serif-4`, `@fontsource-variable/jetbrains-mono`, `@fontsource/atkinson-hyperlegible-next`, `@fontsource/opendyslexic` in `fonts.css`.
- [ ] **Step 4:** Run → PASS. Commit `feat: design tokens, fonts and theming`.

---

### Task 8: App shell — title bar, sidebar, routes

**Files:**
- Create: `src/renderer/src/routes.tsx`, `components/TitleBar.tsx`, `components/Sidebar.tsx`, `components/ChatRow.tsx`, `components/NobuMark.tsx`, `src/renderer/src/state/chats.ts`, `src/renderer/src/state/settings.ts`
- Modify: `App.tsx`, `main.tsx`
- Test: `tests/renderer/sidebar.test.tsx`

**Interfaces:**
- Consumes: `nobu` API (Task 6), tokens (Task 7).
- Produces:
  - Routes: `/` (new chat empty state), `/chat/:id`, `/settings/:section` (`general|appearance|models`).
  - `useChats` (Zustand): `{ summaries: ChatSummary[]; refresh(): Promise<void>; create(): Promise<string>; rename(id: string, title: string): Promise<void>; togglePin(id: string): Promise<void>; remove(id: string): Promise<void> }`.
  - `useSettings`: `{ settings: Settings | null; load(): Promise<void>; update(p: DeepPartial<Settings>): Promise<void> }`; on load/update calls `applyTheme` and `applyFonts`.
  - `NobuMark`: original 20×20 SVG glyph in `--nobu-clay` (three stacked rounded bars, not resembling any existing logo).
- Layout: title bar 40 px (drag region, sidebar toggle button at left, window-control safe area right on Windows from `nobu.app.platform`); sidebar 288 px on `--nobu-surface-sidebar`, collapsible (Ctrl+B); sections "Pinned" and "Recents"; top buttons "New chat" (Ctrl+N) and "Search" (Ctrl+K opens a dialog listing `nobu.chats.search` results); bottom profile button (initial avatar + name) with menu: Settings, Theme ▸ Light/Dark/System. Row hover shows a "⋯" menu: Rename (inline input), Pin/Unpin, Delete (confirm dialog: "Delete chat? This can't be undone.").
- [ ] **Step 1: Failing test** `sidebar.test.tsx` with a fake `window.nobu`: renders "Pinned" only when a pinned chat exists; rows in `updatedAt` order; choosing Delete then confirming calls `nobu.chats.delete` with the id; cancelling does not.
- [ ] **Step 2:** Run → FAIL. Implement. Use Radix `DropdownMenu`, `Dialog`, `Tooltip`; lucide icons.
- [ ] **Step 3:** Run → PASS. `npm run dev`: visually check light and dark against spec Appendix A values (DevTools computed colours on sidebar and page background). Commit `feat: app shell and sidebar`.

---

### Task 9: Chat view and message rendering

**Files:**
- Create: `components/ChatView.tsx`, `MessageList.tsx`, `MessageItem.tsx`, `Markdown.tsx`, `CodeBlock.tsx`, `ReasoningBlock.tsx`, `EmptyState.tsx`, `src/renderer/src/state/stream.ts`
- Test: `tests/renderer/markdown.test.tsx`, `tests/renderer/stream.test.ts`

**Interfaces:**
- Consumes: `activePath`, `siblings`, `latestLeaf` (Task 2); `nobu.chat.*` (Task 6).
- Produces:
  - `useStream` (Zustand): `{ live: Record<string /*messageId*/, { text: string; reasoning: string; status: MessageStatus; error?: string }>; attach(): () => void }` — subscribes to `nobu.chat.onEvent`, buffers deltas and flushes at most once per animation frame.
  - `<Markdown text: string />`: react-markdown + remark-gfm + remark-math + rehype-katex; no `rehype-raw` (raw HTML shown as text); `urlTransform` keeps only `http:`, `https:`, `mailto:`; link clicks call `nobu.app.openExternal`; fenced code → `<CodeBlock lang code />` (Shiki, themes `github-light`/`github-dark` by `data-mode`, copy button, language label).
  - `<MessageItem>`: user → right-aligned bubble on `--nobu-fill-card`, max-width 75%, attachment chips; assistant → full width, `font-voice` at prose size 0.9375rem, `<ReasoningBlock>` collapsed by default above text; hover actions: Copy (both), Edit (user: inline textarea → `nobu.chat.send({ parentId: msg.parentId, … })`), Retry (assistant: `nobu.chat.regenerate(chatId, parentUserId)`); sibling switcher `‹ 2/3 ›` when `siblings().length > 1`, which sets `activeLeafId` to `latestLeaf(sibling)`; error status → red-tinted note with the error text and a Retry button.
  - Chat header (inside `ChatView`): title (click to rename) + "⋯" menu with Rename, Pin/Unpin, **Chat instructions** (dialog with textarea, saved via `nobu.chats.update(id, { instructions })`; header shows a small "Instructions" chip when non-empty), Delete (same confirm as sidebar).
  - `<EmptyState>`: NobuMark + greeting in serif "Good morning/afternoon/evening, <callName>" (by local hour: <12, <18, else) + centred composer.
  - Auto-scroll while at bottom; "Jump to latest" pill when scrolled up during streaming.
- [ ] **Step 1: Failing tests**
  - `markdown.test.tsx`: `<b>x</b>` input renders literal text `<b>x</b>` (no `b` element); `[a](javascript:alert(1))` renders no `href` containing `javascript`; `[a](https://x.y)` renders `href="https://x.y"`; a GFM table renders a `table` element; `$x^2$` renders a `.katex` element (Review Focus 4).
  - `stream.test.ts`: three `text-delta` events for one message id then `done` → `live[id].text === 'abc'`, status `done`; `error` event stores message.
- [ ] **Step 2:** Run → FAIL. Implement.
- [ ] **Step 3:** Run → PASS. Commit `feat: chat view, markdown and streaming state`.

---

### Task 10: Composer, model picker, attachments, reasoning toggle

**Files:**
- Create: `components/Composer.tsx`, `components/ModelPicker.tsx`, `components/AttachmentChip.tsx`
- Test: `tests/renderer/composer.test.tsx`, `tests/renderer/model-picker.test.tsx`

**Interfaces:**
- Consumes: `nobu.providers.list`, `nobu.files.pickAttachments`, `nobu.chat.send/stop`, `effectiveCapabilities` from `src/shared/capabilities.ts` (Task 4).
- Produces:
  - `<Composer chatId: string | null; parentId: string | null; disabled?: boolean />` — textarea auto-grows to 40% viewport height; Enter sends, Shift+Enter newline, IME composition never sends; `rounded-composer`, ring `--nobu-composer-ring`; toolbar: attach (paperclip), reasoning toggle (lightbulb; visible only when model has `reasoning`), ModelPicker, send button (arrow) ↔ stop button (square) while the chat streams. New chat (`chatId === null`): creates the chat, then sends, then navigates to `/chat/:id`.
  - `<ModelPicker value: ModelRef | null; onChange(ref: ModelRef): void />` — Radix dropdown; groups = enabled providers with ≥1 model; item shows label and small badges "Vision", "Tools", "Reasoning"; empty state "No models yet" + button "Set up models" → `/settings/models` (Review Focus 3). Selected model persisted to chat (`nobu.chats.update`) and becomes `settings.defaultModel` for new chats.
  - Image attached + model without vision → chip shows warning "This model can't read images; it will get a note instead" (Review Focus 5). Attachment errors from `pickAttachments().errors` shown under the composer.
- [ ] **Step 1: Failing tests**
  - `composer.test.tsx`: Enter calls `nobu.chat.send` once with text part "hi"; Shift+Enter does not send; Enter during `compositionstart`…`compositionend` does not send; empty/whitespace text with no attachments does not send; while streaming the button has accessible name "Stop" and clicking calls `nobu.chat.stop`.
  - `model-picker.test.tsx`: providers `ollama` (2 models) + `openai` (disabled) → only "Ollama" group rendered; no models anywhere → text "No models yet" and a "Set up models" link to `/settings/models`; badge "Vision" present for a vision model.
- [ ] **Step 2:** Run → FAIL. Implement; `reasoning` toggle stored on `Chat.reasoning`, engine passes `reasoningOptions(kind, chat.reasoning)`.
- [ ] **Step 3:** Run → PASS. Commit `feat: composer, model picker, attachments`.

---

### Task 11: Settings pages — General, Appearance, Models

**Files:**
- Create: `src/renderer/src/settings/SettingsLayout.tsx`, `GeneralPage.tsx`, `AppearancePage.tsx`, `ModelsPage.tsx`
- Test: `tests/renderer/models-page.test.tsx`

**Interfaces:**
- Consumes: `useSettings`, `nobu.providers.*`, `nobu.files.importFont`.
- Produces:
  - `SettingsLayout`: full page, left nav (General, Appearance, Models; later phases append), back arrow to last chat, page title at `--nobu-font-size-page-title` 1.5rem.
  - General: Full name, "What should Nobu call you?", Personal instructions (textarea, saved on blur with "Saved" hint), Notifications switch.
  - Appearance: Theme segmented control (Light / Dark / System) with live preview; UI scale (90% / 100% / 110% / 125%); Chat font radio (Default / Match system / Dyslexic-friendly / Atkinson Hyperlegible); Custom fonts: three rows (Sans, Serif, Mono) with "Choose file…" (`.woff2,.woff,.ttf,.otf`) and "Reset".
  - Models: one card per provider: name, enable switch, API key field (password input, "Saved" state shows `••••` + Replace/Remove; never displays the stored key), Base URL field for `openai-compatible`/`ollama`, buttons "Test connection" (shows ✓ "Connected — N models" or the error text) and "Refresh models"; model table: label, capability toggles (override), "Set as default"; "Add provider" → custom OpenAI-compatible (name + base URL + optional key).
- [ ] **Step 1: Failing test** `models-page.test.tsx`: Ollama test returning `{ok:false,error:"Can't reach Ollama at http://localhost:11434"}` shows that exact text (Review Focus 3); entering a key and pressing Save calls `nobu.providers.setKey('openai','sk-x')` and then the field shows masked state, not `sk-x`; toggling a model's Vision override calls `nobu.providers.save` with `override.vision` flipped.
- [ ] **Step 2:** Run → FAIL. Implement.
- [ ] **Step 3:** Run → PASS. Commit `feat: settings pages`.

---

### Task 12: End-to-end smoke and real-provider check

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/smoke.spec.ts`
- Modify: `README.md` (providers setup, data folder, mock mode)

**Interfaces:**
- Consumes: whole app; env `NOBU_MOCK_PROVIDER=1`, `NOBU_DATA_DIR=<tmp>`.
- [ ] **Step 1: Write e2e** with `_electron.launch({ args: ['out/main/index.js'], env: {...process.env, NOBU_MOCK_PROVIDER:'1', NOBU_DATA_DIR: tmp} })`:
  1. Window title is "Nobu"; empty state greeting visible.
  2. Pick model "mock-echo", type "hello", Enter → assistant text "Echo: hello" visible; sidebar row appears with a title.
  3. Close app, relaunch with same `NOBU_DATA_DIR` → the chat is still listed and opens with both messages.
  4. Profile menu → Theme → Dark → `document.documentElement.dataset.mode === 'dark'`.
  5. Visit `/settings/general`, `/settings/appearance`, `/settings/models` → each shows its page heading.
  6. Retry on the assistant message → sibling switcher shows `2/2`.
- [ ] **Step 2:** Run `npm run e2e` → all pass (quote the summary line).
- [ ] **Step 3: Full checks:** `npm test`, `npm run typecheck`, `npm run build` → quote decisive lines.
- [ ] **Step 4: Real provider (manual, user present):** user installs Ollama and pulls a small model (e.g. `ollama pull llama3.2:3b`) or supplies an OpenRouter key in the app UI; send one message; confirm streaming, title, stop, retry. Record result in README "Tested with" line with date.
- [ ] **Step 5:** Commit `test: e2e smoke and docs`.

---

## Later phase plans (written when Phase 1 is accepted)

- Phase 2: prompt sections for memory/projects/styles, projects UI, memory store + tools, styles, Capabilities/Memory settings, PDF text extraction.
- Phase 3: MCP manager, connector UI, approvals, web search/fetch, Connectors/Developer settings.
- Phase 4: Code mode, tools, permission modes, diffs, task list, terminal pane, Code/Keyboard/Data settings.
- Phase 5: artifact previews.
