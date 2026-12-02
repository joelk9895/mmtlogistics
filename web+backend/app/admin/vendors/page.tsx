'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Truck,
  Building2,
  Search,
  Plus,
  AlertTriangle,
  ShieldCheck,
  Star,
  CheckCircle2,
  AlertCircle,
  Layers,
  Package,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { PaymentTerms, VendorStatus } from '@prisma/client';
import type { VendorComplianceResult } from '@/lib/vendor';
import {
  CloseButton,
  EmptyState,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
} from '@/components/ui/AdminPrimitives';
import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  SHARED_INPUT_CLASS,
} from '@/lib/ui-styles';
import { isAbortError, useDebouncedValue } from '@/lib/use-debounced-value';

type VendorRecord = {
  id: string;
  vendorCode: string;
  name: string;
  nameAr: string | null;
  tradeName: string | null;
  status: VendorStatus;
  rating: number | null;
  crNumber: string | null;
  crExpiryDate: string | null;
  transportLicenseNumber: string | null;
  transportLicenseExpiry: string | null;
  vatNumber: string | null;
  vatTreatment: string | null;
  nationalAddress: string | null;
  contactPerson: string;
  contactTitle: string | null;
  phone: string;
  alternatePhone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string;
  fleetSize: number;
  vehicleTypesOffered: string | null;
  serviceRegions: string | null;
  paymentTerms: PaymentTerms;
  currency: string;
  bankName: string | null;
  ibanNumber: string | null;
  beneficiaryName: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  notes: string | null;
  compliance: VendorComplianceResult;
  _count?: {
    orders: number;
  };
};

type VendorSummary = {
  totalCount: number;
  activeCount: number;
  totalFleetCapacity: number;
  expiringLicensesCount: number;
};

type VendorFormData = {
  name: string;
  nameAr: string;
  tradeName: string;
  status: VendorStatus;
  rating: string;
  crNumber: string;
  crExpiryDate: string;
  transportLicenseNumber: string;
  transportLicenseExpiry: string;
  vatNumber: string;
  vatTreatment: string;
  contactPerson: string;
  contactTitle: string;
  phone: string;
  alternatePhone: string;
  whatsapp: string;
  email: string;
  website: string;
  address: string;
  city: string;
  region: string;
  postalCode: string;
  fleetSize: string;
  vehicleTypesOffered: string;
  serviceRegions: string;
  paymentTerms: PaymentTerms;
  bankName: string;
  ibanNumber: string;
  beneficiaryName: string;
  notes: string;
};

const initialFormData: VendorFormData = {
  name: '',
  nameAr: '',
  tradeName: '',
  status: 'ACTIVE',
  rating: '5.0',
  crNumber: '',
  crExpiryDate: '',
  transportLicenseNumber: '',
  transportLicenseExpiry: '',
  vatNumber: '',
  vatTreatment: 'STANDARD',
  contactPerson: '',
  contactTitle: 'Fleet Dispatcher',
  phone: '',
  alternatePhone: '',
  whatsapp: '',
  email: '',
  website: '',
  address: '',
  city: 'Riyadh',
  region: 'Central',
  postalCode: '',
  fleetSize: '10',
  vehicleTypesOffered: 'Flatbed 40ft, Curtainside',
  serviceRegions: 'Central, Western, Eastern',
  paymentTerms: 'NET_30',
  bankName: '',
  ibanNumber: '',
  beneficiaryName: '',
  notes: '',
};

const FORM_TABS = ['Company', 'Fleet & Operations', 'Saudi Compliance', 'Bank & Terms'] as const;
type FormTab = (typeof FORM_TABS)[number];

const STATUS_CONFIG: Record<VendorStatus, { label: string; text: string; bg: string }> = {
  ACTIVE: { label: 'Active', text: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  INACTIVE: { label: 'Inactive', text: 'text-zinc-400', bg: 'bg-zinc-500/10' },
  ON_HOLD: { label: 'On Hold', text: 'text-amber-400', bg: 'bg-amber-500/10' },
  BLACKLISTED: { label: 'Blacklisted', text: 'text-red-400', bg: 'bg-red-500/10' },
  PENDING_VERIFICATION: { label: 'Pending Verification', text: 'text-blue-400', bg: 'bg-blue-500/10' },
};

const PAYMENT_TERMS_LABELS: Record<PaymentTerms, string> = {
  CASH: 'Cash',
  COD: 'Cash on Delivery',
  NET_15: 'Net 15 Days',
  NET_30: 'Net 30 Days',
  NET_45: 'Net 45 Days',
  NET_60: 'Net 60 Days',
  NET_90: 'Net 90 Days',
  PREPAID: 'Prepaid',
  CREDIT: 'Credit Line',
};

const COMMON_VEHICLE_TYPES = [
  'Flatbed 40ft',
  'Curtainside 40ft',
  'Reefer (Chilled/Frozen)',
  'Dyna 3-Ton',
  'Dyna 5-Ton',
  'Lowbed Heavy Haul',
  'Side Grid / Grain',
  'Box Truck',
];

const COMMON_REGIONS = [
  'Central (Riyadh, Qassim)',
  'Western (Jeddah, Makkah, Medina)',
  'Eastern (Dammam, Khobar, Jubail)',
  'Southern (Abha, Jazan)',
  'Northern (Tabuk, Hail)',
  'Cross-Border GCC',
  'Nationwide KSA',
];

const inputClass = SHARED_INPUT_CLASS;

export default function VendorsPage() {
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [summary, setSummary] = useState<VendorSummary>({
    totalCount: 0,
    activeCount: 0,
    totalFleetCapacity: 0,
    expiringLicensesCount: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [expiringSoonFilter, setExpiringSoonFilter] = useState<boolean>(false);

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<VendorFormData>(initialFormData);
  const [activeTab, setActiveTab] = useState<FormTab>('Company');
  const [error, setError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [selectedVendor, setSelectedVendor] = useState<VendorRecord | null>(null);
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 250);

  const fetchVendors = useCallback(async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      const queryParameters = new URLSearchParams();

      if (debouncedSearchQuery.trim()) {
        queryParameters.set('search', debouncedSearchQuery.trim());
      }

      if (filterStatus) {
        queryParameters.set('status', filterStatus);
      }

      if (expiringSoonFilter) {
        queryParameters.set('expiringSoon', 'true');
      }

      const response = await fetch(`/api/vendors?${queryParameters.toString()}`, { signal });
      if (!response.ok) {
        throw new Error('Failed to load fleet providers');
      }

      const responsePayload = await response.json();
      setVendors(responsePayload.vendors || []);
      if (responsePayload.summary) {
        setSummary(responsePayload.summary);
      }
    } catch (fetchError) {
      if (!isAbortError(fetchError)) {
        console.error('Error fetching vendors:', fetchError);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [debouncedSearchQuery, filterStatus, expiringSoonFilter]);

  useEffect(() => {
    const controller = new AbortController();
    fetchVendors(controller.signal);
    return () => {
      controller.abort();
    };
  }, [fetchVendors]);

  const handleOpenCreateModal = () => {
    setEditingId(null);
    setFormData(initialFormData);
    setActiveTab('Company');
    setError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (vendor: VendorRecord) => {
    setEditingId(vendor.id);
    setFormData({
      name: vendor.name,
      nameAr: vendor.nameAr || '',
      tradeName: vendor.tradeName || '',
      status: vendor.status,
      rating: vendor.rating !== null ? String(vendor.rating) : '5.0',
      crNumber: vendor.crNumber || '',
      crExpiryDate: vendor.crExpiryDate ? vendor.crExpiryDate.substring(0, 10) : '',
      transportLicenseNumber: vendor.transportLicenseNumber || '',
      transportLicenseExpiry: vendor.transportLicenseExpiry ? vendor.transportLicenseExpiry.substring(0, 10) : '',
      vatNumber: vendor.vatNumber || '',
      vatTreatment: vendor.vatTreatment || 'STANDARD',
      contactPerson: vendor.contactPerson,
      contactTitle: vendor.contactTitle || '',
      phone: vendor.phone,
      alternatePhone: vendor.alternatePhone || '',
      whatsapp: vendor.whatsapp || '',
      email: vendor.email || '',
      website: vendor.website || '',
      address: vendor.address || '',
      city: vendor.city || '',
      region: vendor.region || '',
      postalCode: vendor.postalCode || '',
      fleetSize: String(vendor.fleetSize || 0),
      vehicleTypesOffered: vendor.vehicleTypesOffered || '',
      serviceRegions: vendor.serviceRegions || '',
      paymentTerms: vendor.paymentTerms,
      bankName: vendor.bankName || '',
      ibanNumber: vendor.ibanNumber || '',
      beneficiaryName: vendor.beneficiaryName || '',
      notes: vendor.notes || '',
    });
    setSelectedVendor(null);
    setIsModalOpen(true);
    setActiveTab('Company');
    setError('');
  };

  const handleDelete = async (vendor: VendorRecord) => {
    try {
      const response = await fetch(`/api/vendors/${vendor.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        alert(errorData.error || 'Failed to delete provider');
        return;
      }

      setEditingId(null);
      setIsModalOpen(false);
      setDeleteConfirmId(null);
      if (selectedVendor && selectedVendor.id === vendor.id) {
        setSelectedVendor(null);
      }
      fetchVendors();
    } catch (deleteError) {
      alert('Network error while deleting provider');
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const endpoint = editingId ? `/api/vendors/${editingId}` : '/api/vendors';
      const httpMethod = editingId ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method: httpMethod,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || 'Failed to save fleet provider');
        setSubmitting(false);
        return;
      }

      setIsModalOpen(false);
      setEditingId(null);
      fetchVendors();
      if (selectedVendor && selectedVendor.id === editingId) {
        setSelectedVendor(result);
      }
    } catch (submitError) {
      setError('Network request failed. Please check connection.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleVehicleType = (type: string) => {
    const existingTypes = formData.vehicleTypesOffered
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const hasType = existingTypes.includes(type);
    const updatedTypes = hasType
      ? existingTypes.filter((item) => item !== type)
      : [...existingTypes, type];

    setFormData({ ...formData, vehicleTypesOffered: updatedTypes.join(', ') });
  };

  const handleToggleRegion = (region: string) => {
    const existingRegions = formData.serviceRegions
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const hasRegion = existingRegions.includes(region);
    const updatedRegions = hasRegion
      ? existingRegions.filter((item) => item !== region)
      : [...existingRegions, region];

    setFormData({ ...formData, serviceRegions: updatedRegions.join(', ') });
  };

  return (
    <div>
      <PageHeader
        title="Outsourced Fleet Providers"
        subtitle={
          <>
            <span>{summary.totalCount} total registered providers</span>
            <span className="ml-1">&middot; {summary.activeCount} active for dispatch</span>
            <span className="ml-1">&middot; {summary.totalFleetCapacity} external trucks</span>
          </>
        }
        actions={
          <button
            type="button"
            onClick={handleOpenCreateModal}
            data-action="create"
            className={PRIMARY_BUTTON_CLASS}
          >
            <Plus className="w-4 h-4" />
            <span>Add Fleet Provider</span>
            <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-[var(--background)]/20 text-[10px] font-mono">
              N
            </kbd>
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          icon={<Building2 className="w-4 h-4" />}
          label="Total Fleets"
          value={String(summary.totalCount)}
        />
        <StatCard
          icon={<ShieldCheck className="w-4 h-4" />}
          label="Active Carriers"
          value={String(summary.activeCount)}
          valueClassName="text-emerald-500"
        />
        <StatCard
          icon={<Layers className="w-4 h-4" />}
          label="Truck Capacity"
          value={String(summary.totalFleetCapacity)}
          valueClassName="text-indigo-400"
        />
        <StatCard
          icon={<AlertTriangle className="w-4 h-4" />}
          label="License Alerts"
          value={String(summary.expiringLicensesCount)}
          valueClassName={summary.expiringLicensesCount > 0 ? 'text-amber-500' : undefined}
          sub="expiring in ≤ 30d"
        />
      </div>

      <div className="flex items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
          <input
            className={`${inputClass} pl-9 pr-8`}
            placeholder="Search by name, code, contact, CR, phone... (Press /)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-[var(--surface)] text-[10px] font-mono border border-[var(--border)] text-[var(--muted)]">
            /
          </kbd>
        </div>

        <select
          className={`${inputClass} w-44`}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_CONFIG).map(([key, config]) => (
            <option key={key} value={key}>
              {config.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setExpiringSoonFilter(!expiringSoonFilter)}
          className={`text-xs font-medium px-3 py-2 rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
            expiringSoonFilter
              ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Expiring Licenses</span>
        </button>
      </div>

      <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--card)]">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[var(--border)]">
              <th className="text-left px-4 py-3 text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
                Provider
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
                Fleet & Capacity
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
                Contact
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
                TGA / CR Compliance
              </th>
              <th className="text-left px-4 py-3 text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
                Terms
              </th>
              <th className="text-right px-4 py-3 text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
                Orders
              </th>
              <th className="text-right px-4 py-3 text-xs font-medium text-[var(--muted)] uppercase tracking-wider w-32">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 4 }).map((_, index) => (
                <tr key={index} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-9 h-9 rounded-lg" />
                      <div className="space-y-1.5">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="h-3 w-28" />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5"><Skeleton className="h-4 w-24" /></td>
                  <td className="px-4 py-3.5"><Skeleton className="h-4 w-28" /></td>
                  <td className="px-4 py-3.5"><Skeleton className="h-4 w-24" /></td>
                  <td className="px-4 py-3.5"><Skeleton className="h-4 w-16" /></td>
                  <td className="px-4 py-3.5"><Skeleton className="h-4 w-8 ml-auto" /></td>
                  <td className="px-4 py-3.5"><Skeleton className="h-7 w-24 ml-auto" /></td>
                </tr>
              ))
            ) : vendors.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6">
                  <EmptyState
                    icon={<Truck className="w-5 h-5" />}
                    title="No outsourced fleet providers found"
                    description="Register external transport partners to assign outsourced shipments and track TGA permits."
                    action={
                      <button type="button" onClick={handleOpenCreateModal} className={PRIMARY_BUTTON_CLASS}>
                        <Plus className="w-4 h-4" />
                        <span>Add Fleet Provider</span>
                      </button>
                    }
                  />
                </td>
              </tr>
            ) : (
              vendors.map((vendor, index) => {
                return (
                  <tr
                    key={vendor.id}
                    onClick={() => setSelectedVendor(vendor)}
                    className={`hover:bg-[var(--surface)] transition-colors duration-100 cursor-pointer outline-none ${
                      index < vendors.length - 1 ? 'border-b border-[var(--border)]' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-[var(--accent)]/10 border border-[var(--accent)]/20 flex items-center justify-center shrink-0">
                          <Truck className="w-4 h-4 text-[var(--accent)]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium">{vendor.name}</p>
                            <StatusBadge status={vendor.status} label={STATUS_CONFIG[vendor.status]?.label} />
                          </div>
                          <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--muted)] mt-0.5">
                            <span>{vendor.vendorCode}</span>
                            {vendor.nameAr && (
                              <>
                                <span>&bull;</span>
                                <span className="font-arabic">{vendor.nameAr}</span>
                              </>
                            )}
                            <span>&bull;</span>
                            <span className="text-amber-400 inline-flex items-center gap-0.5">
                              <Star className="w-2.5 h-2.5 fill-amber-400" />
                              {vendor.rating ? vendor.rating.toFixed(1) : '5.0'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold tabular-nums text-indigo-400">
                        {vendor.fleetSize} Trucks
                      </p>
                      {vendor.vehicleTypesOffered && (
                        <p className="text-xs text-[var(--muted)] truncate max-w-[180px]">
                          {vendor.vehicleTypesOffered}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <p className="text-sm">{vendor.contactPerson}</p>
                      <p className="text-xs text-[var(--muted)]">{vendor.phone}</p>
                    </td>

                    <td className="px-4 py-3">
                      <div className="space-y-0.5">
                        {vendor.compliance.status === 'EXPIRED' && (
                          <span className="text-xs font-semibold text-red-400 inline-flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" /> License Expired
                          </span>
                        )}
                        {vendor.compliance.status === 'EXPIRING_SOON' && (
                          <span className="text-xs font-semibold text-amber-400 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Expiring in{' '}
                            {vendor.compliance.daysUntilCrExpiry ?? vendor.compliance.daysUntilTransportLicenseExpiry}d
                          </span>
                        )}
                        {vendor.compliance.status === 'VALID' && (
                          <span className="text-xs font-medium text-emerald-400 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Verified Active
                          </span>
                        )}
                        {vendor.compliance.status === 'MISSING_LICENSE' && (
                          <span className="text-xs text-[var(--muted)] inline-flex items-center gap-1">
                            Pending Licenses
                          </span>
                        )}

                        {vendor.transportLicenseNumber && (
                          <div className="text-[11px] font-mono text-[var(--muted)]">
                            TGA: {vendor.transportLicenseNumber}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-xs">
                      {PAYMENT_TERMS_LABELS[vendor.paymentTerms] || vendor.paymentTerms}
                    </td>

                    <td
                      className="px-4 py-3 text-sm text-right tabular-nums font-medium"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link
                        href={`/admin/orders?vendorId=${vendor.id}`}
                        className="hover:underline text-[var(--accent)] font-semibold inline-flex items-center gap-1"
                        title="View outsourced orders for this provider"
                      >
                        {vendor._count?.orders || 0}
                      </Link>
                    </td>

                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/admin/orders?create=1&vendorId=${vendor.id}`}
                          className="text-xs text-[var(--foreground)] bg-[var(--surface)] hover:bg-[var(--accent)] hover:text-white px-2 py-1 rounded transition-colors inline-flex items-center gap-1 font-medium border border-[var(--border)]"
                          title="Dispatch outsourced order to this provider"
                        >
                          <Plus className="w-3 h-3" /> Order
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(vendor)}
                          className="text-xs text-[var(--accent)] hover:opacity-80 px-2 py-1 rounded hover:bg-[var(--surface)] transition-colors inline-flex items-center gap-1"
                        >
                          <span>Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-8 px-4 overflow-y-auto"
          onClick={() => setIsModalOpen(false)}
        >
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className="relative bg-[var(--background)] border border-[var(--border)] rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-[var(--background)] border-b border-[var(--border)] px-6 py-4 flex items-center justify-between z-20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[var(--accent)]/10 border border-[var(--accent)]/20 flex items-center justify-center">
                  <Truck className="w-5 h-5 text-[var(--accent)]" />
                </div>
                <div>
                  <h2 className="text-base font-semibold">
                    {editingId ? 'Edit Fleet Provider' : 'New Outsourced Fleet Provider'}
                  </h2>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    Register carrier details, truck types, TGA transport permits, and commercial banking terms
                  </p>
                </div>
              </div>
              <CloseButton onClick={() => setIsModalOpen(false)} ariaLabel="Close modal" />
            </div>

            <div className="flex border-b border-[var(--border)] px-6 overflow-x-auto bg-[var(--background)] sticky top-[73px] z-10">
              {FORM_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-3 text-xs font-medium tracking-wider transition-colors whitespace-nowrap ${
                    activeTab === tab
                      ? 'text-[var(--foreground)] border-b-2 border-[var(--accent)]'
                      : 'text-[var(--muted)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit}>
              <div className="px-6 py-5">
                {error && (
                  <div className="text-xs text-[var(--destructive)] bg-[var(--destructive)]/10 px-3 py-2 rounded-md border border-[var(--destructive)]/20 mb-4 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {activeTab === 'Company' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          Company Name (English) *
                        </label>
                        <input
                          type="text"
                          required
                          className={inputClass}
                          placeholder="e.g. Al-Buraq Express Fleets"
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          Company Name (Arabic)
                        </label>
                        <input
                          type="text"
                          dir="rtl"
                          className={inputClass}
                          placeholder="e.g. أساطيل البراق السريعة"
                          value={formData.nameAr}
                          onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Trade / DBA Name</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="Trading name"
                          value={formData.tradeName}
                          onChange={(e) => setFormData({ ...formData, tradeName: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Status</label>
                        <select
                          className={inputClass}
                          value={formData.status}
                          onChange={(e) => setFormData({ ...formData, status: e.target.value as VendorStatus })}
                        >
                          <option value="ACTIVE">Active</option>
                          <option value="INACTIVE">Inactive</option>
                          <option value="ON_HOLD">On Hold</option>
                          <option value="BLACKLISTED">Blacklisted</option>
                          <option value="PENDING_VERIFICATION">Pending Verification</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Rating (1-5)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="1"
                          max="5"
                          className={inputClass}
                          value={formData.rating}
                          onChange={(e) => setFormData({ ...formData, rating: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="border-t border-[var(--border)] pt-4 grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          Contact Person *
                        </label>
                        <input
                          type="text"
                          required
                          className={inputClass}
                          placeholder="e.g. Tariq Al-Ghamdi"
                          value={formData.contactPerson}
                          onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Job Title</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="e.g. Operations Director"
                          value={formData.contactTitle}
                          onChange={(e) => setFormData({ ...formData, contactTitle: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Phone Number *</label>
                        <input
                          type="text"
                          required
                          className={inputClass}
                          placeholder="+966 50 123 4567"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">WhatsApp</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="+966 50 123 4567"
                          value={formData.whatsapp}
                          onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Email Address</label>
                        <input
                          type="email"
                          className={inputClass}
                          placeholder="dispatch@carrier.sa"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Base City</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="e.g. Riyadh"
                          value={formData.city}
                          onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Yard Address</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="Yard street location"
                          value={formData.address}
                          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'Fleet & Operations' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                        Total Fleet Capacity (Available Trucks)
                      </label>
                      <input
                        type="number"
                        min="0"
                        className={inputClass}
                        placeholder="e.g. 25"
                        value={formData.fleetSize}
                        onChange={(e) => setFormData({ ...formData, fleetSize: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                        Vehicle & Trailer Types Offered
                      </label>
                      <div className="flex flex-wrap gap-2 mb-2">
                        {COMMON_VEHICLE_TYPES.map((type) => {
                          const isSelected = formData.vehicleTypesOffered.includes(type);
                          return (
                            <button
                              key={type}
                              type="button"
                              onClick={() => handleToggleVehicleType(type)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                                isSelected
                                  ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)]'
                                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              {isSelected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                              <span>{type}</span>
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Comma-separated vehicle types"
                        value={formData.vehicleTypesOffered}
                        onChange={(e) => setFormData({ ...formData, vehicleTypesOffered: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                        Operating Coverage Regions
                      </label>
                      <div className="flex flex-wrap gap-2 mb-2">
                        {COMMON_REGIONS.map((region) => {
                          const isSelected = formData.serviceRegions.includes(region);
                          return (
                            <button
                              key={region}
                              type="button"
                              onClick={() => handleToggleRegion(region)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                                isSelected
                                  ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)]'
                                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              {isSelected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                              <span>{region}</span>
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Comma-separated operational regions"
                        value={formData.serviceRegions}
                        onChange={(e) => setFormData({ ...formData, serviceRegions: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                {activeTab === 'Saudi Compliance' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          Commercial Registration (CR) - 10 Digits
                        </label>
                        <input
                          type="text"
                          maxLength={10}
                          className={inputClass}
                          placeholder="1010XXXXXX"
                          value={formData.crNumber}
                          onChange={(e) => setFormData({ ...formData, crNumber: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">CR Expiry Date</label>
                        <input
                          type="date"
                          className={inputClass}
                          value={formData.crExpiryDate}
                          onChange={(e) => setFormData({ ...formData, crExpiryDate: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          TGA Transport License (هيئة النقل)
                        </label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="TGA-2026-XXXXX"
                          value={formData.transportLicenseNumber}
                          onChange={(e) => setFormData({ ...formData, transportLicenseNumber: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          Transport License Expiry Date
                        </label>
                        <input
                          type="date"
                          className={inputClass}
                          value={formData.transportLicenseExpiry}
                          onChange={(e) => setFormData({ ...formData, transportLicenseExpiry: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          ZATCA VAT Registration (15 Digits)
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          className={inputClass}
                          placeholder="3000XXXXXXXXXXX"
                          value={formData.vatNumber}
                          onChange={(e) => setFormData({ ...formData, vatNumber: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">VAT Treatment</label>
                        <select
                          className={inputClass}
                          value={formData.vatTreatment}
                          onChange={(e) => setFormData({ ...formData, vatTreatment: e.target.value })}
                        >
                          <option value="STANDARD">Standard 15% VAT</option>
                          <option value="ZERO_RATED">Zero Rated</option>
                          <option value="EXEMPT">Exempt</option>
                          <option value="NON_REGISTERED">Non-VAT Registered</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'Bank & Terms' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Payment Terms</label>
                        <select
                          className={inputClass}
                          value={formData.paymentTerms}
                          onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value as PaymentTerms })}
                        >
                          <option value="NET_15">Net 15 Days</option>
                          <option value="NET_30">Net 30 Days</option>
                          <option value="NET_45">Net 45 Days</option>
                          <option value="NET_60">Net 60 Days</option>
                          <option value="NET_90">Net 90 Days</option>
                          <option value="CASH">Cash</option>
                          <option value="COD">Cash on Delivery</option>
                          <option value="PREPAID">Prepaid</option>
                          <option value="CREDIT">Credit Line</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Bank Name</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="e.g. Al Rajhi Bank, SNB"
                          value={formData.bankName}
                          onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
                          Saudi IBAN (SA + 22 Digits)
                        </label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="SA03 8000 0000 6080 1016 7519"
                          value={formData.ibanNumber}
                          onChange={(e) => setFormData({ ...formData, ibanNumber: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Beneficiary Name</label>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="Official account title"
                          value={formData.beneficiaryName}
                          onChange={(e) => setFormData({ ...formData, beneficiaryName: e.target.value })}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">Operational Notes</label>
                      <textarea
                        rows={3}
                        className={inputClass}
                        placeholder="Agreed spot rates, line-haul terms, driver safety standards..."
                        value={formData.notes}
                        onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 bg-[var(--background)] border-t border-[var(--border)] px-6 py-4 flex items-center justify-between">
                <div className="flex gap-1">
                  {FORM_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`w-2 h-2 rounded-full transition-colors ${
                        activeTab === tab ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'
                      }`}
                      title={tab}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  {editingId && (
                    <button
                      type="button"
                      onClick={() => {
                        const vendor = vendors.find((item) => item.id === editingId);
                        if (!vendor) return;
                        if (deleteConfirmId === editingId) {
                          handleDelete(vendor);
                        } else {
                          setDeleteConfirmId(editingId);
                          setTimeout(() => setDeleteConfirmId(null), 3000);
                        }
                      }}
                      className="text-sm font-medium px-4 py-2 rounded-md text-[var(--destructive)] hover:bg-[var(--destructive)]/10 transition-colors mr-2"
                    >
                      {deleteConfirmId === editingId ? 'Confirm Delete' : 'Delete'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors px-3 py-2"
                  >
                    Cancel
                  </button>

                  {activeTab !== FORM_TABS[0] && (
                    <button
                      type="button"
                      onClick={() => setActiveTab(FORM_TABS[FORM_TABS.indexOf(activeTab) - 1])}
                      className="inline-flex items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors px-3 py-2 rounded-lg"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Previous</span>
                    </button>
                  )}

                  {activeTab !== FORM_TABS[FORM_TABS.length - 1] ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab(FORM_TABS[FORM_TABS.indexOf(activeTab) + 1])}
                      className={SECONDARY_BUTTON_CLASS}
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className={PRIMARY_BUTTON_CLASS}
                    >
                      <span>{submitting ? 'Saving...' : editingId ? 'Update Provider' : 'Create Provider'}</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-[var(--background)]/20 text-[10px] font-mono">⌘↵</kbd>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedVendor && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-8 px-4"
          onClick={() => setSelectedVendor(null)}
        >
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className="relative bg-[var(--background)] border border-[var(--border)] rounded-xl w-full max-w-4xl max-h-[85vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-[var(--background)] border-b border-[var(--border)] px-6 py-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-lg bg-[var(--accent)]/10 border border-[var(--accent)]/20 flex items-center justify-center">
                  <Truck className="w-5 h-5 text-[var(--accent)]" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">{selectedVendor.name}</h2>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs font-mono text-[var(--muted)]">{selectedVendor.vendorCode}</span>
                    <span className="text-[var(--border)]">&middot;</span>
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded ${
                        STATUS_CONFIG[selectedVendor.status].bg
                      } ${STATUS_CONFIG[selectedVendor.status].text}`}
                    >
                      {STATUS_CONFIG[selectedVendor.status].label}
                    </span>
                    {selectedVendor.city && (
                      <>
                        <span className="text-[var(--border)]">&middot;</span>
                        <span className="text-xs text-[var(--muted)]">{selectedVendor.city}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/admin/orders?create=1&vendorId=${selectedVendor.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--foreground)] text-[var(--background)] hover:opacity-90 transition-opacity shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" /> Dispatch Order
                </Link>
                <Link
                  href={`/admin/orders?vendorId=${selectedVendor.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] hover:bg-[var(--surface)] transition-colors"
                >
                  <Package className="w-3.5 h-3.5" /> Orders ({selectedVendor._count?.orders || 0})
                </Link>
                <button
                  type="button"
                  onClick={() => handleOpenEditModal(selectedVendor)}
                  className="text-xs text-[var(--accent)] font-medium hover:opacity-80 transition-opacity border border-[var(--border)] px-3 py-1.5 rounded-lg"
                >
                  Edit
                </button>
                <CloseButton onClick={() => setSelectedVendor(null)} className="ml-1" />
              </div>
            </div>

            <div className="px-6 py-5 space-y-6">
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-3">
                  <p className="text-[11px] text-[var(--muted)] uppercase tracking-wider mb-1">Fleet Capacity</p>
                  <p className="text-lg font-bold tabular-nums text-indigo-400">{selectedVendor.fleetSize} Trucks</p>
                </div>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-3">
                  <p className="text-[11px] text-[var(--muted)] uppercase tracking-wider mb-1">Dispatched Orders</p>
                  <p className="text-lg font-bold tabular-nums text-[var(--accent)]">
                    {selectedVendor._count?.orders || 0}
                  </p>
                </div>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-3">
                  <p className="text-[11px] text-[var(--muted)] uppercase tracking-wider mb-1">Payment Terms</p>
                  <p className="text-sm font-medium">{PAYMENT_TERMS_LABELS[selectedVendor.paymentTerms]}</p>
                </div>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-3">
                  <p className="text-[11px] text-[var(--muted)] uppercase tracking-wider mb-1">Rating</p>
                  <p className="text-sm font-medium text-amber-400 inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {selectedVendor.rating ? selectedVendor.rating.toFixed(1) : '5.0'} / 5.0
                  </p>
                </div>
              </div>

              <div className="bg-[var(--surface)]/50 border border-[var(--border)] rounded-lg p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Vehicle Types & Operating Regions
                </h3>
                <div className="text-sm">
                  <span className="text-[var(--muted)]">Trailer & Truck Types: </span>
                  <span className="font-medium text-[var(--foreground)]">
                    {selectedVendor.vehicleTypesOffered || 'General haulage'}
                  </span>
                </div>
                <div className="text-sm">
                  <span className="text-[var(--muted)]">Covered Routes: </span>
                  <span className="font-medium text-[var(--foreground)]">
                    {selectedVendor.serviceRegions || 'All Saudi regions'}
                  </span>
                </div>
              </div>

              <div className="bg-[var(--surface)]/50 border border-[var(--border)] rounded-lg p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Saudi Transport Compliance (TGA & CR)
                </h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="p-3 rounded-md border border-[var(--border)] bg-[var(--background)]">
                    <div className="text-xs text-[var(--muted)]">Commercial Registration (CR)</div>
                    <div className="font-mono font-medium mt-1">{selectedVendor.crNumber || 'Not recorded'}</div>
                    <div className="text-xs text-[var(--muted)] mt-1">
                      {selectedVendor.crExpiryDate ? `Expires: ${selectedVendor.crExpiryDate.substring(0, 10)}` : ''}
                    </div>
                  </div>
                  <div className="p-3 rounded-md border border-[var(--border)] bg-[var(--background)]">
                    <div className="text-xs text-[var(--muted)]">TGA Transport Permit</div>
                    <div className="font-mono font-medium mt-1">
                      {selectedVendor.transportLicenseNumber || 'Not recorded'}
                    </div>
                    <div className="text-xs text-[var(--muted)] mt-1">
                      {selectedVendor.transportLicenseExpiry
                        ? `Expires: ${selectedVendor.transportLicenseExpiry.substring(0, 10)}`
                        : ''}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-[var(--surface)]/50 border border-[var(--border)] rounded-lg p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Contacts & Communication
                </h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-[var(--muted)]">Primary Contact</div>
                    <div className="font-medium mt-0.5">{selectedVendor.contactPerson}</div>
                    <div className="text-xs text-[var(--muted)]">{selectedVendor.contactTitle}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--muted)]">Phone & WhatsApp</div>
                    <div className="font-medium mt-0.5 flex items-center gap-2">
                      <a href={`tel:${selectedVendor.phone}`} className="text-[var(--accent)] hover:underline">
                        {selectedVendor.phone}
                      </a>
                      {selectedVendor.whatsapp && (
                        <a
                          href={`https://wa.me/${selectedVendor.whatsapp.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 hover:underline text-xs"
                        >
                          (WhatsApp)
                        </a>
                      )}
                    </div>
                    {selectedVendor.email && (
                      <div className="text-xs text-[var(--muted)] mt-0.5">{selectedVendor.email}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-[var(--surface)]/50 border border-[var(--border)] rounded-lg p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Bank & Settlement Details
                </h3>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[var(--muted)]">Bank: </span>
                    <span className="font-medium">{selectedVendor.bankName || 'Not recorded'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[var(--muted)]">IBAN: </span>
                    <span className="font-mono font-medium">{selectedVendor.ibanNumber || 'Not recorded'}</span>
                  </div>
                </div>
              </div>

              {selectedVendor.notes && (
                <div className="bg-[var(--surface)]/50 border border-[var(--border)] rounded-lg p-4 space-y-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Operational Notes</h3>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">{selectedVendor.notes}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
