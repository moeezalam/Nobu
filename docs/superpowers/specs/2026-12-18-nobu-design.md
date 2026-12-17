# Nobu — design

Date: 2026-12-18
Status: approved by user 2026-12-18

## 1. What and why

Nobu is an open-source desktop app that looks and behaves like the Claude
desktop app (chat + Code tab + settings), but lets the user attach any model:
cloud APIs (Anthropic, OpenAI, Google, OpenRouter) and local models (Ollama,
LM Studio, any OpenAI-compatible server).

The user asked for "everything": folder select, chat instructions, memory,
connectors, settings pages, "exactly or nearly replicated", same colours,
same fonts. The user did not state a deeper why; working assumption: they
want this UI and workflow without being tied to one model vendor, and as
open source.

## 2. Goals

- Same layout, spacing, interaction patterns and colour values as the Claude
  desktop app (verified token values in Appendix A).
- Any model, switchable per chat, from one model picker.
- Chat with streaming, markdown, code highlighting, attachments, stop,
  regenerate, edit-and-resend, copy.
- Projects with shared instructions and knowledge files.
- Global personal instructions; per-chat instructions.
- Memory that persists across chats, viewable and editable by the user.
- Connectors via MCP (Model Context Protocol) servers, local and remote.
- Code mode: pick a folder, the model reads/edits files and runs commands
  with permission prompts.
- Settings pages modelled on the original (section list in §7).
- Light, dark, system themes.
- Added by user 2026-12-18: artifact previews (§7.11), web search + web
  fetch (§7.12), terminal pane in Code mode (§7.9), writing styles (§7.6).

## 3. Non-goals (v1)

- Accounts, sign-in, billing, usage pages, cloud sync, teams/orgs.
- Cowork mode, browser pane, git worktrees, PR/CI monitoring, side
  sessions, publishing/sharing artifacts online, voice mode,
  desktop extensions (.mcpb/.dxt), mobile apps. (Later phases; confirmed
  out of v1 by user 2026-12-18.)
- Image generation.
- Auto-update and code signing (later, with packaging).

## 4. Anti-goals (fail even if it "works")

- Shipping Anthropic's name, logos, icons ("Anthropicons"), fonts
  (`anthropic-sans`, `anthropic-serif`, `anthropic-mono`) or source code.
  Colour values and layout are reproduced; brand assets are not.
- API keys ever reaching the renderer process, logs, or any host other than
  the provider the user configured.
- Telemetry of any kind.
- Agent running shell commands or writing files without the permission mode
  allowing it.

## 5. Constraints

- Windows 11 first (user's machine); code must not block macOS/Linux.
- Toolchain present: Node 24.13, npm 11.8, pnpm 10.33, git 2.53, Python 3.14.
  Rust absent (rules out Tauri).
- Open source, MIT licence; every dependency must be MIT/Apache/BSD/ISC/OFL
  compatible.
- Fonts: free lookalikes by default + a setting to load a font file from
  disk (user decision, 2026-12-18).

## 6. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| A. Electron + React + TypeScript, own UI, Vercel AI SDK for providers, official MCP SDK for connectors, own agent loop for Code mode | Most work, full control of every pixel and flow | **Chosen** |
| B. Fork and reskin an existing client (LibreChat, Open WebUI, Jan, LobeChat) | Faster chat features; fights their layout and state model; some are AGPL; none has a folder agent matching this UX | Rejected |
| C. Tauri (Rust shell) | Smaller binaries; needs Rust toolchain not installed; Node-based MCP/agent code would need a sidecar | Rejected |
| D. Local web app in browser | No native folder dialog, frameless window or tray; weaker match to desktop app | Rejected |

User handed the "how" to the builder; A is the builder's pick.

## 7. Product surface

### 7.1 Window shell
- Frameless window, custom title bar (drag region, window controls on
  Windows, traffic-light inset on macOS).
- Left sidebar (collapsible), main pane, optional right panel with tabs
  (artifact preview, Changes/diff and Terminal in Code mode). Settings is a
  full-page route.
- Top-left mode switch: **Chat** / **Code**.

### 7.2 Sidebar
- New chat button, search (title + content), sections: Pinned, Projects,
  Recents (Chat mode) / sessions grouped by folder (Code mode).
- Row actions: rename, pin, move to project, delete (with confirm).
- Bottom: profile name/initial avatar → menu (Settings, theme toggle).

### 7.3 Chat view
- Empty state: greeting with the user's name, centred composer, model picker.
- Messages: user bubbles right-aligned on fill-card; assistant text in the
  "voice" serif font, full width, markdown (GFM tables, task lists, KaTeX
  math), syntax-highlighted code blocks with copy button.
- Thinking (reasoning) blocks collapsible, when the model returns them.
- Tool-call cards (connectors, memory, Code tools): name, input summary,
  status, expandable result.
- Hover actions: copy, retry (regenerate), edit (user message → branch).
- Auto-scroll with "jump to latest" button.

### 7.4 Composer
- Rounded composer (radius token `--radius-composer` 0.875rem), multiline,
  Enter send / Shift+Enter newline.
- Attach button: files and images (images sent as image parts to models that
  support vision; text files inlined; PDFs as text extraction in v1).
- Model picker (grouped by provider, shows capability badges: vision, tools,
  reasoning), extended-thinking toggle where supported.
- Connector/tools menu (enable connectors per chat).
- Stop button while streaming.
- Code mode adds: folder chip (select/change folder), permission mode picker.

### 7.5 Projects
- Project = name, description, instructions, knowledge files (text/PDF/
  markdown, stored in project folder, injected into context up to a token
  budget; overflow → simple keyword retrieval in v1).
- Project page: chats list, instructions editor, files list with upload.

### 7.6 Instructions (system prompt assembly)
Order, top to bottom:
1. Nobu base system prompt (short, editable in Developer settings).
2. Personal instructions (Settings → General).
3. Memory (if enabled) — see 7.7.
4. Project instructions + knowledge (if chat is in a project).
5. Code mode: folder instructions from `NOBU.md` in the folder root (and
   parent folders up to the drive root), plus environment info (OS, shell,
   date, folder path).
6. Per-chat instructions (chat menu → "Chat instructions").
7. Writing style: composer menu picks a style (Normal, Concise,
   Explanatory, Formal, or user-made custom styles with a name + style
   instructions); applied as the last system section. Styles managed in
   Settings → General.

### 7.7 Memory
- Store: markdown entries (one fact each, with created/updated date), kept
  in `memory/` in the data folder.
- Model access: built-in tools `memory_view`, `memory_add`,
  `memory_update`, `memory_delete`, shown as tool cards.
- Injection: index of entries (title + one line) in the system prompt; full
  entry fetched via `memory_view`.
- Settings → Memory: list, edit, delete, toggle on/off, "pause for this chat".
- Option "Reference past chats": a `search_chats` tool over local chat
  history (keyword search in v1).

### 7.8 Connectors (MCP)
- Add connector: stdio (command + args + env) or remote HTTP (URL + headers;
  OAuth flow for remote servers in phase 3b).
- Connector list with status (connected / error with message), tool list,
  per-tool enable toggle, per-tool permission (always allow / ask).
- Tool calls in chat require approval unless "always allow"; approval card
  shows tool name and arguments.
- Developer settings: open/edit `connectors.json` (same shape as common
  `mcpServers` config, so users can paste configs from other apps).
- Secrets in connectors (builder's call): `env` and `headers` values are
  stored encrypted in `secrets.bin`; `connectors.json` holds placeholders
  `${secret:<server>/<key>}`. Pasting/importing a config with literal values
  moves them into secrets automatically and rewrites the file with
  placeholders. Values are resolved only in the main process when spawning
  or connecting.

### 7.9 Code mode
- Folder select: native folder dialog + recent folders list in the chip
  dropdown; session bound to one folder.
- Built-in tools: `read_file`, `write_file`, `edit_file` (exact string
  replace), `list_dir`, `glob`, `grep`, `run_command` (PowerShell on
  Windows, bash/zsh elsewhere; cwd locked to folder; timeout; output cap),
  `todo_write` (task list shown pinned under the latest message).
- Permission modes (picker in composer): **Ask** (every write/command
  prompts), **Accept edits** (file edits auto, commands prompt), **Plan**
  (read-only tools only), **Bypass** (no prompts; red warning styling).
- Paths outside the folder are refused (path traversal check after
  `realpath`).
- Edit cards show a unified diff; right panel "Changes" lists all files
  touched this session with diffs.
- Models without tool support: Code mode shows a notice and disables send.
- Terminal pane: right-panel tab with a real shell (xterm.js front end,
  node-pty in main process; cwd = session folder; multiple tabs). node-pty
  is a native module: needs prebuilt binaries for the Electron version or
  a rebuild step (verify at install). The agent's `run_command` stays a
  separate non-interactive process; the pane is for the user.

### 7.11 Artifact previews
- Model creates/updates artifacts through a built-in `artifact` tool
  (`create` / `update` with id, type, title, content); card in chat opens
  the right panel.
- Types: HTML, SVG, Mermaid, React (single component, default export),
  Markdown, code.
- Rendering in a sandboxed iframe (`sandbox="allow-scripts"`, no
  same-origin, strict CSP with no network by default). React artifacts are
  transpiled in the renderer (sucrase or esbuild-wasm) and run against
  React + a small allowlisted library set bundled with Nobu (offline).
- Panel: preview / code toggle, version switcher, copy, download file.
- Models without tools: fall back to detecting fenced code blocks of these
  types and offering "Open in preview".

### 7.12 Web search and fetch
- Tools `web_search(query)` and `web_fetch(url)`, toggled per chat in the
  tools menu and globally in Settings → Capabilities.
- Search backend: user supplies a key for Tavily or Brave Search in
  Settings → Capabilities (both have free tiers — verify current terms at
  build time). No key → tool hidden.
- Fetch: main process GET with timeout and 2 MB cap, HTML → readable
  markdown (Mozilla Readability + Turndown), PDFs → text. Private/loopback
  addresses refused unless the user enables "allow local network" (blocks
  model-driven requests to the user's router/localhost by default).
- Results shown as a tool card with source links; citations rendered as
  numbered links in the reply.

### 7.13 Additions requested 2026-12-18 (from user screenshots)
Composer "+" menu (replaces the paperclip button), items appear as their
phase ships:
- **Add files or photos** (Ctrl+U) — existing attachment flow. Phase 1.
- **Add folder** — Chat: attach every supported text file in a folder
  (respecting `.gitignore`, total cap 1 MB, list of skipped files shown).
  Code mode: set the session folder (7.9). Phase 4.
- **Slash commands** — typing `/` in an empty composer, or this item, opens a
  filterable list. Built-ins: `/new`, `/model`, `/style`, `/instructions`.
  User commands: name, description, prompt template with `$ARGUMENTS`,
  stored as markdown files in `commands/`; managed in Settings → Commands.
  Phase 2.
- **Plugins ›** — submenu to enable/disable installed plugins for this chat.
  Phase 3.
- **Permission mode ›** — how tool calls are approved in this chat:
  **Ask** (every call), **Auto** (read-only tools run, anything that writes
  or sends asks), **Allow all** (no prompts, warning styling). Code mode adds
  **Plan** (read-only). Phase 3 (connectors), extended in Phase 4.

Sidebar (order as in the reference): **+ New**, **Search**, **Projects**,
**Your library**, **Scheduled**, **Plugins**, **More ›** (popover).
- **Projects** — 7.5. Phase 2.
- **Your library** — grid of everything the user made or attached across
  chats: artifacts (Phase 5) and uploaded files (Phase 2), searchable,
  filter by type, click opens the source chat. Phase 2 (files) + 5.
- **Scheduled** — scheduled prompts: name, prompt, model, schedule
  (once at a time / hourly / daily at HH:MM / weekdays / weekly), enabled
  connectors. Each run creates or continues a chat marked "Scheduled".
  Runs while Nobu is running; closing the window keeps Nobu in the tray so
  schedules keep working (option "Keep running in tray", default on);
  missed runs while the PC was off run once on next start. Phase 6.
- **Plugins** — page listing installed plugins. A plugin is a folder (local
  path or `git clone` of a GitHub URL) with `nobu-plugin.json` bundling any
  of: slash commands, skills (instruction files the model can load on
  demand), MCP connectors. Install shows exactly what it adds and asks
  before enabling connectors (they run local programs). No hosted
  marketplace; a plain JSON index URL can be added as a "source". Phase 3.
- **More › Edit sidebar…** — dialog to show/hide and reorder the sidebar
  items above. Phase 2 (when the first optional item, Projects, exists).
- **More › Explore** — the reference app's gallery is Anthropic-hosted
  content and cannot be copied. Nobu instead ships **Templates**: a local,
  community-editable gallery of starter prompts and project setups
  (JSON files in the repo). Phase 6. (Builder's call; user may drop it.)
- **Workspace switcher** (bottom-left name with chevron in the reference) —
  Nobu has no accounts; equivalent is local **workspaces**: separate data
  folders (e.g. "Personal", "Work"), each with its own chats, projects,
  settings and keys; switch from the bottom menu. Phase 6.

### 7.10 Settings (full-page, left nav)
| Section | Contents |
|---|---|
| General | Name, what Nobu should call you, personal instructions, notifications on/off |
| Appearance | Theme (light/dark/system), chat font (Default lookalike / System / Dyslexic-friendly / Atkinson), custom font file (sans and serif slots), UI scale |
| Models | Providers list: enable, API key (stored encrypted), base URL, "Test connection"; model list per provider (auto-fetch from Ollama/LM Studio/OpenRouter/OpenAI `/models`; manual add), default model, default reasoning |
| Capabilities | Memory on/off, reference past chats, extended thinking default, web search provider + key, web fetch on/off, allow local network, artifacts on/off |
| Memory | View/edit/delete entries (7.7) |
| Connectors | 7.8 |
| Code | Default permission mode, shell choice, command timeout, recent folders clear |
| Keyboard shortcuts | List + rebind for: new chat, search, toggle sidebar, settings, send, stop |
| Data | Data folder location (open), export all chats (JSON/Markdown), delete all chats (confirm) |
| Developer | Base system prompt editor, open `connectors.json`, open logs folder, DevTools toggle |

## 8. Architecture

```
┌──────────── Electron main process (Node) ────────────┐
│ ProviderRegistry ─ AI SDK providers (keys here only) │
│ ChatEngine ─ prompt assembly, streaming, tool loop   │
│ Tools: memory, search_chats, MCP tools, code tools   │
│ McpManager ─ @modelcontextprotocol/sdk clients       │
│ Store ─ JSON files in userData/nobu                  │
│ Secrets ─ electron safeStorage                       │
└───────────── typed IPC (contextBridge) ──────────────┘
┌──────────── Renderer (React + TS) ───────────────────┐
│ Router: /chat/:id /code/:id /project/:id /settings/* │
│ State: Zustand stores fed by IPC events              │
│ UI: Tailwind v4 + CSS variables (tokens), Radix UI   │
│ primitives, lucide icons, react-markdown, Shiki      │
└──────────────────────────────────────────────────────┘
```

- Build tooling: electron-vite (main/preload/renderer split), pnpm.
- Streaming: main process runs `streamText` with tools; pushes deltas
  (text, reasoning, tool-call, tool-result, finish, error) over IPC per
  message id. Renderer never sees keys.
- Tool loop: AI SDK multi-step tool calling with a step cap (default 25 in
  Code mode, 8 in chat); approval-required tools pause the loop until the
  renderer answers the approval card.
- Providers: `@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`,
  `@ai-sdk/openai-compatible` (Ollama `http://localhost:11434/v1`, LM Studio
  `http://localhost:1234/v1`, OpenRouter, custom). Exact package versions
  and API names to be confirmed at install time (not verified yet).
- Storage layout (`%APPDATA%/Nobu` via `app.getPath('userData')`):
  `settings.json`, `secrets.bin`, `chats/<id>.json`, `projects/<id>/
  project.json + files/`, `memory/*.md`, `connectors.json`, `logs/`.
  JSON chosen over SQLite to avoid native module rebuilds; search is a
  linear scan (fine to ~10k chats; revisit later).
- Chat file schema: `{id, title, createdAt, updatedAt, mode, projectId?,
  folder?, modelRef, instructions?, pinned, messages: Message[]}` where
  `Message = {id, role, parts: (text|image|file|reasoning|tool-call|
  tool-result)[], modelRef?, createdAt, parentId?}` (parentId supports
  edit branches).
- Title generation: after first reply, ask the same model for a ≤6-word
  title; fallback to first 40 chars.
- Model capabilities (builder's call): bundled catalog of known model
  families → {vision, tools, reasoning, context length}; unknown models
  default to text-only; user can override each flag per model in
  Settings → Models. A model without tools still chats normally; memory,
  connectors and `search_chats` are hidden for it with a one-line notice;
  Code mode is disabled for it. No prompt-based tool-call fallback in v1.
- Phase 1 must work end to end with at least: one cloud provider via
  `@ai-sdk/openai-compatible` (OpenRouter covers many models with one key)
  and Ollama locally. (User currently has no local chat LLM installed, as
  of 2026-12-16 scan.)

## 9. Visual system

- Tokens: Appendix A values reproduced as `--nobu-*` CSS variables, light
  and dark sets, switched by `data-mode` on `<html>`.
- Fonts (decided: lookalikes + custom file):
  - UI sans: builder picks closest OFL/Apache font after side-by-side
    comparison against a screenshot of the original (candidates: Inter,
    Geist, Manrope).
  - "Voice" serif for assistant replies and greeting: candidates Source
    Serif 4, Newsreader, Literata.
  - Mono: candidates JetBrains Mono, Geist Mono.
  - Accessibility fonts shipped as in original: Atkinson Hyperlegible Next,
    OpenDyslexic (both OFL).
  - Custom font: user picks .woff2/.ttf/.otf per slot (sans, serif, mono);
    file copied into data folder, loaded with `@font-face` at runtime.
- Icons: lucide (ISC). Logo: original Nobu mark (simple geometric glyph in
  clay colour), not resembling Anthropic's mark.
- Sizes from Appendix A: base radius 0.5rem, composer radius 0.875rem,
  control height 2rem, body 0.875rem, prose 0.9375rem, title 1.375rem.

## 10. Phases (each ends usable)

1. **Shell + chat + models**: window, sidebar, chat view, composer, model
   picker, providers & keys, Appearance/General/Models settings, themes,
   tokens, fonts, persistence.
2. **Instructions + projects + memory + styles**: prompt assembly 7.6,
   projects 7.5, memory 7.7, writing styles, slash commands, Your library
   (files), Edit sidebar, Capabilities/Memory/Commands settings.
3. **Connectors + web + plugins**: MCP stdio + HTTP, permission modes
   (Ask/Auto/Allow all), web search/fetch (7.12), plugins (7.13),
   Connectors/Plugins/Developer settings. (3b: OAuth for remote servers.)
4. **Code mode**: folder select ("Add folder"), tools, permission modes,
   diffs, task list, terminal pane, Code settings, keyboard shortcuts, Data
   settings.
5. **Artifact previews** (7.11) + artifacts in Your library.
6. **Scheduled + workspaces + Templates** (7.13).

## 11. Testing

- Unit (Vitest): prompt assembly order, storage read/write/migrate, path
  traversal guard, permission-mode gate, edit_file exact-match rules,
  memory tools, connectors.json parsing and secret placeholder rewrite,
  web_fetch private-address refusal, artifact iframe sandbox attributes.
- Integration: a mock provider (AI SDK test model) driving the tool loop
  end to end without network.
- E2E smoke (Playwright `_electron`): launch, send message with mock
  provider, switch theme, open each settings page, run one Code-mode edit
  with approval.
- Manual: real Ollama/OpenAI/Anthropic keys supplied by the user at run
  time (never committed).

## 12. Left to the builder

- Exact lookalike font choice (via visual comparison).
- Component-level spacing details not covered by tokens (match by eye
  against screenshots).
- Retrieval strategy details for project knowledge overflow.
- Logo design.
- Exact IPC channel names, store shapes, file layout inside `src/`.

## Appendix A — verified colour and size tokens

Source: Claude desktop app 19.28495.1.0, `ion-dist.asar` stylesheet, read
2026-12-18. Values only; no code copied.

Brand
- clay `#d97757`; clay-emphasized `#ba5b3c`; brand icon `#c6613f`
- brand fill = clay-emphasized; brand fill hover = clay

Gray scale (light-mode order; dark mode mirrors it: neutral-N in dark =
gray-(900−N))
- 0 `#fff`, 10 `#fcfcfc`, 20 `#f9f9f9`, 30 `#f6f6f6`, 40 `#f3f3f3`,
  50 `#efefef`, 60 `#ececec`, 70 `#e9e9e9`, 80 `#e6e6e6`, 90 `#e3e3e3`,
  100 `#e0e0e0`, 150 `#d1d1d1`, 200 `#c2c2c2`, 250 `#b3b3b3`,
  300 `#a4a4a4`, 350 `#959595`, 400 `#878787`, 450 `#797979`,
  500 `#6b6b6b`, 550 `#5e5e5e`, 600 `#515151`, 650 `#444`, 700 `#383838`,
  750 `#2c2c2c`, 800 `#202020`, 810 `#1e1e1e`, 820 `#1c1c1c`,
  830 `#1a1a1a`, 840 `#181818`, 850 `#151515`, 860 `#131313`,
  870 `#111`, 880 `#0f0f0f`, 890 `#0d0d0d`, 900 `#0b0b0b`

Surfaces (default theme)
- Light: surface-0 gray-20 `#f9f9f9`; surface-1/2/3 `#fff`; popover `#fff`;
  sidebar `#fafafa`; wash ink `#000`
- Dark: surface-1 `#191919`; surface-2/3 `#1f1f1f`; popover `#303030`;
  sidebar `#1f1f1f`; wash ink `#fff`

Text
- primary = neutral-900 (light `#0b0b0b`, dark `#fff`)
- secondary = neutral-600 (light `#515151`, dark `#a4a4a4`)
- muted = neutral-400 (light `#878787`, dark `#6b6b6b`)

Fills
- Light: primary `#191919` (hover `#3c3c3c`); secondary `#0000000d`
  (hover `#00000013`); ghost hover `#0000000d`; ghost selected `#0000001a`;
  disabled `#00000006`; dot `#257de0`
- Dark: primary gray-50 `#efefef` (hover `#d7d7d7`); secondary `#ffffff26`
  (hover `#ffffff37`); ghost hover `#ffffff13`; ghost selected `#ffffff26`;
  disabled `#ffffff0d`
- Card fill = wash ink at 3% (hover 5.5%); border = neutral-900 at 10%
  alpha; composer ring = wash ink 12% (light) / 8% (dark)

Status backgrounds (light): accent `#e5effb`, danger `#fbe8e8`,
success `#def2e0`, warning `#fff6e3`; borders accent `#bad6f5`,
danger `#f4c2c2`, success `#a9ddaf`, warning `#fee3a7`.

Sizes
- radius 0.5rem; composer radius 0.875rem; control height 2rem; nested
  control 1.375rem; icon 1.25rem; padding xs/sm/md/lg/xl =
  0.375/0.5/0.75/1/1.5rem; gap xs/sm = 0.5/0.75rem
- font sizes: caption 0.75, footnote 0.8125, code 0.8125, body 0.875,
  prose 0.9375, heading 0.9375, title 1.375, page title 1.5,
  display 1.75 (rem)
- weights: regular 400, medium 500, semibold 580, bold 600; body 400,
  control 435, header 520

Shadows
- popover light `0 8px 24px #0000001f, 0 2px 6px #00000014`;
  dark `0 8px 24px #00000052, 0 2px 6px #0003`

One palette covers Chat and Code: the same bundle contains the full chat UI
(routes `/new`, `/recents`, `/projects`, `/project/…`, `/settings/*`;
344 `ChatComposer` references), and none of the older warm "cream" values
(`#faf9f5`, `#f5f4ed`, `#262624`, `#30302e`) appear in it (checked
2026-12-18).

Not yet verified: accent/danger/success scale hexes (`--cds-role-*` →
colour scales). Builder extracts them from the same stylesheet before
Phase 1 UI work (values only, extraction script stays outside the repo).
