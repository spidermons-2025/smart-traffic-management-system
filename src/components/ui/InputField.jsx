import { forwardRef } from 'react'
import { cn } from '../../utils/cn'
import { useLanguage } from '../../context/useLanguage'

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
    placeholder,
    ...props
  },
  ref
) {
  const { tLabel } = useLanguage()
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]"
        >
          {typeof label === 'string' ? tLabel(label) : label}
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
          placeholder={typeof placeholder === 'string' ? tLabel(placeholder) : placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(
            'clay-inset block h-10 w-full text-sm text-[#17243A] placeholder:text-slate-400 transition-all duration-150 focus:outline-none',
            LeftIcon ? 'pl-9' : 'pl-3.5',
            rightElement ? 'pr-10' : 'pr-3.5',
            error
              ? 'border-red-400 focus:border-red-500'
              : 'border-slate-200/80 focus:border-[#101B2D]',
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
          {typeof error === 'string' ? tLabel(error) : error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-slate-500">
          {typeof hint === 'string' ? tLabel(hint) : hint}
        </p>
      ) : null}
    </div>
  )
})
