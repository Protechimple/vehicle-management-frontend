import { useLocation } from 'react-router-dom';
import { iconForPath } from './icons';

/**
 * A page's <h1>, led by the page's icon: the one the sidebar shows for this route (see ROUTE_ICONS in icons.jsx).
 * Pass `icon` to choose another, or `icon={null}` for none. `className` styles the heading as before.
 */
export default function PageTitle({ icon, className = '', children }) {
  const { pathname } = useLocation();
  const Icon = icon === undefined ? iconForPath(pathname) : icon;
  if (!Icon) return <h1 className={className}>{children}</h1>;
  const layout = /(^|\s)flex(\s|$)/.test(className) ? '' : 'flex items-start gap-2';
  return (
    <h1 className={`${layout} ${className}`.trim()}>
      {/* One line of the heading tall, so when a long title wraps on a phone the icon stays beside its first line
          instead of floating between the two. */}
      <span aria-hidden="true" className="flex h-[1lh] shrink-0 items-center">
        <Icon className="size-5 text-brand-600" />
      </span>
      {children}
    </h1>
  );
}
