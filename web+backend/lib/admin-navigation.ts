export type AdminIconKey =
  | 'overview'
  | 'orders'
  | 'customers'
  | 'reports'
  | 'drivers'
  | 'vehicles'
  | 'vehicleTypes'
  | 'vendors'
  | 'maintenance'
  | 'settings'
  | 'requests';

export type AdminNavigationItem = {
  name: string;
  href: string;
  iconKey: AdminIconKey;
  accent?: boolean;
  shortcutKey?: string;
};

export type AdminQuickAction = {
  label: string;
  href: string;
  param: string;
  shortcut: string;
  iconKey: AdminIconKey;
};

export const ADMIN_NAVIGATION_ITEMS: AdminNavigationItem[] = [
  { name: 'Overview', href: '/admin', iconKey: 'overview', shortcutKey: 'H' },
  { name: 'Orders', href: '/admin/orders', iconKey: 'orders', accent: true, shortcutKey: 'O' },
  { name: 'Customers', href: '/admin/customers', iconKey: 'customers', shortcutKey: 'C' },
  { name: 'KPI Reports', href: '/admin/reports', iconKey: 'reports', shortcutKey: 'K' },
  { name: 'Drivers', href: '/admin/drivers', iconKey: 'drivers', shortcutKey: 'D' },
  { name: 'Vehicles', href: '/admin/vehicles', iconKey: 'vehicles', shortcutKey: 'V' },
  { name: 'Vehicle Types', href: '/admin/vehicles/types', iconKey: 'vehicleTypes' },
  { name: 'Fleet Providers', href: '/admin/vendors', iconKey: 'vendors', shortcutKey: 'B' },
  { name: 'Maintenance', href: '/admin/maintenance', iconKey: 'maintenance', shortcutKey: 'M' },
  { name: 'Settings', href: '/admin/settings', iconKey: 'settings', shortcutKey: 'S' },
];

export const ADMIN_QUICK_ACTIONS: AdminQuickAction[] = [
  { label: 'New Order', href: '/admin/orders', param: 'create', shortcut: 'O', iconKey: 'orders' },
  { label: 'New Customer', href: '/admin/customers', param: 'create', shortcut: 'C', iconKey: 'customers' },
  { label: 'New Driver', href: '/admin/drivers', param: 'create', shortcut: 'D', iconKey: 'drivers' },
  { label: 'New Vehicle', href: '/admin/vehicles', param: 'create', shortcut: 'V', iconKey: 'vehicles' },
  { label: 'New Fleet Provider', href: '/admin/vendors', param: 'create', shortcut: 'B', iconKey: 'vendors' },
  { label: 'Schedule Maintenance', href: '/admin/maintenance', param: 'create', shortcut: 'M', iconKey: 'maintenance' },
  { label: 'Review Requests & Approvals', href: '/admin', param: 'requests', shortcut: 'R', iconKey: 'requests' },
  { label: 'Client KPI Report', href: '/admin/reports', param: 'client', shortcut: 'K', iconKey: 'reports' },
];

export function isNavigationItemActive(pathname: string, itemHref: string): boolean {
  if (itemHref === '/admin') {
    return pathname === '/admin';
  }
  if (itemHref === '/admin/vehicles' && pathname.startsWith('/admin/vehicles/types')) {
    return false;
  }
  return pathname === itemHref || pathname.startsWith(`${itemHref}/`);
}

export function filterNavigationItems(query: string): AdminNavigationItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return ADMIN_NAVIGATION_ITEMS;
  }
  return ADMIN_NAVIGATION_ITEMS.filter((item) =>
    item.name.toLowerCase().includes(normalizedQuery)
  );
}

export function filterQuickActions(query: string): AdminQuickAction[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return ADMIN_QUICK_ACTIONS;
  }
  return ADMIN_QUICK_ACTIONS.filter((action) =>
    action.label.toLowerCase().includes(normalizedQuery)
  );
}

export function buildQuickActionUrl(action: AdminQuickAction): string {
  return `${action.href}?${action.param}=1`;
}
