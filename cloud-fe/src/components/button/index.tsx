import { ButtonHTMLAttributes } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  extraClasses?: string
}

const Button = ({ children, extraClasses, ...props }: ButtonProps) => {
  return (
    <button
      className={`btn-primary w-full rounded-lg text-lg font-semibold transition-transform duration-200 ${extraClasses || ''} `}
      {...props}
    >
      {children}
    </button>
  )
}

export default Button
