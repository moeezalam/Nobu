import { useState } from 'react'
import { useSettings } from '../state/settings'
import { Field, inputClass, PageTitle, Toggle } from './fields'

export function GeneralPage() {
  const settings = useSettings((s) => s.settings)!
  const update = useSettings((s) => s.update)
  const [fullName, setFullName] = useState(settings.profile.fullName)
  const [callName, setCallName] = useState(settings.profile.callName)
  const [instructions, setInstructions] = useState(settings.personalInstructions)
  const [saved, setSaved] = useState(false)

  const saveProfile = () => {
    if (fullName !== settings.profile.fullName || callName !== settings.profile.callName) {
      void update({ profile: { fullName: fullName.trim(), callName: callName.trim() } })
    }
  }

  return (
    <div>
      <PageTitle>General</PageTitle>
      <section className="divide-y divide-line">
        <Field label="Full name">
          <input aria-label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} onBlur={saveProfile} className={inputClass} />
        </Field>
        <Field label="What should Nobu call you?">
          <input aria-label="What should Nobu call you?" value={callName} onChange={(e) => setCallName(e.target.value)} onBlur={saveProfile} className={inputClass} />
        </Field>
        <Field
          label="Personal instructions"
          hint={saved ? 'Saved' : 'Nobu follows these in every chat. Your preferences, background, how you like answers.'}
        >
          <textarea
            aria-label="Personal instructions"
            rows={6}
            value={instructions}
            onChange={(e) => {
              setInstructions(e.target.value)
              setSaved(false)
            }}
            onBlur={() => {
              if (instructions === settings.personalInstructions) return
              void update({ personalInstructions: instructions }).then(() => setSaved(true))
            }}
            placeholder="e.g. I'm a computer engineering student. Explain with short examples."
            className="w-full resize-y rounded-nobu border border-line bg-surface-1 p-3 text-body text-ink outline-none placeholder:text-ink-3 focus:border-accent"
          />
        </Field>
        <div className="flex items-center justify-between py-4">
          <div>
            <div className="text-body font-medium text-ink">Notifications</div>
            <div className="text-footnote text-ink-3">Show a notification when a reply finishes while Nobu is in the background.</div>
          </div>
          <Toggle label="Notifications" checked={settings.notifications} onChange={(v) => void update({ notifications: v })} />
        </div>
      </section>
    </div>
  )
}
