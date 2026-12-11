import fs from 'node:fs';
import path from 'node:path';
import type { Database } from 'sql.js';
import { queryAll } from './sqlEngine.ts';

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

const CATALOG_DEFINITIONS: Array<{
  id: string;
  title: string;
  category: string;
  description: string;
  mysqlSql: string;
  sqliteSql: string;
}> = [
  {
    id: 'total-spend',
    title: '01. Total Cloud Spending & Average Utilization',
    category: 'Overview KPI',
    description: 'Aggregates total cloud expenditure from Cloud_Billing alongside active resource counts and average utilization.',
    mysqlSql: `SELECT
    ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS total_cloud_spending,
    COUNT(DISTINCT r.resource_id)              AS total_resources,
    ROUND(COALESCE(AVG(r.utilization_pct), 0), 1) AS avg_utilization_pct
FROM Cloud_Resources r
LEFT JOIN Cloud_Billing b ON r.resource_id = b.resource_id;`,
    sqliteSql: `SELECT
    ROUND(COALESCE((SELECT SUM(cost_amount) FROM Cloud_Billing), 0), 2) AS total_cloud_spending,
    COUNT(r.resource_id) AS total_resources,
    ROUND(COALESCE(AVG(r.utilization_pct), 0), 1) AS avg_utilization_pct
FROM Cloud_Resources r
WHERE r.status != 'Archived';`,
  },
  {
    id: 'service-wise',
    title: '02. Service-Wise Cloud Expenditure & Share %',
    category: 'Service Analysis',
    description: 'Calculates total billing spend, resource count, and percentage of overall expenditure for each of the 5 cloud services.',
    mysqlSql: `SELECT
    s.service_name,
    COUNT(DISTINCT r.resource_id) AS resource_count,
    ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS total_service_cost,
    ROUND(
        COALESCE(SUM(b.cost_amount), 0) * 100.0 /
        NULLIF((SELECT SUM(cost_amount) FROM Cloud_Billing), 0),
        1
    ) AS percentage_of_total
FROM Cloud_Services s
LEFT JOIN Cloud_Resources r ON s.service_id = r.service_id
LEFT JOIN Cloud_Billing b   ON r.resource_id = b.resource_id
GROUP BY s.service_id, s.service_name
ORDER BY total_service_cost DESC;`,
    sqliteSql: `SELECT
    s.service_name,
    (SELECT COUNT(*) FROM Cloud_Resources r WHERE r.service_id = s.service_id AND r.status != 'Archived') AS resource_count,
    ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS total_service_cost,
    ROUND(
        COALESCE(SUM(b.cost_amount), 0) * 100.0 /
        NULLIF((SELECT SUM(cost_amount) FROM Cloud_Billing), 0),
        1
    ) AS percentage_of_total
FROM Cloud_Services s
LEFT JOIN Cloud_Billing b ON s.service_id = b.service_id
GROUP BY s.service_id, s.service_name
ORDER BY total_service_cost DESC;`,
  },
  {
    id: 'highest-service',
    title: '03. Highest-Spending Cloud Service',
    category: 'Cost Driver',
    description: 'Automatically identifies the single cloud service driving the highest total spend and its percentage share.',
    mysqlSql: `SELECT
    s.service_name,
    ROUND(SUM(b.cost_amount), 2) AS highest_spend,
    ROUND(
        SUM(b.cost_amount) * 100.0 /
        NULLIF((SELECT SUM(cost_amount) FROM Cloud_Billing), 0),
        1
    ) AS share_percentage
FROM Cloud_Billing b
INNER JOIN Cloud_Services s ON b.service_id = s.service_id
GROUP BY s.service_id, s.service_name
ORDER BY highest_spend DESC
LIMIT 1;`,
    sqliteSql: `SELECT
    s.service_name,
    ROUND(SUM(b.cost_amount), 2) AS highest_spend,
    ROUND(
        SUM(b.cost_amount) * 100.0 /
        NULLIF((SELECT SUM(cost_amount) FROM Cloud_Billing), 0),
        1
    ) AS share_percentage
FROM Cloud_Billing b
INNER JOIN Cloud_Services s ON b.service_id = s.service_id
GROUP BY s.service_id, s.service_name
ORDER BY highest_spend DESC
LIMIT 1;`,
  },
  {
    id: 'low-utilization',
    title: '04. Underutilized Resources (< 20% Utilization)',
    category: 'Waste Detection',
    description: 'Detects active resources operating below 20% utilization and estimates monthly downsizing savings.',
    mysqlSql: `SELECT
    r.resource_code,
    s.service_name,
    r.instance_tier,
    r.utilization_pct,
    r.monthly_cost,
    ROUND(r.monthly_cost * 0.45, 2) AS est_monthly_savings
FROM Cloud_Resources r
INNER JOIN Cloud_Services s ON r.service_id = s.service_id
WHERE r.utilization_pct < 20.0
ORDER BY r.monthly_cost DESC;`,
    sqliteSql: `SELECT
    r.resource_code,
    s.service_name,
    r.instance_tier,
    r.utilization_pct,
    r.monthly_cost,
    ROUND(r.monthly_cost * 0.45, 2) AS est_monthly_savings
FROM Cloud_Resources r
INNER JOIN Cloud_Services s ON r.service_id = s.service_id
WHERE r.utilization_pct < 20.0 AND r.status != 'Archived'
ORDER BY r.monthly_cost DESC;`,
  },
  {
    id: 'date-wise',
    title: '05. Date-Wise Cloud Expenditure (Recent 12 Days)',
    category: 'Time Series',
    description: 'Summarizes billing entries grouped by billing_date to power daily, weekly, and monthly trend charts.',
    mysqlSql: `SELECT
    b.billing_date,
    COUNT(b.billing_id) AS billing_entries,
    ROUND(SUM(b.usage_hours), 1) AS total_usage_hours,
    ROUND(SUM(b.cost_amount), 2) AS daily_spend_usd
FROM Cloud_Billing b
GROUP BY b.billing_date
ORDER BY b.billing_date DESC
LIMIT 12;`,
    sqliteSql: `SELECT
    b.billing_date,
    COUNT(b.billing_id) AS billing_entries,
    ROUND(SUM(b.usage_hours), 1) AS total_usage_hours,
    ROUND(SUM(b.cost_amount), 2) AS daily_spend_usd
FROM Cloud_Billing b
GROUP BY b.billing_date
ORDER BY b.billing_date DESC
LIMIT 12;`,
  },
  {
    id: 'avg-utilization-service',
    title: '06. Average Resource Utilization by Service',
    category: 'Efficiency',
    description: 'Computes mean utilization percentage and underutilized resource count per cloud service category.',
    mysqlSql: `SELECT
    s.service_name,
    COUNT(r.resource_id) AS resource_count,
    ROUND(AVG(r.utilization_pct), 1) AS avg_utilization_pct,
    SUM(CASE WHEN r.utilization_pct < 20.0 THEN 1 ELSE 0 END) AS underutilized_count
FROM Cloud_Services s
LEFT JOIN Cloud_Resources r ON s.service_id = r.service_id
GROUP BY s.service_id, s.service_name
ORDER BY avg_utilization_pct ASC;`,
    sqliteSql: `SELECT
    s.service_name,
    COUNT(r.resource_id) AS resource_count,
    ROUND(AVG(r.utilization_pct), 1) AS avg_utilization_pct,
    SUM(CASE WHEN r.utilization_pct < 20.0 THEN 1 ELSE 0 END) AS underutilized_count
FROM Cloud_Services s
LEFT JOIN Cloud_Resources r ON s.service_id = r.service_id AND r.status != 'Archived'
GROUP BY s.service_id, s.service_name
ORDER BY avg_utilization_pct ASC;`,
  },
];

function safeReadDatabaseFile(filename: string): string {
  try {
    const filePath = path.resolve(process.cwd(), 'database', filename);
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return `-- Unable to read database/${filename}`;
  }
}

export function buildSqlCatalogPayload(db: Database) {
  const queries: SqlQueryCatalogEntry[] = CATALOG_DEFINITIONS.map((def) => {
    const t0 = performance.now();
    const rows = queryAll<Record<string, unknown>>(db, def.sqliteSql);
    const durationMs = Number((performance.now() - t0).toFixed(2));
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

    return {
      id: def.id,
      title: def.title,
      category: def.category,
      description: def.description,
      mysqlSql: def.mysqlSql,
      executedSql: def.sqliteSql,
      columns,
      rows,
      rowCount: rows.length,
      durationMs,
    };
  });

  return {
    queries,
    scripts: {
      schemaSql: safeReadDatabaseFile('schema.sql'),
      seedSql: safeReadDatabaseFile('seed.sql'),
      queriesSql: safeReadDatabaseFile('queries.sql'),
    },
  };
}
