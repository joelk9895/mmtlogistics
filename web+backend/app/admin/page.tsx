'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useKeyboard } from '@/components/KeyboardProvider';
import dynamic from 'next/dynamic';
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CalendarOff,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  Package,
  Plus,
  Wrench,
  X,
} from 'lucide-react';
import { CloseButton, Skeleton, StatusBadge } from '@/components/ui/AdminPrimitives';
import { PRIMARY_BUTTON_CLASS } from '@/lib/ui-styles';

const MapDisplay = dynamic(() => import('@/components/MapDisplay'), {
  ssr: false,
  loading: () => <div className="h-full min-h-[360px] bg-[var(--surface)] animate-pulse" />,
});

interface DriverSummary {
  id: string;
  name: string;
  employeeId: string;
  phone: string;
  profilePhotoUrl: string | null;
}

interface LeaveRequestDetails {
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  remainingAllowance: number;
  totalAllowance: number;
}

interface ExpenseRequestDetails {
  category: string;
  amount: number;
  description: string | null;
  receiptUrl: string | null;
  date: string;
  orderId?: string | null;
  trackingNumber?: string | null;
}

interface RecentOrderLocation {
  type: string;
  city: string | null;
  address: string | null;
}

interface RecentOrder {
  id: string;
  trackingNumber: string;
  status: string;
  customer?: { companyName: string | null; accountNumber: string | null } | null;
  driver?: { firstName: string | null; lastName: string | null } | null;
  locations?: RecentOrderLocation[];
}

interface MapDriver {
  id: string;
  currentLatitude?: number | null;
  currentLongitude?: number | null;
  firstName?: string;
  lastName?: string;
  employeeId?: string;
  status?: string;
  primaryVehicle?: { licensePlate?: string };
  orders?: Array<{ trackingNumber?: string }>;
}

export interface DashboardRequestItem {
  id: string;
  type: 'LEAVE' | 'EXPENSE' | 'MAINTENANCE';
  status: string;
  createdAt: string;
  driver: DriverSummary;
  leaveDetails?: LeaveRequestDetails;
  expenseDetails?: ExpenseRequestDetails;
  maintenanceDetails?: {
    vehicleId: string;
    vehicleName: string;
    fleetNumber: string;
    licensePlate: string;
    maintenanceType: string;
    title: string;
    description: string | null;
    odometerAtService: number | null;
    scheduledDate: string | null;
    notes: string | null;
  };
}

interface Stats {
  drivers: { total: number; active: number };
  vehicles: { total: number; active: number; inMaintenance?: number };
  customers: { total: number; active: number };
  orders: {
    total: number;
    pending: number;
    inTransit: number;
    delivered: number;
    cancelled: number;
  };
  recentOrders: RecentOrder[];
  requests?: {
    pendingLeaves: number;
    pendingExpenses: number;
    pendingMaintenance?: number;
    totalPending: number;
    pendingExpensesAmount: number;
    items: DashboardRequestItem[];
  };
}

function timeAgo(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDays = Math.floor(diffHour / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDate(dateString: string | null | undefined) {
  if (!dateString) return '—';
  return new Date(dateString).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatSar(amount: number | null | undefined) {
  if (amount === null || amount === undefined) return '0 SAR';
  return `${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} SAR`;
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [mapDrivers, setMapDrivers] = useState<MapDriver[]>([]);
  const [mapWidth, setMapWidth] = useState(440);
  const mapResizeRef = useRef(false);
  const router = useRouter();
  const { focusedRowIndex, setFocusedRowIndex } = useKeyboard();

  // Requests state
  const [requestsList, setRequestsList] = useState<DashboardRequestItem[]>([]);
  const [requestTab, setRequestTab] = useState<'ALL' | 'LEAVE' | 'EXPENSE' | 'MAINTENANCE'>('ALL');
  const [actionInProgress, setActionInProgress] = useState<Record<string, 'APPROVED' | 'REJECTED' | null>>({});
  const [actionFeedback, setActionFeedback] = useState<Record<string, { status: 'APPROVED' | 'REJECTED'; message: string }>>({});
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);

  const fetchStatsAndRequests = () => {
    fetch('/api/admin/stats')
      .then(r => r.json())
      .then(data => {
        setStats(data);
        if (data.requests?.items) {
          setRequestsList(data.requests.items);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    const loadDrivers = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      fetch('/api/driver/location')
        .then(r => r.json())
        .then(data => {
          if (data.drivers) setMapDrivers(data.drivers);
        })
        .catch(() => {});
    };

    const loadStatsIfVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      fetchStatsAndRequests();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadDrivers();
        fetchStatsAndRequests();
      }
    };

    fetchStatsAndRequests();
    loadDrivers();
    const interval = setInterval(loadDrivers, 15000);
    const requestsInterval = setInterval(loadStatsIfVisible, 30000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      clearInterval(requestsInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Smooth scroll to requests if hash or query param is present
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('requests') || window.location.hash === '#requests') {
        const el = document.getElementById('requests-section');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }
    }
  }, [loading]);

  useEffect(() => {
    const syncMapWidth = () => {
      setMapWidth(current => Math.min(580, Math.max(340, Math.min(current, window.innerWidth * 0.36))));
    };
    const handlePointerMove = (event: PointerEvent) => {
      if (!mapResizeRef.current) return;
      setMapWidth(Math.min(580, Math.max(340, Math.min(window.innerWidth - event.clientX, window.innerWidth * 0.45))));
    };
    const stopResize = () => {
      mapResizeRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopResize);
    window.addEventListener('resize', syncMapWidth);
    syncMapWidth();
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopResize);
      window.removeEventListener('resize', syncMapWidth);
    };
  }, []);

  const handleRequestAction = async (item: DashboardRequestItem, status: 'APPROVED' | 'REJECTED') => {
    if (actionInProgress[item.id]) return;

    setActionInProgress(prev => ({ ...prev, [item.id]: status }));

    try {
      let endpoint = '';
      let body: Record<string, unknown> = {};

      if (item.type === 'LEAVE') {
        endpoint = `/api/admin/leaves/${item.id}`;
        body = { status };
      } else if (item.type === 'EXPENSE') {
        endpoint = `/api/admin/expenses/${item.id}`;
        body = { status };
      } else if (item.type === 'MAINTENANCE') {
        endpoint = `/api/admin/maintenance/${item.id}`;
        body = { status: status === 'APPROVED' ? 'IN_PROGRESS' : 'CANCELLED' };
      }

      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        throw new Error('Failed to update request');
      }

      const feedbackMessage = item.type === 'MAINTENANCE'
        ? (status === 'APPROVED' ? 'In Progress' : 'Cancelled')
        : (status === 'APPROVED' ? 'Approved' : 'Rejected');

      setActionFeedback(prev => ({
        ...prev,
        [item.id]: {
          status,
          message: feedbackMessage,
        },
      }));

      // Update counters in stats
      setStats(prev => {
        if (!prev || !prev.requests) return prev;
        const leavesDec = item.type === 'LEAVE' ? 1 : 0;
        const expensesDec = item.type === 'EXPENSE' ? 1 : 0;
        const maintenanceDec = item.type === 'MAINTENANCE' ? 1 : 0;
        const amountDec = item.type === 'EXPENSE' ? (item.expenseDetails?.amount || 0) : 0;

        return {
          ...prev,
          requests: {
            ...prev.requests,
            pendingLeaves: Math.max(0, prev.requests.pendingLeaves - leavesDec),
            pendingExpenses: Math.max(0, prev.requests.pendingExpenses - expensesDec),
            pendingMaintenance: Math.max(0, (prev.requests.pendingMaintenance ?? 0) - maintenanceDec),
            totalPending: Math.max(0, prev.requests.totalPending - 1),
            pendingExpensesAmount: Math.max(0, prev.requests.pendingExpensesAmount - amountDec),
            items: prev.requests.items.filter(i => i.id !== item.id),
          },
        };
      });

      // Remove after brief delay for smooth animation
      setTimeout(() => {
        setRequestsList(prev => prev.filter(r => r.id !== item.id));
        setActionInProgress(prev => ({ ...prev, [item.id]: null }));
        setActionFeedback(prev => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }, 1200);
    } catch (err) {
      console.error('Action failed:', err);
      setActionInProgress(prev => ({ ...prev, [item.id]: null }));
      alert('Could not update request. Please try again.');
    }
  };

  const getRouteSummary = (order: RecentOrder) => {
    const locations = order.locations || [];
    const pickup = locations.find((l) => l.type === 'PICKUP') || locations[0];
    const dropoff = [...locations].reverse().find((l) => l.type === 'DROPOFF') || locations[locations.length - 1];
    return {
      pickup: pickup?.city || '—',
      dropoff: dropoff?.city || '—',
    };
  };

  const pendingLeavesCount = stats?.requests?.pendingLeaves ?? 0;
  const pendingExpensesCount = stats?.requests?.pendingExpenses ?? 0;
  const pendingMaintenanceCount = stats?.requests?.pendingMaintenance ?? 0;
  const totalPendingRequests = stats?.requests?.totalPending ?? 0;
  const pendingExpensesAmount = stats?.requests?.pendingExpensesAmount ?? 0;

  const filteredRequests = requestsList.filter(item => {
    if (requestTab === 'LEAVE') return item.type === 'LEAVE';
    if (requestTab === 'EXPENSE') return item.type === 'EXPENSE';
    if (requestTab === 'MAINTENANCE') return item.type === 'MAINTENANCE';
    return true;
  });

  return (
    <div
      className="min-w-0 pb-10 xl:grid xl:grid-cols-[minmax(0,1fr)_var(--map-pane-width)] xl:gap-8"
      style={{ '--map-pane-width': `${mapWidth}px` } as React.CSSProperties}
    >
      {/* Page Header */}
      <div className="flex items-start justify-between gap-6 mb-8 xl:col-start-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)] mb-2">Operations control room</p>
          <h1 className="text-2xl font-semibold tracking-tight mb-1">Today&apos;s dispatch</h1>
          <p className="text-sm text-[var(--muted)]">Monitor workload, readiness, and the operational requests that need action.</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {totalPendingRequests > 0 && (
            <button
              onClick={() => {
                const el = document.getElementById('requests-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 border border-amber-500/30 bg-amber-500/10 text-amber-500 rounded-lg px-3.5 py-2 text-sm font-semibold hover:bg-amber-500/20 transition-colors animate-pulse"
            >
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              {totalPendingRequests} Request{totalPendingRequests > 1 ? 's' : ''} Awaiting Review
            </button>
          )}
          <Link href="/admin/orders?create=1" className={PRIMARY_BUTTON_CLASS}>
            <Plus className="w-4 h-4" />
            <span>New Order</span>
          </Link>
        </div>
      </div>

      {/* ── Operational Pulse: Needs Attention ── */}
      <section className="border border-[var(--border)] rounded-xl bg-[var(--card)] p-5 mb-8 xl:col-start-1">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              Needs attention
              {totalPendingRequests > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-black">
                  {totalPendingRequests} ACTION REQUIRED
                </span>
              )}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-1">Operational bottlenecks and approvals requiring immediate review.</p>
          </div>
          <Link href="/admin/orders" className="text-xs text-[var(--accent)] font-medium hover:underline">Open dispatch →</Link>
        </div>

        {/* 6-Card Operational Grid highlighting Leaves, Expenses & Fleet Maintenance */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {/* Card 1: Pending Leave Requests */}
          <button
            type="button"
            onClick={() => {
              setRequestTab('LEAVE');
              const el = document.getElementById('requests-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className={`text-left rounded-lg p-3.5 border transition-all duration-200 cursor-pointer ${
              pendingLeavesCount > 0
                ? 'border-amber-500/40 bg-amber-500/10 hover:border-amber-500/70 hover:bg-amber-500/15 ring-1 ring-amber-500/30'
                : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)]/50'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${pendingLeavesCount > 0 ? 'text-amber-500' : 'text-[var(--muted)]'}`}>
                Leave Requests
              </span>
              {pendingLeavesCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping shrink-0" />
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className={`text-2xl font-bold tabular-nums ${pendingLeavesCount > 0 ? 'text-amber-500' : ''}`}>
                {loading ? '—' : pendingLeavesCount}
              </span>
              <span className="text-[11px] text-[var(--muted)]">
                {pendingLeavesCount > 0 ? 'Review now →' : 'All clear'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--muted)] mt-1 truncate">Driver time-off applications</p>
          </button>

          {/* Card 2: Pending Expense Claims */}
          <button
            type="button"
            onClick={() => {
              setRequestTab('EXPENSE');
              const el = document.getElementById('requests-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className={`text-left rounded-lg p-3.5 border transition-all duration-200 cursor-pointer ${
              pendingExpensesCount > 0
                ? 'border-purple-500/40 bg-purple-500/10 hover:border-purple-500/70 hover:bg-purple-500/15 ring-1 ring-purple-500/30'
                : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)]/50'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${pendingExpensesCount > 0 ? 'text-purple-400' : 'text-[var(--muted)]'}`}>
                Expense Claims
              </span>
              {pendingExpensesCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping shrink-0" />
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className={`text-2xl font-bold tabular-nums ${pendingExpensesCount > 0 ? 'text-purple-400' : ''}`}>
                {loading ? '—' : pendingExpensesCount}
              </span>
              <span className="text-[11px] text-[var(--muted)] font-mono">
                {formatSar(pendingExpensesAmount)}
              </span>
            </div>
            <p className="text-[11px] text-[var(--muted)] mt-1 truncate">Reimbursements pending</p>
          </button>

          {/* Card 3: Fleet Maintenance & Grounded Vehicles */}
          <button
            type="button"
            onClick={() => {
              setRequestTab('MAINTENANCE');
              const el = document.getElementById('requests-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className={`text-left rounded-lg p-3.5 border transition-all duration-200 cursor-pointer ${
              pendingMaintenanceCount > 0
                ? 'border-sky-500/40 bg-sky-500/10 hover:border-sky-500/70 hover:bg-sky-500/15 ring-1 ring-sky-500/30'
                : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)]/50'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${pendingMaintenanceCount > 0 ? 'text-sky-400' : 'text-[var(--muted)]'}`}>
                Maintenance
              </span>
              {pendingMaintenanceCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping shrink-0" />
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className={`text-2xl font-bold tabular-nums ${pendingMaintenanceCount > 0 ? 'text-sky-400' : ''}`}>
                {loading ? '—' : pendingMaintenanceCount}
              </span>
              <span className="text-[11px] text-[var(--muted)]">
                {stats?.vehicles?.inMaintenance ? `${stats.vehicles.inMaintenance} grounded` : 'Fleet health'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--muted)] mt-1 truncate">Defects & service jobs</p>
          </button>

          {/* Card 4: Awaiting Dispatch */}
          <Link
            href="/admin/orders?status=PENDING"
            className="flex flex-col justify-between rounded-lg border border-amber-500/20 bg-amber-500/5 p-3.5 hover:border-amber-500/50 transition-colors"
          >
            <div>
              <p className="text-[11px] text-amber-500 font-medium uppercase tracking-wider">Awaiting dispatch</p>
              <p className="text-[11px] text-[var(--muted)] mt-1 truncate">Unassigned orders</p>
            </div>
            <span className="text-2xl font-bold tabular-nums text-amber-500 mt-2">{loading ? '—' : stats?.orders.pending ?? 0}</span>
          </Link>

          {/* Card 5: On the Road */}
          <Link
            href="/admin/orders?status=IN_TRANSIT"
            className="flex flex-col justify-between rounded-lg border border-blue-500/20 bg-blue-500/5 p-3.5 hover:border-blue-500/50 transition-colors"
          >
            <div>
              <p className="text-[11px] text-blue-500 font-medium uppercase tracking-wider">On the road</p>
              <p className="text-[11px] text-[var(--muted)] mt-1 truncate">Active shipments</p>
            </div>
            <span className="text-2xl font-bold tabular-nums text-blue-500 mt-2">{loading ? '—' : stats?.orders.inTransit ?? 0}</span>
          </Link>

          {/* Card 6: Active Drivers */}
          <Link
            href="/admin/drivers"
            className="flex flex-col justify-between rounded-lg border border-[var(--border)] p-3.5 hover:border-[var(--accent)]/50 transition-colors"
          >
            <div>
              <p className="text-[11px] text-[var(--muted)] font-medium uppercase tracking-wider">Active drivers</p>
              <p className="text-[11px] text-[var(--muted)] mt-1 truncate">Fleet capacity</p>
            </div>
            <span className="text-2xl font-bold tabular-nums mt-2">{loading ? '—' : `${stats?.drivers.active ?? 0}/${stats?.drivers.total ?? 0}`}</span>
          </Link>
        </div>
      </section>

      {/* ── PRIORITY REQUESTS HUB: Driver Leaves & Reimbursement Claims ── */}
      <section
        id="requests-section"
        className={`border rounded-xl bg-[var(--card)] p-5 mb-8 xl:col-start-1 shadow-sm transition-all ${
          totalPendingRequests > 0
            ? 'border-amber-500/40 ring-1 ring-amber-500/20'
            : 'border-[var(--border)]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-[var(--border)]">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold tracking-tight">Driver Requests & Approvals Queue</h2>
              {totalPendingRequests > 0 ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  {totalPendingRequests} Pending Action
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium text-emerald-500 bg-emerald-500/10 border border-emerald-500/20">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>All Clear</span>
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--muted)] mt-1">
              Time-off leave applications and expense claims submitted by mobile app drivers requiring administrative decision.
            </p>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 bg-[var(--surface)] p-1 rounded-lg border border-[var(--border)] shrink-0 self-start sm:self-auto">
            <button
              onClick={() => setRequestTab('ALL')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                requestTab === 'ALL'
                  ? 'bg-[var(--background)] text-[var(--foreground)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--foreground)]'
              }`}
            >
              All ({requestsList.length})
            </button>
            <button
              onClick={() => setRequestTab('LEAVE')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                requestTab === 'LEAVE'
                  ? 'bg-[var(--background)] text-amber-500 shadow-sm'
                  : 'text-[var(--muted)] hover:text-amber-500'
              }`}
            >
              <CalendarOff className="w-3.5 h-3.5" />
              <span>Leaves</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                pendingLeavesCount > 0 ? 'bg-amber-500/20 text-amber-500 font-bold' : 'opacity-60'
              }`}>
                {pendingLeavesCount}
              </span>
            </button>
            <button
              onClick={() => setRequestTab('EXPENSE')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                requestTab === 'EXPENSE'
                  ? 'bg-[var(--background)] text-purple-400 shadow-sm'
                  : 'text-[var(--muted)] hover:text-purple-400'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Expenses</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                pendingExpensesCount > 0 ? 'bg-purple-500/20 text-purple-400 font-bold' : 'opacity-60'
              }`}>
                {pendingExpensesCount}
              </span>
            </button>
            <button
              onClick={() => setRequestTab('MAINTENANCE')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                requestTab === 'MAINTENANCE'
                  ? 'bg-[var(--background)] text-sky-400 shadow-sm'
                  : 'text-[var(--muted)] hover:text-sky-400'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Maintenance</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                pendingMaintenanceCount > 0 ? 'bg-sky-500/20 text-sky-400 font-bold' : 'opacity-60'
              }`}>
                {pendingMaintenanceCount}
              </span>
            </button>
          </div>
        </div>

        {/* Requests List */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)]/40 flex items-center gap-4">
                <Skeleton className="w-10 h-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            ))}
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="py-10 px-6 rounded-xl border border-dashed border-[var(--border)] flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-3">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold">Zero Pending Requests</h3>
            <p className="text-xs text-[var(--muted)] max-w-md mt-1 mb-4">
              {requestTab === 'LEAVE'
                ? 'No pending leave applications. When drivers request time off from the mobile app, they will appear here.'
                : requestTab === 'EXPENSE'
                ? 'No pending expense reimbursement claims. Driver fuel, toll, and trip expense submissions will appear here.'
                : requestTab === 'MAINTENANCE'
                ? 'No scheduled or overdue maintenance work orders. Vehicle defects reported by drivers will appear here.'
                : 'All driver leave applications, expense claims, and vehicle maintenance work orders have been reviewed.'}
            </p>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <Link
                href="/admin/drivers"
                className="text-[var(--accent)] hover:underline"
              >
                View All Fleet Drivers →
              </Link>
              <span className="text-[var(--border)]">•</span>
              <Link
                href="/admin/maintenance"
                className="text-sky-400 hover:underline"
              >
                Open Maintenance Hub →
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRequests.map(item => {
              const isLeave = item.type === 'LEAVE';
              const isExpense = item.type === 'EXPENSE';
              const isMaintenance = item.type === 'MAINTENANCE';
              const feedback = actionFeedback[item.id];
              const inProgress = actionInProgress[item.id];

              return (
                <div
                  key={item.id}
                  className={`relative p-4 rounded-xl border transition-all duration-300 ${
                    feedback
                      ? feedback.status === 'APPROVED'
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : 'border-red-500/40 bg-red-500/5'
                      : isLeave
                      ? 'border-amber-500/30 bg-[var(--background)] hover:border-amber-500/60 shadow-sm'
                      : isExpense
                      ? 'border-purple-500/30 bg-[var(--background)] hover:border-purple-500/60 shadow-sm'
                      : 'border-sky-500/30 bg-[var(--background)] hover:border-sky-500/60 shadow-sm'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Left: Driver and Request Type Identity */}
                    <div className="flex items-start gap-3.5 min-w-[260px]">
                      {item.driver.profilePhotoUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.driver.profilePhotoUrl}
                          alt=""
                          className="w-10 h-10 rounded-full object-cover border border-[var(--border)] shrink-0"
                        />
                      ) : (
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isLeave
                            ? 'bg-amber-500/10 text-amber-500 border border-amber-500/30'
                            : isExpense
                            ? 'bg-purple-500/10 text-purple-400 border border-purple-500/30'
                            : 'bg-sky-500/10 text-sky-400 border border-sky-500/30'
                        }`}>
                          {isMaintenance ? (
                            <Wrench className="w-4 h-4" />
                          ) : (
                            item.driver.name.split(' ').map(n => n[0]).slice(0, 2).join('')
                          )}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            isLeave
                              ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                              : isExpense
                              ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                              : 'bg-sky-500/15 text-sky-400 border border-sky-500/30'
                          }`}>
                            {isLeave ? (
                              <>
                                <CalendarOff className="w-3 h-3" />
                                <span>Leave Application</span>
                              </>
                            ) : isExpense ? (
                              <>
                                <CreditCard className="w-3 h-3" />
                                <span>{item.expenseDetails?.category?.replace('_', ' ') || 'Expense'}</span>
                              </>
                            ) : (
                              <>
                                <Wrench className="w-3 h-3" />
                                <span>{item.maintenanceDetails?.maintenanceType || 'Maintenance'}</span>
                              </>
                            )}
                          </span>
                          <span className="text-[11px] text-[var(--muted)]">
                            {timeAgo(item.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mt-1">
                          <p className="text-sm font-semibold truncate text-[var(--foreground)]">
                            {isMaintenance && item.maintenanceDetails
                              ? `${item.maintenanceDetails.fleetNumber} (${item.maintenanceDetails.vehicleName})`
                              : item.driver.name}
                          </p>
                          <span className="font-mono text-xs text-[var(--accent)] font-medium">
                            {isMaintenance && item.maintenanceDetails
                              ? item.maintenanceDetails.licensePlate
                              : item.driver.employeeId}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 mt-0.5 text-xs text-[var(--muted)]">
                          {isMaintenance ? (
                            <span>Reported by: {item.driver.name}</span>
                          ) : (
                            <span>{item.driver.phone}</span>
                          )}
                          <Link
                            href={isMaintenance ? `/admin/maintenance?vehicleId=${item.maintenanceDetails?.vehicleId}` : `/admin/drivers?view=${item.driver.id}`}
                            className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 font-medium"
                          >
                            {isMaintenance ? 'Vehicle history ↗' : 'Driver schedule ↗'}
                          </Link>
                        </div>
                      </div>
                    </div>

                    {/* Middle: Request Specifics */}
                    <div className="flex-1 min-w-0 bg-[var(--surface)]/60 rounded-lg p-3 border border-[var(--border)]">
                      {isLeave && item.leaveDetails ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                                <Calendar className="w-3.5 h-3.5 text-[var(--muted)]" />
                                <span>{formatDate(item.leaveDetails.startDate)} — {formatDate(item.leaveDetails.endDate)}</span>
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-500">
                                {item.leaveDetails.daysCount} {item.leaveDetails.daysCount === 1 ? 'day' : 'days'}
                              </span>
                            </div>
                            <span className="text-xs text-[var(--muted)]">
                              Balance: <strong className="text-[var(--foreground)]">{item.leaveDetails.remainingAllowance}</strong> / {item.leaveDetails.totalAllowance} days left
                            </span>
                          </div>
                          <p className="text-xs text-[var(--foreground)]/80 italic">
                            &ldquo;{item.leaveDetails.reason}&rdquo;
                          </p>
                        </div>
                      ) : isExpense && item.expenseDetails ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-baseline gap-2">
                              <span className="text-lg font-bold tabular-nums text-emerald-500">
                                {item.expenseDetails.amount.toFixed(2)} SAR
                              </span>
                              <span className="text-xs text-[var(--muted)] font-medium">
                                Incurred on {formatDate(item.expenseDetails.date)}
                              </span>
                            </div>
                            {item.expenseDetails.trackingNumber && (
                              <Link
                                href={`/admin/orders?view=${item.expenseDetails.orderId}`}
                                className="text-xs text-[var(--accent)] hover:underline font-mono"
                              >
                                Trip #{item.expenseDetails.trackingNumber} ↗
                              </Link>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-xs text-[var(--muted)] truncate">
                              {item.expenseDetails.description || 'No description attached'}
                            </p>
                            {item.expenseDetails.receiptUrl && (
                              <button
                                onClick={() => setPreviewReceiptUrl(item.expenseDetails!.receiptUrl)}
                                className="shrink-0 text-xs font-semibold text-[var(--accent)] hover:underline flex items-center gap-1"
                              >
                                View Receipt ↗
                              </button>
                            )}
                          </div>
                        </div>
                      ) : isMaintenance && item.maintenanceDetails ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[var(--foreground)]">
                                {item.maintenanceDetails.title}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/20 text-sky-400">
                                {item.maintenanceDetails.maintenanceType}
                              </span>
                            </div>
                            {item.maintenanceDetails.odometerAtService && (
                              <span className="text-xs text-[var(--muted)] font-mono">
                                Odometer: <strong className="text-[var(--foreground)]">{item.maintenanceDetails.odometerAtService.toLocaleString()} km</strong>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-xs text-[var(--foreground)]/80 truncate">
                              {item.maintenanceDetails.description || item.maintenanceDetails.notes || 'Inspection defect reported'}
                            </p>
                            <Link
                              href={`/admin/maintenance?vehicleId=${item.maintenanceDetails.vehicleId}`}
                              className="shrink-0 text-xs font-semibold text-sky-400 hover:underline flex items-center gap-1"
                            >
                              Open Hub ↗
                            </Link>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {/* Right: Action Controls */}
                    <div className="shrink-0 flex items-center gap-2 self-end lg:self-center">
                      {feedback ? (
                        <div className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${
                          feedback.status === 'APPROVED'
                            ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30'
                            : 'bg-red-500/20 text-red-500 border border-red-500/30'
                        }`}>
                          {feedback.status === 'APPROVED' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <X className="w-3.5 h-3.5" />
                          )}
                          <span>{feedback.message}</span>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => handleRequestAction(item, 'APPROVED')}
                            disabled={!!inProgress}
                            className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium px-4 py-2 rounded-lg text-xs transition-colors shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {inProgress === 'APPROVED' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>{isMaintenance ? 'Start Work' : 'Approve'}</span>
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Are you sure you want to reject/dismiss this ${isLeave ? 'leave request' : isExpense ? 'expense claim' : 'maintenance report'}?`)) {
                                handleRequestAction(item, 'REJECTED');
                              }
                            }}
                            disabled={!!inProgress}
                            className="border border-red-500/30 text-red-500 hover:bg-red-500/10 disabled:opacity-50 font-medium px-3.5 py-2 rounded-lg text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {inProgress === 'REJECTED' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <X className="w-3.5 h-3.5" />
                            )}
                            <span>{isMaintenance ? 'Dismiss' : 'Reject'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Shipment Flow & Capacity */}
      <div className="grid grid-cols-1 2xl:grid-cols-3 gap-6 mb-8 xl:col-start-1">
        <section className="2xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div><h2 className="text-sm font-semibold">Shipment flow</h2><p className="text-xs text-[var(--muted)] mt-1">Where orders are in the lifecycle.</p></div>
            <Link href="/admin/orders" className="text-xs text-[var(--accent)] hover:underline">View orders →</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Pending', value: stats?.orders.pending ?? 0, href: '/admin/orders?status=PENDING', tone: 'text-amber-500' },
              { label: 'In transit', value: stats?.orders.inTransit ?? 0, href: '/admin/orders?status=IN_TRANSIT', tone: 'text-blue-500' },
              { label: 'Delivered', value: stats?.orders.delivered ?? 0, href: '/admin/orders?status=DELIVERED', tone: 'text-emerald-500' },
              { label: 'Cancelled', value: stats?.orders.cancelled ?? 0, href: '/admin/orders?status=CANCELLED', tone: 'text-red-500' },
            ].map(item => (
              <Link key={item.label} href={item.href} className="border border-[var(--border)] rounded-lg bg-[var(--card)] p-4 hover:border-[var(--accent)]/50 transition-colors">
                <p className="text-xs text-[var(--muted)] font-medium uppercase tracking-wider">{item.label}</p>
                {loading ? <Skeleton className="h-8 w-12 mt-2" /> : <p className={`text-2xl sm:text-3xl font-bold tabular-nums mt-2 ${item.tone}`}>{item.value}</p>}
              </Link>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-4"><div><h2 className="text-sm font-semibold">Resource readiness</h2><p className="text-xs text-[var(--muted)] mt-1">Active capacity in the fleet.</p></div></div>
          <div className="border border-[var(--border)] rounded-lg bg-[var(--card)] divide-y divide-[var(--border)]">
            <Link href="/admin/drivers" className="flex items-center justify-between px-4 py-3 hover:bg-[var(--surface)] transition-colors"><span className="text-sm">Drivers</span><span className="text-sm font-semibold tabular-nums">{loading ? '—' : `${stats?.drivers.active ?? 0} / ${stats?.drivers.total ?? 0}`}</span></Link>
            <Link href="/admin/vehicles" className="flex items-center justify-between px-4 py-3 hover:bg-[var(--surface)] transition-colors"><span className="text-sm">Vehicles</span><span className="text-sm font-semibold tabular-nums">{loading ? '—' : `${stats?.vehicles.active ?? 0} / ${stats?.vehicles.total ?? 0}`}</span></Link>
            <Link href="/admin/customers" className="flex items-center justify-between px-4 py-3 hover:bg-[var(--surface)] transition-colors"><span className="text-sm">Active customers</span><span className="text-sm font-semibold tabular-nums">{loading ? '—' : stats?.customers.active ?? 0}</span></Link>
          </div>
        </section>
      </div>

      {/* Right Column: Live Fleet Map */}
      <section
        className="grid grid-cols-1 xl:sticky xl:top-6 xl:col-start-2 xl:row-start-1 xl:row-span-5 xl:max-h-[calc(100vh-5rem)] xl:grid-cols-1 xl:gap-0 xl:overflow-y-auto bg-[var(--background)] border border-[var(--border)] rounded-xl shadow-sm mb-8"
        style={{ '--map-pane-width': `${mapWidth}px` } as React.CSSProperties}
      >
        <div
          role="separator"
          aria-label="Resize fleet map"
          aria-orientation="vertical"
          onPointerDown={() => {
            mapResizeRef.current = true;
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
          }}
          className="absolute left-0 top-0 bottom-0 z-20 hidden w-1 cursor-col-resize bg-transparent hover:bg-[var(--accent)]/60 xl:block"
        />
        <div className="border-b border-[var(--border)] bg-[var(--card)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
            <div>
              <h2 className="text-sm font-semibold">Live fleet map</h2>
              <p className="text-xs text-[var(--muted)] mt-1">Driver locations will appear here when the driver app starts sharing GPS.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--muted)]">
              <span className={`w-1.5 h-1.5 rounded-full ${mapDrivers.length > 0 ? 'bg-yellow-400 animate-pulse' : 'bg-[var(--muted)]'}`} /> {mapDrivers.length > 0 ? 'Live (Connected)' : 'Waiting for GPS'}
            </span>
          </div>
          <div className="relative h-[62vh] min-h-[360px] max-h-[620px]">
            <MapDisplay
              latitude={mapDrivers[0]?.currentLatitude || null}
              longitude={mapDrivers[0]?.currentLongitude || null}
              height="100%"
              markers={mapDrivers
                .filter(d => typeof d.currentLatitude === 'number' && typeof d.currentLongitude === 'number')
                .map(d => ({
                  id: d.id,
                  latitude: d.currentLatitude!,
                  longitude: d.currentLongitude!,
                  label: `${d.firstName || ''} ${d.lastName || ''} (${d.primaryVehicle?.licensePlate || d.employeeId || ''})`,
                  detail: d.orders?.[0]?.trackingNumber ? `Order: ${d.orders[0].trackingNumber}` : `Status: ${d.status || 'Active'}`,
                }))}
            />
            {mapDrivers.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="rounded-lg border border-zinc-800 bg-black/90 backdrop-blur-md px-5 py-4 text-center shadow-xl">
                  <div className="flex items-center justify-center gap-2 mb-1.5">
                    <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse"></span>
                    <p className="text-sm font-semibold text-zinc-100">Live Fleet Radar Standing By</p>
                  </div>
                  <p className="text-xs text-zinc-400">Driver positions will populate here automatically as drivers share GPS.</p>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="bg-[var(--card)] p-5">
          <h2 className="text-sm font-semibold">Fleet map status</h2>
          <p className="text-xs text-[var(--muted)] mt-1 mb-5">Location coverage for active drivers.</p>
          <div className="space-y-4">
            <div className="flex items-center justify-between"><span className="text-sm text-[var(--muted)]">Drivers on map</span><span className="font-semibold tabular-nums text-yellow-400">{mapDrivers.length}</span></div>
            <div className="flex items-center justify-between"><span className="text-sm text-[var(--muted)]">GPS feed</span><span className={`text-xs font-medium ${mapDrivers.length > 0 ? 'text-yellow-400 font-semibold' : 'text-[var(--muted)]'}`}>{mapDrivers.length > 0 ? 'Connected (Live)' : 'Not connected'}</span></div>
            <div className="border-t border-[var(--border)] pt-4"><p className="text-xs text-[var(--muted)] leading-relaxed">Once location sharing is enabled, each driver marker will show the driver name, current assignment, and last update time.</p></div>
          </div>
        </div>
      </section>

      {/* Recent Orders Table */}
      <div className="xl:col-start-1">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-medium text-[var(--muted)] uppercase tracking-wider">Recent Orders</h2>
          <Link href="/admin/orders" className="text-xs text-[var(--accent)] hover:underline font-medium">View all →</Link>
        </div>
        <div className="border border-[var(--border)] rounded-xl bg-[var(--card)] overflow-x-auto shadow-sm">
          {loading ? (
            <div className="p-6 space-y-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <Skeleton className="w-10 h-10 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-40" />
                  </div>
                  <Skeleton className="h-6 w-16 rounded-full" />
                </div>
              ))}
            </div>
          ) : !stats?.recentOrders?.length ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]">
                <Package className="w-6 h-6" />
              </div>
              <p className="text-sm text-[var(--muted)]">No orders yet. Create your first order to get started.</p>
              <Link href="/admin/orders?create=1" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline">
                <span>Create Order</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <table className="w-full min-w-[500px]">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface)]/50">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">Tracking</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">Customer</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">Route</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentOrders.map((order: RecentOrder, i: number) => {
                  const isFocused = focusedRowIndex === i;
                  const route = getRouteSummary(order);
                  return (
                    <tr
                      key={order.id}
                      data-row-index={i}
                      data-focused={isFocused}
                      tabIndex={0}
                      onFocus={() => setFocusedRowIndex(i)}
                      onClick={() => router.push(`/admin/orders?view=${order.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          router.push(`/admin/orders?view=${order.id}`);
                        }
                      }}
                      className={`hover:bg-[var(--surface)] cursor-pointer transition-colors border-b border-[var(--border)] last:border-0 outline-none ${
                        isFocused ? 'bg-[var(--surface)] ring-2 ring-[var(--accent)] ring-inset' : ''
                      }`}
                    >
                      <td className="px-5 py-3">
                        <span className="font-mono text-sm font-bold">{order.trackingNumber}</span>
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-sm">{order.customer?.companyName || '—'}</span>
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-sm text-[var(--muted)]">{route.pickup} → {route.dropoff}</span>
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={order.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Receipt Preview Modal ── */}
      {previewReceiptUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="relative max-w-2xl w-full bg-[var(--card)] border border-[var(--border)] rounded-xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)]">
              <span className="text-sm font-semibold">Expense Receipt Document</span>
              <div className="flex items-center gap-2">
                <a
                  href={previewReceiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline font-medium"
                >
                  <span>Open Original</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
                <CloseButton onClick={() => setPreviewReceiptUrl(null)} />
              </div>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[75vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewReceiptUrl}
                alt="Receipt"
                className="max-w-full max-h-[70vh] object-contain rounded-md"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
