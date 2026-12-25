import React from 'react';
import { clsx } from 'clsx';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingClasses: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6'
};

export const Card: React.FC<CardProps> = ({
  padding = 'md',
  className,
  children,
  ...props
}) => (
  <div
    className={clsx(
      'bg-[var(--wr-surface)] border border-[var(--wr-border)] rounded-xl text-[14px] text-[var(--wr-text)] shadow-[0_1px_2px_rgba(31,27,22,0.04)]',
      paddingClasses[padding],
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={clsx(
      'flex items-center justify-between gap-3 pb-3 border-b border-[var(--wr-border)]',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className,
  children,
  ...props
}) => (
  <h3
    className={clsx('text-[16px] font-semibold text-[var(--wr-text)] leading-snug', className)}
    {...props}
  >
    {children}
  </h3>
);

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({
  className,
  children,
  ...props
}) => (
  <p
    className={clsx('text-[13px] font-normal text-[var(--wr-text-muted)]', className)}
    {...props}
  >
    {children}
  </p>
);
