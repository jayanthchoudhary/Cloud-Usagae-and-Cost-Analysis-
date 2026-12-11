import { AlertTriangle, CheckCircle2, TrendingDown } from 'lucide-react';
import type { CloudResource } from '../types/cloud.ts';

interface UnderutilizedAlertsViewProps {
  resources: CloudResource[];
  loading: boolean;
  onSimulateDownsize: (resource: CloudResource) => void;
}

const fmtUsd = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(val);

export function UnderutilizedAlertsView({
  resources,
  loading,
  onSimulateDownsize,
}: UnderutilizedAlertsViewProps) {
  const lowResources = resources
    .filter((r) => r.utilizationPct < 20)
    .sort((a, b) => b.monthlyCost - a.monthlyCost);

  const totalWasteCost = lowResources.reduce((sum, r) => sum + r.monthlyCost, 0);
  const totalSavings = lowResources.reduce((sum, r) => sum + r.downsizePlan.estimatedMonthlySavings, 0);

  return (
    <div className="space-y-6">
      {/* Top Optimization Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Resources Below 20% Utilization</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {lowResources.length}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Detected via SQL <code className="font-mono text-slate-700">WHERE utilization_pct &lt; 20</code>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Monthly Spend on Idle Capacity</div>
          <div className="font-mono text-2xl font-semibold text-amber-700 tabular-nums mt-2">
            {fmtUsd(totalWasteCost)}
          </div>
          <p className="text-xs text-slate-500 mt-1">Combined monthly billing of flagged instances</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Recoverable Monthly Savings</div>
          <div className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-2">
            {fmtUsd(totalSavings)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Projected annual savings: <span className="font-mono font-medium text-slate-800">{fmtUsd(totalSavings * 12)}</span>
          </p>
        </div>
      </div>

      {/* Flagged Resources List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Low-Utilization Resource Alerts</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review or downsize any resource operating under 20% average utilization to eliminate cloud waste.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : lowResources.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900">All Cloud Resources Are Right-Sized</h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Zero active resources are operating below the 20% utilization threshold. Your cloud fleet is running efficiently.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {lowResources.map((r) => {
              const severe = r.utilizationPct < 10;
              return (
                <div
                  key={r.resourceId}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 ${severe ? 'text-red-600' : 'text-amber-600'}`}
                      />
                      <span className="font-mono font-semibold text-slate-900">{r.resourceCode}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-medium text-slate-700">{r.name}</span>
                      <span className="text-slate-400">·</span>
                      <span className={`text-xs font-semibold ${severe ? 'text-red-700' : 'text-amber-800'}`}>
                        {severe ? 'Critical Low Utilization' : 'Review Recommended'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{r.serviceName}</span>
                      <span>·</span>
                      <span className="font-mono">{r.instanceTier}</span>
                      <span>·</span>
                      <span>{r.region}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">{r.usageHours} hrs/mo</span>
                    </div>

                    <p className="text-xs text-slate-600 pt-0.5">{r.downsizePlan.recommendationNote}</p>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-6 shrink-0">
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Utilization</div>
                      <div className="font-mono text-sm font-semibold text-red-700 tabular-nums">
                        {r.utilizationPct.toFixed(1)}%
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs text-slate-500">Current Cost</div>
                      <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {fmtUsd(r.monthlyCost)}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs text-slate-500">Est. Savings</div>
                      <div className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                        -{fmtUsd(r.downsizePlan.estimatedMonthlySavings)}/mo
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSimulateDownsize(r)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <TrendingDown className="w-3.5 h-3.5" />
                      Simulate Downsize
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
