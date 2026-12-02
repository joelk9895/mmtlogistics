export const SHARED_INPUT_CLASS =
  'w-full bg-[var(--input-bg)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)]/50 outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]/20 transition-all';

export const SHARED_SELECT_CLASS = SHARED_INPUT_CLASS;

export const PRIMARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--foreground)] text-[var(--background)] px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50';

export const SECONDARY_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] px-4 py-2 text-sm font-medium hover:bg-[var(--border)] transition-colors disabled:opacity-50';

export const MODAL_CLOSE_BUTTON_CLASS =
  'w-8 h-8 flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)] transition-colors';

export const PAGE_TITLE_CLASS =
  'text-2xl font-semibold tracking-tight text-[var(--foreground)]';

export const PAGE_SUBTITLE_CLASS =
  'text-sm text-[var(--muted)] mt-1';

export type StatusStyle = {
  label: string;
  textClass: string;
  backgroundClass: string;
  borderClass: string;
};

const DEFAULT_STATUS_STYLE: StatusStyle = {
  label: 'Unknown',
  textClass: 'text-[var(--muted)]',
  backgroundClass: 'bg-[var(--surface)]',
  borderClass: 'border-[var(--border)]',
};

export const STATUS_STYLES: Record<string, StatusStyle> = {
  PENDING: {
    label: 'Pending',
    textClass: 'text-amber-500',
    backgroundClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/20',
  },
  IN_TRANSIT: {
    label: 'In Transit',
    textClass: 'text-blue-500',
    backgroundClass: 'bg-blue-500/10',
    borderClass: 'border-blue-500/20',
  },
  DELIVERED: {
    label: 'Delivered',
    textClass: 'text-emerald-500',
    backgroundClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/20',
  },
  CANCELLED: {
    label: 'Cancelled',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  ACTIVE: {
    label: 'Active',
    textClass: 'text-emerald-500',
    backgroundClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/20',
  },
  INACTIVE: {
    label: 'Inactive',
    textClass: 'text-zinc-400',
    backgroundClass: 'bg-zinc-500/10',
    borderClass: 'border-zinc-500/20',
  },
  ON_HOLD: {
    label: 'On Hold',
    textClass: 'text-amber-500',
    backgroundClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/20',
  },
  ON_LEAVE: {
    label: 'On Leave',
    textClass: 'text-amber-500',
    backgroundClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/20',
  },
  SUSPENDED: {
    label: 'Suspended',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  TERMINATED: {
    label: 'Terminated',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  BLACKLISTED: {
    label: 'Blacklisted',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  PENDING_VERIFICATION: {
    label: 'Pending Verification',
    textClass: 'text-blue-500',
    backgroundClass: 'bg-blue-500/10',
    borderClass: 'border-blue-500/20',
  },
  IN_MAINTENANCE: {
    label: 'In Maintenance',
    textClass: 'text-amber-500',
    backgroundClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/20',
  },
  OUT_OF_SERVICE: {
    label: 'Out of Service',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  DECOMMISSIONED: {
    label: 'Decommissioned',
    textClass: 'text-zinc-400',
    backgroundClass: 'bg-zinc-500/10',
    borderClass: 'border-zinc-500/20',
  },
  RESERVED: {
    label: 'Reserved',
    textClass: 'text-blue-500',
    backgroundClass: 'bg-blue-500/10',
    borderClass: 'border-blue-500/20',
  },
  SCHEDULED: {
    label: 'Scheduled',
    textClass: 'text-blue-500',
    backgroundClass: 'bg-blue-500/10',
    borderClass: 'border-blue-500/20',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    textClass: 'text-amber-500',
    backgroundClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/20',
  },
  COMPLETED: {
    label: 'Completed',
    textClass: 'text-emerald-500',
    backgroundClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/20',
  },
  OVERDUE: {
    label: 'Overdue',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  APPROVED: {
    label: 'Approved',
    textClass: 'text-emerald-500',
    backgroundClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/20',
  },
  REJECTED: {
    label: 'Rejected',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  VALID: {
    label: 'Verified Active',
    textClass: 'text-emerald-500',
    backgroundClass: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/20',
  },
  EXPIRING_SOON: {
    label: 'Expiring Soon',
    textClass: 'text-amber-500',
    backgroundClass: 'bg-amber-500/10',
    borderClass: 'border-amber-500/20',
  },
  EXPIRED: {
    label: 'Expired',
    textClass: 'text-red-500',
    backgroundClass: 'bg-red-500/10',
    borderClass: 'border-red-500/20',
  },
  MISSING_LICENSE: {
    label: 'Pending Licenses',
    textClass: 'text-[var(--muted)]',
    backgroundClass: 'bg-[var(--surface)]',
    borderClass: 'border-[var(--border)]',
  },
};

export function formatStatusLabel(status: string): string {
  const trimmed = status.trim();
  if (!trimmed) {
    return DEFAULT_STATUS_STYLE.label;
  }

  return trimmed
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function getStatusStyle(status: string | null | undefined): StatusStyle {
  if (!status || !status.trim()) {
    return DEFAULT_STATUS_STYLE;
  }

  const normalizedKey = status.trim().toUpperCase();
  const matchedStyle = STATUS_STYLES[normalizedKey];

  if (matchedStyle) {
    return matchedStyle;
  }

  return {
    ...DEFAULT_STATUS_STYLE,
    label: formatStatusLabel(status),
  };
}

export function joinClasses(...classNames: Array<string | false | null | undefined>): string {
  return classNames.filter(Boolean).join(' ');
}
