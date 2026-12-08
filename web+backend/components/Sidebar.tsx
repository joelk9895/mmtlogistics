'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from './ThemeProvider';
import { useKeyboard } from './KeyboardProvider';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  BarChart3,
  Building2,
  IdCard,
  Keyboard,
  Layers,
  LayoutDashboard,
  Moon,
  Package,
  Plus,
  Search,
  Settings,
  Sun,
  Truck,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  type AdminIconKey,
  type AdminNavigationItem,
  type AdminQuickAction,
  buildQuickActionUrl,
  filterNavigationItems,
  filterQuickActions,
  isNavigationItemActive,
} from '@/lib/admin-navigation';

type PaletteEntry =
  | { type: 'action'; item: AdminQuickAction }
  | { type: 'nav'; item: AdminNavigationItem };

function renderNavigationIcon(iconKey: AdminIconKey, className: string) {
  switch (iconKey) {
    case 'overview':
      return <LayoutDashboard className={className} />;
    case 'orders':
      return <Package className={className} />;
    case 'customers':
      return <Users className={className} />;
    case 'reports':
      return <BarChart3 className={className} />;
    case 'drivers':
      return <IdCard className={className} />;
    case 'vehicles':
      return <Truck className={className} />;
    case 'vehicleTypes':
      return <Layers className={className} />;
    case 'vendors':
      return <Building2 className={className} />;
    case 'maintenance':
      return <Wrench className={className} />;
    case 'settings':
      return <Settings className={className} />;
    case 'requests':
      return <Zap className={className} />;
  }
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const { setShowHelp } = useKeyboard();
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandSearch, setCommandSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const commandRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [pendingRequestsCount, setPendingRequestsCount] = useState<number>(0);
  const [pendingMaintenanceCount, setPendingMaintenanceCount] = useState<number>(0);

  useEffect(() => {
    const loadRequestsSummary = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      fetch('/api/admin/requests/summary')
        .then((response) => response.json())
        .then((responsePayload) => {
          if (responsePayload?.totalPending !== undefined) {
            setPendingRequestsCount(responsePayload.totalPending);
          }
          if (responsePayload?.pendingMaintenance !== undefined) {
            setPendingMaintenanceCount(responsePayload.pendingMaintenance);
          }
        })
        .catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadRequestsSummary();
      }
    };

    loadRequestsSummary();
    const interval = setInterval(loadRequestsSummary, 30000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
        event.preventDefault();
        setCommandOpen((previous) => !previous);
        setCommandSearch('');
        setActiveIndex(0);
        return;
      }
      if (event.key === 'Escape' && commandOpen) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setCommandOpen(false);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === 'n' && !event.shiftKey) {
        event.preventDefault();
        router.push('/admin/orders?create=1');
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [router, commandOpen]);

  useEffect(() => {
    if (commandOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [commandOpen]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (commandRef.current && !commandRef.current.contains(event.target as Node)) {
        setCommandOpen(false);
      }
    };
    if (commandOpen) {
      document.addEventListener('mousedown', handleClick);
      return () => document.removeEventListener('mousedown', handleClick);
    }
  }, [commandOpen]);

  const filteredActions = useMemo(
    () => filterQuickActions(commandSearch),
    [commandSearch]
  );
  const filteredNav = useMemo(
    () => filterNavigationItems(commandSearch),
    [commandSearch]
  );

  const allItems: PaletteEntry[] = useMemo(
    () => [
      ...filteredActions.map((item) => ({ type: 'action' as const, item })),
      ...filteredNav.map((item) => ({ type: 'nav' as const, item })),
    ],
    [filteredActions, filteredNav]
  );

  const executeItem = useCallback(
    (index: number) => {
      const entry = allItems[index];
      if (!entry) {
        return;
      }
      if (entry.type === 'action') {
        router.push(buildQuickActionUrl(entry.item));
      } else {
        router.push(entry.item.href);
      }
      setCommandOpen(false);
      setCommandSearch('');
    },
    [allItems, router]
  );

  const handleCommandKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setCommandOpen(false);
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((previous) => Math.min(previous + 1, Math.max(0, allItems.length - 1)));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((previous) => Math.max(previous - 1, 0));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        executeItem(activeIndex);
      } else if (event.key === 'Tab') {
        event.preventDefault();
        if (event.shiftKey) {
          setActiveIndex((previous) => Math.max(previous - 1, 0));
        } else {
          setActiveIndex((previous) => Math.min(previous + 1, Math.max(0, allItems.length - 1)));
        }
      }
    },
    [activeIndex, allItems.length, executeItem]
  );

  const navigationItems = filterNavigationItems('');
  let itemCounter = 0;

  return (
    <>
      <aside className="w-56 border-r border-[var(--border)] flex flex-col bg-[var(--card)] shrink-0 h-screen sticky top-0 print:hidden">
        <div className="px-5 py-5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-[var(--accent)] rounded-md flex items-center justify-center text-white text-xs font-bold">
              M
            </div>
            <span className="text-sm font-semibold tracking-tight text-[var(--foreground)]">
              MMT Logistics
            </span>
          </div>
        </div>

        <div className="px-3 pt-4 pb-2">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium border border-dashed border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)] hover:border-[var(--accent)]/50 hover:bg-[var(--accent)]/5 transition-all duration-200 group"
          >
            <Plus className="w-4 h-4 shrink-0 group-hover:text-[var(--accent)] transition-colors" />
            <span className="flex-1 text-left">Quick create</span>
            <kbd className="kbd-hint">⌘K</kbd>
          </button>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto" role="navigation" aria-label="Main navigation">
          {navigationItems.map((item) => {
            const isActive = isNavigationItemActive(pathname, item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`group flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-[var(--surface)] text-[var(--foreground)]'
                    : 'text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {renderNavigationIcon(
                  item.iconKey,
                  `w-4 h-4 shrink-0 transition-opacity ${
                    isActive ? 'opacity-100 text-[var(--foreground)]' : 'opacity-70 group-hover:opacity-100'
                  }`
                )}
                <span className="flex-1 truncate">{item.name}</span>
                {item.name === 'Overview' && pendingRequestsCount > 0 && (
                  <span
                    title={`${pendingRequestsCount} pending driver request(s) awaiting approval`}
                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-black shadow-sm tabular-nums mr-1"
                  >
                    {pendingRequestsCount}
                  </span>
                )}
                {item.name === 'Maintenance' && pendingMaintenanceCount > 0 && (
                  <span
                    title={`${pendingMaintenanceCount} scheduled/overdue maintenance record(s)`}
                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 tabular-nums mr-1"
                  >
                    {pendingMaintenanceCount}
                  </span>
                )}
                {item.shortcutKey && (
                  <span
                    className="text-[9px] font-mono text-[var(--muted)]/40 opacity-0 group-hover:opacity-100 transition-opacity"
                    title={`G then ${item.shortcutKey}`}
                  >
                    G{item.shortcutKey}
                  </span>
                )}
                {item.accent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] opacity-75" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="px-3 py-4 border-t border-[var(--border)] space-y-1">
          <button
            type="button"
            onClick={toggle}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)] transition-colors duration-150"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 shrink-0 opacity-75" />
            ) : (
              <Moon className="w-4 h-4 shrink-0 opacity-75" />
            )}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelp(true)}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)] transition-colors duration-150"
          >
            <Keyboard className="w-4 h-4 shrink-0 opacity-75" />
            <span className="flex-1 text-left">Shortcuts</span>
            <kbd className="kbd-hint">?</kbd>
          </button>

          <div className="flex items-center gap-2 px-3 py-2 justify-between pt-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[10px] text-[var(--muted)] font-medium">
                A
              </div>
              <span className="text-xs text-[var(--muted)]">Admin</span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await fetch('/api/auth/logout', { method: 'POST' });
                router.push('/login');
              }}
              className="text-[10px] uppercase font-bold text-[var(--muted)] hover:text-[var(--destructive)] transition-colors"
            >
              Exit
            </button>
          </div>
        </div>
      </aside>

      {commandOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center pt-[20vh]"
          role="dialog"
          aria-label="Command palette"
          aria-modal="true"
        >
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
            onClick={() => setCommandOpen(false)}
          />
          <div
            ref={commandRef}
            className="relative w-full max-w-lg bg-[var(--background)] border border-[var(--border)] rounded-xl shadow-2xl overflow-hidden animate-scale-in"
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border)]">
              <Search className="w-4 h-4 text-[var(--muted)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Search actions, pages..."
                className="flex-1 bg-transparent outline-none text-sm text-[var(--foreground)] placeholder:text-[var(--muted)]"
                value={commandSearch}
                onChange={(event) => {
                  setCommandSearch(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleCommandKeyDown}
                aria-label="Search commands"
                aria-controls="command-results-listbox"
                aria-activedescendant={allItems[activeIndex] ? `cmd-item-${activeIndex}` : undefined}
                role="combobox"
                aria-expanded="true"
                aria-haspopup="listbox"
              />
              <div className="flex items-center gap-1.5">
                <kbd className="kbd-hint">↑↓</kbd>
                <kbd className="kbd-hint">↵</kbd>
                <kbd className="kbd-hint">ESC</kbd>
              </div>
            </div>

            <div id="command-results-listbox" role="listbox" aria-label="Command results" className="max-h-80 overflow-y-auto">
              {filteredActions.length > 0 && (
                <div className="px-2 py-2">
                  <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Quick Actions
                  </div>
                  {filteredActions.map((action) => {
                    const globalIndex = itemCounter++;
                    const isActive = globalIndex === activeIndex;
                    return (
                      <button
                        key={action.label}
                        type="button"
                        id={`cmd-item-${globalIndex}`}
                        role="option"
                        aria-selected={isActive}
                        onClick={() => executeItem(globalIndex)}
                        onMouseEnter={() => setActiveIndex(globalIndex)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors group ${
                          isActive ? 'bg-[var(--accent)]/10 text-[var(--foreground)]' : 'hover:bg-[var(--surface)]'
                        }`}
                      >
                        {renderNavigationIcon(
                          action.iconKey,
                          `w-4 h-4 shrink-0 ${isActive ? 'opacity-100 text-[var(--accent)]' : 'opacity-65'}`
                        )}
                        <span className="flex-1 text-left font-medium">{action.label}</span>
                        <kbd
                          className={`kbd-hint ${
                            isActive ? 'border-[var(--accent)]/30 text-[var(--accent)]' : ''
                          }`}
                        >
                          ⌘{action.shortcut}
                        </kbd>
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredNav.length > 0 && (
                <div className="px-2 py-2 border-t border-[var(--border)]">
                  <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    Navigate
                  </div>
                  {filteredNav.map((item) => {
                    const globalIndex = itemCounter++;
                    const isActive = globalIndex === activeIndex;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        id={`cmd-item-${globalIndex}`}
                        role="option"
                        aria-selected={isActive}
                        onClick={() => executeItem(globalIndex)}
                        onMouseEnter={() => setActiveIndex(globalIndex)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                          isActive ? 'bg-[var(--accent)]/10 text-[var(--foreground)]' : 'hover:bg-[var(--surface)]'
                        }`}
                      >
                        {renderNavigationIcon(
                          item.iconKey,
                          `w-4 h-4 shrink-0 ${isActive ? 'opacity-100 text-[var(--accent)]' : 'opacity-65'}`
                        )}
                        <span className="flex-1 text-left">{item.name}</span>
                        {item.shortcutKey && (
                          <span
                            className={`text-[10px] font-mono ${
                              isActive ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                            }`}
                          >
                            G{item.shortcutKey}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredActions.length === 0 && filteredNav.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-[var(--muted)]">
                  No results found
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface)]/30 flex items-center justify-between">
              <span className="text-[10px] text-[var(--muted)]">
                {allItems.length} result{allItems.length !== 1 ? 's' : ''}
              </span>
              <span className="text-[10px] text-[var(--muted)]">
                <kbd className="kbd-hint mr-1">Tab</kbd> to navigate · <kbd className="kbd-hint mx-1">↵</kbd> to select
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
