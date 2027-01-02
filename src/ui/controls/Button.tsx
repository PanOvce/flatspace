import type { ButtonHTMLAttributes } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }

export function Button({ active, className = '', ...props }: Props) {
  const look = active ? 'bg-[#164f42] text-white' : 'bg-black/5 hover:bg-black/10'
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`rounded-lg px-3 py-2 font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#dc5327] disabled:cursor-not-allowed disabled:opacity-45 ${look} ${className}`}
      {...props}
    />
  )
}
