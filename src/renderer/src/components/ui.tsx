import { AlertDialog, DropdownMenu, Tooltip } from 'radix-ui'
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tooltip?: boolean; size?: 'sm' | 'md' }

/** Square ghost button with an accessible label and optional tooltip. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, tooltip = true, size = 'md', className, children, ...rest },
  ref
) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cx(
        'no-drag inline-flex shrink-0 items-center justify-center rounded-nobu text-ink-2 transition-colors hover:bg-ghost-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40',
        size === 'md' ? 'size-8' : 'size-6',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
  if (!tooltip) return button
  return (
    <Tooltip.Provider delayDuration={500}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{button}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="bottom"
            sideOffset={6}
            className="z-50 rounded-md bg-primary px-2 py-1 text-caption text-on-primary shadow-popover"
          >
            {label}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
})

export const menuContentClass =
  'z-50 min-w-48 rounded-xl border border-line bg-popover p-1 text-body text-ink shadow-popover outline-none'
export const menuItemClass =
  'flex h-8 cursor-default select-none items-center gap-2 rounded-lg px-2 outline-none data-[highlighted]:bg-ghost-hover data-[disabled]:opacity-40'

export function MenuContent({ children, align = 'start', side }: { children: ReactNode; align?: 'start' | 'end'; side?: 'top' | 'bottom' | 'right' }) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content align={align} side={side} sideOffset={4} className={menuContentClass}>
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  )
}

export function MenuItem({
  children,
  onSelect,
  danger
}: {
  children: ReactNode
  onSelect: () => void
  danger?: boolean
}) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className={cx(menuItemClass, danger && 'text-ink-danger')}>
      {children}
    </DropdownMenu.Item>
  )
}

export function Button({
  variant = 'secondary',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-nobu px-3 text-body font-medium transition-colors disabled:opacity-40',
        variant === 'primary' && 'bg-primary text-on-primary hover:bg-primary-hover',
        variant === 'secondary' && 'bg-secondary text-ink hover:bg-secondary-hover',
        variant === 'danger' && 'bg-danger text-white hover:opacity-90',
        variant === 'ghost' && 'text-ink-2 hover:bg-ghost-hover hover:text-ink',
        className
      )}
      {...rest}
    />
  )
}

/** Confirmation for destructive actions. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(26rem,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-popover p-5 shadow-popover">
          <AlertDialog.Title className="text-heading font-semibold text-ink">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-body text-ink-2">{description}</AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button>Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="danger" onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
