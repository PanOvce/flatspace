import { useTranslation } from 'react-i18next'
import { useRegistry } from '@/core'
import { Button, Dialog, Icon, useTouch } from './controls'

export function Help() {
  const { t } = useTranslation()
  const touch = useTouch()
  const title = t(touch ? 'ui:touchHelp' : 'ui:help')
  const actions = useRegistry('actions')
  const tools = useRegistry('tools')
  return (
    <Dialog
      title={title}
      trigger={
        <Button className="px-2!" aria-label={title} title={title}>
          <Icon name="help" />
        </Button>
      }
    >
      {touch ? (
        <p>{t('ui:hints.touch')}</p>
      ) : (
        <>
          <dl>
            {[...actions, ...tools].map(
              ({ id, label, shortcut }) =>
                shortcut && (
                  <div key={id} className="flex justify-between border-line border-b py-1.5">
                    <dt>{t(label)}</dt>
                    <dd>
                      <kbd>{shortcut.replace('mod', t('ui:modifier')).toUpperCase()}</kbd>
                    </dd>
                  </div>
                ),
            )}
          </dl>
          {(['plan', 'walk', 'fly'] as const).map((mode) => (
            <p key={mode} className="mt-3">
              <strong>{t(`ui:modes.${mode}`)} </strong>
              {t(`ui:hints.${mode}`)}
            </p>
          ))}
        </>
      )}
    </Dialog>
  )
}
