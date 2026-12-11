import { useState } from 'react';
import { Check, Copy, Database, Download, Play, Terminal } from 'lucide-react';
import type { SqlCatalogResponse } from '../types/cloud.ts';

interface SqlQueriesViewProps {
  catalog: SqlCatalogResponse | null;
  loading: boolean;
  onRefresh: () => void;
}

function downloadSqlFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/sql;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function SqlQueriesView({ catalog, loading, onRefresh }: SqlQueriesViewProps) {
  const [selectedId, setSelectedId] = useState<string>('service-wise');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeScriptTab, setActiveScriptTab] = useState<'schema' | 'seed' | 'queries'>('schema');

  const queries = catalog?.queries ?? [];
  const activeQuery = queries.find((q) => q.id === selectedId) ?? queries[0] ?? null;

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Fallback ignored safely in restricted iframe
    }
  }

  function handleDownloadBundle() {
    if (!catalog) return;
    const bundle = [
      catalog.scripts.schemaSql,
      '\n\n',
      catalog.scripts.seedSql,
      '\n\n',
      catalog.scripts.queriesSql,
    ].join('');
    downloadSqlFile('cloud_cost_analyzer_complete_mysql.sql', bundle);
  }

  return (
    <div className="space-y-6">
      {/* Live SQL Query Inspector */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Live Analytical SQL Queries
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every dashboard metric is calculated dynamically by executing these relational SQL queries against Cloud_Services, Cloud_Resources, and Cloud_Billing.
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Re-Run All Queries
          </button>
        </div>

        {loading || !catalog ? (
          <div className="p-6 space-y-3">
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-44 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Query selector sidebar */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-100">
              {queries.map((q) => {
                const active = activeQuery?.id === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setSelectedId(q.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-medium ${
                          active ? 'text-blue-700' : 'text-slate-900'
                        }`}
                      >
                        {q.title}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {q.category} · {q.rowCount} {q.rowCount === 1 ? 'row' : 'rows'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected SQL code + live result table */}
            {activeQuery && (
              <div className="lg:col-span-8 p-6 space-y-5 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{activeQuery.title}</h3>
                    <p className="text-xs text-slate-600 mt-1">{activeQuery.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeQuery.id, activeQuery.mysqlSql)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copiedId === activeQuery.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy SQL
                      </>
                    )}
                  </button>
                </div>

                <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
                  {activeQuery.mysqlSql}
                </pre>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-medium text-slate-700">Live Query Result Set</span>
                    <span className="font-mono tabular-nums">
                      {activeQuery.rowCount} rows · {activeQuery.durationMs} ms
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono">
                          {activeQuery.columns.map((col) => (
                            <th key={col} className="py-2.5 px-3 font-medium whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {activeQuery.rows.length === 0 ? (
                          <tr>
                            <td colSpan={Math.max(1, activeQuery.columns.length)} className="py-6 px-3 text-center text-slate-500 font-sans">
                              Query returned 0 rows.
                            </td>
                          </tr>
                        ) : (
                          activeQuery.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-50/70">
                              {activeQuery.columns.map((col) => (
                                <td key={col} className="py-2 px-3 text-slate-800 whitespace-nowrap">
                                  {row[col] === null || row[col] === undefined ? 'NULL' : String(row[col])}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Exportable MySQL Scripts & Setup Guide */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Exportable MySQL Database Scripts
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Download the complete schema, 45-record Growing SaaS sample dataset, and analytical SQL scripts for standalone MySQL execution.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!catalog}
              onClick={() => catalog && downloadSqlFile('schema.sql', catalog.scripts.schemaSql)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              schema.sql
            </button>
            <button
              type="button"
              disabled={!catalog}
              onClick={() => catalog && downloadSqlFile('seed.sql', catalog.scripts.seedSql)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              seed.sql
            </button>
            <button
              type="button"
              disabled={!catalog}
              onClick={() => catalog && downloadSqlFile('queries.sql', catalog.scripts.queriesSql)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              queries.sql
            </button>
            <button
              type="button"
              disabled={!catalog}
              onClick={handleDownloadBundle}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-violet-600 hover:bg-violet-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              Download All (.sql)
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              {(
                [
                  ['schema', 'database/schema.sql'],
                  ['seed', 'database/seed.sql (45 records)'],
                  ['queries', 'database/queries.sql'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveScriptTab(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeScriptTab === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {catalog && (
              <button
                type="button"
                onClick={() => {
                  const text =
                    activeScriptTab === 'schema'
                      ? catalog.scripts.schemaSql
                      : activeScriptTab === 'seed'
                        ? catalog.scripts.seedSql
                        : catalog.scripts.queriesSql;
                  handleCopy(`script-${activeScriptTab}`, text);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                {copiedId === `script-${activeScriptTab}` ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied Script
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Script
                  </>
                )}
              </button>
            )}
          </div>

          <pre className="p-4 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono max-h-[340px] overflow-auto leading-relaxed">
            {catalog
              ? activeScriptTab === 'schema'
                ? catalog.scripts.schemaSql
                : activeScriptTab === 'seed'
                  ? catalog.scripts.seedSql
                  : catalog.scripts.queriesSql
              : '-- Loading SQL scripts...'}
          </pre>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-3">
            <Terminal className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 space-y-1">
              <div className="font-semibold text-slate-900">Quick Local MySQL Execution Instructions</div>
              <p className="font-mono text-[11px] text-slate-700">
                mysql -u root -p &lt; database/schema.sql &amp;&amp; mysql -u root -p cloud_cost_analyzer &lt; database/seed.sql &amp;&amp; mysql -u root -p cloud_cost_analyzer &lt; database/queries.sql
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
