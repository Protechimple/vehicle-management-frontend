import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import ThemeToggle from '../components/ThemeToggle';
import { AutoBackLink, BackLinkProvider } from '../components/ui';
import { usePlatformAuth } from '../context/PlatformAuthContext';
import { Initials } from '../pages/platform/tenantDisplay';
import { Menu, Truck } from 'lucide-react';
import { ROUTE_ICONS, ActionLabel } from '../components/ui/icons';

// Overview (/platform/overview) and Activity (/platform/activity) are hidden from the menu for now.
const NAV_ITEMS = [
  { to: '/platform/tenants', label: 'Organizations' },
  { to: '/platform/feature-flags', label: 'Feature flags' },
  { to: '/platform/account', label: 'My account' },
];

function NavIcon({ to }) {
  const Icon = ROUTE_ICONS[to];
  return Icon ? <Icon aria-hidden="true" className="size-4.5 shrink-0" /> : null;
}

function Sidebar({ open, onNavigate }) {
  const { user, logOut } = usePlatformAuth();

  return (
    <aside
      className={[
        'fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-brand-900',
        'transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      ].join(' ')}
    >
      <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-white/10 px-5">
        <span className="flex items-center gap-2 text-lg font-bold tracking-[0.06em] text-white">
          <Truck aria-hidden="true" className="size-5 shrink-0" />
          VMMS
        </span>
        <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[0.65rem] font-bold tracking-wider text-amber-300 uppercase ring-1 ring-amber-300/30">
          Super Admin
        </span>
      </div>

      <nav aria-label="Super Admin" className="flex flex-1 flex-col gap-0.5 px-2.5 py-3">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              [
                'flex items-center gap-2.5 rounded px-3 py-2.5 text-sm font-semibold transition-colors lg:py-2',
                isActive ? 'bg-accent text-white' : 'text-nav-200 hover:bg-white/10 hover:text-white',
              ].join(' ')
            }
          >
            <NavIcon to={item.to} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5 px-1">
          <Initials name={user?.name} tone="platform" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-xs text-nav-300">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logOut}
          className="mt-3 w-full rounded border border-white/15 px-3 py-1.5 text-sm font-semibold text-nav-200 transition-colors hover:bg-white/10 hover:text-white"
        >
          <ActionLabel>Sign out</ActionLabel>
        </button>
      </div>
    </aside>
  );
}

export default function PlatformLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen">
      <Sidebar open={sidebarOpen} onNavigate={() => setSidebarOpen(false)} />

      {sidebarOpen && (
        <div
          role="presentation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-brand-900/50 lg:hidden"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-steel-200 bg-surface px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Toggle navigation"
              className="rounded border border-steel-200 px-2.5 py-1.5 text-steel-600 hover:bg-steel-50 lg:hidden"
            >
              <Menu aria-hidden="true" className="size-5" />
            </button>
            <p className="truncate text-sm font-semibold text-steel-500">Platform console</p>
          </div>
          <ThemeToggle />
        </header>

        <main className="w-full flex-1 p-3 sm:p-6">
          <div className="mx-auto max-w-7xl">
            <BackLinkProvider>
              <AutoBackLink home="/platform/tenants" hideOn={['/platform/tenants']} />
              <Outlet />
            </BackLinkProvider>
          </div>
        </main>
      </div>
    </div>
  );
}
