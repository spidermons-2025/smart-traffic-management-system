import { forwardRef } from 'react'
import { cn } from '../../utils/cn'

/**
 * Accessible form input field with label, optional right-side action/toggle,
 * helper hint, and inline validation error state.
 */
export const InputField = forwardRef(function InputField(
  {
    id,
    label,
    type = 'text',
    error,
    hint,
    leftIcon: LeftIcon,
    rightElement,
    required = false,
    className,
    inputClassName,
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
          {required && <span className="ml-1 text-red-600" aria-hidden="true">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        {LeftIcon && (
          <LeftIcon
            className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
        )}
        <input
          ref={ref}
          id={id}
          type={type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(
            'block h-10 w-full rounded-lg border bg-white text-sm text-[#17243A] placeholder:text-slate-400 transition-colors duration-150 focus:outline-none focus:ring-2',
            LeftIcon ? 'pl-9' : 'pl-3.5',
            rightElement ? 'pr-10' : 'pr-3.5',
            error
              ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
              : 'border-[#E2E8F0] focus:border-[#101B2D] focus:ring-[#101B2D]/15',
            inputClassName
          )}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2 flex items-center">{rightElement}</div>
        )}
      </div>

      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
