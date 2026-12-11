import type {
  BillingRecord,
  CloudResource,
  CloudService,
  DashboardFilters,
  DashboardOverview,
  DownsizePlan,
  ServiceBreakdown,
  SqlCatalogResponse,
  TimelineGranularity,
  TimelinePoint,
} from '../types/cloud.ts';

function buildHeaders(workspaceId?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (workspaceId) {
    headers['x-workspace-id'] = workspaceId;
  }
  return headers;
}

async function apiJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}

function toQueryString(params: Record<string, string | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val && val.trim() !== '') {
      searchParams.set(key, val.trim());
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export async function fetchServices(workspaceId?: string): Promise<CloudService[]> {
  const res = await apiJson<{ services: CloudService[] }>('/api/services', {
    headers: buildHeaders(workspaceId),
  });
  return res.services;
}

export async function fetchDashboardOverview(
  filters: DashboardFilters,
  workspaceId?: string,
): Promise<DashboardOverview> {
  const qs = toQueryString({
    startDate: filters.startDate,
    endDate: filters.endDate,
    serviceId: filters.serviceId !== 'all' ? filters.serviceId : undefined,
  });
  return apiJson<DashboardOverview>(`/api/dashboard/overview${qs}`, {
    headers: buildHeaders(workspaceId),
  });
}

export async function fetchServiceBreakdown(
  filters: DashboardFilters,
  workspaceId?: string,
): Promise<ServiceBreakdown[]> {
  const qs = toQueryString({
    startDate: filters.startDate,
    endDate: filters.endDate,
    serviceId: filters.serviceId !== 'all' ? filters.serviceId : undefined,
  });
  const res = await apiJson<{ services: ServiceBreakdown[] }>(`/api/analytics/services${qs}`, {
    headers: buildHeaders(workspaceId),
  });
  return res.services;
}

export async function fetchTimeline(
  filters: DashboardFilters,
  granularity: TimelineGranularity,
  workspaceId?: string,
): Promise<TimelinePoint[]> {
  const qs = toQueryString({
    startDate: filters.startDate,
    endDate: filters.endDate,
    serviceId: filters.serviceId !== 'all' ? filters.serviceId : undefined,
    granularity,
  });
  const res = await apiJson<{ points: TimelinePoint[] }>(`/api/analytics/timeline${qs}`, {
    headers: buildHeaders(workspaceId),
  });
  return res.points;
}

export async function fetchResources(
  options: {
    search?: string;
    serviceId?: string;
    utilizationFilter?: 'all' | 'underutilized' | 'healthy';
    sortBy?: 'cost' | 'utilization' | 'hours' | 'code';
    sortDir?: 'asc' | 'desc';
  },
  workspaceId?: string,
): Promise<CloudResource[]> {
  const qs = toQueryString({
    search: options.search,
    serviceId: options.serviceId && options.serviceId !== 'all' ? options.serviceId : undefined,
    utilizationFilter: options.utilizationFilter,
    sortBy: options.sortBy,
    sortDir: options.sortDir,
  });
  const res = await apiJson<{ resources: CloudResource[] }>(`/api/resources${qs}`, {
    headers: buildHeaders(workspaceId),
  });
  return res.resources;
}

export async function createResourceApi(
  payload: {
    resourceCode: string;
    serviceId: number;
    name: string;
    region: string;
    instanceTier: string;
    usageHours: number;
    utilizationPct: number;
    monthlyCost: number;
    billingDate?: string;
    firestoreId?: string;
  },
  workspaceId?: string,
): Promise<CloudResource> {
  const res = await apiJson<{ resource: CloudResource }>('/api/resources', {
    method: 'POST',
    headers: buildHeaders(workspaceId),
    body: JSON.stringify(payload),
  });
  return res.resource;
}

export async function updateResourceApi(
  resourceId: number,
  payload: Partial<{
    resourceCode: string;
    serviceId: number;
    name: string;
    region: string;
    instanceTier: string;
    usageHours: number;
    utilizationPct: number;
    monthlyCost: number;
    status: string;
  }>,
  workspaceId?: string,
): Promise<CloudResource> {
  const res = await apiJson<{ resource: CloudResource }>(`/api/resources/${resourceId}`, {
    method: 'PATCH',
    headers: buildHeaders(workspaceId),
    body: JSON.stringify(payload),
  });
  return res.resource;
}

export async function downsizeResourceApi(
  resourceId: number,
  workspaceId?: string,
): Promise<{ resource: CloudResource; appliedPlan: DownsizePlan }> {
  return apiJson<{ resource: CloudResource; appliedPlan: DownsizePlan }>(
    `/api/resources/${resourceId}/downsize`,
    {
      method: 'POST',
      headers: buildHeaders(workspaceId),
    },
  );
}

export async function deleteResourceApi(resourceId: number, workspaceId?: string): Promise<void> {
  await apiJson(`/api/resources/${resourceId}`, {
    method: 'DELETE',
    headers: buildHeaders(workspaceId),
  });
}

export async function fetchSqlCatalog(workspaceId?: string): Promise<SqlCatalogResponse> {
  return apiJson<SqlCatalogResponse>('/api/sql-catalog', {
    headers: buildHeaders(workspaceId),
  });
}

export async function fetchBillingLedger(workspaceId?: string): Promise<BillingRecord[]> {
  const res = await apiJson<{ billing: BillingRecord[] }>('/api/billing', {
    headers: buildHeaders(workspaceId),
  });
  return res.billing;
}

export async function hydrateWorkspaceApi(
  workspaceId: string,
  payload: {
    resources: Array<{
      firestoreId: string;
      resourceCode: string;
      serviceId: number;
      name: string;
      region: string;
      instanceTier: string;
      usageHours: number;
      utilizationPct: number;
      monthlyCost: number;
      status: string;
    }>;
    billing: Array<{
      firestoreId: string;
      resourceCode: string;
      serviceId: number;
      billingDate: string;
      usageHours: number;
      costAmount: number;
    }>;
  },
): Promise<void> {
  await apiJson('/api/workspace/hydrate', {
    method: 'POST',
    headers: buildHeaders(workspaceId),
    body: JSON.stringify(payload),
  });
}

export async function resetWorkspaceApi(workspaceId?: string): Promise<void> {
  await apiJson('/api/workspace/reset', {
    method: 'POST',
    headers: buildHeaders(workspaceId),
  });
}
