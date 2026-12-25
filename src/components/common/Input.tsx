import React, { forwardRef } from 'react';
import { clsx } from 'clsx';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hint,
      error,
      leftIcon,
      rightElement,
      containerClassName,
      className,
      id,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? `wr-input-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);

    return (
      <div className={clsx('w-full space-y-1.5', containerClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className="block text-[12px] font-medium text-[var(--wr-text-secondary)] leading-snug"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="absolute left-3 text-[var(--wr-text-muted)] pointer-events-none inline-flex items-center">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={clsx(
              'w-full min-h-[44px] bg-[var(--wr-background)] border rounded-lg text-[14px] font-normal text-[var(--wr-text)] placeholder:text-[var(--wr-text-muted)]',
              'transition-colors focus:outline-none focus:bg-[var(--wr-surface)]',
              error
                ? 'border-[var(--wr-danger)] focus:border-[var(--wr-danger)]'
                : 'border-[var(--wr-border)] focus:border-[var(--wr-primary)]',
              leftIcon ? 'pl-10' : 'pl-3.5',
              rightElement ? 'pr-12' : 'pr-3.5',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              className
            )}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-2 flex items-center">{rightElement}</div>
          )}
        </div>
        {error ? (
          <p className="text-[12px] text-[var(--wr-danger)]">{error}</p>
        ) : hint ? (
          <p className="text-[12px] text-[var(--wr-text-muted)]">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
