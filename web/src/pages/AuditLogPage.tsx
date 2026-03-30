import { useState, useEffect, useCallback } from 'react';
import { Shield, Search, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { api } from '../api/client';

interface AuditEntry {
  id: string;
  userId: string;
  clientId: string | null;
  eventType: string;
  module: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

const EVENT_COLORS: Record<string, string> = {
  ai_request: 'badge-blue',
  document_uploaded: 'badge-green',
  client_created: 'badge-teal',
  behavior_created: 'badge-teal',
  behavior_updated: 'badge-slate',
  session_created: 'badge-blue',
  user_login: 'badge-slate',
  user_registered: 'badge-green',
  client_viewed: 'badge-slate',
};

// Safe metadata display — never show prompt content
function MetadataDisplay({ metadata }: { metadata: Record<string, unknown> | null }) {
  if (!metadata) return <span className="text-slate-600">—</span>;

  const safeKeys = ['model', 'prompt_tokens', 'completion_tokens', 'documentType', 'behaviorId', 'sessionId', 'aiModule'];
  const entries = Object.entries(metadata).filter(([k]) => safeKeys.includes(k));

  if (entries.length === 0) return <span className="text-slate-600">—</span>;

  return (
    <span className="text-xs text-slate-400 font-mono">
      {entries.map(([k, v]) => `${k}: ${v}`).join(' · ')}
    </span>
  );
}

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 50, total: 0, pages: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (eventTypeFilter) params.set('eventType', eventTypeFilter);
      if (startDate) params.set('startDate', new Date(startDate).toISOString());
      if (endDate) params.set('endDate', new Date(endDate + 'T23:59:59').toISOString());

      const { data } = await api.get<{ logs: AuditEntry[]; pagination: Pagination }>(
        `/admin/audit?${params}`
      );
      setLogs(data.logs);
      setPagination(data.pagination);
    } catch (err) {
      console.error('Failed to fetch audit logs', err);
    } finally {
      setIsLoading(false);
    }
  }, [page, eventTypeFilter, startDate, endDate]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLogs();
  };

  const EVENT_TYPES = [
    'ai_request', 'document_uploaded', 'client_created', 'behavior_created',
    'behavior_updated', 'session_created', 'user_login', 'user_registered', 'client_viewed',
  ];

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-9 h-9 bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700">
          <Shield className="w-4 h-4 text-slate-300" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-white">Audit log</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only event record. Prompt content is never stored — IDs only.
          </p>
        </div>
      </div>

      {/* Filters */}
      <form onSubmit={handleFilter} className="card mb-6">
        <div className="card-body flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[160px]">
            <label className="label">Event type</label>
            <select
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value)}
              className="input"
            >
              <option value="">All events</option>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">From</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">To</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input" />
          </div>
          <button type="submit" className="btn-primary">
            <Search className="w-3.5 h-3.5" /> Filter
          </button>
          <button type="button" onClick={() => { setEventTypeFilter(''); setStartDate(''); setEndDate(''); setPage(1); }} className="btn-secondary">
            Clear
          </button>
          <button type="button" onClick={fetchLogs} className="btn-ghost text-slate-400" title="Refresh">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>

      {/* Table */}
      <div className="card">
        <div className="card-header flex items-center justify-between">
          <span className="text-sm font-medium text-white">
            {pagination.total.toLocaleString()} events
          </span>
          <span className="text-xs text-slate-500">
            Page {pagination.page} of {pagination.pages || 1}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-sm">No audit events found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Time', 'Event', 'Module', 'User ID', 'Client ID', 'Metadata'].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 text-slate-500 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-2.5 text-slate-500 font-mono whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`badge ${EVENT_COLORS[log.eventType] ?? 'badge-slate'} text-xs`}>
                        {log.eventType}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-400 font-mono">{log.module ?? '—'}</td>
                    <td className="px-4 py-2.5 text-slate-500 font-mono truncate max-w-[100px]" title={log.userId}>
                      {log.userId.slice(0, 8)}…
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 font-mono truncate max-w-[100px]" title={log.clientId ?? ''}>
                      {log.clientId ? `${log.clientId.slice(0, 8)}…` : '—'}
                    </td>
                    <td className="px-4 py-2.5 max-w-xs">
                      <MetadataDisplay metadata={log.metadata} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="btn-ghost text-slate-400 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
            <span className="text-xs text-slate-500">{page} / {pagination.pages}</span>
            <button
              onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
              disabled={page === pagination.pages}
              className="btn-ghost text-slate-400 disabled:opacity-40"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
