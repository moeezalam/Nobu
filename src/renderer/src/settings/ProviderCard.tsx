import { CheckCircle2, Plus, RefreshCw, Trash2, XCircle } from 'lucide-react'
import { useState } from 'react'
import type { ProviderTestResult } from '@shared/api'
import { effectiveCapabilities } from '@shared/capabilities'
import type { ModelCapabilities, ModelInfo, ModelRef, ProviderView } from '@shared/types'
import { Button, cx, IconButton } from '../components/ui'
import { nobu } from '../lib/api'
import { Toggle, inputClass } from './fields'

const KIND_LABEL: Record<ProviderView['kind'], string> = {
  anthropic: 'Anthropic API',
  openai: 'OpenAI API',
  google: 'Google Gemini API',
  'openai-compatible': 'OpenAI-compatible server',
  ollama: 'Local models via Ollama',
  mock: 'Offline test model'
}

const CAPS: (keyof Pick<ModelCapabilities, 'vision' | 'tools' | 'reasoning'>)[] = ['vision', 'tools', 'reasoning']

export function ProviderCard({
  provider,
  isDefault,
  onViews,
  onSetDefault,
  removable
}: {
  provider: ProviderView
  isDefault: (ref: ModelRef) => boolean
  onViews: (views: ProviderView[]) => void
  onSetDefault: (ref: ModelRef) => void
  removable: boolean
}) {
  const [key, setKey] = useState('')
  const [replacingKey, setReplacingKey] = useState(false)
  const [baseURL, setBaseURL] = useState(provider.baseURL ?? '')
  const [status, setStatus] = useState<ProviderTestResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [newModel, setNewModel] = useState('')
  const showKey = provider.needsKey || provider.kind === 'openai-compatible'
  const showBaseURL = provider.kind === 'openai-compatible' || provider.kind === 'ollama'
  const titleId = `provider-${provider.id}`

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err))
    } finally {
      setBusy(false)
    }
  }

  const save = (next: ProviderView) =>
    act(async () => {
      const { hasKey: _h, needsKey: _n, ...config } = next
      onViews(await nobu().providers.save(config))
    })

  const setModels = (models: ModelInfo[]) => save({ ...provider, models })

  const toggleCap = (m: ModelInfo, cap: (typeof CAPS)[number]) => {
    const current = effectiveCapabilities(m)[cap]
    const override = { ...m.override, [cap]: !current }
    if (override[cap] === m.capabilities[cap]) delete override[cap]
    void setModels(provider.models.map((x) => (x.id === m.id ? { ...x, override: Object.keys(override).length ? override : undefined } : x)))
  }

  return (
    <section aria-labelledby={titleId} className="rounded-2xl border border-line bg-surface-1 p-4">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-heading font-semibold text-ink">
            {provider.name}
          </h2>
          <p className="text-footnote text-ink-3">{KIND_LABEL[provider.kind]}</p>
        </div>
        {removable && (
          <IconButton label={`Remove ${provider.name}`} onClick={() => void act(async () => onViews(await nobu().providers.remove(provider.id)))}>
            <Trash2 size={16} />
          </IconButton>
        )}
        <Toggle label={`Enable ${provider.name}`} checked={provider.enabled} onChange={(enabled) => void save({ ...provider, enabled })} />
      </header>

      {showKey && (
        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor={`${titleId}-key`} className="text-footnote font-medium text-ink-2">
            API key{!provider.needsKey && ' (optional)'}
          </label>
          {provider.hasKey && !replacingKey ? (
            <div className="flex items-center gap-2">
              <span className="flex h-9 flex-1 items-center rounded-nobu border border-line bg-secondary px-3 font-mono text-body tracking-widest text-ink-2">
                ••••••••
              </span>
              <Button onClick={() => setReplacingKey(true)}>Replace</Button>
              <Button variant="ghost" onClick={() => void act(async () => onViews(await nobu().providers.setKey(provider.id, null)))}>
                Remove
              </Button>
            </div>
          ) : (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!key.trim()) return
                void act(async () => {
                  onViews(await nobu().providers.setKey(provider.id, key.trim()))
                  setKey('')
                  setReplacingKey(false)
                })
              }}
            >
              <input
                id={`${titleId}-key`}
                aria-label={`${provider.name} API key`}
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="Paste your key"
                className={inputClass}
              />
              <Button type="submit" variant="primary" disabled={!key.trim() || busy}>
                Save key
              </Button>
            </form>
          )}
          <span className="text-caption text-ink-3">Stored encrypted on this computer. Sent only to {provider.name}.</span>
        </div>
      )}

      {showBaseURL && (
        <div className="mt-4 flex flex-col gap-1.5">
          <label htmlFor={`${titleId}-url`} className="text-footnote font-medium text-ink-2">
            Server URL
          </label>
          <input
            id={`${titleId}-url`}
            value={baseURL}
            onChange={(e) => setBaseURL(e.target.value)}
            onBlur={() => baseURL.trim() !== (provider.baseURL ?? '') && void save({ ...provider, baseURL: baseURL.trim() })}
            className={inputClass}
          />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button disabled={busy} onClick={() => void act(async () => setStatus(await nobu().providers.test(provider.id)))}>
          Test connection
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            void act(async () => {
              onViews(await nobu().providers.refreshModels(provider.id))
              setStatus(null)
            })
          }
        >
          <RefreshCw size={14} className={cx(busy && 'animate-spin')} /> Refresh models
        </Button>
        {status?.ok && (
          <span className="inline-flex items-center gap-1 text-footnote text-ink-success">
            <CheckCircle2 size={14} /> Connected — {status.modelCount} model{status.modelCount === 1 ? '' : 's'}
          </span>
        )}
        {status && !status.ok && (
          <span className="inline-flex items-start gap-1 text-footnote text-ink-danger">
            <XCircle size={14} className="mt-0.5 shrink-0" /> <span>{status.error}</span>
          </span>
        )}
      </div>
      {error && <p className="mt-2 text-footnote text-ink-danger">{error}</p>}

      {provider.models.length > 0 && (
        <table className="mt-4 w-full text-footnote">
          <thead>
            <tr className="text-left text-caption text-ink-3">
              <th className="pb-1 font-medium">Model</th>
              {CAPS.map((c) => (
                <th key={c} className="w-20 pb-1 text-center font-medium capitalize">
                  {c}
                </th>
              ))}
              <th className="w-28 pb-1" />
            </tr>
          </thead>
          <tbody>
            {provider.models.map((m) => {
              const caps = effectiveCapabilities(m)
              const ref = { providerId: provider.id, modelId: m.id }
              return (
                <tr key={m.id} className="border-t border-line">
                  <td className="max-w-0 truncate py-1.5 pr-2 text-ink" title={m.id}>
                    {m.label}
                  </td>
                  {CAPS.map((c) => (
                    <td key={c} className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`${m.label} ${c}`}
                        checked={caps[c]}
                        onChange={() => toggleCap(m, c)}
                        className="size-4 accent-[var(--nobu-fill-accent)]"
                      />
                    </td>
                  ))}
                  <td className="text-right">
                    {isDefault(ref) ? (
                      <span className="text-caption text-ink-3">Default</span>
                    ) : (
                      <button type="button" onClick={() => onSetDefault(ref)} className="text-caption text-ink-accent hover:underline">
                        Set as default
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const id = newModel.trim()
          if (!id || provider.models.some((m) => m.id === id)) return
          setNewModel('')
          void setModels([...provider.models, { id, label: id, capabilities: { vision: false, tools: false, reasoning: false }, manual: true }])
        }}
      >
        <input
          aria-label={`Add a model to ${provider.name}`}
          value={newModel}
          onChange={(e) => setNewModel(e.target.value)}
          placeholder="Add a model by id"
          className={`${inputClass} h-8`}
        />
        <Button type="submit" variant="ghost" disabled={!newModel.trim()}>
          <Plus size={14} /> Add
        </Button>
      </form>
    </section>
  )
}
