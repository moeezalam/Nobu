# Nobu

[![CI](https://github.com/moeezalam/Nobu/actions/workflows/ci.yml/badge.svg)](https://github.com/moeezalam/Nobu/actions/workflows/ci.yml)

Nobu is an open-source desktop chat app that works with any model: cloud APIs
(Anthropic, OpenAI, Google, OpenRouter, any OpenAI-compatible service) or local
models (Ollama, LM Studio). MIT licensed.

## Download

Windows x64 builds are on the [latest release](https://github.com/moeezalam/Nobu/releases/latest):
`Nobu-Setup-<version>.exe` installs Nobu, `Nobu-<version>-portable.exe` runs without installing.
The builds are not code-signed, so Windows SmartScreen may warn on first run.

## Develop

```
npm install
npm run dev
```

If `npx electron --version` fails after install, the Electron binary download
was skipped; run `node node_modules/electron/install.js`.

| Script | What it does |
|---|---|
| `npm run dev` | Run the app with hot reload |
| `npm test` | Unit and component tests (Vitest) |
| `npm run typecheck` | TypeScript checks for main and renderer |
| `npm run build` | Production build into `out/` |
| `npm run e2e` | Build, then drive the real app with Playwright |
| `npm run dist:win` | Build the Windows installer and portable app into `dist/` |

## Connecting models

Open **Settings → Models** (Ctrl+,):

- **Cloud providers** (Anthropic, OpenAI, Google, OpenRouter): paste an API key,
  switch the provider on, then **Refresh models**. Keys are encrypted with the
  operating system's secure storage and are only ever sent to that provider.
- **Ollama**: install Ollama, pull a model (for example `ollama pull llama3.2:3b`),
  then **Refresh models** on the Ollama card.
- **LM Studio**: start its local server (default `http://localhost:1234/v1`), then
  **Refresh models**.
- **Anything OpenAI-compatible**: **Add provider** with its base URL and key.

Each model has Vision / Tools / Reasoning switches; Nobu guesses them from the
model name and you can correct them.

## Data

Chats, settings and attachments live in Nobu's data folder
(`%APPDATA%\Nobu` on Windows). Set `NOBU_DATA_DIR` to use another folder.
`NOBU_MOCK_PROVIDER=1` adds an offline "Mock Echo" model for testing.

## Keyboard

Ctrl+N new chat · Ctrl+K search · Ctrl+B sidebar · Ctrl+, settings · Enter send ·
Shift+Enter new line (Cmd on macOS).

## Design

Fonts are free lookalikes (Inter, Source Serif 4, JetBrains Mono) plus
Atkinson Hyperlegible Next and OpenDyslexic, all OFL. You can load your own font
files in **Settings → Appearance**.
