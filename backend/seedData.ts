export interface SeedService {
  service_id: number;
  service_name: 'Compute' | 'Storage' | 'Database' | 'Networking' | 'Virtual Machines';
  category_code: string;
  unit_rate_usd: number;
  description: string;
  color: string;
}

export interface SeedResource {
  resource_id: number;
  resource_code: string;
  service_id: number;
  resource_name: string;
  region: string;
  instance_tier: string;
  usage_hours: number;
  utilization_pct: number;
  monthly_cost: number;
  status: 'Active' | 'Underutilized' | 'Optimized' | 'Archived';
}

export interface SeedBilling {
  resource_id: number;
  service_id: number;
  billing_date: string;
  usage_hours: number;
  cost_amount: number;
}

export const CLOUD_SERVICES: SeedService[] = [
  {
    service_id: 1,
    service_name: 'Compute',
    category_code: 'CMP',
    unit_rate_usd: 0.145,
    description: 'Container clusters, serverless workers, and auto-scaling API pools',
    color: '#2563EB',
  },
  {
    service_id: 2,
    service_name: 'Storage',
    category_code: 'STR',
    unit_rate_usd: 0.023,
    description: 'Object buckets, block volumes, backup snapshots, and cold archives',
    color: '#0EA5E9',
  },
  {
    service_id: 3,
    service_name: 'Database',
    category_code: 'DBS',
    unit_rate_usd: 0.285,
    description: 'Managed relational clusters, read replicas, and Redis caches',
    color: '#7C3AED',
  },
  {
    service_id: 4,
    service_name: 'Networking',
    category_code: 'NET',
    unit_rate_usd: 0.085,
    description: 'Load balancers, NAT gateways, CDN egress, and VPC peering',
    color: '#14B8A6',
  },
  {
    service_id: 5,
    service_name: 'Virtual Machines',
    category_code: 'VMS',
    unit_rate_usd: 0.34,
    description: 'Dedicated compute VMs, staging fleets, and ML batch workers',
    color: '#4F46E5',
  },
];

export const SEED_RESOURCES: SeedResource[] = [
  { resource_id: 1, resource_code: 'cmp-prod-k8s-01', service_id: 1, resource_name: 'Production EKS Cluster', region: 'us-east-1', instance_tier: 'c6i.4xlarge', usage_hours: 720, utilization_pct: 74.5, monthly_cost: 2480, status: 'Active' },
  { resource_id: 2, resource_code: 'cmp-prod-worker-02', service_id: 1, resource_name: 'Async Job Worker Pool', region: 'us-east-1', instance_tier: 'c6i.2xlarge', usage_hours: 690, utilization_pct: 62.0, monthly_cost: 1420, status: 'Active' },
  { resource_id: 3, resource_code: 'cmp-stg-api-03', service_id: 1, resource_name: 'Staging API Auto-Scaler', region: 'us-west-2', instance_tier: 'c6i.2xlarge', usage_hours: 720, utilization_pct: 14.2, monthly_cost: 1180, status: 'Underutilized' },
  { resource_id: 4, resource_code: 'cmp-dev-cron-04', service_id: 1, resource_name: 'Dev Scheduled Runner', region: 'eu-west-1', instance_tier: 'c6i.xlarge', usage_hours: 540, utilization_pct: 9.5, monthly_cost: 640, status: 'Underutilized' },
  { resource_id: 5, resource_code: 'str-prod-s3-01', service_id: 2, resource_name: 'Customer Media Lake', region: 'us-east-1', instance_tier: 'Standard-MultiAZ', usage_hours: 720, utilization_pct: 81.0, monthly_cost: 1340, status: 'Active' },
  { resource_id: 6, resource_code: 'str-bak-snap-02', service_id: 2, resource_name: 'Legacy Snapshot Vault', region: 'us-east-1', instance_tier: 'Provisioned-IOPS', usage_hours: 720, utilization_pct: 12.8, monthly_cost: 920, status: 'Underutilized' },
  { resource_id: 7, resource_code: 'str-analytics-03', service_id: 2, resource_name: 'Clickstream Parquet Store', region: 'us-west-2', instance_tier: 'Standard-IA', usage_hours: 720, utilization_pct: 68.4, monthly_cost: 680, status: 'Active' },
  { resource_id: 8, resource_code: 'db-prod-pg-01', service_id: 3, resource_name: 'Primary SaaS PostgreSQL', region: 'us-east-1', instance_tier: 'db.r6g.4xlarge', usage_hours: 720, utilization_pct: 78.2, monthly_cost: 3150, status: 'Active' },
  { resource_id: 9, resource_code: 'db-prod-rr-02', service_id: 3, resource_name: 'Reporting Read Replica', region: 'us-east-1', instance_tier: 'db.r6g.2xlarge', usage_hours: 720, utilization_pct: 44.6, monthly_cost: 1680, status: 'Active' },
  { resource_id: 10, resource_code: 'db-stg-pg-03', service_id: 3, resource_name: 'Staging Analytics Database', region: 'us-west-2', instance_tier: 'db.r6g.2xlarge', usage_hours: 720, utilization_pct: 11.4, monthly_cost: 1490, status: 'Underutilized' },
  { resource_id: 11, resource_code: 'db-cache-redis-04', service_id: 3, resource_name: 'Session & Rate-Limit Cache', region: 'us-east-1', instance_tier: 'cache.r6g.large', usage_hours: 720, utilization_pct: 66.8, monthly_cost: 710, status: 'Active' },
  { resource_id: 12, resource_code: 'net-prod-cdn-01', service_id: 4, resource_name: 'Global Edge CDN Egress', region: 'global', instance_tier: 'Edge-Tier-2', usage_hours: 720, utilization_pct: 84.0, monthly_cost: 1290, status: 'Active' },
  { resource_id: 13, resource_code: 'net-prod-nat-02', service_id: 4, resource_name: 'Multi-AZ NAT Gateway', region: 'us-east-1', instance_tier: 'HA-Gateway', usage_hours: 720, utilization_pct: 58.5, monthly_cost: 760, status: 'Active' },
  { resource_id: 14, resource_code: 'net-qa-alb-03', service_id: 4, resource_name: 'Unused QA Load Balancer', region: 'eu-west-1', instance_tier: 'Dedicated-ALB', usage_hours: 720, utilization_pct: 7.2, monthly_cost: 430, status: 'Underutilized' },
  { resource_id: 15, resource_code: 'vm-prod-gpu-01', service_id: 5, resource_name: 'Inference Batch Node A', region: 'us-east-1', instance_tier: 'g5.4xlarge', usage_hours: 640, utilization_pct: 71.0, monthly_cost: 2640, status: 'Active' },
  { resource_id: 16, resource_code: 'vm-prod-core-02', service_id: 5, resource_name: 'Legacy Monolith Host', region: 'us-east-1', instance_tier: 'm6i.4xlarge', usage_hours: 720, utilization_pct: 53.4, monthly_cost: 1790, status: 'Active' },
  { resource_id: 17, resource_code: 'vm-stg-ml-03', service_id: 5, resource_name: 'Idle ML Sandbox VM', region: 'us-west-2', instance_tier: 'g5.2xlarge', usage_hours: 720, utilization_pct: 8.6, monthly_cost: 1580, status: 'Underutilized' },
  { resource_id: 18, resource_code: 'vm-dr-standby-04', service_id: 5, resource_name: 'Warm DR Standby Node', region: 'eu-central-1', instance_tier: 'm6i.2xlarge', usage_hours: 720, utilization_pct: 16.5, monthly_cost: 890, status: 'Underutilized' },
];

function formatDaysAgo(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

/**
 * Generates 45 realistic SaaS billing entries across the last 55 days
 * so daily, weekly, and monthly SQL aggregations always span rich multi-period data.
 */
export function buildSeedBillingRecords(): SeedBilling[] {
  const schedule: Array<[number, number, number, number, number]> = [
    // [resource_id, service_id, daysAgo, usage_hours, cost_amount]
    [1, 1, 54, 240, 825],
    [8, 3, 53, 240, 1050],
    [15, 5, 51, 210, 880],
    [5, 2, 49, 240, 445],
    [12, 4, 48, 240, 430],
    [3, 1, 46, 240, 395],
    [10, 3, 45, 240, 495],
    [17, 5, 43, 240, 525],
    [16, 5, 42, 240, 595],
    [2, 1, 40, 230, 475],
    [9, 3, 39, 240, 560],
    [6, 2, 37, 240, 310],
    [13, 4, 36, 240, 255],
    [18, 5, 34, 240, 295],
    [1, 1, 33, 240, 830],
    [8, 3, 31, 240, 1055],
    [15, 5, 30, 215, 890],
    [7, 2, 28, 240, 225],
    [11, 3, 27, 240, 235],
    [4, 1, 25, 180, 215],
    [14, 4, 24, 240, 145],
    [5, 2, 22, 240, 450],
    [12, 4, 21, 240, 435],
    [16, 5, 19, 240, 600],
    [3, 1, 18, 240, 390],
    [10, 3, 16, 240, 500],
    [17, 5, 15, 240, 530],
    [2, 1, 13, 230, 470],
    [9, 3, 12, 240, 565],
    [6, 2, 11, 240, 305],
    [13, 4, 10, 240, 250],
    [18, 5, 9, 240, 300],
    [1, 1, 8, 240, 825],
    [8, 3, 7, 240, 1045],
    [15, 5, 6, 215, 870],
    [7, 2, 5, 240, 230],
    [11, 3, 5, 240, 240],
    [4, 1, 4, 180, 210],
    [14, 4, 4, 240, 140],
    [5, 2, 3, 240, 445],
    [12, 4, 3, 240, 425],
    [16, 5, 2, 240, 595],
    [3, 1, 2, 240, 395],
    [10, 3, 1, 240, 495],
    [17, 5, 0, 240, 525],
  ];

  return schedule.map(([resource_id, service_id, daysAgo, usage_hours, cost_amount]) => ({
    resource_id,
    service_id,
    billing_date: formatDaysAgo(daysAgo),
    usage_hours,
    cost_amount,
  }));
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

const TIER_DOWNSIZE_MAP: Record<string, string> = {
  'c6i.4xlarge': 'c6i.2xlarge',
  'c6i.2xlarge': 'c6i.large',
  'c6i.xlarge': 't3.medium',
  'Provisioned-IOPS': 'Standard-Infrequent',
  'Standard-MultiAZ': 'Standard-SingleAZ',
  'db.r6g.4xlarge': 'db.r6g.2xlarge',
  'db.r6g.2xlarge': 'db.t4g.large',
  'Dedicated-ALB': 'Shared-Ingress-LB',
  'g5.4xlarge': 'g5.2xlarge',
  'g5.2xlarge': 'g4dn.xlarge',
  'm6i.4xlarge': 'm6i.xlarge',
  'm6i.2xlarge': 'm6i.large',
};

export function computeDownsizePlan(resource: {
  instance_tier: string;
  utilization_pct: number;
  monthly_cost: number;
  service_name?: string;
}): DownsizePlan {
  const reductionRatio = resource.utilization_pct < 10 ? 0.55 : resource.utilization_pct < 15 ? 0.45 : 0.38;
  const recommendedTier = TIER_DOWNSIZE_MAP[resource.instance_tier] ?? `${resource.instance_tier}-lite`;
  const projectedMonthlyCost = Number((resource.monthly_cost * (1 - reductionRatio)).toFixed(2));
  const estimatedMonthlySavings = Number((resource.monthly_cost - projectedMonthlyCost).toFixed(2));
  const projectedUtilization = Number(
    Math.min(72, Math.max(38, resource.utilization_pct / (1 - reductionRatio) + 18)).toFixed(1),
  );

  let recommendationNote = `Right-size ${resource.instance_tier} to ${recommendedTier} to recover idle capacity while preserving headroom.`;
  if (resource.utilization_pct < 10) {
    recommendationNote = `Severely underutilized (${resource.utilization_pct}%). Downsize immediately to ${recommendedTier} or schedule off-hours shutdown.`;
  } else if (resource.service_name === 'Storage') {
    recommendationNote = `Migrate cold volumes from ${resource.instance_tier} to ${recommendedTier} lifecycle tier.`;
  }

  return {
    currentTier: resource.instance_tier,
    recommendedTier,
    currentMonthlyCost: Number(resource.monthly_cost.toFixed(2)),
    projectedMonthlyCost,
    estimatedMonthlySavings,
    savingsPercent: Math.round(reductionRatio * 100),
    currentUtilization: Number(resource.utilization_pct.toFixed(1)),
    projectedUtilization,
    recommendationNote,
  };
}
