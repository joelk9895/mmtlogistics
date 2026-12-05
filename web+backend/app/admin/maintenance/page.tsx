'use client';

import { useState, useEffect, useMemo, useCallback, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  Calendar,
  Search,
  Plus,
  X,
  FileText,
  Truck,
  User,
  Pencil,
  Trash2,
  ShieldCheck,
  Activity,
  Layers,
  Receipt,
  Car
} from 'lucide-react';
import { CloseButton, PageHeader } from '@/components/ui/AdminPrimitives';
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS, SHARED_INPUT_CLASS } from '@/lib/ui-styles';
import { isAbortError, useDebouncedValue } from '@/lib/use-debounced-value';

function extractMaintenancePhotoUrl(notes?: string | null): string | null {
  if (!notes) {
    return null;
  }
  const match = notes.match(/Photo:\s*([^\s|]+)/i);
  return match?.[1] || null;
}

/* ─── Types ─── */

type MaintenanceType = 'PREVENTIVE' | 'CORRECTIVE' | 'EMERGENCY' | 'SCHEDULED' | 'OVERHAUL';
type MaintenanceStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'OVERDUE';

interface VehicleSummary {
  id: string;
  fleetNumber: string;
  make: string;
  model: string;
  licensePlate: string;
  status: string;
  currentOdometerKm: number | null;
  assignedDriver?: {
    id: string;
    firstName: string;
    lastName: string;
    employeeId: string;
    phone: string;
  } | null;
}

interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  vehicle: VehicleSummary;
  type: MaintenanceType;
  status: MaintenanceStatus;
  title: string;
  description: string | null;
  scheduledDate: string | null;
  startDate: string | null;
  completedDate: string | null;
  odometerAtService: number | null;
  laborCostSar: number | null;
  partsCostSar: number | null;
  totalCostSar: number | null;
  vendor: string | null;
  invoiceNumber: string | null;
  warrantyUntil: string | null;
  partsReplaced: string | null;
  nextServiceDate: string | null;
  nextServiceKm: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface MaintenanceSummary {
  totalCostSar: number;
  laborCostSar: number;
  partsCostSar: number;
  totalRecords: number;
  scheduledCount: number;
  inProgressCount: number;
  completedCount: number;
  overdueCount: number;
  emergencyCount: number;
  vehiclesInMaintenanceCount: number;
}

interface CostByType {
  type: string;
  count: number;
  cost: number;
}

/* ─── Helpers & Formatters ─── */

function formatSar(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '0 SAR';
  return `${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} SAR`;
}

function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return '—';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getStatusBadge(status: MaintenanceStatus) {
  switch (status) {
    case 'SCHEDULED':
      return {
        label: 'Scheduled',
        bg: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
        dot: 'bg-blue-500',
        icon: Calendar,
      };
    case 'IN_PROGRESS':
      return {
        label: 'In Progress',
        bg: 'bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse',
        dot: 'bg-amber-500',
        icon: Clock,
      };
    case 'COMPLETED':
      return {
        label: 'Completed',
        bg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        dot: 'bg-emerald-500',
        icon: CheckCircle2,
      };
    case 'OVERDUE':
      return {
        label: 'Overdue',
        bg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
        dot: 'bg-rose-500',
        icon: AlertTriangle,
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        bg: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
        dot: 'bg-zinc-500',
        icon: X,
      };
  }
}

function getTypeBadge(type: MaintenanceType) {
  switch (type) {
    case 'PREVENTIVE':
      return { label: 'Preventive', color: 'text-sky-400 bg-sky-500/10 border-sky-500/20' };
    case 'CORRECTIVE':
      return { label: 'Corrective', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' };
    case 'EMERGENCY':
      return { label: 'Emergency', color: 'text-rose-400 bg-rose-500/10 border-rose-500/20 font-semibold' };
    case 'SCHEDULED':
      return { label: 'Scheduled', color: 'text-purple-400 bg-purple-500/10 border-purple-500/20' };
    case 'OVERHAUL':
      return { label: 'Overhaul', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' };
  }
}

/* ─── Main Content Component ─── */

function MaintenanceContent() {
  const searchParams = useSearchParams();

  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [summary, setSummary] = useState<MaintenanceSummary>({
    totalCostSar: 0,
    laborCostSar: 0,
    partsCostSar: 0,
    totalRecords: 0,
    scheduledCount: 0,
    inProgressCount: 0,
    completedCount: 0,
    overdueCount: 0,
    emergencyCount: 0,
    vehiclesInMaintenanceCount: 0,
  });
  const [costByType, setCostByType] = useState<CostByType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters initialized from search params where applicable
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MaintenanceStatus>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | MaintenanceType>('ALL');
  const [vehicleFilter, setVehicleFilter] = useState<string>(() => searchParams.get('vehicleId') || 'ALL');

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(() => searchParams.get('create') === '1');
  const [editingRecord, setEditingRecord] = useState<MaintenanceRecord | null>(null);
  const [selectedRecordForDetail, setSelectedRecordForDetail] = useState<MaintenanceRecord | null>(null);
  const [completeModalRecord, setCompleteModalRecord] = useState<MaintenanceRecord | null>(null);

  // Form State
  const [formVehicleId, setFormVehicleId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<MaintenanceType>('PREVENTIVE');
  const [formStatus, setFormStatus] = useState<MaintenanceStatus>('SCHEDULED');
  const [formScheduledDate, setFormScheduledDate] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formCompletedDate, setFormCompletedDate] = useState('');
  const [formOdometer, setFormOdometer] = useState('');
  const [formLaborCost, setFormLaborCost] = useState('');
  const [formPartsCost, setFormPartsCost] = useState('');
  const [formTotalCost, setFormTotalCost] = useState('');
  const [formVendor, setFormVendor] = useState('');
  const [formInvoiceNumber, setFormInvoiceNumber] = useState('');
  const [formWarrantyUntil, setFormWarrantyUntil] = useState('');
  const [formPartsReplaced, setFormPartsReplaced] = useState('');
  const [formNextServiceDate, setFormNextServiceDate] = useState('');
  const [formNextServiceKm, setFormNextServiceKm] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Quick Complete Form State
  const [completeLaborCost, setCompleteLaborCost] = useState('');
  const [completePartsCost, setCompletePartsCost] = useState('');
  const [completeTotalCost, setCompleteTotalCost] = useState('');
  const [completeInvoice, setCompleteInvoice] = useState('');
  const [completeVendor, setCompleteVendor] = useState('');
  const [completeNotes, setCompleteNotes] = useState('');
  const [completeSubmitting, setCompleteSubmitting] = useState(false);

  const debouncedSearchQuery = useDebouncedValue(searchQuery, 250);
  const vehiclesLoadedRef = useRef(false);

  const fetchData = useCallback((signal?: AbortSignal) => {
    const params = new URLSearchParams();
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (typeFilter !== 'ALL') params.set('type', typeFilter);
    if (vehicleFilter !== 'ALL') params.set('vehicleId', vehicleFilter);
    if (debouncedSearchQuery.trim()) params.set('search', debouncedSearchQuery.trim());
    if (vehiclesLoadedRef.current) params.set('includeVehicles', 'false');

    fetch(`/api/admin/maintenance?${params.toString()}`, { signal })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch maintenance records');
        return res.json();
      })
      .then((data) => {
        setRecords(data.records || []);
        if (Array.isArray(data.vehicles) && (data.vehicles.length > 0 || !vehiclesLoadedRef.current)) {
          setVehicles(data.vehicles);
          vehiclesLoadedRef.current = true;
        }
        if (data.summary) setSummary(data.summary);
        if (data.costByType) setCostByType(data.costByType);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) {
          return;
        }
        console.error(err);
        setError(err instanceof Error ? err.message : 'Error fetching maintenance records');
        setLoading(false);
      });
  }, [statusFilter, typeFilter, vehicleFilter, debouncedSearchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    fetchData(controller.signal);
    return () => {
      controller.abort();
    };
  }, [fetchData]);

  // Synchronous form calculation handlers
  const updateFormLabor = (val: string) => {
    setFormLaborCost(val);
    const l = parseFloat(val) || 0;
    const p = parseFloat(formPartsCost) || 0;
    if (l > 0 || p > 0) setFormTotalCost((l + p).toString());
  };

  const updateFormParts = (val: string) => {
    setFormPartsCost(val);
    const l = parseFloat(formLaborCost) || 0;
    const p = parseFloat(val) || 0;
    if (l > 0 || p > 0) setFormTotalCost((l + p).toString());
  };

  const updateCompleteLabor = (val: string) => {
    setCompleteLaborCost(val);
    const l = parseFloat(val) || 0;
    const p = parseFloat(completePartsCost) || 0;
    if (l > 0 || p > 0) setCompleteTotalCost((l + p).toString());
  };

  const updateCompleteParts = (val: string) => {
    setCompletePartsCost(val);
    const l = parseFloat(completeLaborCost) || 0;
    const p = parseFloat(val) || 0;
    if (l > 0 || p > 0) setCompleteTotalCost((l + p).toString());
  };

  const handleOpenCreateModal = () => {
    setEditingRecord(null);
    setFormVehicleId(vehicles[0]?.id || '');
    setFormTitle('');
    setFormType('PREVENTIVE');
    setFormStatus('SCHEDULED');
    setFormScheduledDate(new Date().toISOString().split('T')[0]);
    setFormStartDate('');
    setFormCompletedDate('');
    setFormOdometer('');
    setFormLaborCost('');
    setFormPartsCost('');
    setFormTotalCost('');
    setFormVendor('');
    setFormInvoiceNumber('');
    setFormWarrantyUntil('');
    setFormPartsReplaced('');
    setFormNextServiceDate('');
    setFormNextServiceKm('');
    setFormNotes('');
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (rec: MaintenanceRecord) => {
    setEditingRecord(rec);
    setFormVehicleId(rec.vehicleId);
    setFormTitle(rec.title);
    setFormType(rec.type);
    setFormStatus(rec.status);
    setFormScheduledDate(rec.scheduledDate ? rec.scheduledDate.split('T')[0] : '');
    setFormStartDate(rec.startDate ? rec.startDate.split('T')[0] : '');
    setFormCompletedDate(rec.completedDate ? rec.completedDate.split('T')[0] : '');
    setFormOdometer(rec.odometerAtService ? rec.odometerAtService.toString() : '');
    setFormLaborCost(rec.laborCostSar ? rec.laborCostSar.toString() : '');
    setFormPartsCost(rec.partsCostSar ? rec.partsCostSar.toString() : '');
    setFormTotalCost(rec.totalCostSar ? rec.totalCostSar.toString() : '');
    setFormVendor(rec.vendor || '');
    setFormInvoiceNumber(rec.invoiceNumber || '');
    setFormWarrantyUntil(rec.warrantyUntil ? rec.warrantyUntil.split('T')[0] : '');
    setFormPartsReplaced(rec.partsReplaced || '');
    setFormNextServiceDate(rec.nextServiceDate ? rec.nextServiceDate.split('T')[0] : '');
    setFormNextServiceKm(rec.nextServiceKm ? rec.nextServiceKm.toString() : '');
    setFormNotes(rec.notes || '');
    setIsCreateModalOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formVehicleId || !formTitle.trim()) {
      alert('Please select a vehicle and enter a title');
      return;
    }

    try {
      setFormSubmitting(true);
      const payload = {
        vehicleId: formVehicleId,
        title: formTitle.trim(),
        type: formType,
        status: formStatus,
        scheduledDate: formScheduledDate ? new Date(formScheduledDate).toISOString() : null,
        startDate: formStartDate ? new Date(formStartDate).toISOString() : null,
        completedDate: formCompletedDate ? new Date(formCompletedDate).toISOString() : null,
        odometerAtService: formOdometer ? parseFloat(formOdometer) : null,
        laborCostSar: formLaborCost ? parseFloat(formLaborCost) : null,
        partsCostSar: formPartsCost ? parseFloat(formPartsCost) : null,
        totalCostSar: formTotalCost ? parseFloat(formTotalCost) : null,
        vendor: formVendor.trim() || null,
        invoiceNumber: formInvoiceNumber.trim() || null,
        warrantyUntil: formWarrantyUntil ? new Date(formWarrantyUntil).toISOString() : null,
        partsReplaced: formPartsReplaced.trim() || null,
        nextServiceDate: formNextServiceDate ? new Date(formNextServiceDate).toISOString() : null,
        nextServiceKm: formNextServiceKm ? parseFloat(formNextServiceKm) : null,
        notes: formNotes.trim() || null,
      };

      const url = editingRecord ? `/api/admin/maintenance/${editingRecord.id}` : '/api/admin/maintenance';
      const method = editingRecord ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to save maintenance record');
      }

      setIsCreateModalOpen(false);
      setEditingRecord(null);
      fetchData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error saving record');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleStartWork = async (rec: MaintenanceRecord) => {
    try {
      const res = await fetch(`/api/admin/maintenance/${rec.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'IN_PROGRESS',
          startDate: new Date().toISOString(),
        }),
      });
      if (!res.ok) throw new Error('Failed to start work order');
      fetchData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error starting work order');
    }
  };

  const handleOpenCompleteModal = (rec: MaintenanceRecord) => {
    setCompleteModalRecord(rec);
    setCompleteLaborCost(rec.laborCostSar ? rec.laborCostSar.toString() : '');
    setCompletePartsCost(rec.partsCostSar ? rec.partsCostSar.toString() : '');
    setCompleteTotalCost(rec.totalCostSar ? rec.totalCostSar.toString() : '');
    setCompleteInvoice(rec.invoiceNumber || '');
    setCompleteVendor(rec.vendor || '');
    setCompleteNotes(rec.notes || '');
  };

  const handleSubmitComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeModalRecord) return;

    try {
      setCompleteSubmitting(true);
      const res = await fetch(`/api/admin/maintenance/${completeModalRecord.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'COMPLETED',
          completedDate: new Date().toISOString(),
          laborCostSar: completeLaborCost ? parseFloat(completeLaborCost) : null,
          partsCostSar: completePartsCost ? parseFloat(completePartsCost) : null,
          totalCostSar: completeTotalCost ? parseFloat(completeTotalCost) : null,
          vendor: completeVendor.trim() || null,
          invoiceNumber: completeInvoice.trim() || null,
          notes: completeNotes.trim() || null,
        }),
      });

      if (!res.ok) throw new Error('Failed to complete maintenance work order');

      setCompleteModalRecord(null);
      fetchData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error completing work order');
    } finally {
      setCompleteSubmitting(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    if (!confirm('Are you sure you want to delete this maintenance record?')) return;
    try {
      const res = await fetch(`/api/admin/maintenance/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete maintenance record');
      fetchData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error deleting record');
    }
  };

  // Top Costliest Vehicles ranking
  const topVehicles = useMemo(() => {
    const map: Record<string, { vehicle: VehicleSummary; totalCost: number; recordCount: number }> = {};
    records.forEach((r) => {
      if (!map[r.vehicleId]) {
        map[r.vehicleId] = {
          vehicle: r.vehicle,
          totalCost: 0,
          recordCount: 0,
        };
      }
      map[r.vehicleId].totalCost += r.totalCostSar || 0;
      map[r.vehicleId].recordCount += 1;
    });

    return Object.values(map)
      .sort((a, b) => b.totalCost - a.totalCost)
      .slice(0, 4);
  }, [records]);

  return (
    <div className="flex-1 p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        eyebrow="Fleet Operations · Vehicle Health & Cost Control"
        title="Fleet Maintenance & Cost Management"
        subtitle="Track work orders, workshop invoices, parts warranties, and vehicle lifecycle costs in SAR."
        actions={
          <>
            <Link href="/admin/vehicles" className={SECONDARY_BUTTON_CLASS}>
              <Truck className="w-4 h-4 text-[var(--muted)]" />
              <span>View Fleet</span>
            </Link>
            <button onClick={handleOpenCreateModal} className={PRIMARY_BUTTON_CLASS}>
              <Plus className="w-4 h-4" />
              <span>Schedule Maintenance</span>
            </button>
          </>
        }
      />

      {/* ── KPI Header Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Cost Spend Card */}
        <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between text-xs text-[var(--muted)] mb-2">
            <span className="font-medium">Total Maintenance Spend</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-[var(--foreground)] mb-1">
            {formatSar(summary.totalCostSar)}
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--muted)] pt-1 border-t border-[var(--border)]/50 mt-2">
            <span>
              Labor: <strong className="text-[var(--foreground)] font-semibold">{formatSar(summary.laborCostSar)}</strong>
            </span>
            <span>•</span>
            <span>
              Parts: <strong className="text-[var(--foreground)] font-semibold">{formatSar(summary.partsCostSar)}</strong>
            </span>
          </div>
        </div>

        {/* Vehicles Grounded / In Maintenance */}
        <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-[var(--muted)] mb-2">
            <span className="font-medium">Vehicles Grounded</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${summary.vehiclesInMaintenanceCount > 0 ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-[var(--foreground)] mb-1 flex items-baseline gap-2">
            <span>{summary.vehiclesInMaintenanceCount}</span>
            <span className="text-xs font-normal text-[var(--muted)]">in maintenance</span>
          </div>
          <div className="text-xs text-[var(--muted)] pt-1 border-t border-[var(--border)]/50 mt-2 flex items-center justify-between">
            <span>Active Fleet Status</span>
            <span className={summary.vehiclesInMaintenanceCount > 0 ? 'text-amber-400 font-medium' : 'text-emerald-400 font-medium'}>
              {summary.vehiclesInMaintenanceCount > 0 ? 'Requires attention' : '100% Operational'}
            </span>
          </div>
        </div>

        {/* Active Work Orders */}
        <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-[var(--muted)] mb-2">
            <span className="font-medium">Active Work Orders</span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-[var(--foreground)] mb-1 flex items-baseline gap-2">
            <span>{summary.inProgressCount + summary.scheduledCount}</span>
            <span className="text-xs font-normal text-[var(--muted)]">work orders</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--muted)] pt-1 border-t border-[var(--border)]/50 mt-2">
            <span className="text-amber-400 font-medium">{summary.inProgressCount} in progress</span>
            <span>•</span>
            <span className="text-blue-400 font-medium">{summary.scheduledCount} scheduled</span>
          </div>
        </div>

        {/* Overdue & Emergency Alert */}
        <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-[var(--muted)] mb-2">
            <span className="font-medium">Critical / Overdue</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${(summary.overdueCount + summary.emergencyCount) > 0 ? 'bg-rose-500/10 text-rose-400' : 'bg-zinc-500/10 text-zinc-400'}`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold tracking-tight text-[var(--foreground)] mb-1 flex items-baseline gap-2">
            <span className={(summary.overdueCount + summary.emergencyCount) > 0 ? 'text-rose-400' : ''}>
              {summary.overdueCount + summary.emergencyCount}
            </span>
            <span className="text-xs font-normal text-[var(--muted)]">critical alerts</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--muted)] pt-1 border-t border-[var(--border)]/50 mt-2">
            <span className="text-rose-400 font-medium">{summary.emergencyCount} Emergency</span>
            <span>•</span>
            <span>{summary.overdueCount} Overdue</span>
          </div>
        </div>
      </div>

      {/* ── Cost Intelligence & Breakdown Widgets ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Cost by Maintenance Type Widget */}
        <div className="lg:col-span-2 p-5 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent)]" />
                Cost Breakdown by Service Category
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Preventive vs Corrective & Overhaul distribution in Saudi Riyals
              </p>
            </div>
            <span className="text-xs text-[var(--muted)] font-mono">
              Total {summary.totalRecords} records
            </span>
          </div>

          <div className="space-y-3.5">
            {costByType.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-4 text-center">No maintenance expense data available yet.</p>
            ) : (
              costByType.map((item) => {
                const badge = getTypeBadge(item.type as MaintenanceType);
                const percent = summary.totalCostSar > 0 ? Math.round((item.cost / summary.totalCostSar) * 100) : 0;
                return (
                  <div key={item.type} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${badge.color}`}>
                          {badge.label}
                        </span>
                        <span className="text-[var(--muted)]">({item.count} work orders)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--foreground)]">{formatSar(item.cost)}</span>
                        <span className="text-[var(--muted)] font-mono w-10 text-right">{percent}%</span>
                      </div>
                    </div>
                    {/* Progress bar */}
                    <div className="w-full h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(percent, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Highest Spend Vehicles */}
        <div className="p-5 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
              <Car className="w-4 h-4 text-amber-400" />
              Costliest Vehicles
            </h2>
            <span className="text-[11px] text-[var(--muted)]">Highest Spend</span>
          </div>
          <p className="text-xs text-[var(--muted)] mb-3">
            Vehicles consuming the highest repair and maintenance budget.
          </p>

          <div className="flex-1 space-y-3">
            {topVehicles.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-xs text-[var(--muted)]">
                No recorded vehicle expenses yet.
              </div>
            ) : (
              topVehicles.map((tv, idx) => (
                <div
                  key={tv.vehicle.id}
                  onClick={() => setVehicleFilter(tv.vehicle.id)}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/50 cursor-pointer transition-all"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-6 h-6 rounded bg-[var(--card)] border border-[var(--border)] text-xs font-bold flex items-center justify-center text-[var(--muted)]">
                      #{idx + 1}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--foreground)]">
                        {tv.vehicle.fleetNumber} <span className="font-normal text-[var(--muted)]">({tv.vehicle.make} {tv.vehicle.model})</span>
                      </div>
                      <div className="text-[11px] text-[var(--muted)] flex items-center gap-1.5 font-mono">
                        <span>{tv.vehicle.licensePlate}</span>
                        <span>•</span>
                        <span>{tv.recordCount} jobs</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-amber-400">{formatSar(tv.totalCost)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Filters & Search Toolbar ── */}
      <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {(['ALL', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED'] as const).map((tab) => {
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 border ${
                    active
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)] shadow-xs'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {tab === 'ALL' ? 'All Work Orders' : tab.replace('_', ' ')}
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plate, fleet #, vendor, title..."
              className={`${SHARED_INPUT_CLASS} pl-9 pr-8 py-1.5 text-xs`}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Secondary dropdown filters */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--border)]/60 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[var(--muted)]">Service Type:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | MaintenanceType)}
              className="px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
            >
              <option value="ALL">All Types</option>
              <option value="PREVENTIVE">Preventive</option>
              <option value="CORRECTIVE">Corrective</option>
              <option value="EMERGENCY">Emergency</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="OVERHAUL">Overhaul</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[var(--muted)]">Vehicle:</span>
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              className="px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden max-w-xs"
            >
              <option value="ALL">All Vehicles ({vehicles.length})</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.fleetNumber} - {v.make} {v.model} ({v.licensePlate})
                </option>
              ))}
            </select>
          </div>

          {(typeFilter !== 'ALL' || vehicleFilter !== 'ALL' || searchQuery || statusFilter !== 'ALL') && (
            <button
              onClick={() => {
                setTypeFilter('ALL');
                setVehicleFilter('ALL');
                setStatusFilter('ALL');
                setSearchQuery('');
              }}
              className="ml-auto text-xs text-[var(--muted)] hover:text-[var(--foreground)] underline underline-offset-2"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* ── Maintenance Records Table ── */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-[var(--muted)] flex flex-col items-center justify-center gap-2">
            <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
            Loading maintenance records...
          </div>
        ) : error ? (
          <div className="p-8 text-center text-xs text-rose-400">
            {error}
          </div>
        ) : records.length === 0 ? (
          <div className="p-16 text-center text-xs text-[var(--muted)] space-y-3">
            <div className="w-12 h-12 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--muted)]">
              <Wrench className="w-6 h-6" />
            </div>
            <div className="text-sm font-semibold text-[var(--foreground)]">No maintenance records found</div>
            <p className="max-w-md mx-auto">
              No work orders match the selected filters. Click below to schedule preventive or corrective maintenance for your fleet.
            </p>
            <button
              onClick={handleOpenCreateModal}
              className={PRIMARY_BUTTON_CLASS}
            >
              <Plus className="w-4 h-4" />
              <span>Schedule Maintenance</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface)]/50 text-[var(--muted)] font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Work Order</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Cost Breakdown (SAR)</th>
                  <th className="py-3 px-4">Vendor & Invoice</th>
                  <th className="py-3 px-4">Schedule / Odometer</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/60 text-[var(--foreground)]">
                {records.map((rec) => {
                  const statusInfo = getStatusBadge(rec.status);
                  const typeInfo = getTypeBadge(rec.type);
                  const StatusIcon = statusInfo.icon;

                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-[var(--surface)]/50 transition-colors group"
                    >
                      {/* Vehicle Cell */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0 text-[var(--muted)] mt-0.5">
                            <Truck className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                              <span>{rec.vehicle.fleetNumber}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--foreground)]">
                                {rec.vehicle.licensePlate}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--muted)]">
                              {rec.vehicle.make} {rec.vehicle.model}
                            </div>
                            {rec.vehicle.assignedDriver && (
                              <div className="text-[10px] text-[var(--muted)] flex items-center gap-1 mt-0.5">
                                <User className="w-3 h-3 opacity-60" />
                                {rec.vehicle.assignedDriver.firstName} {rec.vehicle.assignedDriver.lastName}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Work Order Title & Type */}
                      <td className="py-3.5 px-4 align-top max-w-xs">
                        <div className="space-y-1">
                          <div className="font-semibold text-[var(--foreground)] text-[13px] line-clamp-1">
                            {rec.title}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${typeInfo.color}`}>
                              {typeInfo.label}
                            </span>
                            {rec.partsReplaced && (
                              <span className="text-[10px] text-[var(--muted)] truncate max-w-[140px]" title={rec.partsReplaced}>
                                Parts: {rec.partsReplaced}
                              </span>
                            )}
                          </div>
                          {rec.description && (
                            <p className="text-[11px] text-[var(--muted)] line-clamp-2 mt-0.5">
                              {rec.description}
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusInfo.bg}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} />
                            <StatusIcon className="w-3 h-3" />
                            {statusInfo.label}
                          </span>
                          {rec.status === 'COMPLETED' && rec.completedDate && (
                            <div className="text-[10px] text-[var(--muted)]">
                              Done {formatDate(rec.completedDate)}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Cost Breakdown */}
                      <td className="py-3.5 px-4 align-top font-mono">
                        <div className="space-y-0.5">
                          <div className="text-[13px] font-bold text-[var(--foreground)]">
                            {formatSar(rec.totalCostSar)}
                          </div>
                          <div className="text-[10px] text-[var(--muted)] flex items-center gap-2">
                            <span>Labor: {formatSar(rec.laborCostSar)}</span>
                            <span>•</span>
                            <span>Parts: {formatSar(rec.partsCostSar)}</span>
                          </div>
                        </div>
                      </td>

                      {/* Vendor & Invoice */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1">
                          <div className="font-medium text-[var(--foreground)] text-xs">
                            {rec.vendor || <span className="text-[var(--muted)] italic">In-house / Unassigned</span>}
                          </div>
                          {rec.invoiceNumber && (
                            <div className="flex items-center gap-1 text-[11px] text-[var(--muted)]">
                              <Receipt className="w-3 h-3" />
                              <span className="font-mono">{rec.invoiceNumber}</span>
                            </div>
                          )}
                          {rec.warrantyUntil && (
                            <div className="text-[10px] text-emerald-400 flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Warranty to {formatDate(rec.warrantyUntil)}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Schedule / Odometer */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center gap-1.5 text-[var(--foreground)]">
                            <Calendar className="w-3.5 h-3.5 text-[var(--muted)]" />
                            <span>{formatDate(rec.scheduledDate || rec.createdAt)}</span>
                          </div>
                          {rec.odometerAtService && (
                            <div className="text-[11px] text-[var(--muted)] font-mono">
                              @ {rec.odometerAtService.toLocaleString()} km
                            </div>
                          )}
                          {rec.nextServiceDate && (
                            <div className="text-[10px] text-sky-400">
                              Next: {formatDate(rec.nextServiceDate)}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Quick workflow actions */}
                          {rec.status === 'SCHEDULED' && (
                            <button
                              onClick={() => handleStartWork(rec)}
                              title="Start Work Order (sets vehicle to In Maintenance)"
                              className="px-2.5 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 text-[11px] font-semibold transition-colors"
                            >
                              Start Service
                            </button>
                          )}
                          {rec.status === 'IN_PROGRESS' && (
                            <button
                              onClick={() => handleOpenCompleteModal(rec)}
                              title="Close work order and restore vehicle to Active"
                              className="px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 text-[11px] font-semibold transition-colors"
                            >
                              Complete
                            </button>
                          )}

                          {/* Detail View */}
                          <button
                            onClick={() => setSelectedRecordForDetail(rec)}
                            title="View Details"
                            className="p-1.5 rounded hover:bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit */}
                          <button
                            onClick={() => handleOpenEditModal(rec)}
                            title="Edit Work Order"
                            className="p-1.5 rounded hover:bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => handleDeleteRecord(rec.id)}
                            title="Delete Record"
                            className="p-1.5 rounded hover:bg-rose-500/10 text-[var(--muted)] hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── CREATE / EDIT WORK ORDER MODAL ── */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-[var(--surface)]/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--accent)]/10 text-[var(--accent)] flex items-center justify-center">
                  <Wrench className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--foreground)]">
                    {editingRecord ? 'Edit Maintenance Work Order' : 'Schedule Fleet Maintenance'}
                  </h3>
                  <p className="text-xs text-[var(--muted)]">
                    Configure work order, parts expenses, workshop invoice, and return-to-service schedule.
                  </p>
                </div>
              </div>
              <CloseButton onClick={() => setIsCreateModalOpen(false)} />
            </div>

            <form onSubmit={handleSaveRecord} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Vehicle Selection */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                  Vehicle <span className="text-rose-400">*</span>
                </label>
                <select
                  value={formVehicleId}
                  onChange={(e) => setFormVehicleId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden focus:border-[var(--accent)]"
                >
                  <option value="">Select Vehicle...</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.fleetNumber} - {v.make} {v.model} ({v.licensePlate})
                      {v.currentOdometerKm ? ` • ${v.currentOdometerKm.toLocaleString()} km` : ''}
                      {v.status === 'IN_MAINTENANCE' ? ' [IN MAINTENANCE]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Title & Type */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Work Order Title <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. 50,000 km Major Service & Brake Pad Replacement"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Type
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as MaintenanceType)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                  >
                    <option value="PREVENTIVE">Preventive</option>
                    <option value="CORRECTIVE">Corrective</option>
                    <option value="EMERGENCY">Emergency</option>
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="OVERHAUL">Overhaul</option>
                  </select>
                </div>
              </div>

              {/* Status & Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as MaintenanceStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                  >
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Scheduled Date
                  </label>
                  <input
                    type="date"
                    value={formScheduledDate}
                    onChange={(e) => setFormScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Completed Date
                  </label>
                  <input
                    type="date"
                    value={formCompletedDate}
                    onChange={(e) => setFormCompletedDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Cost Management Section */}
              <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)]/60 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--foreground)] flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                    Financial & Invoice Breakdown (SAR)
                  </span>
                  <span className="text-[11px] text-[var(--muted)] font-mono">
                    Total auto-sums Labor + Parts
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                      Labor Cost (SAR)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formLaborCost}
                      onChange={(e) => updateFormLabor(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                      Parts Cost (SAR)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formPartsCost}
                      onChange={(e) => updateFormParts(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-emerald-400 mb-1">
                      Total Cost (SAR)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formTotalCost}
                      onChange={(e) => setFormTotalCost(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg border border-emerald-500/30 bg-[var(--card)] text-emerald-400 font-bold text-xs font-mono focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                      Workshop / Vendor
                    </label>
                    <input
                      type="text"
                      value={formVendor}
                      onChange={(e) => setFormVendor(e.target.value)}
                      placeholder="e.g. Petromin Express, Depot Workshop"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] text-xs focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                      Invoice / Bill #
                    </label>
                    <input
                      type="text"
                      value={formInvoiceNumber}
                      onChange={(e) => setFormInvoiceNumber(e.target.value)}
                      placeholder="e.g. INV-2024-998"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                      Warranty Expiry
                    </label>
                    <input
                      type="date"
                      value={formWarrantyUntil}
                      onChange={(e) => setFormWarrantyUntil(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] text-xs focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Parts Replaced */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                  Parts Replaced / Materials Used
                </label>
                <input
                  type="text"
                  value={formPartsReplaced}
                  onChange={(e) => setFormPartsReplaced(e.target.value)}
                  placeholder="e.g. Front ceramic brake pads, synthetic engine oil 5W-30, air filter"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                />
              </div>

              {/* Odometer & Next Service Targets */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Odometer at Service (km)
                  </label>
                  <input
                    type="number"
                    value={formOdometer}
                    onChange={(e) => setFormOdometer(e.target.value)}
                    placeholder="e.g. 52400"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Next Service Due (Date)
                  </label>
                  <input
                    type="date"
                    value={formNextServiceDate}
                    onChange={(e) => setFormNextServiceDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                    Next Service Due (Km)
                  </label>
                  <input
                    type="number"
                    value={formNextServiceKm}
                    onChange={(e) => setFormNextServiceKm(e.target.value)}
                    placeholder="e.g. 62400"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-[11px] font-semibold text-[var(--muted)] mb-1 uppercase tracking-wider">
                  Technician Notes & Diagnostic Observations
                </label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Detailed inspection findings, wear and tear remarks, tire tread depth..."
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                />
              </div>

              {/* Form Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-50 transition-all flex items-center gap-1.5"
                >
                  {formSubmitting && <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                  {editingRecord ? 'Save Changes' : 'Create Work Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── QUICK COMPLETE WORK ORDER MODAL ── */}
      {completeModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)] bg-[var(--surface)]/50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--foreground)]">Complete Work Order</h3>
                  <p className="text-[11px] text-[var(--muted)]">
                    {completeModalRecord.vehicle.fleetNumber} • {completeModalRecord.title}
                  </p>
                </div>
              </div>
              <CloseButton onClick={() => setCompleteModalRecord(null)} />
            </div>

            <form onSubmit={handleSubmitComplete} className="p-5 space-y-3.5">
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400">
                Completing this work order will automatically restore vehicle <strong>{completeModalRecord.vehicle.fleetNumber}</strong> to <strong>ACTIVE</strong> operational status.
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Labor Cost (SAR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={completeLaborCost}
                    onChange={(e) => updateCompleteLabor(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Parts Cost (SAR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={completePartsCost}
                    onChange={(e) => updateCompleteParts(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-400 mb-1">
                  Final Invoice Total (SAR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={completeTotalCost}
                  onChange={(e) => setCompleteTotalCost(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-lg border border-emerald-500/30 bg-[var(--surface)] text-emerald-400 font-bold text-sm font-mono focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Vendor / Shop
                  </label>
                  <input
                    type="text"
                    value={completeVendor}
                    onChange={(e) => setCompleteVendor(e.target.value)}
                    placeholder="Workshop name"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                    Invoice #
                  </label>
                  <input
                    type="text"
                    value={completeInvoice}
                    onChange={(e) => setCompleteInvoice(e.target.value)}
                    placeholder="Invoice reference"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs font-mono focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--muted)] mb-1">
                  Completion Remarks
                </label>
                <textarea
                  rows={2}
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  placeholder="All safety checks passed, ready for dispatch..."
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] text-xs focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setCompleteModalRecord(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={completeSubmitting}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 transition-all flex items-center gap-1.5"
                >
                  {completeSubmitting && <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                  Confirm Completion
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── WORK ORDER DETAIL MODAL / DRAWER ── */}
      {selectedRecordForDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)] bg-[var(--surface)]/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--accent)]/10 text-[var(--accent)] flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--foreground)]">Work Order Details</h3>
                  <p className="text-[11px] text-[var(--muted)] font-mono">
                    ID: {selectedRecordForDetail.id}
                  </p>
                </div>
              </div>
              <CloseButton onClick={() => setSelectedRecordForDetail(null)} />
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              {/* Vehicle Banner */}
              <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]/60 flex items-center justify-between">
                <div>
                  <div className="text-[13px] font-bold text-[var(--foreground)] flex items-center gap-2">
                    <span>{selectedRecordForDetail.vehicle.fleetNumber}</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)]">
                      {selectedRecordForDetail.vehicle.licensePlate}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--muted)] mt-0.5">
                    {selectedRecordForDetail.vehicle.make} {selectedRecordForDetail.vehicle.model}
                  </div>
                </div>
                <div className="text-right">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusBadge(selectedRecordForDetail.status).bg}`}>
                    {getStatusBadge(selectedRecordForDetail.status).label}
                  </span>
                </div>
              </div>

              {/* Title & Description */}
              <div className="space-y-1">
                <div className="font-bold text-[14px] text-[var(--foreground)]">
                  {selectedRecordForDetail.title}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${getTypeBadge(selectedRecordForDetail.type).color}`}>
                    {getTypeBadge(selectedRecordForDetail.type).label}
                  </span>
                  <span className="text-[var(--muted)]">Created {formatDate(selectedRecordForDetail.createdAt)}</span>
                </div>
                {selectedRecordForDetail.description && (
                  <p className="text-[var(--foreground)]/80 mt-2 p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                    {selectedRecordForDetail.description}
                  </p>
                )}
              </div>

              {/* Financial Box */}
              <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-400">
                  <span className="flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5" />
                    Total Maintenance Invoiced
                  </span>
                  <span className="text-sm font-bold font-mono">
                    {formatSar(selectedRecordForDetail.totalCostSar)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-emerald-500/20 text-[var(--muted)]">
                  <div>Labor Cost: <strong className="text-[var(--foreground)] font-mono">{formatSar(selectedRecordForDetail.laborCostSar)}</strong></div>
                  <div>Parts Cost: <strong className="text-[var(--foreground)] font-mono">{formatSar(selectedRecordForDetail.partsCostSar)}</strong></div>
                </div>
                {(selectedRecordForDetail.vendor || selectedRecordForDetail.invoiceNumber) && (
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-emerald-500/20 text-[var(--muted)]">
                    <div>Vendor: <strong className="text-[var(--foreground)]">{selectedRecordForDetail.vendor || '—'}</strong></div>
                    <div>Invoice #: <strong className="text-[var(--foreground)] font-mono">{selectedRecordForDetail.invoiceNumber || '—'}</strong></div>
                  </div>
                )}
              </div>

              {/* Parts & Warranty */}
              {(selectedRecordForDetail.partsReplaced || selectedRecordForDetail.warrantyUntil) && (
                <div className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] space-y-1.5">
                  <div className="font-semibold text-[var(--foreground)] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Parts & Warranty Coverage
                  </div>
                  {selectedRecordForDetail.partsReplaced && (
                    <div className="text-[var(--muted)] text-[11px]">
                      Parts: <span className="text-[var(--foreground)]">{selectedRecordForDetail.partsReplaced}</span>
                    </div>
                  )}
                  {selectedRecordForDetail.warrantyUntil && (
                    <div className="text-emerald-400 text-[11px]">
                      Warranty Active Until: <strong>{formatDate(selectedRecordForDetail.warrantyUntil)}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* Service Dates & Target Intervals */}
              <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                <div>
                  <div className="text-[10px] text-[var(--muted)]">Scheduled Date</div>
                  <div className="font-medium text-[var(--foreground)]">{formatDate(selectedRecordForDetail.scheduledDate)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--muted)]">Completed Date</div>
                  <div className="font-medium text-[var(--foreground)]">{formatDate(selectedRecordForDetail.completedDate)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--muted)]">Odometer at Service</div>
                  <div className="font-mono text-[var(--foreground)]">
                    {selectedRecordForDetail.odometerAtService ? `${selectedRecordForDetail.odometerAtService.toLocaleString()} km` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--muted)]">Next Service Due</div>
                  <div className="font-mono text-sky-400">
                    {selectedRecordForDetail.nextServiceDate ? formatDate(selectedRecordForDetail.nextServiceDate) : ''}
                    {selectedRecordForDetail.nextServiceKm ? ` (${selectedRecordForDetail.nextServiceKm.toLocaleString()} km)` : ''}
                    {!selectedRecordForDetail.nextServiceDate && !selectedRecordForDetail.nextServiceKm ? '—' : ''}
                  </div>
                </div>
              </div>

              {selectedRecordForDetail.notes && (
                <div>
                  <div className="text-[11px] font-semibold text-[var(--muted)] mb-1">Remarks & Notes:</div>
                  <p className="text-[11px] text-[var(--foreground)] p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)]">
                    {selectedRecordForDetail.notes}
                  </p>
                </div>
              )}

              {(() => {
                const defectPhotoUrl = extractMaintenancePhotoUrl(selectedRecordForDetail.notes);
                if (!defectPhotoUrl) {
                  return null;
                }
                return (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-semibold text-[var(--muted)]">Reported Photo:</span>
                      <a
                        href={defectPhotoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                      >
                        Open Original
                      </a>
                    </div>
                    <img
                      src={defectPhotoUrl}
                      alt="Reported defect"
                      className="max-h-48 rounded-lg border border-[var(--border)] object-contain bg-[var(--surface)]"
                    />
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)]/50">
              <button
                onClick={() => {
                  const rec = selectedRecordForDetail;
                  setSelectedRecordForDetail(null);
                  handleOpenEditModal(rec);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface)] flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Record
              </button>
              <button
                onClick={() => setSelectedRecordForDetail(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white hover:opacity-90"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FleetMaintenancePage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 p-8 text-center text-xs text-[var(--muted)] flex items-center justify-center">
          Loading Maintenance Hub...
        </div>
      }
    >
      <MaintenanceContent />
    </Suspense>
  );
}
