import { useState, useEffect } from 'react';
import { Settings, CheckCircle2, AlertTriangle, Users, Shield, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { UserRole } from '@bcba/shared';
import clsx from 'clsx';

interface AccountSettings {
  id: string;
  name: string;
  baaSignedAt: string | null;
  dataRegion: string;
  subscriptionTier: string;
  createdAt: string;
}

interface UserRecord {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  mfaEnabled: boolean;
  createdAt: string;
}

const ROLE_COLORS: Record<UserRole, string> = {
  ADMIN: 'badge-blue',
  SUPERVISOR: 'badge-teal',
  CLINICIAN: 'badge-green',
  VIEWER: 'badge-slate',
};

const TIER_COLORS: Record<string, string> = {
  TRIAL: 'badge-amber',
  PRO: 'badge-blue',
  ENTERPRISE: 'badge-teal',
};

export function SettingsPage() {
  const [account, setAccount] = useState<AccountSettings | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [baaLoading, setBaaLoading] = useState(false);
  const [roleUpdating, setRoleUpdating] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchSettings = async () => {
    setIsLoading(true);
    try {
      const { data } = await api.get<{ account: AccountSettings; users: UserRecord[] }>('/admin/settings');
      setAccount(data.account);
      setUsers(data.users);
    } catch {
      setError('Failed to load settings');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchSettings(); }, []);

  const handleSignBaa = async () => {
    setBaaLoading(true);
    setSuccessMsg('');
    try {
      const { data } = await api.post<{ account: { baaSignedAt: string } }>('/admin/settings/baa');
      setAccount((prev) => prev ? { ...prev, baaSignedAt: data.account.baaSignedAt } : null);
      setSuccessMsg('BAA signed successfully. Client records can now be created.');
    } catch {
      setError('Failed to sign BAA');
    } finally {
      setBaaLoading(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    setRoleUpdating(userId);
    try {
      await api.patch(`/admin/settings/users/${userId}/role`, { role: newRole });
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, role: newRole } : u));
      setSuccessMsg('Role updated.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch {
      setError('Failed to update role');
    } finally {
      setRoleUpdating(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-9 h-9 bg-slate-800 rounded-lg flex items-center justify-center border border-slate-700">
          <Settings className="w-4 h-4 text-slate-300" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-white">Clinic settings</h1>
          <p className="text-xs text-slate-500 mt-0.5">Account compliance, data region, and user management.</p>
        </div>
        <button onClick={fetchSettings} className="ml-auto btn-ghost text-slate-400" title="Refresh">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-400 text-sm mb-4">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
        </div>
      )}

      {/* Account / Compliance */}
      <div className="card mb-6">
        <div className="card-header flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-400" />
          <span className="text-sm font-semibold text-white">Compliance</span>
        </div>
        <div className="card-body divide-y divide-slate-800">
          {/* BAA */}
          <div className="flex items-center justify-between py-4 first:pt-0">
            <div>
              <p className="text-sm font-medium text-white">Business Associate Agreement</p>
              <p className="text-xs text-slate-500 mt-0.5">Required before client records can be created.</p>
            </div>
            <div className="flex items-center gap-3">
              {account?.baaSignedAt ? (
                <span className="badge-green flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3" />
                  Signed {new Date(account.baaSignedAt).toLocaleDateString()}
                </span>
              ) : (
                <>
                  <span className="badge-red flex items-center gap-1.5">
                    <AlertTriangle className="w-3 h-3" /> Not signed
                  </span>
                  <button
                    onClick={handleSignBaa}
                    disabled={baaLoading}
                    className="btn-primary text-xs py-1.5"
                  >
                    {baaLoading ? (
                      <span className="flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Signing…
                      </span>
                    ) : 'Sign BAA'}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Data region */}
          <div className="flex items-center justify-between py-4">
            <div>
              <p className="text-sm font-medium text-white">Data region</p>
              <p className="text-xs text-slate-500 mt-0.5">Where clinical data is stored at rest.</p>
            </div>
            <span className="badge-slate font-mono">{account?.dataRegion}</span>
          </div>

          {/* Subscription */}
          <div className="flex items-center justify-between py-4 last:pb-0">
            <div>
              <p className="text-sm font-medium text-white">Subscription</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Account: <span className="text-slate-400">{account?.name}</span>
                {' · '}Created {account ? new Date(account.createdAt).toLocaleDateString() : ''}
              </p>
            </div>
            <span className={`${TIER_COLORS[account?.subscriptionTier ?? 'TRIAL']}`}>
              {account?.subscriptionTier}
            </span>
          </div>
        </div>
      </div>

      {/* Users */}
      <div className="card">
        <div className="card-header flex items-center gap-2">
          <Users className="w-4 h-4 text-slate-400" />
          <span className="text-sm font-semibold text-white">Users ({users.length})</span>
        </div>
        <div className="divide-y divide-slate-800">
          {users.map((user) => (
            <div key={user.id} className="flex items-center gap-4 px-6 py-3">
              <div className="w-8 h-8 bg-slate-800 rounded-full flex items-center justify-center border border-slate-700 shrink-0">
                <span className="text-xs font-semibold text-slate-300">
                  {user.displayName.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white">{user.displayName}</p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {user.mfaEnabled && (
                  <span className="badge-green text-xs">MFA</span>
                )}
                <select
                  value={user.role}
                  onChange={(e) => handleRoleChange(user.id, e.target.value as UserRole)}
                  disabled={roleUpdating === user.id}
                  className={clsx(
                    'text-xs py-1 px-2 rounded-md border bg-slate-900 cursor-pointer transition-colors',
                    'border-slate-700 text-slate-300 hover:border-slate-600',
                    roleUpdating === user.id && 'opacity-50'
                  )}
                >
                  {Object.values(UserRole).map((role) => (
                    <option key={role} value={role}>{role}</option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
