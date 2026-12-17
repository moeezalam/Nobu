import { Check, ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Link } from 'react-router'
import { effectiveCapabilities } from '@shared/capabilities'
import type { ModelRef, ProviderView } from '@shared/types'
import { usableProviders } from '../state/providers'
import { menuContentClass, menuItemClass } from './ui'

function Badge({ children }: { children: string }) {
  return <span className="rounded-full border border-line px-1.5 text-[0.6875rem] leading-4 text-ink-2">{children}</span>
}

export function modelLabel(providers: ProviderView[], ref: ModelRef | null): string | null {
  if (!ref) return null
  const p = providers.find((x) => x.id === ref.providerId)
  return p?.models.find((m) => m.id === ref.modelId)?.label ?? ref.modelId
}

export function ModelPicker({
  value,
  providers,
  onChange
}: {
  value: ModelRef | null
  providers: ProviderView[]
  onChange: (ref: ModelRef) => void
}) {
  const groups = usableProviders(providers)
  const label = modelLabel(providers, value)

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={label ? `Model: ${label}` : 'Choose model'}
          className="inline-flex h-8 max-w-56 items-center gap-1 rounded-nobu px-2 text-footnote text-ink-2 hover:bg-ghost-hover hover:text-ink data-[state=open]:bg-ghost-hover"
        >
          <span className="truncate">{label ?? 'Choose model'}</span>
          <ChevronDown size={14} className="shrink-0" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" side="top" sideOffset={6} className={`${menuContentClass} max-h-[60vh] w-72 overflow-y-auto`}>
          {groups.length === 0 && (
            <div className="flex flex-col items-start gap-1 px-2 py-2">
              <span className="text-body text-ink">No models yet</span>
              <span className="text-footnote text-ink-2">Add an API key or start Ollama / LM Studio.</span>
              <DropdownMenu.Item asChild className="mt-1 rounded-md text-body font-medium text-ink-accent outline-none data-[highlighted]:underline">
                <Link to="/settings/models">Set up models</Link>
              </DropdownMenu.Item>
            </div>
          )}
          {groups.map((p, gi) => (
            <DropdownMenu.Group key={p.id}>
              {gi > 0 && <DropdownMenu.Separator className="my-1 h-px bg-line" />}
              <DropdownMenu.Label className="px-2 pb-1 pt-1.5 text-caption font-medium text-ink-3">{p.name}</DropdownMenu.Label>
              {p.models.map((m) => {
                const caps = effectiveCapabilities(m)
                const selected = value?.providerId === p.id && value.modelId === m.id
                return (
                  <DropdownMenu.Item
                    key={m.id}
                    onSelect={() => onChange({ providerId: p.id, modelId: m.id })}
                    className={`${menuItemClass} h-auto min-h-8 py-1.5`}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{m.label}</span>
                      {(caps.vision || caps.tools || caps.reasoning) && (
                        <span className="mt-0.5 flex gap-1">
                          {caps.vision && <Badge>Vision</Badge>}
                          {caps.tools && <Badge>Tools</Badge>}
                          {caps.reasoning && <Badge>Reasoning</Badge>}
                        </span>
                      )}
                    </span>
                    {selected && <Check size={15} className="shrink-0 text-ink-2" />}
                  </DropdownMenu.Item>
                )
              })}
            </DropdownMenu.Group>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
