import { RadioGroup } from 'radix-ui'
import type { FontSlot } from '@shared/api'
import type { ChatFont, ThemeMode, UiScale } from '@shared/types'
import { Button } from '../components/ui'
import { nobu } from '../lib/api'
import { useSettings } from '../state/settings'
import { Field, PageTitle, Segmented } from './fields'

const FONTS: { value: ChatFont; label: string; sample: string }[] = [
  { value: 'default', label: 'Default', sample: 'var(--nobu-font-serif)' },
  { value: 'system', label: 'Match system', sample: 'system-ui' },
  { value: 'dyslexic', label: 'Dyslexic-friendly', sample: '"OpenDyslexic"' },
  { value: 'atkinson', label: 'Atkinson Hyperlegible', sample: '"Atkinson Hyperlegible Next"' }
]

const SLOTS: { slot: FontSlot; label: string }[] = [
  { slot: 'sans', label: 'Interface font' },
  { slot: 'serif', label: 'Reply font' },
  { slot: 'mono', label: 'Code font' }
]

const fileName = (p: string) => p.split(/[\\/]/).pop() ?? p

export function AppearancePage() {
  const settings = useSettings((s) => s.settings)!
  const update = useSettings((s) => s.update)
  const replace = useSettings((s) => s.replace)
  const a = settings.appearance

  return (
    <div>
      <PageTitle>Appearance</PageTitle>
      <section className="divide-y divide-line">
        <Field label="Theme">
          <Segmented<ThemeMode>
            label="Theme"
            value={a.theme}
            onChange={(theme) => void update({ appearance: { theme } })}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' }
            ]}
          />
        </Field>
        <Field label="Interface size">
          <Segmented<UiScale>
            label="Interface size"
            value={a.uiScale}
            onChange={(uiScale) => void update({ appearance: { uiScale } })}
            options={[
              { value: 0.9, label: '90%' },
              { value: 1, label: '100%' },
              { value: 1.1, label: '110%' },
              { value: 1.25, label: '125%' }
            ]}
          />
        </Field>
        <Field label="Chat font">
          <RadioGroup.Root
            aria-label="Chat font"
            value={a.chatFont}
            onValueChange={(v) => void update({ appearance: { chatFont: v as ChatFont } })}
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {FONTS.map((f) => (
              <RadioGroup.Item
                key={f.value}
                value={f.value}
                className="flex flex-col items-start gap-1 rounded-xl border border-line p-3 text-left hover:bg-ghost-hover data-[state=checked]:border-accent data-[state=checked]:bg-bg-accent"
              >
                <span className="text-title leading-none text-ink" style={{ fontFamily: f.sample }}>
                  Aa
                </span>
                <span className="text-footnote text-ink-2">{f.label}</span>
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
        </Field>
        <Field label="Custom fonts" hint="Use any .woff2, .woff, .ttf or .otf file from your computer. It is copied into Nobu's data folder.">
          <div className="flex flex-col gap-2">
            {SLOTS.map(({ slot, label }) => {
              const current = a.customFonts[slot]
              return (
                <div key={slot} className="flex items-center gap-3">
                  <span className="w-32 text-footnote text-ink-2">{label}</span>
                  <span className="min-w-0 flex-1 truncate text-footnote text-ink">{current ? fileName(current) : 'Built-in'}</span>
                  <Button onClick={() => void nobu().files.importFont(slot).then(replace)}>Choose file…</Button>
                  {current && (
                    <Button variant="ghost" onClick={() => void update({ appearance: { customFonts: { [slot]: '' } } })}>
                      Reset
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </Field>
      </section>
    </div>
  )
}
