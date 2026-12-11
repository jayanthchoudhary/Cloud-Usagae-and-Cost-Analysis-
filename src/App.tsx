import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Code2,
  Database,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  TrendingDown,
  X,
} from 'lucide-react';
import { CostTimelineChart, ServiceBarChart, ServicePieChart } from './components/ChartsSuite.tsx';
import { DownsizeDrawer } from './components/DownsizeDrawer.tsx';
import { ResourceModal, type ResourceFormValues } from './components/ResourceModal.tsx';
import { ResourceTable } from './components/ResourceTable.tsx';
import { SqlQueriesView } from './components/SqlQueriesView.tsx';
import { UnderutilizedAlertsView } from './components/UnderutilizedAlertsView.tsx';
import {
  createResourceApi,
  deleteResourceApi,
  downsizeResourceApi,
  fetchBillingLedger,
  fetchDashboardOverview,
  fetchResources,
  fetchServiceBreakdown,
  fetchServices,
  fetchSqlCatalog,
  fetchTimeline,
  hydrateWorkspaceApi,
  resetWorkspaceApi,
  updateResourceApi,
} from './lib/api.ts';
import {
  auth,
  deleteResourceFromFirestore,
  loadUserCloudData,
  logOut,
  saveResourceToFirestore,
  saveWorkspaceSnapshotToFirestore,
  signInWithGoogle,
  syncUserProfile,
  updateResourceInFirestore,
} from './lib/firebase.ts';
import type {
  CloudResource,
  CloudService,
  DashboardFilters,
  DashboardOverview,
  NavigationTab,
  ServiceBreakdown,
  SqlCatalogResponse,
  TimelineGranularity,
  TimelinePoint,
} from './types/cloud.ts';

const fmtUsd = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(val);

const NAV_ITEMS: Array<{ id: NavigationTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Cost Analytics', icon: BarChart3 },
  { id: 'alerts', label: 'Underutilized Alerts', icon: AlertTriangle },
  { id: 'resources', label: 'Resources', icon: Server },
  { id: 'sql', label: 'SQL Queries', icon: Code2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavigationTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  // Dashboard filters & chart granularity
  const [filters, setFilters] = useState<DashboardFilters>({
    startDate: '',
    endDate: '',
    serviceId: 'all',
  });
  const [granularity, setGranularity] = useState<TimelineGranularity>('daily');

  // Resource table filters & sorting
  const [search, setSearch] = useState('');
  const [resourceServiceFilter, setResourceServiceFilter] = useState('all');
  const [utilizationFilter, setUtilizationFilter] = useState<'all' | 'underutilized' | 'healthy'>('all');
  const [sortBy, setSortBy] = useState<'cost' | 'utilization' | 'hours' | 'code'>('cost');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Data state loaded dynamically from SQL backend
  const [services, setServices] = useState<CloudService[]>([]);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [serviceBreakdown, setServiceBreakdown] = useState<ServiceBreakdown[]>([]);
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [allResources, setAllResources] = useState<CloudResource[]>([]);
  const [filteredResources, setFilteredResources] = useState<CloudResource[]>([]);
  const [sqlCatalog, setSqlCatalog] = useState<SqlCatalogResponse | null>(null);

  // UI state
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modals & drawers
  const [resourceModalOpen, setResourceModalOpen] = useState(false);
  const [resourceModalMode, setResourceModalMode] = useState<'create' | 'edit'>('create');
  const [editingResource, setEditingResource] = useState<CloudResource | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [downsizingTarget, setDownsizingTarget] = useState<CloudResource | null>(null);
  const [downsizingBusy, setDownsizingBusy] = useState(false);

  const workspaceId = user?.uid;

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

  const loadAnalyticsAndOverview = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      setErrorBanner(null);
      try {
        const [svcList, ov, svcBreak, tl, allRes, catalog] = await Promise.all([
          fetchServices(workspaceId),
          fetchDashboardOverview(filters, workspaceId),
          fetchServiceBreakdown(filters, workspaceId),
          fetchTimeline(filters, granularity, workspaceId),
          fetchResources({}, workspaceId),
          fetchSqlCatalog(workspaceId),
        ]);
        setServices(svcList);
        setOverview(ov);
        setServiceBreakdown(svcBreak);
        setTimeline(tl);
        setAllResources(allRes);
        setSqlCatalog(catalog);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to load SQL analytics.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filters, granularity, workspaceId],
  );

  const loadFilteredResources = useCallback(async () => {
    try {
      const list = await fetchResources(
        {
          search,
          serviceId: resourceServiceFilter,
          utilizationFilter,
          sortBy,
          sortDir,
        },
        workspaceId,
      );
      setFilteredResources(list);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load cloud resources.');
    }
  }, [search, resourceServiceFilter, utilizationFilter, sortBy, sortDir, workspaceId]);

  // Subscribe to Firebase Auth changes & hydrate cloud data if present
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
          const cloudData = await loadUserCloudData(nextUser.uid);
          if (cloudData.resources.length > 0) {
            await hydrateWorkspaceApi(nextUser.uid, cloudData);
          }
        } catch (err) {
          console.error('Cloud sync on sign-in failed:', err);
        }
      }
    });
    return unsubscribe;
  }, []);

  // Load main dashboard datasets when auth state, filters, or granularity change
  useEffect(() => {
    if (!authReady) return;
    loadAnalyticsAndOverview();
  }, [authReady, loadAnalyticsAndOverview]);

  // Load filtered resource grid whenever search/sort/filter changes
  useEffect(() => {
    if (!authReady) return;
    const timer = setTimeout(() => {
      loadFilteredResources();
    }, 120);
    return () => clearTimeout(timer);
  }, [authReady, loadFilteredResources]);

  async function handleGoogleSignIn() {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      showToast('Signed in with Google. Your workspace is ready for cloud sync.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in was cancelled.', 'error');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    setAuthBusy(true);
    try {
      await logOut();
      showToast('Signed out of Google account.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to sign out.', 'error');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveCloudSnapshot() {
    if (!user) return;
    setCloudSyncing(true);
    try {
      const [resourcesNow, billingNow] = await Promise.all([
        fetchResources({}, user.uid),
        fetchBillingLedger(user.uid),
      ]);
      await saveWorkspaceSnapshotToFirestore(user.uid, resourcesNow, billingNow);
      showToast(`Saved ${resourcesNow.length} resources and ${billingNow.length} billing entries to Firestore.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud backup failed.', 'error');
    } finally {
      setCloudSyncing(false);
    }
  }

  async function handleRefreshAll() {
    await Promise.all([loadAnalyticsAndOverview(true), loadFilteredResources()]);
    showToast('Dashboard recalculated from SQL database.');
  }

  async function handleResetSampleData() {
    setRefreshing(true);
    try {
      await resetWorkspaceApi(workspaceId);
      setFilters({ startDate: '', endDate: '', serviceId: 'all' });
      await Promise.all([loadAnalyticsAndOverview(true), loadFilteredResources()]);
      showToast('Sample 45-record SaaS dataset restored.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset dataset.', 'error');
    } finally {
      setRefreshing(false);
    }
  }

  function openCreateModal() {
    setEditingResource(null);
    setResourceModalMode('create');
    setResourceModalOpen(true);
  }

  function openEditModal(resource: CloudResource) {
    setEditingResource(resource);
    setResourceModalMode('edit');
    setResourceModalOpen(true);
  }

  async function handleResourceModalSubmit(values: ResourceFormValues) {
    setModalSubmitting(true);
    try {
      if (resourceModalMode === 'create') {
        const created = await createResourceApi(values, workspaceId);
        if (user) {
          await saveResourceToFirestore(user.uid, created, values.billingDate).catch((err) =>
            console.error('Firestore create sync error:', err),
          );
        }
        showToast(`Added ${created.resourceCode} (${fmtUsd(created.monthlyCost)}/mo).`);
      } else if (editingResource) {
        const updated = await updateResourceApi(editingResource.resourceId, values, workspaceId);
        if (user) {
          await updateResourceInFirestore(user.uid, updated).catch((err) =>
            console.error('Firestore update sync error:', err),
          );
        }
        showToast(`Updated ${updated.resourceCode}.`);
      }
      await Promise.all([loadAnalyticsAndOverview(), loadFilteredResources()]);
    } finally {
      setModalSubmitting(false);
    }
  }

  async function handleApplyDownsize(resource: CloudResource) {
    setDownsizingBusy(true);
    try {
      const { resource: updated, appliedPlan } = await downsizeResourceApi(
        resource.resourceId,
        workspaceId,
      );
      if (user) {
        await updateResourceInFirestore(user.uid, updated).catch((err) =>
          console.error('Firestore downsize sync error:', err),
        );
      }
      setDownsizingTarget(null);
      await Promise.all([loadAnalyticsAndOverview(), loadFilteredResources()]);
      showToast(
        `Downsized ${updated.resourceCode} to ${appliedPlan.recommendedTier} — saving ${fmtUsd(appliedPlan.estimatedMonthlySavings)}/mo.`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to apply downsizing.', 'error');
    } finally {
      setDownsizingBusy(false);
    }
  }

  async function handleDeleteResource(resource: CloudResource) {
    try {
      await deleteResourceApi(resource.resourceId, workspaceId);
      if (user) {
        await deleteResourceFromFirestore(user.uid, resource).catch((err) =>
          console.error('Firestore delete sync error:', err),
        );
      }
      await Promise.all([loadAnalyticsAndOverview(), loadFilteredResources()]);
      showToast(`Deleted ${resource.resourceCode} and linked billing records.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete resource.', 'error');
    }
  }

  function handleSortChange(col: 'cost' | 'utilization' | 'hours' | 'code') {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'code' ? 'asc' : 'desc');
    }
  }

  const underutilizedPreview = allResources
    .filter((r) => r.utilizationPct < 20)
    .sort((a, b) => b.monthlyCost - a.monthlyCost)
    .slice(0, 4);

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab)!;
  const hasActiveFilters = Boolean(filters.startDate || filters.endDate || filters.serviceId !== 'all');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-200">
      {/* Brand Title */}
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <Cloud className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold text-white tracking-tight truncate">
              CloudCost SQL
            </div>
            <div className="text-[11px] text-slate-400 truncate">Usage & Cost Analyzer</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'alerts' && (overview?.underutilizedCount ?? 0) > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-blue-100' : 'text-amber-400'
                  }`}
                >
                  {overview?.underutilizedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Workspace Utilities */}
      <div className="p-4 border-t border-slate-800 space-y-2.5">
        {user && (
          <button
            type="button"
            disabled={cloudSyncing}
            onClick={handleSaveCloudSnapshot}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-60 rounded-lg transition-colors"
          >
            <CloudUpload className="w-3.5 h-3.5 text-blue-400" />
            {cloudSyncing ? 'Syncing to Firestore...' : 'Save Workspace to Cloud'}
          </button>
        )}

        <button
          type="button"
          onClick={handleResetSampleData}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-lg transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Sample Dataset
        </button>

        <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
          <span>SQL Tables: 3</span>
          <span className="font-mono tabular-nums">
            {overview?.totalBillingRecords ?? 45} billing rows
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 shrink-0 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumbs Left — Primary Actions Right */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                Cloud Usage & Cost Analyzer
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-semibold text-slate-900 truncate">
                {activeNavMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Re-execute SQL queries"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Resource</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <span className="hidden md:inline text-xs font-medium text-slate-700 max-w-[130px] truncate">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Error Banner */}
          {errorBanner && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-3 text-sm text-red-800">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-xs font-medium text-red-700 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Global Date & Service Filter Bar (Overview & Cost Analytics) */}
          {(activeTab === 'overview' || activeTab === 'analytics') && (
            <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={filters.startDate}
                    min={overview?.dateRange.minDate ?? undefined}
                    max={filters.endDate || overview?.dateRange.maxDate || undefined}
                    onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
                    className="px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">End Date</label>
                  <input
                    type="date"
                    value={filters.endDate}
                    min={filters.startDate || overview?.dateRange.minDate || undefined}
                    max={overview?.dateRange.maxDate ?? undefined}
                    onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
                    className="px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Cloud Service</label>
                  <select
                    value={filters.serviceId}
                    onChange={(e) => setFilters((f) => ({ ...f, serviceId: e.target.value }))}
                    className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="all">All 5 Cloud Services</option>
                    {services.map((s) => (
                      <option key={s.service_id} value={String(s.service_id)}>
                        {s.service_name}
                      </option>
                    ))}
                  </select>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => setFilters({ startDate: '', endDate: '', serviceId: 'all' })}
                    className="px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    Clear Filters
                  </button>
                )}
              </div>

              <div className="text-xs text-slate-500 font-mono tabular-nums">
                {overview?.dateRange.minDate && overview?.dateRange.maxDate ? (
                  <>
                    Billing window: <span className="text-slate-700">{overview.dateRange.minDate}</span> to{' '}
                    <span className="text-slate-700">{overview.dateRange.maxDate}</span>
                  </>
                ) : (
                  'Live SQL Aggregation'
                )}
              </div>
            </section>
          )}

          {/* TAB 1: OVERVIEW DASHBOARD */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4 Summary KPI Cards */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* Card 1: Total Cloud Spending */}
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Total Cloud Spending</div>
                  {loading || !overview ? (
                    <div className="h-8 w-32 bg-slate-100 rounded animate-pulse mt-2" />
                  ) : (
                    <>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
                        {fmtUsd(overview.totalCloudSpending)}
                      </div>
                      <div className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                        {overview.totalBillingRecords} billing entries · {overview.totalUsageHours.toLocaleString()} hrs
                      </div>
                    </>
                  )}
                </div>

                {/* Card 2: Total Resources & Average Utilization */}
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">Total Cloud Resources</div>
                  {loading || !overview ? (
                    <div className="h-8 w-24 bg-slate-100 rounded animate-pulse mt-2" />
                  ) : (
                    <>
                      <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
                        {overview.totalResources}
                      </div>
                      <div className="text-xs text-slate-500 mt-1.5">
                        Avg utilization:{' '}
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {overview.averageUtilization.toFixed(1)}%
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Card 3: Highest-Spending Service Highlight */}
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Highest-Spending Service</span>
                    <span className="text-violet-700 font-semibold">Top Cost Driver</span>
                  </div>
                  {loading || !overview ? (
                    <div className="h-8 w-36 bg-slate-100 rounded animate-pulse mt-2" />
                  ) : overview.highestSpendingService ? (
                    <>
                      <div className="font-display text-xl font-semibold text-slate-900 mt-2 truncate">
                        {overview.highestSpendingService.serviceName}
                      </div>
                      <div className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                        <strong className="text-violet-700">
                          {fmtUsd(overview.highestSpendingService.totalCost)}
                        </strong>{' '}
                        · {overview.highestSpendingService.percentageOfTotal}% of total spend
                      </div>
                    </>
                  ) : (
                    <div className="text-sm text-slate-500 mt-2">No billing data</div>
                  )}
                </div>

                {/* Card 4: Underutilized Resources (<20%) */}
                <button
                  type="button"
                  onClick={() => setActiveTab('alerts')}
                  className="text-left bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-5 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Underutilized Resources (&lt;20%)</span>
                    {(overview?.underutilizedCount ?? 0) > 0 && (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                  </div>
                  {loading || !overview ? (
                    <div className="h-8 w-20 bg-slate-100 rounded animate-pulse mt-2" />
                  ) : (
                    <>
                      <div className="font-mono text-2xl font-semibold text-amber-700 tabular-nums mt-2">
                        {overview.underutilizedCount}
                      </div>
                      <div className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                        Est. savings:{' '}
                        <strong className="text-emerald-700">
                          {fmtUsd(overview.potentialMonthlySavings)}/mo
                        </strong>
                      </div>
                    </>
                  )}
                </button>
              </section>

              {/* Service-Wise Charts Row (Doughnut Pie + Bar) */}
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Service-Wise Expenditure Share
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Percentage distribution across Compute, Storage, Database, Networking, and Virtual Machines
                    </p>
                  </div>
                  <ServicePieChart
                    services={serviceBreakdown}
                    totalSpend={overview?.totalCloudSpending ?? 0}
                    loading={loading}
                  />
                </div>

                <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Service Cost Comparison
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Total cloud expenditure per service calculated via SQL GROUP BY aggregation
                    </p>
                  </div>
                  <ServiceBarChart services={serviceBreakdown} loading={loading} />
                </div>
              </section>

              {/* Date-Wise Cost Trend Line Chart */}
              <section className="bg-white border border-slate-200 rounded-xl p-6">
                <CostTimelineChart
                  points={timeline}
                  granularity={granularity}
                  onGranularityChange={setGranularity}
                  loading={loading}
                />
              </section>

              {/* Low-Utilization Spotlight Preview */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Low-Utilization Optimization Opportunities
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Top cloud resources below 20% utilization — simulate right-sizing to cut waste immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('alerts')}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
                  >
                    View All Alerts ({overview?.underutilizedCount ?? 0}) →
                  </button>
                </div>

                {underutilizedPreview.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-600 flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    No underutilized resources detected below 20% utilization.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {underutilizedPreview.map((r) => (
                      <div
                        key={r.resourceId}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span className="font-mono font-semibold text-slate-900">{r.resourceCode}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600 truncate">{r.serviceName}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {r.name} · {r.instanceTier} · {r.downsizePlan.recommendationNote}
                          </p>
                        </div>

                        <div className="flex items-center gap-5 shrink-0">
                          <div className="text-right font-mono tabular-nums text-xs">
                            <div className="font-semibold text-red-700">{r.utilizationPct.toFixed(1)}% util</div>
                            <div className="text-slate-500">{fmtUsd(r.monthlyCost)}/mo</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDownsizingTarget(r)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <TrendingDown className="w-3.5 h-3.5" />
                            Simulate Downsize
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: COST ANALYTICS DEEP DIVE */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Service Share Breakdown</h2>
                  <ServicePieChart
                    services={serviceBreakdown}
                    totalSpend={overview?.totalCloudSpending ?? 0}
                    loading={loading}
                  />
                </div>
                <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">Expenditure by Service (USD)</h2>
                  <ServiceBarChart services={serviceBreakdown} loading={loading} />
                </div>
              </div>

              {/* Service-Wise SQL Breakdown Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Service-Wise Cost & Efficiency Matrix
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Detailed SQL summary joining Cloud_Services, Cloud_Resources, and Cloud_Billing
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-3 px-5">Service</th>
                        <th className="py-3 px-4 text-right">Resources</th>
                        <th className="py-3 px-4 text-right">Billing Entries</th>
                        <th className="py-3 px-4 text-right">Usage Hours</th>
                        <th className="py-3 px-4 text-right">Avg Utilization</th>
                        <th className="py-3 px-4 text-right">Underutilized</th>
                        <th className="py-3 px-4 text-right">Total Spend</th>
                        <th className="py-3 px-5 text-right">% of Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {serviceBreakdown.map((s) => {
                        const isTop = overview?.highestSpendingService?.serviceId === s.serviceId;
                        return (
                          <tr key={s.serviceId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-5">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: s.color }}
                                />
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {s.serviceName}
                                    {isTop && (
                                      <span className="ml-2 text-[11px] font-semibold text-violet-700">
                                        Highest Spend
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-slate-500">{s.description}</div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                              {s.resourceCount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                              {s.billingRecords}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                              {s.totalHours.toLocaleString()} h
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-800">
                              {s.avgUtilization.toFixed(1)}%
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                              <span className={s.underutilizedCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                                {s.underutilizedCount}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                              {fmtUsd(s.totalCost)}
                            </td>
                            <td className="py-3 px-5 text-right font-mono text-xs font-semibold tabular-nums text-blue-700">
                              {s.percentageOfTotal.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Date-Wise Line Chart + Period Table */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                <CostTimelineChart
                  points={timeline}
                  granularity={granularity}
                  onGranularityChange={setGranularity}
                  loading={loading}
                />

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                        <th className="py-2.5 px-4">Period ({granularity})</th>
                        <th className="py-2.5 px-4">Date Span</th>
                        <th className="py-2.5 px-4 text-right">Billing Records</th>
                        <th className="py-2.5 px-4 text-right">Usage Hours</th>
                        <th className="py-2.5 px-4 text-right">Expenditure</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {[...timeline].reverse().slice(0, 15).map((pt) => (
                        <tr key={pt.period} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{pt.period}</td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {pt.startDate === pt.endDate ? pt.startDate : `${pt.startDate} → ${pt.endDate}`}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-700">{pt.recordCount}</td>
                          <td className="py-2.5 px-4 text-right text-slate-700">{pt.totalHours.toLocaleString()} h</td>
                          <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                            {fmtUsd(pt.totalCost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: UNDERUTILIZED ALERTS (<20%) */}
          {activeTab === 'alerts' && (
            <UnderutilizedAlertsView
              resources={allResources}
              loading={loading}
              onSimulateDownsize={(r) => setDownsizingTarget(r)}
            />
          )}

          {/* TAB 4: RESOURCE MANAGEMENT (FULL CRUD) */}
          {activeTab === 'resources' && (
            <ResourceTable
              resources={filteredResources}
              services={services}
              loading={loading}
              search={search}
              serviceFilter={resourceServiceFilter}
              utilizationFilter={utilizationFilter}
              sortBy={sortBy}
              sortDir={sortDir}
              onSearchChange={setSearch}
              onServiceFilterChange={setResourceServiceFilter}
              onUtilizationFilterChange={setUtilizationFilter}
              onSortChange={handleSortChange}
              onAddClick={openCreateModal}
              onEditClick={openEditModal}
              onDownsizeClick={(r) => setDownsizingTarget(r)}
              onDeleteConfirm={handleDeleteResource}
            />
          )}

          {/* TAB 5: SQL QUERIES & EXPORTABLE SCRIPTS */}
          {activeTab === 'sql' && (
            <SqlQueriesView
              catalog={sqlCatalog}
              loading={loading}
              onRefresh={handleRefreshAll}
            />
          )}
        </main>
      </div>

      {/* Resource Create / Edit Modal */}
      <ResourceModal
        isOpen={resourceModalOpen}
        mode={resourceModalMode}
        initialResource={editingResource}
        services={services}
        submitting={modalSubmitting}
        onClose={() => setResourceModalOpen(false)}
        onSubmit={handleResourceModalSubmit}
      />

      {/* One-Click Downsizing Simulator Drawer */}
      <DownsizeDrawer
        resource={downsizingTarget}
        applying={downsizingBusy}
        onClose={() => setDownsizingTarget(null)}
        onApply={handleApplyDownsize}
      />

      {/* Non-blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-lg text-sm flex items-center gap-2.5 ${
            toast.type === 'error'
              ? 'bg-red-950 text-red-50 border-red-800'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <Database className="w-4 h-4 text-blue-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
