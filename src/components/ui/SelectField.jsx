import { forwardRef } from 'react'
import { cn } from '../../utils/cn'

/**
 * Standardized accessible select dropdown matching InputField visual tokens.
 */
export const SelectField = forwardRef(function SelectField(
  {
    id,
    label,
    error,
    hint,
    required = false,
    className,
    selectClassName,
    children,
    ...props
  },
  ref
) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]"
        >
          {label}
          {required && (
            <span className="ml-1 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <select
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(
          'block h-10 w-full rounded-lg border bg-white px-3 text-sm text-[#17243A] transition-colors duration-150 focus:outline-none focus:ring-2',
          error
            ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
            : 'border-[#E2E8F0] focus:border-[#101B2D] focus:ring-[#101B2D]/15',
          selectClassName
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-[#64748B]">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
