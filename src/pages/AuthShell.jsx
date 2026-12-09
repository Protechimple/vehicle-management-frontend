import ThemeToggle from '../components/ThemeToggle';
import { Truck } from 'lucide-react';

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-steel-100 px-4 py-10">
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="w-full max-w-md">
        <div className="rounded border border-steel-200 bg-surface px-7 py-8 shadow-sm">
          <h1 className="flex items-center justify-center gap-2 text-2xl font-bold tracking-[0.06em] text-brand-600">
            <Truck aria-hidden="true" className="size-7 shrink-0" />
            VMMS
          </h1>
          <p className="mt-1 mb-6 text-center text-sm text-steel-500">{subtitle}</p>

          <h2 className="sr-only">{title}</h2>
          {children}
        </div>

        {footer && <p className="mt-4 text-center text-sm text-steel-500">{footer}</p>}
      </div>
    </div>
  );
}
