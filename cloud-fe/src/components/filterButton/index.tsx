import React, { HTMLAttributes } from 'react'

interface FilterButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean
}

const FilterButton = ({
  active,
  onClick,
  children,
  ...props
}: FilterButtonProps) => {
  const activeClassName =
    'bg-primary-cta text-primary-cta border-accent-light text-accent-silver rounded-sm border p-1'
  const iddleClassName =
    'bg-secondary-dark text-accent-silver border-accent-silver rounded-sm border p-1'
  return (
    <button
      onClick={onClick}
      {...props}
      className={`px-3 py-1 ${active ? activeClassName : iddleClassName}`}
    >
      {children}
    </button>
  )
}

export default FilterButton
