import { Dialog, DropdownMenu, Tooltip } from 'radix-ui'
import { IconCheck, IconChevronDown, IconX, type Icon } from '@tabler/icons-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ActionProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: Icon; active?: boolean }
export function Action({ icon: Symbol, children, className = '', active, ...props }: ActionProps) {
  return (
    <button type="button" className={'btn ' + className + (active ? ' active' : '')} {...props}>
      {Symbol && <Symbol />}
      {children}
    </button>
  )
}
export function Tool({ label, icon, ...props }: ActionProps & { label: string; icon: Icon }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <Action aria-label={label} icon={icon} {...props} className={'tool ' + (props.className || '')} />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tip" sideOffset={6}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
export function Choice<T extends string>({
  icon: Symbol,
  value,
  items,
  change,
  label,
}: {
  icon: Icon
  value: T
  items: Record<T, string>
  change: (k: T) => void
  label: string
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="btn selector" aria-label={label}>
        <Symbol />
        {items[value]}
        <IconChevronDown size={13} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="start" sideOffset={6}>
          {(Object.keys(items) as T[]).map((key) => (
            <DropdownMenu.Item key={key} onSelect={() => change(key)}>
              {items[key]}
              {key === value && <IconCheck />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content aria-describedby={undefined} className={'dialog' + (wide ? ' wide' : '')}>
          <div className="line">
            <Dialog.Title>{title}</Dialog.Title>
            <span className="grow" />
            <Dialog.Close className="btn tool" aria-label="关闭">
              <IconX />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Blank({ icon: Symbol, children }: { icon: Icon; children: ReactNode }) {
  return (
    <div className="blank">
      <Symbol size={30} />
      {children}
    </div>
  )
}
