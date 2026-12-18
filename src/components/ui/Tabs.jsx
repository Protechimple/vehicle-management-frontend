import { useEffect, useRef } from 'react';

// The one tab bar of the app.
// - Always a single row: when the tabs don't fit (phones) the row scrolls sideways, with a soft shadow on the edge
//   that has more tabs behind it, and the open tab is kept in view. Tabs never wrap onto a second line.
// - `sticky` (the default, for tabs on the page background) keeps the bar just under the app header while the page
//   scrolls. It spans the page's side padding so rows don't show beside it. Switching tabs while it is stuck brings
//   the new tab's content to the top, so the bar stays exactly where it is instead of jumping with the page.
// - Tabs inside a card pass sticky={false} and surface, so the bar matches the card.
// - A tab may carry a `count`, shown as a small number beside its label.
export default function Tabs({ tabs, active, onChange, sticky = true, surface = false, className = '' }) {
  const anchorRef = useRef(null);
  const barRef = useRef(null);
  const scrollerRef = useRef(null);

  // Keep the open tab fully visible inside the scrolling row (only the row moves, never the page).
  useEffect(() => {
    const scroller = scrollerRef.current;
    const tab = scroller?.querySelector('[aria-selected="true"]');
    if (!scroller || !tab) return;
    const left = tab.offsetLeft - 24;
    const right = tab.offsetLeft + tab.offsetWidth + 24;
    if (left < scroller.scrollLeft) scroller.scrollLeft = Math.max(0, left);
    else if (right > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right - scroller.clientWidth;
  }, [active, tabs.length]);

  function select(value) {
    if (value === active) return;
    if (sticky && anchorRef.current && barRef.current) {
      const stuckAt = parseFloat(getComputedStyle(barRef.current).top) || 0;
      const naturalTop = anchorRef.current.getBoundingClientRect().top;
      // Scrolled past the bar's own place: line the page up so the new content starts right under the bar.
      if (naturalTop < stuckAt) window.scrollBy({ top: naturalTop - stuckAt, behavior: 'instant' });
    }
    onChange(value);
  }

  return (
    <>
      {sticky && <div ref={anchorRef} aria-hidden="true" />}
      <div
        ref={barRef}
        className={[
          'mb-4',
          sticky ? 'sticky top-(--app-header-height,4rem) z-20 -mx-3 bg-steel-100 px-3 sm:-mx-5 sm:px-5' : '',
          className,
        ].join(' ')}
      >
        <div
          ref={scrollerRef}
          role="tablist"
          className={[
            'scroll-shadow-x relative flex gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            // The bottom rule is an inset shadow, so the open tab's underline can sit on it without spilling out of
            // the scrolling row.
            'shadow-[inset_0_-1px_0_var(--color-steel-200)]',
            surface ? '' : '[--scroll-bg:var(--color-steel-100)]',
          ].join(' ')}
        >
          {tabs.map((tab) => {
            const selected = active === tab.value;
            return (
              <button
                key={tab.value || 'all'}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => select(tab.value)}
                className={[
                  'flex shrink-0 items-center rounded-t border-b-2 px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors sm:px-3.5',
                  selected ? 'border-brand-600 text-brand-700' : 'border-transparent text-steel-500 hover:text-steel-800',
                ].join(' ')}
              >
                {tab.label}
                {tab.count != null && (
                  <span className="ml-1.5 rounded-full bg-steel-100 px-2 py-0.5 text-xs text-steel-600 tabular-nums">{tab.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
