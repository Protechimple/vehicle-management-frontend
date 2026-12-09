import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/client';
import { Alert, Select, Spinner } from '../components/ui';
import { DocTypeTable, useComplianceDashboard } from '../components/dashboard/ComplianceOverview';
import { RunningCostCard, UsageCard, periodTotals } from '../components/dashboard/RunningCost';
import MonthRangePicker from '../components/dashboard/MonthRangePicker';
import { currentMonth } from '../components/dashboard/period';
import MaintenanceCard, { useMaintenanceSummary } from '../components/dashboard/MaintenanceCard';
import TeamCard from '../components/dashboard/TeamCard';
import { AdBlueCard, CentringCard, TyreCard, useDashboardSection } from '../components/dashboard/ModuleCards';
import { useAuth } from '../context/AuthContext';
import useSiteNames from '../hooks/useSiteNames';
import { breakable } from '../utils/amount';
import { ROUTE_ICONS } from '../components/ui/icons';
import { LayoutDashboard } from 'lucide-react';

const numberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

const KPI_COLUMNS = { 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' };
// Tyre / AdBlue / Centring cards: side by side on wide screens, stacked below that.
const SECTION_COLUMNS = { 2: 'xl:grid-cols-2', 3: 'xl:grid-cols-3' };

function KpiCell({ label, icon: Icon, value, detail, detailTone = 'text-steel-500', valueClass = 'text-xl sm:text-2xl', to, className = '' }) {
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold tracking-wider text-steel-900 uppercase">
        {Icon && <Icon aria-hidden="true" className="size-4 shrink-0 text-brand-600" />}
        <span className="truncate">{label}</span>
      </span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className={`truncate text-[13px] ${detailTone}`}>{detail}</span>
        <span className={`ml-auto max-w-full font-semibold tracking-tight text-steel-900 tabular-nums ${valueClass}`}>{breakable(value)}</span>
      </span>
    </>
  );
  const classes = `flex min-w-0 flex-col justify-between gap-1 bg-surface px-4 py-2 ${className}`;
  return to ? (
    <Link to={to} className={`${classes} transition-colors hover:bg-steel-50`}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

function CardPlaceholder({ label }) {
  return (
    <div className="flex min-h-40 items-center justify-center rounded border border-steel-200 bg-surface">
      <Spinner label={label} />
    </div>
  );
}

export default function DashboardPage() {
  const { user, isAdmin, canPickSite, siteIds, can } = useAuth();
  const siteNames = useSiteNames();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [siteId, setSiteId] = useState('');
  // The one period every month-based figure on the Dashboard follows. This month until the user picks another.
  const [range, setRange] = useState(() => ({ from: currentMonth(), to: currentMonth() }));
  const [cost, setCost] = useState(null);
  const [costError, setCostError] = useState(null);
  const [siteFleet, setSiteFleet] = useState(null);
  const [fleetError, setFleetError] = useState(null);

  // What the dashboard shows follows what the user may open: costs need fuel or stock access, and so on.
  const showFuel = can('FUEL', 'READ');
  const showParts = can('STOCK', 'READ');
  const showCosts = showFuel || showParts;

  const load = useCallback(async () => {
    setError(null);
    setRefreshKey((key) => key + 1);
    try {
      const response = await dashboardApi.summary();
      setData(response.data);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Costs month by month for the site and period. While another period loads, the last one stays on screen: the card
  // names its own period, so it never misleads. Another site's figures are cleared instead.
  useEffect(() => {
    if (!showCosts || refreshKey === 0) return undefined;
    setCostError(null);
    let cancelled = false;
    dashboardApi
      .monthlyCost({ siteId: siteId || undefined, from: range.from, to: range.to })
      .then((response) => {
        if (!cancelled) setCost({ siteId, monthly: response.data.monthly, range: response.data.range });
      })
      .catch((err) => {
        if (!cancelled) setCostError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [showCosts, siteId, range.from, range.to, refreshKey]);

  useEffect(() => {
    setFleetError(null);
    if (!siteId) {
      setSiteFleet(null);
      return undefined;
    }
    let cancelled = false;
    setSiteFleet((current) => (current?.siteId === siteId ? current : null));
    dashboardApi
      .fleet({ siteId })
      .then((response) => {
        if (!cancelled) setSiteFleet({ siteId, fleet: response.data.fleet });
      })
      .catch((err) => {
        if (!cancelled) setFleetError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [siteId, refreshKey]);

  const showCompliance = can('COMPLIANCE', 'READ');
  const compliance = useComplianceDashboard({ enabled: showCompliance && refreshKey > 0, siteId, refreshKey });
  const showMaintenance = can('MAINTENANCE', 'READ');
  const maintenance = useMaintenanceSummary({ enabled: showMaintenance && refreshKey > 0, siteId, refreshKey });

  const siteName = user?.siteId ? siteNames[user.siteId] : null;
  const siteOptions = useMemo(
    () => Object.entries(siteNames).sort(([, a], [, b]) => a.localeCompare(b)),
    [siteNames]
  );
  const linkSiteId = canPickSite && siteId ? siteId : undefined;

  const showTeam = can('USERS', 'VIEW_TEAM');

  // Tyres, AdBlue and Centring: one card each, for whichever modules the user may open.
  const showTyres = can('TYRE', 'READ');
  const showAdBlue = can('ADBLUE', 'READ');
  const showCentring = can('CENTRING', 'READ');
  const tyres = useDashboardSection(dashboardApi.tyres, { enabled: showTyres && refreshKey > 0, siteId, range, refreshKey });
  const adblue = useDashboardSection(dashboardApi.adblue, { enabled: showAdBlue && refreshKey > 0, siteId, range, refreshKey });
  const centring = useDashboardSection(dashboardApi.centring, { enabled: showCentring && refreshKey > 0, siteId, range, refreshKey });
  const sections = [
    showTyres && { key: 'tyres', state: tyres, Card: TyreCard, label: 'Loading tyres' },
    showAdBlue && { key: 'adblue', state: adblue, Card: AdBlueCard, label: 'Loading AdBlue' },
    showCentring && { key: 'centring', state: centring, Card: CentringCard, label: 'Loading centring' },
  ].filter(Boolean);

  const siteCost = cost && cost.siteId === siteId ? cost : null;

  const title = siteId
    ? `Overview · ${siteNames[siteId] ?? 'Site'}`
    : isAdmin
      ? 'Overview'
      : canPickSite
        ? `Overview · All your sites (${siteIds.length})`
        : `Overview · ${siteName ?? 'Your site'}`;

  const fleet = siteId ? siteFleet?.fleet : data?.fleet;
  const fleetCount = (key) => (fleet ? numberFormat.format(fleet[key]) : '—');

  const kpis = data
    ? [
        can('VEHICLE', 'READ') && { key: 'vehicles', label: 'Vehicles', icon: ROUTE_ICONS['/vehicles'], value: fleetCount('vehicles'), detail: 'Active', to: '/vehicles' },
        can('MACHINERY', 'READ') && { key: 'machinery', label: 'Machinery', icon: ROUTE_ICONS['/machinery'], value: fleetCount('machinery'), detail: 'Active', to: '/machinery' },
        isAdmin
          ? { key: 'sites', label: 'Sites', icon: ROUTE_ICONS['/sites'], value: numberFormat.format(data.fleet.sites), detail: 'Active', to: '/sites' }
          : canPickSite
            ? { key: 'sites', label: 'Your sites', icon: ROUTE_ICONS['/sites'], value: numberFormat.format(siteIds.length), detail: 'Assigned' }
            : { key: 'site', label: 'Your site', icon: ROUTE_ICONS['/sites'], value: siteName ?? '—', detail: 'Assigned', valueClass: 'text-lg', to: '/site-management' },
      ].filter(Boolean)
    : [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 md:flex-nowrap">
        <h1 className="flex min-w-0 items-center gap-1.5 text-xs font-semibold tracking-wider text-steel-900 uppercase">
          <LayoutDashboard aria-hidden="true" className="size-4 shrink-0 text-brand-600" />
          <span className="truncate">{title}</span>
        </h1>
        <div className="flex w-full gap-2 md:w-auto md:shrink-0">
          <div className="min-w-0 flex-1 md:w-56 md:flex-none">
            <MonthRangePicker value={range} onChange={setRange} />
          </div>
          {canPickSite && (
            <div className="min-w-0 flex-1 md:w-56 md:flex-none">
              <Select searchable aria-label="Dashboard site" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                <option value="">{isAdmin ? 'All sites' : 'All your sites'}</option>
                {siteOptions.map(([id, name]) => (
                  <option key={id} value={id} data-added={id}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      </div>

      <Alert tone="error">{error}</Alert>

      {!data && !error && <Spinner label="Loading dashboard" />}

      {data && (
        <>
          <section
            aria-label="Key figures"
            className={`grid grid-cols-2 gap-px overflow-hidden rounded border border-steel-200 bg-steel-200 ${KPI_COLUMNS[kpis.length] ?? ''}`}
          >
            {kpis.map(({ key, ...kpi }, index) => (
              <KpiCell key={key} {...kpi} className={kpis.length % 2 === 1 && index === kpis.length - 1 ? 'col-span-2 md:col-span-1' : ''} />
            ))}
          </section>

          <Alert tone="error">{fleetError}</Alert>

          {showTeam && <TeamCard refreshKey={refreshKey} />}

          <div
            className={`grid gap-3 ${
              showCosts && showMaintenance
                ? 'xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1.25fr)]'
                : showCosts
                  ? 'xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'
                  : ''
            }`}
          >
            {showCosts &&
              (costError ? (
                <Alert tone="error">{costError}</Alert>
              ) : siteCost ? (
                <RunningCostCard
                  trend={siteCost.monthly}
                  range={siteCost.range}
                  onSelect={(month) => setRange({ from: month, to: month })}
                  showFuel={showFuel}
                  showParts={showParts}
                />
              ) : (
                <CardPlaceholder label="Loading site costs" />
              ))}

            {showCosts &&
              (siteCost ? (
                <UsageCard month={periodTotals(siteCost.monthly, siteCost.range)} range={siteCost.range} showFuel={showFuel} showParts={showParts} />
              ) : (
                !costError && <CardPlaceholder label="Loading usage" />
              ))}

            {showMaintenance &&
              (maintenance.error ? (
                <Alert tone="error">{maintenance.error}</Alert>
              ) : maintenance.data ? (
                <MaintenanceCard data={maintenance.data} />
              ) : (
                <CardPlaceholder label="Loading maintenance" />
              ))}
          </div>

          {sections.length > 0 && (
            <div className={`grid gap-3 ${SECTION_COLUMNS[sections.length] ?? ''}`}>
              {sections.map(({ key, state, Card, label }) =>
                state.error ? (
                  <Alert key={key} tone="error">{state.error}</Alert>
                ) : state.data ? (
                  <Card key={key} data={state.data} />
                ) : (
                  <CardPlaceholder key={key} label={label} />
                )
              )}
            </div>
          )}

          {compliance.error ? <Alert tone="error">{compliance.error}</Alert> : compliance.data && <DocTypeTable data={compliance.data} siteId={linkSiteId} />}
        </>
      )}
    </div>
  );
}
