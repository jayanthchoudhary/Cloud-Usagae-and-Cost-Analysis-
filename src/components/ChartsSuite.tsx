import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type { ServiceBreakdown, TimelineGranularity, TimelinePoint } from '../types/cloud.ts';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
);

const usdFormat = (value: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);

export function ServicePieChart({
  services,
  totalSpend,
  loading,
}: {
  services: ServiceBreakdown[];
  totalSpend: number;
  loading?: boolean;
}) {
  if (loading) {
    return <div className="h-[270px] rounded-lg bg-slate-100 animate-pulse" />;
  }

  if (services.length === 0 || totalSpend === 0) {
    return (
      <div className="h-[270px] flex items-center justify-center text-sm text-slate-500">
        No service billing data matches the selected filter range.
      </div>
    );
  }

  const data = {
    labels: services.map((s) => s.serviceName),
    datasets: [
      {
        data: services.map((s) => s.totalCost),
        backgroundColor: services.map((s) => s.color),
        borderColor: '#FFFFFF',
        borderWidth: 2,
        hoverOffset: 6,
      },
    ],
  };

  const options: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '66%',
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0F172A',
        titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 'bold' },
        bodyFont: { family: 'JetBrains Mono', size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => {
            const idx = ctx.dataIndex;
            const item = services[idx];
            return ` ${usdFormat(item.totalCost)} (${item.percentageOfTotal}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
      <div className="sm:col-span-6 relative h-[235px]">
        <Doughnut data={data} options={options} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs font-medium text-slate-500">Total Spend</span>
          <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
            {usdFormat(totalSpend)}
          </span>
        </div>
      </div>

      <div className="sm:col-span-6 space-y-3">
        {services.map((service) => (
          <div key={service.serviceId} className="flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: service.color }}
              />
              <span className="text-slate-700 font-medium truncate">{service.serviceName}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
              <span className="text-slate-900 font-semibold">{usdFormat(service.totalCost)}</span>
              <span className="text-slate-500 w-11 text-right">{service.percentageOfTotal.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ServiceBarChart({
  services,
  loading,
}: {
  services: ServiceBreakdown[];
  loading?: boolean;
}) {
  if (loading) {
    return <div className="h-[260px] rounded-lg bg-slate-100 animate-pulse" />;
  }

  if (services.length === 0) {
    return (
      <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
        No service expenditure records in this range.
      </div>
    );
  }

  const data = {
    labels: services.map((s) => s.serviceName),
    datasets: [
      {
        label: 'Cloud Expenditure (USD)',
        data: services.map((s) => s.totalCost),
        backgroundColor: services.map((s) => s.color),
        borderRadius: 6,
        maxBarThickness: 42,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0F172A',
        titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 'bold' },
        bodyFont: { family: 'JetBrains Mono', size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => {
            const item = services[ctx.dataIndex];
            return ` ${usdFormat(item.totalCost)} · ${item.percentageOfTotal}% of total`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { color: '#E2E8F0' },
        ticks: {
          color: '#475569',
          font: { family: 'DM Sans', size: 12 },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: '#F1F5F9' },
        ticks: {
          color: '#64748B',
          font: { family: 'JetBrains Mono', size: 11 },
          callback: (val) => `$${Number(val).toLocaleString()}`,
        },
      },
    },
  };

  return (
    <div className="h-[260px]">
      <Bar data={data} options={options} />
    </div>
  );
}

export function CostTimelineChart({
  points,
  granularity,
  onGranularityChange,
  loading,
}: {
  points: TimelinePoint[];
  granularity: TimelineGranularity;
  onGranularityChange: (g: TimelineGranularity) => void;
  loading?: boolean;
}) {
  const labels = points.map((p) => {
    if (granularity === 'daily') {
      const parts = p.period.split('-');
      return parts.length === 3 ? `${parts[1]}/${parts[2]}` : p.period;
    }
    return p.period;
  });

  const data = {
    labels,
    datasets: [
      {
        label: 'Cloud Spend (USD)',
        data: points.map((p) => p.totalCost),
        borderColor: '#2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.08)',
        pointBackgroundColor: '#2563EB',
        pointBorderColor: '#FFFFFF',
        pointBorderWidth: 2,
        pointRadius: granularity === 'daily' ? 3 : 4,
        pointHoverRadius: 6,
        borderWidth: 2,
        tension: 0.28,
        fill: true,
      },
    ],
  };

  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0F172A',
        titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 'bold' },
        bodyFont: { family: 'JetBrains Mono', size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          title: (items) => {
            const idx = items[0]?.dataIndex ?? 0;
            const pt = points[idx];
            if (!pt) return '';
            return granularity === 'daily' ? pt.period : `${pt.period} (${pt.startDate} to ${pt.endDate})`;
          },
          label: (ctx) => {
            const pt = points[ctx.dataIndex];
            return ` ${usdFormat(pt.totalCost)} · ${pt.totalHours} hrs (${pt.recordCount} entries)`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { color: '#E2E8F0' },
        ticks: {
          color: '#64748B',
          maxRotation: 0,
          autoSkipPadding: 14,
          font: { family: 'JetBrains Mono', size: 11 },
        },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: '#F1F5F9' },
        ticks: {
          color: '#64748B',
          font: { family: 'JetBrains Mono', size: 11 },
          callback: (val) => `$${Number(val).toLocaleString()}`,
        },
      },
    },
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Date-Wise Cloud Expenditure</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            SQL time-series aggregation grouped by {granularity} billing intervals
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
          {(['daily', 'weekly', 'monthly'] as TimelineGranularity[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onGranularityChange(item)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                granularity === item
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-[270px] rounded-lg bg-slate-100 animate-pulse" />
      ) : points.length === 0 ? (
        <div className="h-[270px] flex items-center justify-center text-sm text-slate-500">
          No billing records found within the selected date range.
        </div>
      ) : (
        <div className="h-[270px]">
          <Line data={data} options={options} />
        </div>
      )}
    </div>
  );
}
