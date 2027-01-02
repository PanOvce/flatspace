import type { InputHTMLAttributes, Ref, SelectHTMLAttributes } from 'react'

const FIELD =
  'rounded-lg px-2 py-1.5 outline-offset-1 focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-45 aria-[invalid=false]:bg-fill aria-[invalid=true]:bg-danger-soft aria-[invalid=false]:outline-accent aria-[invalid=true]:outline-danger'

type InputProps = InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }

/** For text and numbers. Checkboxes, sliders and files stay plain `<input>`s. */
export const Input = ({
  className = '',
  'aria-invalid': invalid = false,
  ...props
}: InputProps) => <input {...props} aria-invalid={invalid} className={`${FIELD} ${className}`} />

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>

export const Select = ({ className = '', ...props }: SelectProps) => (
  <select
    {...props}
    className={`cursor-pointer rounded-lg bg-fill px-2 py-2 outline-offset-1 hover:bg-fill-strong focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
  />
)
