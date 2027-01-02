import { useTranslation } from 'react-i18next'
import { select, useEditor, useHistory, useLevel } from '@/core'
import { Button } from '@/ui/controls'
import { align, directions, inspect, regroup } from './actions'

export function Panel() {
  const { t } = useTranslation('group-align')
  const selection = useEditor((s) => s.selection)
  const busy = useHistory((s) => s.busy)
  const { grouped, expanded, canGroup, canAlign, wall, units } = inspect(useLevel(), selection)
  return (
    <div className="grid gap-2 text-sm">
      {grouped.length > 0 && (
        <>
          <p>{t(canGroup ? 'grouped' : 'count', { count: grouped.length })}</p>
          <Button
            disabled={busy}
            onClick={() => select(...expanded.map((id) => ({ kind: 'item' as const, id })))}
          >
            {t('pick')}
          </Button>
        </>
      )}
      {!canGroup && !grouped.length && <p>{t('hint')}</p>}
      <div className="grid grid-cols-2 gap-1">
        <Button disabled={busy || !canGroup} onClick={() => regroup('group')}>
          {t('group')}
        </Button>
        <Button disabled={busy || !grouped.length} onClick={() => regroup('ungroup')}>
          {t('ungroup')}
        </Button>
      </div>
      {wall && <p>{t('wall')}</p>}
      {canAlign && (
        <>
          <p>{t(units.some((u) => u.fixed) ? 'fixed' : 'align')}</p>
          <div className="grid grid-cols-3 gap-1">
            {directions.map((dir) => (
              <Button key={dir} disabled={busy} onClick={() => align(dir)}>
                {t(dir)}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
