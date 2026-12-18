import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import BrandingButton from '../components/BrandingButton';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { initialsOf } from '../utils/initials';
import { Menu } from 'lucide-react';

// The header carries the organization's branding and a link to My profile, nothing else: the role badge sits in the
// sidebar's user card and Sign out on the My profile page.
// On phones (below `sm`) the theme toggle and branding button live in the
// sidebar drawer instead, so the organization name and title get the room.
// The dashboard title sits centred only from `xl` up: on narrower headers (tablets, and laptops with the sidebar
// open) the profile link needs that room and used to cover it, so there it shows under the organization name.
export default function Header({ onToggleSidebar }) {
  const { user, organization } = useAuth();
  const { branding, logoUrl } = useBranding();

  const organizationName = organization?.organizationName;
  const title = branding?.dashboardTitle;

  // Sticky bars inside pages sit just below this header (top: var(--app-header-height)). On phones its height
  // depends on how many lines the organization name and title take, so it is measured rather than assumed.
  const headerRef = useRef(null);
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return undefined;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--app-header-height', `${header.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--app-header-height');
    };
  }, []);

  return (
    <header ref={headerRef} className="sticky top-0 z-30 flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-steel-200 bg-surface px-4 py-2 sm:h-16 sm:gap-4 sm:px-6 sm:py-0 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(max-content,1fr)]">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation"
          className="shrink-0 rounded border border-steel-200 px-2.5 py-1.5 text-steel-600 hover:bg-steel-50 lg:hidden"
        >
          <Menu aria-hidden="true" className="size-5" />
        </button>

        {logoUrl && (
          <img
            src={logoUrl}
            alt={`${organizationName ?? 'Organization'} logo`}
            className="h-7 max-w-14 shrink-0 object-contain sm:h-10 sm:max-w-36 dark:rounded dark:bg-white dark:p-0.5"
          />
        )}

        <div className="min-w-0 leading-tight">
          <p
            title={organizationName}
            className="line-clamp-2 text-[0.9375rem] font-bold tracking-tight wrap-break-word text-steel-900 sm:block sm:truncate sm:text-xl"
          >
            {organizationName}
          </p>
          {title && (
            <p
              title={title}
              className="mt-0.5 line-clamp-2 text-[0.6875rem] font-semibold wrap-break-word text-orange-600 sm:mt-0 sm:block sm:truncate xl:hidden dark:text-orange-400"
            >
              {title}
            </p>
          )}
        </div>
      </div>

      <div className="hidden min-w-0 justify-center xl:flex">
        {title && (
          <p
            title={title}
            className="max-w-[min(32rem,36vw)] truncate text-sm font-semibold text-orange-600 dark:text-orange-400"
          >
            {title}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3 xl:justify-self-end">
        <ThemeToggle className="hidden sm:inline-flex" />
        <BrandingButton className="hidden sm:inline-flex" />

        <Link
          to="/profile"
          title="My profile"
          className="hidden rounded px-1.5 py-0.5 text-right leading-tight transition-colors hover:bg-steel-100 sm:block"
        >
          <p className="max-w-48 truncate text-sm font-semibold text-steel-900">{user?.name}</p>
          <p className="max-w-48 truncate text-xs text-steel-500">{user?.email}</p>
        </Link>

        {/* Phones: just the initials, so the organization name and title keep the width. */}
        <Link
          to="/profile"
          title="My profile"
          aria-label="My profile"
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:hidden"
        >
          {initialsOf(user?.name)}
        </Link>
      </div>
    </header>
  );
}
