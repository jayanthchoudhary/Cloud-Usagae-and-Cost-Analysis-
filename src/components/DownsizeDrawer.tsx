import { ArrowRight, CheckCircle2, TrendingDown, X } from 'lucide-react';
import type { CloudResource } from '../types/cloud.ts';

interface DownsizeDrawerProps {
  resource: CloudResource | null;
  applying: boolean;
  onClose: () => void;
  onApply: (resource: CloudResource) => Promise<void>;
}

const fmtUsd = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(val);

export function DownsizeDrawer({ resource, applying, onClose, onApply }: DownsizeDrawerProps) {
  if (!resource) return null;

  const plan = resource.downsizePlan;
  const annualizedSavings = plan.estimatedMonthlySavings * 12;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="downsize-drawer-title"
    >
      <div className="bg-white w-full max-w-md h-full border-l border-slate-200 flex flex-col justify-between overflow-y-auto shadow-2xl">
        <div>
          <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200">
            <div>
              <h2 id="downsize-drawer-title" className="text-lg font-semibold text-slate-900">
                Downsizing Simulation
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {resource.resourceCode} · {resource.serviceName} · {resource.region}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            {/* Savings Hero Summary */}
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                <span>Estimated Monthly Savings</span>
                <span className="font-mono font-semibold text-emerald-700">
                  -{plan.savingsPercent}% Cost Reduction
                </span>
              </div>
              <div className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {fmtUsd(plan.estimatedMonthlySavings)}
                <span className="text-sm font-normal text-slate-500 ml-1">/ mo</span>
              </div>
              <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
                Projected annual impact: <strong className="text-slate-800">{fmtUsd(annualizedSavings)}</strong> / year
              </p>
            </div>

            {/* Recommendation Note */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500">SQL Optimization Recommendation</h3>
              <p className="text-sm text-slate-700 leading-relaxed">{plan.recommendationNote}</p>
            </div>

            {/* Before vs After Comparison */}
            <div className="space-y-4">
              <h3 className="text-xs font-semibold text-slate-500">Before vs. After Right-Sizing</h3>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <span className="text-slate-500">Instance Tier</span>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="text-slate-600 line-through">{plan.currentTier}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-semibold text-slate-900">{plan.recommendedTier}</span>
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <span className="text-slate-500">Monthly Cost</span>
                  <div className="flex items-center gap-2 font-mono tabular-nums text-xs">
                    <span className="text-slate-600">{fmtUsd(plan.currentMonthlyCost)}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-semibold text-emerald-700">{fmtUsd(plan.projectedMonthlyCost)}</span>
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between text-sm">
                  <span className="text-slate-500">Avg Utilization</span>
                  <div className="flex items-center gap-2 font-mono tabular-nums text-xs">
                    <span className="text-red-600 font-medium">{plan.currentUtilization}%</span>
                    <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-semibold text-emerald-700">{plan.projectedUtilization}%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Utilization Bar Visual */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">Current Utilization (Below 20% threshold)</span>
                  <span className="font-mono font-semibold text-red-600 tabular-nums">
                    {plan.currentUtilization}%
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500 rounded-full"
                    style={{ width: `${Math.min(100, Math.max(4, plan.currentUtilization))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">Projected Utilization After Downsize</span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {plan.projectedUtilization}%
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full"
                    style={{ width: `${Math.min(100, plan.projectedUtilization)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* SQL Preview */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500">SQL Commit Statement</h3>
              <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed">
{`UPDATE Cloud_Resources
SET instance_tier = '${plan.recommendedTier}',
    utilization_pct = ${plan.projectedUtilization},
    monthly_cost = ${plan.projectedMonthlyCost},
    status = 'Optimized'
WHERE resource_code = '${resource.resourceCode}';`}
              </pre>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={applying}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={applying}
            onClick={() => onApply(resource)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {applying ? (
              <>Applying...</>
            ) : resource.status === 'Optimized' ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Apply Further Downsize
              </>
            ) : (
              <>
                <TrendingDown className="w-4 h-4" />
                Apply Downsize
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
