export type NavigationTab = 'overview' | 'analytics' | 'alerts' | 'resources' | 'sql';

export type TimelineGranularity = 'daily' | 'weekly' | 'monthly';

export interface CloudService {
  service_id: number;
  service_name: 'Compute' | 'Storage' | 'Database' | 'Networking' | 'Virtual Machines';
  category_code: string;
  unit_rate_usd: number;
  description: string;
  color: string;
}

export interface DashboardOverview {
  totalCloudSpending: number;
  totalBillingRecords: number;
  totalUsageHours: number;
  totalResources: number;
  underutilizedCount: number;
  averageUtilization: number;
  underutilizedMonthlyCost: number;
  potentialMonthlySavings: number;
  highestSpendingService: {
    serviceId: number;
    serviceName: string;
    totalCost: number;
    percentageOfTotal: number;
    color: string;
  } | null;
  dateRange: {
    minDate: string | null;
    maxDate: string | null;
  };
}

export interface ServiceBreakdown {
  serviceId: number;
  serviceName: string;
  categoryCode: string;
  color: string;
  description: string;
  totalCost: number;
  percentageOfTotal: number;
  billingRecords: number;
  totalHours: number;
  resourceCount: number;
  avgUtilization: number;
  underutilizedCount: number;
}

export interface TimelinePoint {
  period: string;
  startDate: string;
  endDate: string;
  totalCost: number;
  totalHours: number;
  recordCount: number;
}

export interface DownsizePlan {
  currentTier: string;
  recommendedTier: string;
  currentMonthlyCost: number;
  projectedMonthlyCost: number;
  estimatedMonthlySavings: number;
  savingsPercent: number;
  currentUtilization: number;
  projectedUtilization: number;
  recommendationNote: string;
}

export interface CloudResource {
  resourceId: number;
  resourceCode: string;
  serviceId: number;
  serviceName: 'Compute' | 'Storage' | 'Database' | 'Networking' | 'Virtual Machines';
  serviceColor: string;
  name: string;
  region: string;
  instanceTier: string;
  usageHours: number;
  utilizationPct: number;
  monthlyCost: number;
  billedTotal: number;
  billingEntries: number;
  status: 'Active' | 'Underutilized' | 'Optimized' | 'Archived';
  firestoreId?: string | null;
  isUnderutilized: boolean;
  downsizePlan: DownsizePlan;
}

export interface BillingRecord {
  billing_id: number;
  resource_id: number;
  resource_code: string;
  service_id: number;
  service_name: 'Compute' | 'Storage' | 'Database' | 'Networking' | 'Virtual Machines';
  billing_date: string;
  usage_hours: number;
  cost_amount: number;
}

export interface SqlQueryCatalogEntry {
  id: string;
  title: string;
  category: string;
  description: string;
  mysqlSql: string;
  executedSql: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  durationMs: number;
}

export interface SqlCatalogResponse {
  queries: SqlQueryCatalogEntry[];
  scripts: {
    schemaSql: string;
    seedSql: string;
    queriesSql: string;
  };
}

export interface DashboardFilters {
  startDate: string;
  endDate: string;
  serviceId: string;
}
