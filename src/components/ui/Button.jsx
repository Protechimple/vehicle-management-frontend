import { actionIcon, labelText } from './icons';

const VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-hover disabled:hover:bg-accent',
  secondary:
    'bg-surface text-steel-700 border border-steel-200 hover:bg-steel-50 disabled:hover:bg-surface',
  danger: 'bg-danger-solid text-white hover:bg-danger-solid-hover disabled:hover:bg-danger-solid',
  ghost: 'text-steel-600 hover:bg-steel-100 hover:text-steel-900 disabled:hover:bg-transparent',
};

const SIZES = {
  // At least 36px tall on touch screens, so small buttons are easy to tap.
  sm: 'px-2.5 py-1.5 text-xs gap-1.5 pointer-coarse:min-h-9',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-5 py-2.5 text-base gap-2',
};

const ICON_SIZES = { sm: 'size-3.5', md: 'size-4', lg: 'size-4.5' };

/**
 * `icon` takes a lucide icon. Left out, the button picks one from its label ("Save", "Delete", "Export"… see
 * components/ui/icons.jsx); `icon={null}` shows none.
 */
export default function Button({
  as: Component = 'button',
  variant = 'primary',
  size = 'md',
  type = 'button',
  fullWidth = false,
  loading = false,
  disabled = false,
  icon,
  className = '',
  children,
  ...props
}) {
  const classes = [
    'inline-flex items-center justify-center rounded font-semibold',
    'transition-colors disabled:cursor-not-allowed disabled:opacity-60',
    VARIANTS[variant],
    SIZES[size],
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const found =
    icon === undefined
      ? actionIcon(labelText(children), { submit: Component === 'button' && type === 'submit' })
      : icon && { Icon: icon, end: false };
  const iconClass = `${ICON_SIZES[size]} shrink-0`;
  const IconComponent = found?.Icon;

  // While loading, the spinner takes the icon's place.
  const lead = loading ? (
    <span aria-hidden="true" className={`${iconClass} animate-spin rounded-full border-2 border-current border-t-transparent`} />
  ) : (
    IconComponent && !found.end && <IconComponent aria-hidden="true" className={iconClass} />
  );
  const trail = !loading && IconComponent && found.end && <IconComponent aria-hidden="true" className={iconClass} />;

  if (Component !== 'button') {
    return (
      <Component className={classes} aria-disabled={disabled || loading || undefined} {...props}>
        {lead}
        {children}
        {trail}
      </Component>
    );
  }

  return (
    <button type={type} disabled={disabled || loading} className={classes} {...props}>
      {lead}
      {children}
      {trail}
    </button>
  );
}
