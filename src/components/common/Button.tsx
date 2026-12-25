import React from 'react';
import { clsx } from 'clsx';

export type ButtonVariant = 'primary' | 'secondary' | 'espresso' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--wr-primary)] hover:bg-[var(--wr-primary-hover)] text-white border border-transparent',
  secondary:
    'bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] text-[var(--wr-text)] border border-[var(--wr-border)]',
  espresso:
    'bg-[var(--wr-espresso)] hover:bg-[var(--wr-espresso-soft)] text-[var(--wr-background)] border border-transparent',
  ghost:
    'bg-transparent hover:bg-[var(--wr-surface-muted)] text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] border border-transparent',
  danger:
    'bg-[var(--wr-danger)] hover:bg-[#B91C1C] text-white border border-transparent',
  success:
    'bg-[var(--wr-success)] hover:bg-[#166534] text-white border border-transparent'
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 text-[13px] rounded-lg',
  md: 'min-h-[44px] px-4 text-[14px] rounded-lg',
  lg: 'min-h-[48px] px-5 text-[15px] rounded-xl'
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth = false,
  className,
  children,
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-2 font-medium transition-colors cursor-pointer select-none',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wr-primary)] focus-visible:ring-offset-1',
        'disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99]',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>}
      {children}
      {rightIcon && <span className="shrink-0 inline-flex items-center">{rightIcon}</span>}
    </button>
  );
};
