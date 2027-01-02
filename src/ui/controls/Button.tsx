import type { ButtonHTMLAttributes, Ref } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>
  /** Switched on. Grey, because colour is only for what `docs/DESIGN.md` lists. */
  active?: boolean
  /** `main`: the one thing to do next. `danger`: deletes for good. */
  look?: 'plain' | 'main' | 'danger'
}

const LOOKS = {
  plain: 'bg-fill hover:bg-fill-strong',
  active: 'bg-fill-active',
  main: 'bg-accent text-white hover:bg-accent-strong',
  danger: 'bg-danger text-white hover:brightness-90',
}

export function Button({ active, look = 'plain', className = '', ...props }: Props) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45 ${LOOKS[active ? 'active' : look]} ${className}`}
      {...props}
    />
  )
}
