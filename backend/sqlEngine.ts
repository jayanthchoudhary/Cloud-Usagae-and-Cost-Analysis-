import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { CLOUD_SERVICES, SEED_RESOURCES, buildSeedBillingRecords, computeDownsizePlan } from './seedData.ts';

let sqlModulePromise: Promise<SqlJsStatic> | null = null;
const workspaceDbs = new Map<string, Database>();

async function getSqlModule(): Promise<SqlJsStatic> {
  if (!sqlModulePromise) {
    sqlModulePromise = initSqlJs();
  }
  return sqlModulePromise;
}

function createSchemaAndSeed(db: Database): void {
  db.run(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS Cloud_Services (
      service_id INTEGER PRIMARY KEY,
      service_name TEXT NOT NULL UNIQUE,
      category_code TEXT NOT NULL,
      unit_rate_usd REAL NOT NULL,
      description TEXT NOT NULL,
      color TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Cloud_Resources (
      resource_id INTEGER PRIMARY KEY AUTOINCREMENT,
      resource_code TEXT NOT NULL UNIQUE,
      service_id INTEGER NOT NULL,
      resource_name TEXT NOT NULL,
      region TEXT NOT NULL,
      instance_tier TEXT NOT NULL,
      usage_hours REAL NOT NULL DEFAULT 0,
      utilization_pct REAL NOT NULL,
      monthly_cost REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      firestore_id TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (service_id) REFERENCES Cloud_Services(service_id)
    );

    CREATE TABLE IF NOT EXISTS Cloud_Billing (
      billing_id INTEGER PRIMARY KEY AUTOINCREMENT,
      resource_id INTEGER NOT NULL,
      service_id INTEGER NOT NULL,
      billing_date TEXT NOT NULL,
      usage_hours REAL NOT NULL,
      cost_amount REAL NOT NULL,
      firestore_id TEXT,
      FOREIGN KEY (resource_id) REFERENCES Cloud_Resources(resource_id) ON DELETE CASCADE,
      FOREIGN KEY (service_id) REFERENCES Cloud_Services(service_id)
    );

    CREATE INDEX IF NOT EXISTS idx_billing_date ON Cloud_Billing(billing_date);
    CREATE INDEX IF NOT EXISTS idx_billing_service ON Cloud_Billing(service_id);
    CREATE INDEX IF NOT EXISTS idx_resources_util ON Cloud_Resources(utilization_pct);
  `);

  const insertService = db.prepare(
    `INSERT OR REPLACE INTO Cloud_Services (service_id, service_name, category_code, unit_rate_usd, description, color)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const s of CLOUD_SERVICES) {
    insertService.run([s.service_id, s.service_name, s.category_code, s.unit_rate_usd, s.description, s.color]);
  }
  insertService.free();

  const insertResource = db.prepare(
    `INSERT INTO Cloud_Resources (resource_id, resource_code, service_id, resource_name, region, instance_tier, usage_hours, utilization_pct, monthly_cost, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const r of SEED_RESOURCES) {
    insertResource.run([
      r.resource_id,
      r.resource_code,
      r.service_id,
      r.resource_name,
      r.region,
      r.instance_tier,
      r.usage_hours,
      r.utilization_pct,
      r.monthly_cost,
      r.status,
    ]);
  }
  insertResource.free();

  const insertBilling = db.prepare(
    `INSERT INTO Cloud_Billing (resource_id, service_id, billing_date, usage_hours, cost_amount)
     VALUES (?, ?, ?, ?, ?)`,
  );
  for (const b of buildSeedBillingRecords()) {
    insertBilling.run([b.resource_id, b.service_id, b.billing_date, b.usage_hours, b.cost_amount]);
  }
  insertBilling.free();
}

export async function getWorkspaceDb(workspaceKey = 'default'): Promise<Database> {
  const key = workspaceKey.trim() || 'default';
  const existing = workspaceDbs.get(key);
  if (existing) {
    return existing;
  }
  const SQL = await getSqlModule();
  const db = new SQL.Database();
  createSchemaAndSeed(db);
  workspaceDbs.set(key, db);
  return db;
}

export async function resetWorkspaceDb(workspaceKey = 'default'): Promise<Database> {
  const key = workspaceKey.trim() || 'default';
  const existing = workspaceDbs.get(key);
  if (existing) {
    existing.close();
  }
  const SQL = await getSqlModule();
  const db = new SQL.Database();
  createSchemaAndSeed(db);
  workspaceDbs.set(key, db);
  return db;
}

export interface HydrateResourceInput {
  firestoreId?: string;
  resourceCode: string;
  serviceId: number;
  name: string;
  region: string;
  instanceTier: string;
  usageHours: number;
  utilizationPct: number;
  monthlyCost: number;
  status: string;
}

export interface HydrateBillingInput {
  firestoreId?: string;
  resourceCode: string;
  serviceId: number;
  billingDate: string;
  usageHours: number;
  costAmount: number;
}

export async function hydrateWorkspaceDb(
  workspaceKey: string,
  resources: HydrateResourceInput[],
  billing: HydrateBillingInput[],
): Promise<void> {
  const db = await getWorkspaceDb(workspaceKey);
  if (resources.length === 0) return;

  db.run('DELETE FROM Cloud_Billing;');
  db.run('DELETE FROM Cloud_Resources;');

  const codeToId = new Map<string, number>();
  const insertResource = db.prepare(
    `INSERT INTO Cloud_Resources (resource_code, service_id, resource_name, region, instance_tier, usage_hours, utilization_pct, monthly_cost, status, firestore_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  for (const r of resources) {
    insertResource.run([
      r.resourceCode,
      r.serviceId,
      r.name,
      r.region,
      r.instanceTier,
      r.usageHours,
      r.utilizationPct,
      r.monthlyCost,
      r.status,
      r.firestoreId ?? null,
    ]);
    const row = queryAll<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')[0];
    if (row) {
      codeToId.set(r.resourceCode, row.id);
    }
  }
  insertResource.free();

  const insertBilling = db.prepare(
    `INSERT INTO Cloud_Billing (resource_id, service_id, billing_date, usage_hours, cost_amount, firestore_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );

  for (const b of billing) {
    const resourceId = codeToId.get(b.resourceCode);
    if (!resourceId) continue;
    insertBilling.run([
      resourceId,
      b.serviceId,
      b.billingDate,
      b.usageHours,
      b.costAmount,
      b.firestoreId ?? null,
    ]);
  }
  insertBilling.free();
}

export function queryAll<T extends Record<string, unknown>>(
  db: Database,
  sql: string,
  params: Array<string | number | null> = [],
): T[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

export interface AnalyticsFilter {
  startDate?: string;
  endDate?: string;
  serviceId?: number;
}

function buildBillingWhere(filter: AnalyticsFilter, alias = 'b'): { clause: string; params: Array<string | number> } {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filter.startDate) {
    conditions.push(`${alias}.billing_date >= ?`);
    params.push(filter.startDate);
  }
  if (filter.endDate) {
    conditions.push(`${alias}.billing_date <= ?`);
    params.push(filter.endDate);
  }
  if (filter.serviceId && Number.isInteger(filter.serviceId)) {
    conditions.push(`${alias}.service_id = ?`);
    params.push(filter.serviceId);
  }

  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

export function getDashboardOverview(db: Database, filter: AnalyticsFilter) {
  const { clause: billingWhere, params: billingParams } = buildBillingWhere(filter, 'b');

  const spendRow = queryAll<{ total_spend: number; billing_count: number; total_hours: number }>(
    db,
    `SELECT
       ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS total_spend,
       COUNT(b.billing_id) AS billing_count,
       ROUND(COALESCE(SUM(b.usage_hours), 0), 1) AS total_hours
     FROM Cloud_Billing b
     ${billingWhere}`,
    billingParams,
  )[0];

  const resourceConditions: string[] = ["r.status != 'Archived'"];
  const resourceParams: Array<string | number> = [];
  if (filter.serviceId && Number.isInteger(filter.serviceId)) {
    resourceConditions.push('r.service_id = ?');
    resourceParams.push(filter.serviceId);
  }
  const resourceWhere = `WHERE ${resourceConditions.join(' AND ')}`;

  const resourceStats = queryAll<{
    total_resources: number;
    underutilized_count: number;
    avg_utilization: number;
    underutilized_cost: number;
  }>(
    db,
    `SELECT
       COUNT(r.resource_id) AS total_resources,
       SUM(CASE WHEN r.utilization_pct < 20.0 THEN 1 ELSE 0 END) AS underutilized_count,
       ROUND(COALESCE(AVG(r.utilization_pct), 0), 1) AS avg_utilization,
       ROUND(COALESCE(SUM(CASE WHEN r.utilization_pct < 20.0 THEN r.monthly_cost ELSE 0 END), 0), 2) AS underutilized_cost
     FROM Cloud_Resources r
     ${resourceWhere}`,
    resourceParams,
  )[0];

  const highestService = queryAll<{
    service_id: number;
    service_name: string;
    total_cost: number;
    color: string;
  }>(
    db,
    `SELECT
       s.service_id,
       s.service_name,
       s.color,
       ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS total_cost
     FROM Cloud_Billing b
     INNER JOIN Cloud_Services s ON b.service_id = s.service_id
     ${billingWhere}
     GROUP BY s.service_id, s.service_name, s.color
     ORDER BY total_cost DESC
     LIMIT 1`,
    billingParams,
  )[0];

  const totalSpend = Number(spendRow?.total_spend ?? 0);
  const highestSpend = Number(highestService?.total_cost ?? 0);
  const highestSharePct = totalSpend > 0 ? Number(((highestSpend / totalSpend) * 100).toFixed(1)) : 0;

  const underutilizedRows = queryAll<{
    instance_tier: string;
    utilization_pct: number;
    monthly_cost: number;
    service_name: string;
  }>(
    db,
    `SELECT r.instance_tier, r.utilization_pct, r.monthly_cost, s.service_name
     FROM Cloud_Resources r
     INNER JOIN Cloud_Services s ON r.service_id = s.service_id
     ${resourceWhere} AND r.utilization_pct < 20.0`,
    resourceParams,
  );

  const potentialMonthlySavings = Number(
    underutilizedRows
      .reduce((acc, row) => acc + computeDownsizePlan(row).estimatedMonthlySavings, 0)
      .toFixed(2),
  );

  const dateBounds = queryAll<{ min_date: string | null; max_date: string | null }>(
    db,
    `SELECT MIN(billing_date) AS min_date, MAX(billing_date) AS max_date FROM Cloud_Billing`,
  )[0];

  return {
    totalCloudSpending: totalSpend,
    totalBillingRecords: Number(spendRow?.billing_count ?? 0),
    totalUsageHours: Number(spendRow?.total_hours ?? 0),
    totalResources: Number(resourceStats?.total_resources ?? 0),
    underutilizedCount: Number(resourceStats?.underutilized_count ?? 0),
    averageUtilization: Number(resourceStats?.avg_utilization ?? 0),
    underutilizedMonthlyCost: Number(resourceStats?.underutilized_cost ?? 0),
    potentialMonthlySavings,
    highestSpendingService: highestService
      ? {
          serviceId: highestService.service_id,
          serviceName: highestService.service_name,
          totalCost: highestSpend,
          percentageOfTotal: highestSharePct,
          color: highestService.color,
        }
      : null,
    dateRange: {
      minDate: dateBounds?.min_date ?? null,
      maxDate: dateBounds?.max_date ?? null,
    },
  };
}

export function getServiceWiseAnalytics(db: Database, filter: AnalyticsFilter) {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filter.startDate) {
    conditions.push('b.billing_date >= ?');
    params.push(filter.startDate);
  }
  if (filter.endDate) {
    conditions.push('b.billing_date <= ?');
    params.push(filter.endDate);
  }

  const billingJoinFilter = conditions.length > 0 ? `AND ${conditions.join(' AND ')}` : '';
  const serviceFilterClause =
    filter.serviceId && Number.isInteger(filter.serviceId) ? 'WHERE s.service_id = ?' : '';
  const fullParams =
    filter.serviceId && Number.isInteger(filter.serviceId)
      ? [...params, filter.serviceId]
      : params;

  const rows = queryAll<{
    service_id: number;
    service_name: string;
    category_code: string;
    color: string;
    description: string;
    total_cost: number;
    billing_records: number;
    total_hours: number;
    resource_count: number;
    avg_utilization: number;
    underutilized_count: number;
  }>(
    db,
    `SELECT
       s.service_id,
       s.service_name,
       s.category_code,
       s.color,
       s.description,
       ROUND(COALESCE(b_agg.total_cost, 0), 2) AS total_cost,
       COALESCE(b_agg.billing_records, 0) AS billing_records,
       ROUND(COALESCE(b_agg.total_hours, 0), 1) AS total_hours,
       COALESCE(r_agg.resource_count, 0) AS resource_count,
       ROUND(COALESCE(r_agg.avg_utilization, 0), 1) AS avg_utilization,
       COALESCE(r_agg.underutilized_count, 0) AS underutilized_count
     FROM Cloud_Services s
     LEFT JOIN (
       SELECT
         b.service_id,
         SUM(b.cost_amount) AS total_cost,
         COUNT(b.billing_id) AS billing_records,
         SUM(b.usage_hours) AS total_hours
       FROM Cloud_Billing b
       WHERE 1=1 ${billingJoinFilter}
       GROUP BY b.service_id
     ) b_agg ON s.service_id = b_agg.service_id
     LEFT JOIN (
       SELECT
         r.service_id,
         COUNT(r.resource_id) AS resource_count,
         AVG(r.utilization_pct) AS avg_utilization,
         SUM(CASE WHEN r.utilization_pct < 20.0 THEN 1 ELSE 0 END) AS underutilized_count
       FROM Cloud_Resources r
       WHERE r.status != 'Archived'
       GROUP BY r.service_id
     ) r_agg ON s.service_id = r_agg.service_id
     ${serviceFilterClause}
     ORDER BY total_cost DESC`,
    fullParams,
  );

  const grandTotal = rows.reduce((sum, r) => sum + Number(r.total_cost), 0);

  return rows.map((row) => ({
    serviceId: row.service_id,
    serviceName: row.service_name,
    categoryCode: row.category_code,
    color: row.color,
    description: row.description,
    totalCost: Number(row.total_cost),
    percentageOfTotal: grandTotal > 0 ? Number(((Number(row.total_cost) / grandTotal) * 100).toFixed(1)) : 0,
    billingRecords: Number(row.billing_records),
    totalHours: Number(row.total_hours),
    resourceCount: Number(row.resource_count),
    avgUtilization: Number(row.avg_utilization),
    underutilizedCount: Number(row.underutilized_count),
  }));
}

export function getTimelineAnalytics(
  db: Database,
  filter: AnalyticsFilter & { granularity?: 'daily' | 'weekly' | 'monthly' },
) {
  const granularity = filter.granularity ?? 'daily';
  const { clause, params } = buildBillingWhere(filter, 'b');

  let periodExpr = 'b.billing_date';
  if (granularity === 'weekly') {
    periodExpr = "strftime('%Y-W%W', b.billing_date)";
  } else if (granularity === 'monthly') {
    periodExpr = "strftime('%Y-%m', b.billing_date)";
  }

  const rows = queryAll<{
    period_key: string;
    start_date: string;
    end_date: string;
    total_cost: number;
    total_hours: number;
    record_count: number;
  }>(
    db,
    `SELECT
       ${periodExpr} AS period_key,
       MIN(b.billing_date) AS start_date,
       MAX(b.billing_date) AS end_date,
       ROUND(SUM(b.cost_amount), 2) AS total_cost,
       ROUND(SUM(b.usage_hours), 1) AS total_hours,
       COUNT(b.billing_id) AS record_count
     FROM Cloud_Billing b
     ${clause}
     GROUP BY ${periodExpr}
     ORDER BY period_key ASC`,
    params,
  );

  return rows.map((r) => ({
    period: r.period_key,
    startDate: r.start_date,
    endDate: r.end_date,
    totalCost: Number(r.total_cost),
    totalHours: Number(r.total_hours),
    recordCount: Number(r.record_count),
  }));
}

export interface ResourceQueryOptions {
  search?: string;
  serviceId?: number;
  utilizationFilter?: 'all' | 'underutilized' | 'healthy';
  sortBy?: 'cost' | 'utilization' | 'hours' | 'code';
  sortDir?: 'asc' | 'desc';
}

export function listResources(db: Database, options: ResourceQueryOptions = {}) {
  const conditions: string[] = ["r.status != 'Archived'"];
  const params: Array<string | number> = [];

  if (options.serviceId && Number.isInteger(options.serviceId)) {
    conditions.push('r.service_id = ?');
    params.push(options.serviceId);
  }
  if (options.utilizationFilter === 'underutilized') {
    conditions.push('r.utilization_pct < 20.0');
  } else if (options.utilizationFilter === 'healthy') {
    conditions.push('r.utilization_pct >= 20.0');
  }
  if (options.search && options.search.trim()) {
    const pattern = `%${options.search.trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(r.resource_code) LIKE ? OR LOWER(r.resource_name) LIKE ? OR LOWER(s.service_name) LIKE ? OR LOWER(r.region) LIKE ? OR LOWER(r.instance_tier) LIKE ?)',
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const sortMap: Record<string, string> = {
    cost: 'r.monthly_cost',
    utilization: 'r.utilization_pct',
    hours: 'r.usage_hours',
    code: 'r.resource_code',
  };
  const orderCol = sortMap[options.sortBy ?? 'cost'] ?? 'r.monthly_cost';
  const orderDir = options.sortDir === 'asc' ? 'ASC' : 'DESC';

  const rows = queryAll<{
    resource_id: number;
    resource_code: string;
    service_id: number;
    service_name: string;
    service_color: string;
    resource_name: string;
    region: string;
    instance_tier: string;
    usage_hours: number;
    utilization_pct: number;
    monthly_cost: number;
    status: string;
    firestore_id: string | null;
    billed_total: number;
    billing_entries: number;
  }>(
    db,
    `SELECT
       r.resource_id,
       r.resource_code,
       r.service_id,
       s.service_name,
       s.color AS service_color,
       r.resource_name,
       r.region,
       r.instance_tier,
       r.usage_hours,
       r.utilization_pct,
       r.monthly_cost,
       r.status,
       r.firestore_id,
       ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS billed_total,
       COUNT(b.billing_id) AS billing_entries
     FROM Cloud_Resources r
     INNER JOIN Cloud_Services s ON r.service_id = s.service_id
     LEFT JOIN Cloud_Billing b ON r.resource_id = b.resource_id
     WHERE ${conditions.join(' AND ')}
     GROUP BY r.resource_id
     ORDER BY ${orderCol} ${orderDir}`,
    params,
  );

  return rows.map((row) => ({
    resourceId: row.resource_id,
    resourceCode: row.resource_code,
    serviceId: row.service_id,
    serviceName: row.service_name,
    serviceColor: row.service_color,
    name: row.resource_name,
    region: row.region,
    instanceTier: row.instance_tier,
    usageHours: Number(row.usage_hours),
    utilizationPct: Number(row.utilization_pct),
    monthlyCost: Number(row.monthly_cost),
    billedTotal: Number(row.billed_total),
    billingEntries: Number(row.billing_entries),
    status: row.status,
    firestoreId: row.firestore_id,
    isUnderutilized: Number(row.utilization_pct) < 20,
    downsizePlan: computeDownsizePlan({
      instance_tier: row.instance_tier,
      utilization_pct: Number(row.utilization_pct),
      monthly_cost: Number(row.monthly_cost),
      service_name: row.service_name,
    }),
  }));
}

export interface CreateResourcePayload {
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
}

export function createResourceRecord(db: Database, payload: CreateResourcePayload) {
  const status = payload.utilizationPct < 20 ? 'Underutilized' : 'Active';
  const stmt = db.prepare(
    `INSERT INTO Cloud_Resources (resource_code, service_id, resource_name, region, instance_tier, usage_hours, utilization_pct, monthly_cost, status, firestore_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  stmt.run([
    payload.resourceCode.trim(),
    payload.serviceId,
    payload.name.trim(),
    payload.region.trim(),
    payload.instanceTier.trim(),
    payload.usageHours,
    payload.utilizationPct,
    payload.monthlyCost,
    status,
    payload.firestoreId ?? null,
  ]);
  stmt.free();

  const inserted = queryAll<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')[0];
  const resourceId = inserted.id;
  const billingDate = payload.billingDate || new Date().toISOString().slice(0, 10);

  const billStmt = db.prepare(
    `INSERT INTO Cloud_Billing (resource_id, service_id, billing_date, usage_hours, cost_amount)
     VALUES (?, ?, ?, ?, ?)`,
  );
  billStmt.run([resourceId, payload.serviceId, billingDate, payload.usageHours, payload.monthlyCost]);
  billStmt.free();

  return listResources(db).find((r) => r.resourceId === resourceId)!;
}

export interface UpdateResourcePayload {
  resourceCode?: string;
  serviceId?: number;
  name?: string;
  region?: string;
  instanceTier?: string;
  usageHours?: number;
  utilizationPct?: number;
  monthlyCost?: number;
  status?: string;
}

export function updateResourceRecord(db: Database, resourceId: number, payload: UpdateResourcePayload) {
  const existing = queryAll<{
    resource_id: number;
    resource_code: string;
    service_id: number;
    resource_name: string;
    region: string;
    instance_tier: string;
    usage_hours: number;
    utilization_pct: number;
    monthly_cost: number;
    status: string;
  }>(db, 'SELECT * FROM Cloud_Resources WHERE resource_id = ?', [resourceId])[0];

  if (!existing) return null;

  const nextUtil = payload.utilizationPct ?? existing.utilization_pct;
  const nextCost = payload.monthlyCost ?? existing.monthly_cost;
  const nextServiceId = payload.serviceId ?? existing.service_id;
  const nextStatus =
    payload.status ?? (nextUtil < 20 ? 'Underutilized' : existing.status === 'Underutilized' ? 'Active' : existing.status);

  const stmt = db.prepare(
    `UPDATE Cloud_Resources
     SET resource_code = ?, service_id = ?, resource_name = ?, region = ?, instance_tier = ?,
         usage_hours = ?, utilization_pct = ?, monthly_cost = ?, status = ?
     WHERE resource_id = ?`,
  );
  stmt.run([
    (payload.resourceCode ?? existing.resource_code).trim(),
    nextServiceId,
    (payload.name ?? existing.resource_name).trim(),
    (payload.region ?? existing.region).trim(),
    (payload.instanceTier ?? existing.instance_tier).trim(),
    payload.usageHours ?? existing.usage_hours,
    nextUtil,
    nextCost,
    nextStatus,
    resourceId,
  ]);
  stmt.free();

  // Keep billing totals aligned proportionally when monthly cost or service changes
  if (payload.monthlyCost !== undefined && existing.monthly_cost > 0 && payload.monthlyCost !== existing.monthly_cost) {
    const ratio = payload.monthlyCost / existing.monthly_cost;
    const billUpdate = db.prepare(
      `UPDATE Cloud_Billing
       SET cost_amount = ROUND(cost_amount * ?, 2), service_id = ?
       WHERE resource_id = ?`,
    );
    billUpdate.run([ratio, nextServiceId, resourceId]);
    billUpdate.free();
  } else if (payload.serviceId !== undefined && payload.serviceId !== existing.service_id) {
    const billSvc = db.prepare('UPDATE Cloud_Billing SET service_id = ? WHERE resource_id = ?');
    billSvc.run([nextServiceId, resourceId]);
    billSvc.free();
  }

  return listResources(db).find((r) => r.resourceId === resourceId) ?? null;
}

export function downsizeResourceRecord(db: Database, resourceId: number) {
  const target = listResources(db).find((r) => r.resourceId === resourceId);
  if (!target) return null;

  const plan = target.downsizePlan;
  const ratio = target.monthlyCost > 0 ? plan.projectedMonthlyCost / target.monthlyCost : 1;

  const resStmt = db.prepare(
    `UPDATE Cloud_Resources
     SET instance_tier = ?, utilization_pct = ?, monthly_cost = ?, status = 'Optimized'
     WHERE resource_id = ?`,
  );
  resStmt.run([plan.recommendedTier, plan.projectedUtilization, plan.projectedMonthlyCost, resourceId]);
  resStmt.free();

  const billStmt = db.prepare(
    `UPDATE Cloud_Billing
     SET cost_amount = ROUND(cost_amount * ?, 2)
     WHERE resource_id = ?`,
  );
  billStmt.run([ratio, resourceId]);
  billStmt.free();

  return {
    resource: listResources(db).find((r) => r.resourceId === resourceId)!,
    appliedPlan: plan,
  };
}

export function deleteResourceRecord(db: Database, resourceId: number): boolean {
  const existing = queryAll<{ resource_id: number }>(
    db,
    'SELECT resource_id FROM Cloud_Resources WHERE resource_id = ?',
    [resourceId],
  )[0];
  if (!existing) return false;

  const delBill = db.prepare('DELETE FROM Cloud_Billing WHERE resource_id = ?');
  delBill.run([resourceId]);
  delBill.free();

  const delRes = db.prepare('DELETE FROM Cloud_Resources WHERE resource_id = ?');
  delRes.run([resourceId]);
  delRes.free();

  return true;
}

export function getAllBillingRecords(db: Database) {
  return queryAll<{
    billing_id: number;
    resource_id: number;
    resource_code: string;
    service_id: number;
    service_name: string;
    billing_date: string;
    usage_hours: number;
    cost_amount: number;
  }>(
    db,
    `SELECT
       b.billing_id,
       b.resource_id,
       r.resource_code,
       b.service_id,
       s.service_name,
       b.billing_date,
       b.usage_hours,
       b.cost_amount
     FROM Cloud_Billing b
     INNER JOIN Cloud_Resources r ON b.resource_id = r.resource_id
     INNER JOIN Cloud_Services s ON b.service_id = s.service_id
     ORDER BY b.billing_date DESC`,
  );
}
