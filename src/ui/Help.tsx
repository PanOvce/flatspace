import { useTranslation } from 'react-i18next'
import { useRegistry } from '@/core'
import { Button, Dialog, Icon } from './controls'

export function Help() {
  const { t } = useTranslation()
  const actions = useRegistry('actions')
  const tools = useRegistry('tools')
  return (
    <Dialog
      title={t('ui:help')}
      trigger={
        <Button className="px-2!" aria-label={t('ui:help')} title={t('ui:help')}>
          <Icon name="help" />
        </Button>
      }
    >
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
      <p className="mt-3">
        <strong>{t('ui:touch')} </strong>
        {t('ui:hints.touch')}
      </p>
    </Dialog>
  )
}
