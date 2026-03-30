import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Users, AlertTriangle, Search, ChevronRight, Activity } from 'lucide-react';
import { clientsApi } from '../api';
import { ClientDto, AgeRange, ClientSetting } from '@bcba/shared';
import { useAuth } from '../context/AuthContext';
import clsx from 'clsx';

const AGE_LABELS: Record<AgeRange, string> = {
  AGE_0_5: '0–5 yrs',
  AGE_6_12: '6–12 yrs',
  AGE_13_17: '13–17 yrs',
  AGE_18_25: '18–25 yrs',
  AGE_26_PLUS: '26+ yrs',
};

const SETTING_LABELS: Record<ClientSetting, string> = {
  CLINIC: 'Clinic',
  SCHOOL: 'School',
  HOME: 'Home',
  COMMUNITY: 'Community',
};

export function DashboardPage() {
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [baaRequired, setBaaRequired] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    clientsApi.list()
      .then(setClients)
      .catch((err) => {
        const msg = err?.response?.data?.error?.message || '';
        if (err?.response?.data?.error?.code === 'BAA_REQUIRED') {
          setBaaRequired(true);
        } else {
          setError(msg || 'Failed to load clients');
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  const filtered = clients.filter((c) =>
    c.alias.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-white">
            Welcome back, {user?.displayName?.split(' ')[0]}
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {clients.length} active client{clients.length !== 1 ? 's' : ''} in your workspace
          </p>
        </div>
        <Link to="/clients/new" className="btn-primary">
          <Plus className="w-4 h-4" />
          New client
        </Link>
      </div>

      {/* BAA Warning Banner */}
      {baaRequired && (
        <div className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl mb-6">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-amber-300">Business Associate Agreement required</p>
            <p className="text-sm text-amber-400/80 mt-0.5">
              Client records cannot be created until a BAA has been signed.{' '}
              {user?.role === 'ADMIN' && (
                <Link to="/admin/settings" className="underline hover:text-amber-300">
                  Go to settings to complete this.
                </Link>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {[
          { label: 'Active Clients', value: clients.filter(c => c.active).length, icon: Users, color: 'blue' },
          { label: 'Settings', value: [...new Set(clients.map(c => c.setting))].length, icon: Activity, color: 'emerald' },
          { label: 'Age Groups', value: [...new Set(clients.map(c => c.ageRange))].length, icon: ChevronRight, color: 'violet' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card p-5 flex items-center gap-4">
            <div className={clsx(
              'w-10 h-10 rounded-lg flex items-center justify-center',
              color === 'blue' ? 'bg-blue-500/10' : color === 'emerald' ? 'bg-emerald-500/10' : 'bg-violet-500/10'
            )}>
              <Icon className={clsx(
                'w-5 h-5',
                color === 'blue' ? 'text-blue-400' : color === 'emerald' ? 'text-emerald-400' : 'text-violet-400'
              )} />
            </div>
            <div>
              <p className="text-2xl font-semibold text-white">{value}</p>
              <p className="text-xs text-slate-500">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Client list */}
      <div className="card">
        <div className="card-header flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Clients</h2>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by alias..."
              className="input pl-9 py-1.5 text-xs"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-12 text-center">
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-slate-400 text-sm">Loading clients...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-red-400 text-sm">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-slate-700 mx-auto mb-3" />
            <p className="text-slate-400 text-sm">
              {search ? 'No clients match your search.' : 'No clients yet. Create your first client to get started.'}
            </p>
            {!search && (
              <Link to="/clients/new" className="btn-primary mt-4 inline-flex">
                <Plus className="w-4 h-4" /> New client
              </Link>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {filtered.map((client) => (
              <button
                key={client.id}
                onClick={() => navigate(`/clients/${client.id}`)}
                className="w-full flex items-center justify-between px-6 py-4 hover:bg-slate-800/50 transition-colors text-left"
              >
                <div className="flex items-center gap-4">
                  <div className="w-9 h-9 bg-slate-800 rounded-full flex items-center justify-center border border-slate-700">
                    <span className="text-sm font-semibold text-slate-300">
                      {client.alias.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{client.alias}</p>
                    <p className="text-xs text-slate-500">
                      {AGE_LABELS[client.ageRange]} · {SETTING_LABELS[client.setting]}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {client.diagnosisCodes.slice(0, 2).map((code) => (
                    <span key={code} className="badge-slate font-mono text-xs">{code}</span>
                  ))}
                  <span className={client.active ? 'badge-green' : 'badge-slate'}>
                    {client.active ? 'Active' : 'Inactive'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-600" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
