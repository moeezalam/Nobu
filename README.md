# Nobu

Nobu is an open-source desktop chat app that works with any model: cloud APIs
(Anthropic, OpenAI, Google, OpenRouter) or local models (Ollama, LM Studio, any
OpenAI-compatible server). MIT licensed.

## Develop

```
npm install
npm run dev
```

If `npx electron --version` fails after install, the Electron binary download
was skipped; run `node node_modules/electron/install.js`.

Other scripts: `npm test`, `npm run typecheck`, `npm run build`, `npm run e2e`.
