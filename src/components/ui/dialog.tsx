import * as Primitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './button'

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  onOpenAutoFocus,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  children: ReactNode
  onOpenAutoFocus?: (event: Event) => void
  className?: string
}) {
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="dialog-overlay" />
        <Primitive.Content className={['dialog-content', className].filter(Boolean).join(' ')} onOpenAutoFocus={onOpenAutoFocus}>
          <Primitive.Title className="dialog-title">{title}</Primitive.Title>
          <Primitive.Description className="muted dialog-description">
            {description}
          </Primitive.Description>
          <Primitive.Close asChild>
            <Button type="button" className="dialog-close" size="icon" variant="ghost" aria-label="Close dialog">
              <X size={18} />
            </Button>
          </Primitive.Close>
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
