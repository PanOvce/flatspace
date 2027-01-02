import { Dialog as Primitive } from 'radix-ui'
import type { ReactElement, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Icon } from './Icon'

type Props = {
  title: string
  trigger: ReactElement
  children: ReactNode
  description?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function Dialog({ title, trigger, children, description, ...state }: Props) {
  const { t } = useTranslation()
  return (
    <Primitive.Root {...state}>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Primitive.Content
          {...(!description && { 'aria-describedby': undefined })}
          className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[min(26rem,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl bg-panel p-5 text-sm text-ink shadow-xl"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <Primitive.Title className="font-semibold text-lg">{title}</Primitive.Title>
            <Primitive.Close asChild>
              <Button className="px-2!" aria-label={t('ui:close')}>
                <Icon name="close" />
              </Button>
            </Primitive.Close>
          </div>
          {description && (
            <Primitive.Description className="mb-4">{description}</Primitive.Description>
          )}
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
