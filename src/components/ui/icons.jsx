// The app's one icon system. Every icon comes from lucide-react (one outline style, drawn in `currentColor`, so it
// follows the text colour in light and dark themes). Pick icons here rather than in pages, so one meaning always
// gets the same picture: the menu, page titles and buttons all read from the maps below.
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowRightFromLine,
  Ban,
  BatteryCharging,
  BatteryFull,
  BatteryPlus,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarPlus,
  CarFront,
  ChartColumn,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDot,
  CircleMinus,
  CirclePlus,
  CircleX,
  Container,
  Copy,
  Cylinder,
  Download,
  Droplet,
  Droplets,
  Eye,
  FileCheck,
  FileText,
  Flag,
  Fuel,
  Gauge,
  History,
  KeyRound,
  LayoutDashboard,
  Layers,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  MapPinned,
  Package,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  Power,
  Printer,
  Recycle,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShieldX,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  Store,
  Tractor,
  Trash2,
  TriangleAlert,
  Truck,
  Undo2,
  Upload,
  UserCog,
  UserRound,
  Users,
  Warehouse,
  Wrench,
  Activity,
  IdCard,
  SteeringWheel,
  CalendarDays,
  Wallet,
  UserX,
  UserRoundCheck,
  HandCoins,
} from 'lucide-react';

// Sidebar sections.
export const SECTION_ICONS = {
  'Asset Management': Building2,
  Maintenance: Wrench,
  Compliance: ShieldCheck,
  Fuel: Fuel,
  AdBlue: Droplet,
  Tyres: CircleDot,
  Batteries: BatteryCharging,
  'Centring Inventory': Layers,
  'Driver Management': IdCard,
  Inventory: Package,
  Team: Users,
  Administration: Settings,
};

// One icon per page, by route. The sidebar shows these next to its links, and a page title shows the icon of the
// longest route its address starts with (so /vehicles/42/edit uses the Vehicles icon).
export const ROUTE_ICONS = {
  '/dashboard': LayoutDashboard,

  '/vehicles': Truck,
  '/machinery': Tractor,
  '/sites': MapPin,
  '/site-management': MapPinned,

  '/maintenance/preventive': CalendarCheck,
  '/maintenance/breakdowns': TriangleAlert,
  '/maintenance/history': History,

  '/compliance': FileCheck,

  '/fuel/stock': Cylinder,
  '/fuel/collections': Container,
  '/fuel/issues': ArrowRightFromLine,
  '/fuel/external': CarFront,
  '/fuel/reports': ChartColumn,
  '/fuel/stations': Store,

  '/adblue/overview': Gauge,
  '/adblue/purchases': ShoppingCart,
  '/adblue/fillings': Droplets,
  '/adblue/reports': ChartColumn,

  '/tyres': CircleDot,
  '/tyres/stores': Warehouse,
  '/tyres/stock': Warehouse,
  '/tyres/purchases': ShoppingCart,
  '/tyres/assets': Truck,
  '/tyres/fitting': Truck,
  '/tyres/transfers': ArrowLeftRight,
  '/tyres/history': History,
  '/tyres/reports': ChartColumn,

  '/batteries': BatteryFull,
  '/batteries/add': BatteryPlus,
  '/batteries/history': History,
  '/batteries/reports': ChartColumn,

  '/centring/catalog': BookOpen,
  '/centring/movements': ArrowLeftRight,
  '/centring/stock': Boxes,
  '/centring/reports': ChartColumn,
  '/centring': ArrowLeftRight,

  '/drivers': IdCard,
  '/drivers/assignments': SteeringWheel,
  '/drivers/attendance': CalendarDays,
  '/drivers/salary': Wallet,
  '/drivers/reports': ChartColumn,

  '/inventory/catalog': BookOpen,
  '/inventory/movements': ArrowLeftRight,
  '/inventory/purchases': ShoppingCart,
  '/inventory/asset-issues': ArrowRightFromLine,
  '/inventory/stock-adjustments': SlidersHorizontal,
  '/inventory/stock-transfers': ArrowLeftRight,
  '/inventory/stock': Boxes,
  '/inventory/reports': ChartColumn,

  '/team': Users,
  '/profile': UserRound,
  '/change-password': KeyRound,
  '/users': UserCog,
  '/access': KeyRound,
  '/forbidden': ShieldX,

  '/platform/overview': LayoutDashboard,
  '/platform/tenants': Building2,
  '/platform/activity': Activity,
  '/platform/feature-flags': Flag,
  '/platform/account': UserRound,
};

const ROUTES_LONGEST_FIRST = Object.keys(ROUTE_ICONS).sort((a, b) => b.length - a.length);

export function iconForPath(pathname) {
  const route = ROUTES_LONGEST_FIRST.find((path) => pathname === path || pathname.startsWith(`${path}/`));
  return route ? ROUTE_ICONS[route] : null;
}

// Action icons, picked from what a button says. The first rule whose pattern matches the label wins; `null` means
// "no icon" (plain Cancel / Close / Keep buttons stay text-only so dialog footers don't get busy).
const CREATE = /^(add|create|new|record|issue|buy|purchase)\b/;
const ACTION_RULES = [
  [/^(cancel|close|keep|keep it|discard|no|not now|back|show all.*|view all|clear filters?)$/, null],
  [/^back to\b/, ArrowLeft],
  [/\bhistory$|^repayments$/, History],
  [/^sign out|^log out/, LogOut],
  [/^sign in|^log in/, LogIn],
  [/^close po\b/, Lock],
  [/^(cancel|close) /, CircleX],
  [/^print/, Printer],
  [/^(delete|remove)\b/, Trash2],
  [/password/, KeyRound],
  [/^(edit|correct|rename)\b/, Pencil],
  [/^send\b/, Send],
  [/^(export|download)\b/, Download],
  [/^(import|upload|replace|choose (another )?file)/, Upload],
  [/^change\b/, RefreshCw],
  [/^set as cover/, Star],
  [/^(save|update|apply|confirm|done|set)\b/, Check],
  [/^receive\b/, PackageCheck],
  [/^dispatch\b/, Send],
  [/^(transfer|move|new transfer)\b/, ArrowLeftRight],
  [/^(return|reverse|back (from|in))\b/, Undo2],
  [/^restore\b|^reset\b/, RotateCcw],
  [/^(activate|reactivate)\b/, Power],
  [/^mark (as )?left\b/, UserX],
  [/^mark (as )?working\b/, UserRoundCheck],
  [/^(give|record) advance\b/, HandCoins],
  [/^pay\b/, Wallet],
  [/^assign\b/, SteeringWheel],
  [/^end\b/, CircleX],
  [/^(deactivate|suspend)\b/, Ban],
  [/^archive\b/, Archive],
  [/^(try again|retry|check again|refresh|reload)\b/, RotateCw],
  [/^previous\b/, ChevronLeft],
  [/^next\b/, ChevronRight, 'end'],
  [/^continue\b/, ArrowRight, 'end'],
  [/^(view|open|details)\b/, Eye],
  [/^generate\b/, FileText],
  [/^report breakdown/, TriangleAlert],
  [/^schedule\b/, CalendarPlus],
  [/^start\b/, Play],
  [/^(complete|resolve|mark|repaired)\b/, CircleCheck],
  [/^fit\b/, CirclePlus],
  [/^take off\b/, CircleMinus],
  [/^(puncture|remould|repair)\b/, Wrench],
  [/^scrap\b/, Recycle],
  [/^adjust/, SlidersHorizontal],
  [/^access\b/, KeyRound],
  [/^(search|filter)\b/, Search],
  [/^copy\b/, Copy],
  [CREATE, Plus],
];

// The plain text of a button's children ('Add ', noun → "Add vehicle"), or '' when it holds other elements.
export function labelText(children) {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) {
    let text = '';
    for (const child of children) {
      if (child == null || child === false || child === true) continue;
      if (typeof child !== 'string' && typeof child !== 'number') return '';
      text += child;
    }
    return text;
  }
  return '';
}

/**
 * The icon for an action label: { Icon, end } or null. A label written as "+ Something" always means "add", and a
 * create-style label on a form's submit button gets a tick (it confirms the form) rather than a plus.
 */
export function actionIcon(label, { submit = false } = {}) {
  const raw = String(label ?? '').trim();
  if (!raw) return null;
  if (/^\+\s*[a-z]/i.test(raw)) return { Icon: Plus, end: false };
  const text = raw.replace(/^[←→]\s*|\s*[←→]$/g, '').trim().toLowerCase();
  for (const [pattern, Icon, position] of ACTION_RULES) {
    if (!pattern.test(text)) continue;
    if (!Icon) return null;
    if (submit && Icon === Plus) return { Icon: Check, end: false };
    return { Icon, end: position === 'end' };
  }
  return null;
}

/**
 * Icon + text for a text-style action (a link-looking button in a table row, "Remove this item", …). The icon sits in
 * the text flow, so the button's own colour and hover underline keep working. Pass `icon` to choose one yourself,
 * and `end` to put it after the text (an arrow on a "go to" link).
 */
export function ActionLabel({ icon, end = false, children }) {
  const found = icon === undefined ? actionIcon(labelText(children)) : icon && { Icon: icon, end };
  if (!found) return children;
  const { Icon } = found;
  const atEnd = end || found.end;
  const glyph = (
    <Icon aria-hidden="true" className={`${atEnd ? 'ml-1' : 'mr-1'} inline-block size-3.5 shrink-0 align-[-0.15em]`} />
  );
  return (
    <>
      {!atEnd && glyph}
      {children}
      {atEnd && glyph}
    </>
  );
}
