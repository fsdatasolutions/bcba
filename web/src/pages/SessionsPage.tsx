import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Plus, MessageSquare, ChevronLeft, Brain, Clock } from 'lucide-react';
import { clientsApi, behaviorsApi, sessionsApi, SessionDto } from '../api';
import { ClientDto, BehaviorDto, AIModule } from '@bcba/shared';
import { ClinicalChatInterface } from '../components/ClinicalChatInterface';
import clsx from 'clsx';

const MODULE_LABELS: Record<string, string> = {
  CONSULTATION: 'Consultation',
  INTERVENTION_GENERATION: 'Intervention',
  PLAN_REVIEW: 'Plan review',
};

const MODULE_COLORS: Record<string, string> = {
  CONSULTATION: 'badge-blue',
  INTERVENTION_GENERATION: 'badge-green',
  PLAN_REVIEW: 'badge-slate',
};

export function SessionsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [client, setClient] = useState<ClientDto | null>(null);
  const [behaviors, setBehaviors] = useState<BehaviorDto[]>([]);
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    Promise.all([
      clientsApi.get(id),
      behaviorsApi.list(id),
      sessionsApi.list(id),
    ]).then(([c, b, s]) => {
      setClient(c);
      setBehaviors(b);
      setSessions(s);
      if (s.length > 0) setActiveSessionId(s[0].id);
    }).catch(() => setError('Failed to load session data'))
      .finally(() => setLoading(false));
  }, [id]);

  const createSession = async (module: AIModule) => {
    if (!id) return;
    setCreating(true);
    try {
      const session = await sessionsApi.create(id, { module });
      setSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
    } catch {
      setError('Failed to create session');
    } finally {
      setCreating(false);
    }
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!client) {
    return <div className="p-8 text-red-400">{error || 'Client not found'}</div>;
  }

  return (
    <div className="flex h-[calc(100vh-10rem)] overflow-hidden">
      {/* Session list sidebar */}
      <div className="w-64 border-r border-slate-800 flex flex-col bg-slate-900/50 shrink-0">
        {/* Header */}
        <div className="p-3 border-b border-slate-800">
          <button
            onClick={() => navigate(`/clients/${id}`)}
            className="btn-ghost text-slate-400 text-xs mb-2 -ml-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            {client.alias}
          </button>
          <p className="text-xs font-semibold text-white">AI Sessions</p>
        </div>

        {/* New session buttons */}
        <div className="p-2 border-b border-slate-800 space-y-1">
          {[
            { module: AIModule.CONSULTATION, label: 'Consultation' },
            { module: AIModule.INTERVENTION_GENERATION, label: 'Generate BIP' },
            { module: AIModule.PLAN_REVIEW, label: 'Plan review' },
          ].map(({ module, label }) => (
            <button
              key={module}
              onClick={() => createSession(module)}
              disabled={creating}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors text-left"
            >
              <Plus className="w-3 h-3 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {/* Session list */}
        <div className="flex-1 overflow-y-auto py-1">
          {sessions.length === 0 ? (
            <div className="p-4 text-center">
              <Brain className="w-6 h-6 text-slate-700 mx-auto mb-2" />
              <p className="text-xs text-slate-600">No sessions yet</p>
            </div>
          ) : (
            sessions.map((session) => (
              <button
                key={session.id}
                onClick={() => setActiveSessionId(session.id)}
                className={clsx(
                  'w-full text-left px-3 py-2.5 transition-colors border-l-2',
                  session.id === activeSessionId
                    ? 'bg-slate-800 border-blue-500'
                    : 'border-transparent hover:bg-slate-800/50'
                )}
              >
                <div className="flex items-start gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-200 truncate">{session.title}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={clsx(MODULE_COLORS[session.module], 'text-xs')}>
                        {MODULE_LABELS[session.module] ?? session.module}
                      </span>
                      <span className="text-slate-600 text-xs flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(session.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-hidden">
        {activeSession ? (
          <ClinicalChatInterface
            key={activeSession.id}
            client={client}
            behaviors={behaviors}
            sessionId={activeSession.id}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <div className="w-16 h-16 bg-blue-600/10 rounded-2xl flex items-center justify-center mb-4">
              <Brain className="w-8 h-8 text-blue-400" />
            </div>
            <h2 className="text-lg font-semibold text-white mb-2">Start a clinical session</h2>
            <p className="text-slate-400 text-sm max-w-sm mb-6">
              Choose a session type from the left panel to begin working with the AI copilot for <strong>{client.alias}</strong>.
            </p>
            <div className="flex gap-2">
              {[AIModule.CONSULTATION, AIModule.INTERVENTION_GENERATION, AIModule.PLAN_REVIEW].map((mod) => (
                <button
                  key={mod}
                  onClick={() => createSession(mod)}
                  disabled={creating}
                  className="btn-secondary text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {MODULE_LABELS[mod]}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
