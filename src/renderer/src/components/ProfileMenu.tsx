import { Monitor, Moon, Settings as SettingsIcon, Sun } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useNavigate } from 'react-router'
import type { ThemeMode } from '@shared/types'
import { useSettings } from '../state/settings'
import { menuContentClass, menuItemClass, MenuItem } from './ui'

const THEMES: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'system', label: 'System', icon: Monitor }
]

export function ProfileMenu() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const navigate = useNavigate()
  const name = settings?.profile.fullName || settings?.profile.callName || 'You'
  const initial = name.trim().charAt(0).toUpperCase() || 'Y'

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Profile and settings"
          className="flex h-11 w-full items-center gap-2.5 rounded-nobu px-2 text-left hover:bg-ghost-hover data-[state=open]:bg-ghost-hover"
        >
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-footnote font-semibold text-on-primary">
            {initial}
          </span>
          <span className="truncate text-body font-medium text-ink">{name}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="start" sideOffset={6} className={menuContentClass} style={{ width: 'var(--radix-dropdown-menu-trigger-width)' }}>
          <MenuItem onSelect={() => void navigate('/settings/general')}>
            <SettingsIcon size={15} /> Settings
          </MenuItem>
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger className={menuItemClass}>
              <Sun size={15} /> Theme
            </DropdownMenu.SubTrigger>
            <DropdownMenu.Portal>
              <DropdownMenu.SubContent sideOffset={6} className={menuContentClass}>
                <DropdownMenu.RadioGroup
                  value={settings?.appearance.theme ?? 'system'}
                  onValueChange={(v) => void update({ appearance: { theme: v as ThemeMode } })}
                >
                  {THEMES.map(({ mode, label, icon: Icon }) => (
                    <DropdownMenu.RadioItem key={mode} value={mode} className={`${menuItemClass} data-[state=checked]:font-medium`}>
                      <Icon size={15} /> {label}
                      <DropdownMenu.ItemIndicator className="ml-auto text-ink-2">✓</DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.SubContent>
            </DropdownMenu.Portal>
          </DropdownMenu.Sub>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
