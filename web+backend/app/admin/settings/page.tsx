'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Save, Users } from 'lucide-react';
import { PageHeader, Skeleton } from '@/components/ui/AdminPrimitives';
import { PRIMARY_BUTTON_CLASS, SHARED_INPUT_CLASS } from '@/lib/ui-styles';

type Settings = {
  companyName: string;
  supportEmail: string | null;
  supportPhone: string | null;
  currency: string;
  timezone: string;
  defaultAnnualLeaveDays: number;
  defaultMonthlyAllowance: number;
  defaultNoticePeriodDays: number;
};

const blankSettings: Settings = {
  companyName: 'MMT Logistics',
  supportEmail: '',
  supportPhone: '',
  currency: 'SAR',
  timezone: 'Asia/Riyadh',
  defaultAnnualLeaveDays: 21,
  defaultMonthlyAllowance: 0,
  defaultNoticePeriodDays: 30,
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>(blankSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((res) => res.json())
      .then((data) => {
        if (!data.error) {
          setSettings(data);
        }
      })
      .catch(() => setMessage('Could not load settings.'))
      .finally(() => setLoading(false));
  }, []);

  const updateField = (key: keyof Settings, value: string) =>
    setSettings((previous) => ({
      ...previous,
      [key]: ['defaultAnnualLeaveDays', 'defaultMonthlyAllowance', 'defaultNoticePeriodDays'].includes(key)
        ? Number(value)
        : value,
    }));

  const saveSettings = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    const response = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const data = await response.json();
    setSaving(false);
    if (!response.ok) {
      return setMessage(data.error || 'Could not save settings.');
    }
    setSettings(data);
    setMessage('Settings saved. Driver records without an override will use these defaults.');
  };

  if (loading) {
    return (
      <div className="max-w-3xl space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-52 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  const isSuccessMessage =
    message === 'Settings saved. Driver records without an override will use these defaults.';

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Platform Settings"
        subtitle="Set organization-wide operating defaults. Individual drivers can override allowance values."
      />
      <form onSubmit={saveSettings} className="space-y-6">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[var(--muted)]" />
            <span>Organization</span>
          </h2>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SettingsInput
              label="Company Name"
              value={settings.companyName}
              onChange={(value) => updateField('companyName', value)}
              required
            />
            <SettingsInput
              label="Currency"
              value={settings.currency}
              onChange={(value) => updateField('currency', value)}
              required
            />
            <SettingsInput
              label="Support Email"
              type="email"
              value={settings.supportEmail || ''}
              onChange={(value) => updateField('supportEmail', value)}
            />
            <SettingsInput
              label="Support Phone"
              value={settings.supportPhone || ''}
              onChange={(value) => updateField('supportPhone', value)}
            />
            <SettingsInput
              label="Timezone"
              value={settings.timezone}
              onChange={(value) => updateField('timezone', value)}
              required
            />
          </div>
        </section>

        <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--muted)]" />
            <span>Driver Defaults</span>
          </h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Used automatically for drivers without their own override.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SettingsInput
              label="Annual Leave Days"
              type="number"
              min="0"
              value={String(settings.defaultAnnualLeaveDays)}
              onChange={(value) => updateField('defaultAnnualLeaveDays', value)}
              required
            />
            <SettingsInput
              label="Base Monthly Allowance"
              type="number"
              min="0"
              step="0.01"
              value={String(settings.defaultMonthlyAllowance)}
              onChange={(value) => updateField('defaultMonthlyAllowance', value)}
              required
            />
            <SettingsInput
              label="Default Notice Period (Days)"
              type="number"
              min="0"
              value={String(settings.defaultNoticePeriodDays)}
              onChange={(value) => updateField('defaultNoticePeriodDays', value)}
              required
            />
          </div>
        </section>

        {message && (
          <p
            className={`text-sm inline-flex items-center gap-1.5 ${
              isSuccessMessage ? 'text-[var(--success)]' : 'text-[var(--destructive)]'
            }`}
          >
            {isSuccessMessage && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{message}</span>
          </p>
        )}

        <div>
          <button type="submit" disabled={saving} className={PRIMARY_BUTTON_CLASS}>
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function SettingsInput({
  label,
  value,
  onChange,
  type = 'text',
  required,
  min,
  step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  min?: string;
  step?: string;
}) {
  return (
    <label className="block text-xs font-medium text-[var(--muted)]">
      {label}
      <input
        required={required}
        type={type}
        min={min}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1.5 ${SHARED_INPUT_CLASS}`}
      />
    </label>
  );
}
