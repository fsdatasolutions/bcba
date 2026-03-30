import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, User, Brain, FileText, Activity, Plus, AlertCircle } from 'lucide-react';
import { clientsApi, behaviorsApi, documentsApi } from '../api';
import { ClientDto, BehaviorDto, DocumentDto, AgeRange, ClientSetting, BehaviorFunction, MeasurementType, BehaviorStatus } from '@bcba/shared';
import { DocumentUploader, DocumentList } from '../components/DocumentUploader';
import { AxiosError } from 'axios';
import clsx from 'clsx';

type Tab = 'overview' | 'behaviors' | 'documents' | 'sessions';

const AGE_LABELS: Record<AgeRange, string> = {
  AGE_0_5: '0–5 yrs', AGE_6_12: '6–12 yrs', AGE_13_17: '13–17 yrs',
  AGE_18_25: '18–25 yrs', AGE_26_PLUS: '26+ yrs',
};

const SETTING_LABELS: Record<ClientSetting, string> = {
  CLINIC: 'Clinic', SCHOOL: 'School', HOME: 'Home', COMMUNITY: 'Community',
};

const FUNCTION_COLORS: Record<BehaviorFunction, string> = {
  ATTENTION: 'badge-blue',
  ESCAPE: 'badge-yellow',
  TANGIBLE: 'badge-green',
  SENSORY: 'badge-slate',
  UNKNOWN: 'badge-slate',
};

const STATUS_COLORS: Record<BehaviorStatus, string> = {
  ACTIVE: 'badge-green',
  MASTERED: 'badge-blue',
  DISCONTINUED: 'badge-red',
};

// Add behavior form
function AddBehaviorForm({ clientId, onAdded }: { clientId: string; onAdded: (b: BehaviorDto) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    label: '', operationalDefinition: '', topography: '',
    functionHypothesis: '' as BehaviorFunction | '',
    measurementType: '' as MeasurementType | '',
    baselineFrequency: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.functionHypothesis || !form.measurementType) return;
    setLoading(true); setError('');
    try {
      const b = await behaviorsApi.create(clientId, {
        label: form.label,
        operationalDefinition: form.operationalDefinition,
        topography: form.topography.split(',').map(s => s.trim()).filter(Boolean),
        functionHypothesis: form.functionHypothesis,
        measurementType: form.measurementType,
        baselineFrequency: form.baselineFrequency || undefined,
      });
      onAdded(b);
      setOpen(false);
      setForm({ label: '', operationalDefinition: '', topography: '', functionHypothesis: '', measurementType: '', baselineFrequency: '' });
    } catch (err) {
      const e = err as AxiosError<{ error: { message: string } }>;
      setError(e.response?.data?.error?.message || 'Failed to add behavior');
    } finally { setLoading(false); }
  };

  if (!open) return (
    <button onClick={() => setOpen(true)} className="btn-primary">
      <Plus className="w-4 h-4" /> Add behavior
    </button>
  );

  return (
    <div className="card mt-6">
      <div className="card-header"><h3 className="text-sm font-semibold text-white">New behavior</h3></div>
      <div className="card-body">
        {error && <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm mb-4"><AlertCircle className="w-4 h-4" />{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Behavior label</label>
            <input value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} className="input" placeholder="e.g., Self-injurious behavior, Elopement" required />
          </div>
          <div>
            <label className="label">Operational definition</label>
            <textarea value={form.operationalDefinition} onChange={e => setForm({ ...form, operationalDefinition: e.target.value })} className="input min-h-[80px] resize-y" placeholder="Observable, measurable description..." required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Function hypothesis</label>
              <select value={form.functionHypothesis} onChange={e => setForm({ ...form, functionHypothesis: e.target.value as BehaviorFunction })} className="input" required>
                <option value="">Select...</option>
                {(['ATTENTION','ESCAPE','TANGIBLE','SENSORY','UNKNOWN'] as BehaviorFunction[]).map(f => (
                  <option key={f} value={f}>{f.charAt(0) + f.slice(1).toLowerCase()}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Measurement type</label>
              <select value={form.measurementType} onChange={e => setForm({ ...form, measurementType: e.target.value as MeasurementType })} className="input" required>
                <option value="">Select...</option>
                {(['FREQUENCY','DURATION','LATENCY','INTERVAL'] as MeasurementType[]).map(m => (
                  <option key={m} value={m}>{m.charAt(0) + m.slice(1).toLowerCase()}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Topography (comma-separated)</label>
              <input value={form.topography} onChange={e => setForm({ ...form, topography: e.target.value })} className="input" placeholder="hitting, biting, kicking" />
            </div>
            <div>
              <label className="label">Baseline frequency</label>
              <input value={form.baselineFrequency} onChange={e => setForm({ ...form, baselineFrequency: e.target.value })} className="input" placeholder="e.g., 4x/hour" />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
            <button type="submit" disabled={loading} className="btn-primary flex-1 justify-center">
              {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Add behavior'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ClientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [client, setClient] = useState<ClientDto | null>(null);
  const [behaviors, setBehaviors] = useState<BehaviorDto[]>([]);
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    Promise.all([
      clientsApi.get(id),
      behaviorsApi.list(id),
    ]).then(([c, b]) => {
      setClient(c);
      setBehaviors(b);
    }).catch(() => setError('Failed to load client')).finally(() => setLoading(false));
  }, [id]);

  // Lazy-load documents when Documents tab is activated
  useEffect(() => {
    if (tab === 'documents' && id && documents.length === 0) {
      setDocsLoading(true);
      documentsApi.list(id)
        .then(setDocuments)
        .catch(() => {})
        .finally(() => setDocsLoading(false));
    }
  }, [tab, id]);

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (error || !client) return (
    <div className="p-8 text-center text-red-400">{error || 'Client not found'}</div>
  );

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', icon: User },
    { id: 'behaviors', label: `Behaviors (${behaviors.length})`, icon: Activity },
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'sessions', label: 'Sessions', icon: Brain },
  ];

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <button onClick={() => navigate('/dashboard')} className="btn-ghost mb-6 -ml-2 text-slate-400">
        <ChevronLeft className="w-4 h-4" /> Dashboard
      </button>

      {/* Client header */}
      <div className="flex items-start gap-5 mb-8">
        <div className="w-14 h-14 bg-slate-800 rounded-full flex items-center justify-center border-2 border-slate-700 shrink-0">
          <span className="text-xl font-bold text-slate-300">{client.alias.charAt(0).toUpperCase()}</span>
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold text-white">{client.alias}</h1>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className="badge-slate">{AGE_LABELS[client.ageRange]}</span>
            <span className="badge-slate">{SETTING_LABELS[client.setting]}</span>
            <span className={client.active ? 'badge-green' : 'badge-slate'}>{client.active ? 'Active' : 'Inactive'}</span>
            {client.diagnosisCodes.map(code => (
              <span key={code} className="badge-blue font-mono text-xs">{code}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-800 mb-6">
        {tabs.map(({ id: tabId, label, icon: Icon }) => (
          <button
            key={tabId}
            onClick={() => setTab(tabId)}
            className={clsx(
              'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
              tab === tabId
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="card">
            <div className="card-header"><h3 className="text-sm font-semibold text-white">Client details</h3></div>
            <div className="card-body space-y-3">
              {[
                { label: 'Case alias', value: client.alias },
                { label: 'Age range', value: AGE_LABELS[client.ageRange] },
                { label: 'Primary setting', value: SETTING_LABELS[client.setting] },
                { label: 'Diagnosis codes', value: client.diagnosisCodes.join(', ') || '—' },
                { label: 'Status', value: client.active ? 'Active' : 'Inactive' },
                { label: 'Created', value: new Date(client.createdAt).toLocaleDateString() },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between text-sm">
                  <span className="text-slate-500">{label}</span>
                  <span className="text-slate-200 font-medium">{value}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="card-header"><h3 className="text-sm font-semibold text-white">Active behaviors</h3></div>
            <div className="card-body">
              {behaviors.filter(b => b.status === 'ACTIVE').length === 0 ? (
                <p className="text-slate-500 text-sm">No active behaviors defined.</p>
              ) : (
                <div className="space-y-2">
                  {behaviors.filter(b => b.status === 'ACTIVE').map(b => (
                    <div key={b.id} className="flex items-center justify-between p-2 bg-slate-800/50 rounded-lg">
                      <span className="text-sm text-slate-200">{b.label}</span>
                      <span className={FUNCTION_COLORS[b.functionHypothesis]}>{b.functionHypothesis}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'behaviors' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-slate-400 text-sm">{behaviors.length} behavior{behaviors.length !== 1 ? 's' : ''} defined</p>
            <AddBehaviorForm clientId={client.id} onAdded={b => setBehaviors([b, ...behaviors])} />
          </div>
          {behaviors.length === 0 ? (
            <div className="card p-12 text-center">
              <Activity className="w-10 h-10 text-slate-700 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No behaviors defined yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {behaviors.map(b => (
                <div key={b.id} className="card p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-semibold text-white">{b.label}</h3>
                        <span className={STATUS_COLORS[b.status]}>{b.status.toLowerCase()}</span>
                      </div>
                      <p className="text-xs text-slate-400 mb-3 leading-relaxed">{b.operationalDefinition}</p>
                      <div className="flex flex-wrap gap-2">
                        <span className={`${FUNCTION_COLORS[b.functionHypothesis]}`}>Function: {b.functionHypothesis}</span>
                        <span className="badge-slate">Measurement: {b.measurementType}</span>
                        {b.baselineFrequency && <span className="badge-slate">Baseline: {b.baselineFrequency}</span>}
                        {b.topography.map(t => <span key={t} className="badge-slate">{t}</span>)}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 shrink-0">v{b.version}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          {behaviors.length > 0 && (
            <div className="mt-4 flex justify-end">
              <AddBehaviorForm clientId={client.id} onAdded={b => setBehaviors([b, ...behaviors])} />
            </div>
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-6">
          <div className="card">
            <div className="card-header">
              <h3 className="text-sm font-semibold text-white">Upload document</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                PDFs and DOCX files will be chunked and indexed for AI-assisted context retrieval.
              </p>
            </div>
            <div className="card-body">
              <DocumentUploader
                clientId={client.id}
                onUploaded={(doc) => setDocuments((prev) => [doc, ...prev])}
              />
            </div>
          </div>
          <div className="card">
            <div className="card-header">
              <h3 className="text-sm font-semibold text-white">
                Documents ({documents.length})
              </h3>
            </div>
            <div className="card-body">
              <DocumentList documents={documents} isLoading={docsLoading} />
            </div>
          </div>
        </div>
      )}

      {tab === 'sessions' && (
        <div className="card p-12 text-center">
          <Brain className="w-10 h-10 text-slate-700 mx-auto mb-3" />
          <p className="text-slate-400 text-sm mb-4">Start an AI clinical session for this client.</p>
          <button
            onClick={() => navigate(`/clients/${client.id}/sessions`)}
            className="btn-primary"
          >
            <Brain className="w-4 h-4" />
            Open AI Sessions
          </button>
        </div>
      )}
    </div>
  );
}
