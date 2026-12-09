import { useState } from 'react';
import Can from './Can';
import BrandingDialog from './BrandingDialog';
import { Palette } from 'lucide-react';

const TONES = {
  header: 'text-steel-500 hover:bg-steel-100 hover:text-steel-900',
  nav: 'text-nav-300 hover:bg-white/10 hover:text-white',
};

export default function BrandingButton({ tone = 'header', className = '' }) {
  const [open, setOpen] = useState(false);

  return (
    <Can resource="BRANDING" action="UPDATE">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Customize logo and title"
        title="Customize logo and title"
        className={`rounded p-1.5 transition-colors ${TONES[tone]} ${className}`}
      >
        <Palette aria-hidden="true" className="size-4.5" />
      </button>
      <BrandingDialog open={open} onClose={() => setOpen(false)} />
    </Can>
  );
}
