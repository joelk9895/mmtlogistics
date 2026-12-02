'use client';

import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import {
  MODAL_CLOSE_BUTTON_CLASS,
  PAGE_SUBTITLE_CLASS,
  PAGE_TITLE_CLASS,
  getStatusStyle,
  joinClasses,
} from '@/lib/ui-styles';

type CloseButtonProps = {
  onClick: () => void;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
};

export function CloseButton({
  onClick,
  ariaLabel = 'Close',
  disabled = false,
  className,
}: CloseButtonProps) {
  return (
    <button
      type="button"
      data-action="close"
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={joinClasses(MODAL_CLOSE_BUTTON_CLASS, className)}
    >
      <X className="w-4 h-4" />
    </button>
  );
}

type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = '' }: SkeletonProps) {
  return <div className={joinClasses('skeleton', className)} />;
}

type StatCardProps = {
  label: string;
  value: string;
  sub?: string;
  icon: ReactNode;
  valueClassName?: string;
};

export function StatCard({ label, value, sub, icon, valueClassName }: StatCardProps) {
  return (
    <div className="bg-[var(--card)] border border-[var(--border)] rounded-lg p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[var(--muted)] flex items-center justify-center shrink-0">
          {icon}
        </span>
        <span className="text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
          {label}
        </span>
      </div>
      <p className={joinClasses('text-xl font-bold tracking-tight tabular-nums', valueClassName)}>
        {value}
      </p>
      {sub && <p className="text-xs text-[var(--muted)] mt-1">{sub}</p>}
    </div>
  );
}

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
};

export function PageHeader({ eyebrow, title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
      <div>
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)] mb-1.5">
            {eyebrow}
          </p>
        )}
        <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
        {subtitle && <div className={PAGE_SUBTITLE_CLASS}>{subtitle}</div>}
      </div>
      {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

type StatusBadgeProps = {
  status: string;
  label?: string;
  className?: string;
};

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const style = getStatusStyle(status);

  return (
    <span
      className={joinClasses(
        'inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border',
        style.backgroundClass,
        style.textClass,
        style.borderClass,
        className
      )}
    >
      {label ?? style.label}
    </span>
  );
}

type EmptyStateProps = {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
};

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="py-12 px-6 rounded-xl border border-dashed border-[var(--border)] flex flex-col items-center justify-center text-center bg-[var(--card)]/40">
      <div className="w-11 h-11 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[var(--foreground)]">{title}</h3>
      <p className="text-xs text-[var(--muted)] max-w-md mt-1 mb-4">{description}</p>
      {action}
    </div>
  );
}
