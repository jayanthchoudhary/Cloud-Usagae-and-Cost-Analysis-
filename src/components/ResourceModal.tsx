import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { CloudResource, CloudService } from '../types/cloud.ts';

export interface ResourceFormValues {
  resourceCode: string;
  serviceId: number;
  name: string;
  region: string;
  instanceTier: string;
  usageHours: number;
  utilizationPct: number;
  monthlyCost: number;
  billingDate: string;
}

interface ResourceModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialResource?: CloudResource | null;
  services: CloudService[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: ResourceFormValues) => Promise<void>;
}

const REGIONS = ['us-east-1', 'us-west-2', 'eu-west-1', 'eu-central-1', 'ap-southeast-1', 'global'];

export function ResourceModal({
  isOpen,
  mode,
  initialResource,
  services,
  submitting,
  onClose,
  onSubmit,
}: ResourceModalProps) {
  const today = new Date().toISOString().slice(0, 10);

  const [resourceCode, setResourceCode] = useState('');
  const [serviceId, setServiceId] = useState(1);
  const [name, setName] = useState('');
  const [region, setRegion] = useState('us-east-1');
  const [instanceTier, setInstanceTier] = useState('c6i.2xlarge');
  const [usageHours, setUsageHours] = useState('720');
  const [utilizationPct, setUtilizationPct] = useState('45');
  const [monthlyCost, setMonthlyCost] = useState('850');
  const [billingDate, setBillingDate] = useState(today);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (mode === 'edit' && initialResource) {
      setResourceCode(initialResource.resourceCode);
      setServiceId(initialResource.serviceId);
      setName(initialResource.name);
      setRegion(initialResource.region);
      setInstanceTier(initialResource.instanceTier);
      setUsageHours(String(initialResource.usageHours));
      setUtilizationPct(String(initialResource.utilizationPct));
      setMonthlyCost(String(initialResource.monthlyCost));
      setBillingDate(today);
    } else {
      setResourceCode('');
      setServiceId(services[0]?.service_id ?? 1);
      setName('');
      setRegion('us-east-1');
      setInstanceTier('c6i.xlarge');
      setUsageHours('720');
      setUtilizationPct('14.5');
      setMonthlyCost('620');
      setBillingDate(today);
    }
  }, [isOpen, mode, initialResource, services, today]);

  if (!isOpen) return null;

  const parsedUtil = Number(utilizationPct);
  const isUnderutilizedPreview = Number.isFinite(parsedUtil) && parsedUtil >= 0 && parsedUtil < 20;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const code = resourceCode.trim();
    const label = name.trim();
    const hoursNum = Number(usageHours);
    const utilNum = Number(utilizationPct);
    const costNum = Number(monthlyCost);

    if (!/^[a-zA-Z0-9._-]{2,64}$/.test(code)) {
      setError('Resource ID must be 2–64 characters using letters, numbers, dots, hyphens, or underscores.');
      return;
    }
    if (label.length < 2 || label.length > 100) {
      setError('Resource name must be between 2 and 100 characters.');
      return;
    }
    if (!Number.isFinite(hoursNum) || hoursNum < 0 || hoursNum > 10000) {
      setError('Usage hours must be between 0 and 10,000.');
      return;
    }
    if (!Number.isFinite(utilNum) || utilNum < 0 || utilNum > 100) {
      setError('Utilization must be between 0% and 100%.');
      return;
    }
    if (!Number.isFinite(costNum) || costNum < 0 || costNum > 1000000) {
      setError('Monthly cost must be between $0 and $1,000,000.');
      return;
    }

    try {
      await onSubmit({
        resourceCode: code,
        serviceId,
        name: label,
        region: region.trim() || 'us-east-1',
        instanceTier: instanceTier.trim() || 'standard.medium',
        usageHours: hoursNum,
        utilizationPct: utilNum,
        monthlyCost: costNum,
        billingDate,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save cloud resource.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="resource-modal-title" className="text-lg font-semibold text-slate-900">
              {mode === 'create' ? 'Add Cloud Resource' : `Edit ${initialResource?.resourceCode}`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'create'
                ? 'Inserts a new resource into Cloud_Resources and logs its initial Cloud_Billing entry.'
                : 'Updates configuration, utilization, and cost in the SQL database.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Resource ID
              </label>
              <input
                type="text"
                value={resourceCode}
                onChange={(e) => setResourceCode(e.target.value)}
                placeholder="e.g. vm-stg-worker-05"
                required
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Cloud Service
              </label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {services.map((s) => (
                  <option key={s.service_id} value={s.service_id}>
                    {s.service_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Resource Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Staging Batch Processor"
              required
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Region
              </label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Instance / Storage Tier
              </label>
              <input
                type="text"
                value={instanceTier}
                onChange={(e) => setInstanceTier(e.target.value)}
                placeholder="e.g. c6i.2xlarge"
                required
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Usage Hours
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="10000"
                value={usageHours}
                onChange={(e) => setUsageHours(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Utilization (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={utilizationPct}
                onChange={(e) => setUtilizationPct(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Monthly Cost (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1000000"
                value={monthlyCost}
                onChange={(e) => setMonthlyCost(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          {mode === 'create' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Initial Billing Date
              </label>
              <input
                type="date"
                value={billingDate}
                onChange={(e) => setBillingDate(e.target.value)}
                required
                className="w-full sm:w-56 px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          )}

          {isUnderutilizedPreview && (
            <div className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Utilization is below 20%. This resource will automatically be flagged in{' '}
                <strong>Underutilized Alerts</strong> with a downsizing recommendation.
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {submitting ? 'Saving...' : mode === 'create' ? 'Create Resource' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
