import { forwardRef } from 'react'

export const Input = forwardRef(function Input({ className = '', ...props }, ref) {
  return (
    <input
      ref={ref}
      className={`
        w-full
        min-h-[52px]
        rounded-lg
        border
        border-border
        bg-background
        px-4
        py-3.5
        text-sm
        text-text-primary
        outline-none
        transition-all
        duration-200
        placeholder:text-text-muted
        focus:border-primary
        focus:ring-4
        focus:ring-primary/10
        ${className}
      `}
      {...props}
    />
  );
})
