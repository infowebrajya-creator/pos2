import React from 'react';
import { clsx } from 'clsx';

export const Table: React.FC<React.TableHTMLAttributes<HTMLTableElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className="w-full overflow-x-auto rounded-xl border border-[var(--wr-border)] bg-[var(--wr-surface)]">
    <table className={clsx('w-full border-collapse text-left text-[14px] text-[var(--wr-text)]', className)} {...props}>
      {children}
    </table>
  </div>
);

export const TableHead: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className,
  children,
  ...props
}) => (
  <thead className={clsx('bg-[var(--wr-background)] border-b border-[var(--wr-border)]', className)} {...props}>
    {children}
  </thead>
);

export const TableBody: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className,
  children,
  ...props
}) => (
  <tbody className={clsx('divide-y divide-[var(--wr-border)]', className)} {...props}>
    {children}
  </tbody>
);

export const TableRow: React.FC<React.HTMLAttributes<HTMLTableRowElement>> = ({
  className,
  children,
  ...props
}) => (
  <tr
    className={clsx('transition-colors hover:bg-[var(--wr-background)]/60', className)}
    {...props}
  >
    {children}
  </tr>
);

export const TableHeaderCell: React.FC<
  React.ThHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' | 'center' }
> = ({ align = 'left', className, children, ...props }) => (
  <th
    className={clsx(
      'px-3.5 py-2.5 text-[12px] font-medium text-[var(--wr-text-secondary)] whitespace-nowrap',
      align === 'right' && 'text-right',
      align === 'center' && 'text-center',
      className
    )}
    {...props}
  >
    {children}
  </th>
);

export const TableCell: React.FC<
  React.TdHTMLAttributes<HTMLTableCellElement> & { align?: 'left' | 'right' | 'center'; numeric?: boolean }
> = ({ align = 'left', numeric = false, className, children, ...props }) => (
  <td
    className={clsx(
      'px-3.5 py-3 text-[14px] font-normal text-[var(--wr-text)]',
      numeric && 'font-mono tabular-nums',
      align === 'right' && 'text-right',
      align === 'center' && 'text-center',
      className
    )}
    {...props}
  >
    {children}
  </td>
);
