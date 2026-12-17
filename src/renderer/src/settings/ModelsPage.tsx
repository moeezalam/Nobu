import { Plus } from 'lucide-react'
import { nanoid } from 'nanoid'
import { useEffect, useState } from 'react'
import type { ModelRef } from '@shared/types'
import { Button } from '../components/ui'
import { nobu } from '../lib/api'
import { useProviders } from '../state/providers'
import { useSettings } from '../state/settings'
import { Field, inputClass, PageTitle } from './fields'
import { ProviderCard } from './ProviderCard'

const BUILT_IN = new Set(['anthropic', 'openai', 'google', 'openrouter', 'ollama', 'lmstudio', 'mock'])

function AddProvider({ onDone }: { onDone: () => void }) {
  const setViews = useProviders((s) => s.set)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="rounded-2xl border border-dashed border-line p-4"
      onSubmit={(e) => {
        e.preventDefault()
        const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'custom'}-${nanoid(4)}`
        void (async () => {
          try {
            let views = await nobu().providers.save({ id, kind: 'openai-compatible', name: name.trim(), baseURL: url.trim(), enabled: true, models: [] })
            if (key.trim()) views = await nobu().providers.setKey(id, key.trim())
            setViews(views)
            onDone()
          } catch (err) {
            setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err))
          }
        })()
      }}
    >
      <h2 className="text-heading font-semibold text-ink">Add an OpenAI-compatible provider</h2>
      <Field label="Name">
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Groq, Together, my server" className={inputClass} />
      </Field>
      <Field label="Base URL" hint="Usually ends in /v1">
        <input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.example.com/v1" className={inputClass} />
      </Field>
      <Field label="API key (optional)">
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} className={inputClass} />
      </Field>
      {error && <p className="text-footnote text-ink-danger">{error}</p>}
      <div className="mt-2 flex gap-2">
        <Button type="submit" variant="primary" disabled={!name.trim() || !url.trim()}>
          Add provider
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </form>
  )
}

export function ModelsPage() {
  const views = useProviders((s) => s.views)
  const load = useProviders((s) => s.load)
  const setViews = useProviders((s) => s.set)
  const defaultModel = useSettings((s) => s.settings?.defaultModel ?? null)
  const updateSettings = useSettings((s) => s.update)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    void load().catch(() => {})
  }, [load])

  const isDefault = (ref: ModelRef) => defaultModel?.providerId === ref.providerId && defaultModel.modelId === ref.modelId

  return (
    <div>
      <PageTitle>Models</PageTitle>
      <p className="-mt-3 mb-6 text-body text-ink-2">
        Connect cloud providers with an API key, or run models locally with Ollama or LM Studio. Use “Refresh models” to load the list.
      </p>
      <div className="flex flex-col gap-4">
        {views.map((p) => (
          <ProviderCard
            key={p.id + (p.baseURL ?? '')}
            provider={p}
            removable={!BUILT_IN.has(p.id)}
            isDefault={isDefault}
            onViews={setViews}
            onSetDefault={(ref) => void updateSettings({ defaultModel: ref })}
          />
        ))}
        {adding ? (
          <AddProvider onDone={() => setAdding(false)} />
        ) : (
          <Button className="w-fit" onClick={() => setAdding(true)}>
            <Plus size={15} /> Add provider
          </Button>
        )}
      </div>
    </div>
  )
}
