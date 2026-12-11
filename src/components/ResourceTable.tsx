import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import type { CloudResource, CloudService } from '../types/cloud.ts';

interface ResourceTableProps {
  resources: CloudResource[];
  services: CloudService[];
  loading: boolean;
  search: string;
  serviceFilter: string;
  utilizationFilter: 'all' | 'underutilized' | 'healthy';
  sortBy: 'cost' | 'utilization' | 'hours' | 'code';
  sortDir: 'asc' | 'desc';
  onSearchChange: (val: string) => void;
  onServiceFilterChange: (val: string) => void;
  onUtilizationFilterChange: (val: 'all' | 'underutilized' | 'healthy') => void;
  onSortChange: (col: 'cost' | 'utilization' | 'hours' | 'code') => void;
  onAddClick: () => void;
  onEditClick: (resource: CloudResource) => void;
  onDownsizeClick: (resource: CloudResource) => void;
  onDeleteConfirm: (resource: CloudResource) => Promise<void>;
}

const fmtUsd = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(val);

export function ResourceTable({
  resources,
  services,
  loading,
  search,
  serviceFilter,
  utilizationFilter,
  sortBy,
  sortDir,
  onSearchChange,
  onServiceFilterChange,
  onUtilizationFilterChange,
  onSortChange,
  onAddClick,
  onEditClick,
  onDownsizeClick,
  onDeleteConfirm,
}: ResourceTableProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  function exportCsv() {
    const header = [
      'Resource ID',
      'Name',
      'Service',
      'Region',
      'Tier',
      'Usage Hours',
      'Utilization (%)',
      'Monthly Cost (USD)',
      'Status',
    ];
    const rows = resources.map((r) => [
      r.resourceCode,
      `"${r.name.replace(/"/g, '""')}"`,
      r.serviceName,
      r.region,
      r.instanceTier,
      r.usageHours,
      r.utilizationPct,
      r.monthlyCost,
      r.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cloud_resources_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleConfirmDelete(resource: CloudResource) {
    setDeletingId(resource.resourceId);
    try {
      await onDeleteConfirm(resource);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search resource ID, name, region, or tier..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <select
            value={serviceFilter}
            onChange={(e) => onServiceFilterChange(e.target.value)}
            aria-label="Filter by cloud service"
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            <option value="all">All Services</option>
            {services.map((s) => (
              <option key={s.service_id} value={String(s.service_id)}>
                {s.service_name}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'All'],
                ['underutilized', 'Underutilized (<20%)'],
                ['healthy', 'Healthy'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onUtilizationFilterChange(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  utilizationFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={exportCsv}
            disabled={resources.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onAddClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Resource
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="py-3 px-4">
                <button
                  type="button"
                  onClick={() => onSortChange('code')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors"
                >
                  Resource ID
                  <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === 'code' ? 'text-blue-600' : 'text-slate-400'}`} />
                </button>
              </th>
              <th className="py-3 px-4">Service</th>
              <th className="py-3 px-4">Region / Tier</th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange('hours')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors ml-auto"
                >
                  Usage Hours
                  <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === 'hours' ? 'text-blue-600' : 'text-slate-400'}`} />
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange('utilization')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors ml-auto"
                >
                  Utilization
                  <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === 'utilization' ? 'text-blue-600' : 'text-slate-400'}`} />
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange('cost')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 transition-colors ml-auto"
                >
                  Monthly Cost
                  <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === 'cost' ? 'text-blue-600' : 'text-slate-400'}`} />
                </button>
              </th>
              <th className="py-3 px-4">Health</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={8} className="py-3 px-4">
                    <div className="h-5 bg-slate-100 rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : resources.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 px-6 text-center">
                  <p className="text-sm font-medium text-slate-700">No cloud resources match your filters.</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Adjust your search query or add a new cloud resource to track its cost.
                  </p>
                  <button
                    type="button"
                    onClick={onAddClick}
                    className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Cloud Resource
                  </button>
                </td>
              </tr>
            ) : (
              resources.map((r) => {
                const isLow = r.utilizationPct < 20;
                const isConfirming = confirmDeleteId === r.resourceId;

                return (
                  <tr
                    key={r.resourceId}
                    className={`transition-colors ${
                      isLow ? 'bg-amber-50/40 hover:bg-amber-50/80' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-semibold text-slate-900">{r.resourceCode}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[200px]">{r.name}</div>
                    </td>

                    <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {r.serviceName}
                    </td>

                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <span className="font-mono">{r.instanceTier}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span>{r.region}</span>
                    </td>

                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      {r.usageHours.toLocaleString()} h
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden hidden sm:block">
                          <div
                            className={`h-full rounded-full ${
                              isLow ? 'bg-red-500' : r.utilizationPct < 50 ? 'bg-blue-500' : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(4, r.utilizationPct))}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            isLow ? 'text-red-700' : 'text-slate-800'
                          }`}
                        >
                          {r.utilizationPct.toFixed(1)}%
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {fmtUsd(r.monthlyCost)}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      {isLow ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          Underutilized
                        </span>
                      ) : r.status === 'Optimized' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          Optimized
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600">Healthy</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === r.resourceId}
                            onClick={() => handleConfirmDelete(r)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors"
                          >
                            {deletingId === r.resourceId ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1">
                          {isLow && (
                            <button
                              type="button"
                              onClick={() => onDownsizeClick(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                              title="Simulate Downsize"
                            >
                              <TrendingDown className="w-3.5 h-3.5" />
                              Downsize
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditClick(r)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            aria-label={`Edit ${r.resourceCode}`}
                            title="Edit Resource"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(r.resourceId)}
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            aria-label={`Delete ${r.resourceCode}`}
                            title="Delete Resource"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer count summary */}
      <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Showing <strong className="text-slate-800 font-mono tabular-nums">{resources.length}</strong> resources ·
          Sorted by <strong className="text-slate-700">{sortBy}</strong> ({sortDir})
        </span>
        <span className="font-mono tabular-nums">
          Combined monthly rate:{' '}
          <strong className="text-slate-900">
            {fmtUsd(resources.reduce((sum, r) => sum + r.monthlyCost, 0))}
          </strong>
        </span>
      </div>
    </div>
  );
}
