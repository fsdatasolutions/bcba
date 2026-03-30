import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, Send, Copy, Check, Plus, Brain } from 'lucide-react';
import { api } from '../api/client';
import { clientsApi, behaviorsApi } from '../api';
import { ClientDto, BehaviorDto, AIModule, AgeRange, ClientSetting, BehaviorFunction } from '@bcba/shared';
import { ModuleSelector } from '../components/ModuleSelector';
import { StructuredOutputRenderer } from '../components/StructuredOutputRenderer';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import clsx from 'clsx';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
}

interface Session {
  id: string;
  title: string;
  module: string;
}

const AGE_LABELS: Record<AgeRange, string> = {
  AGE_0_5: '0–5 yrs', AGE_6_12: '6–12 yrs', AGE_13_17: '13–17 yrs',
  AGE_18_25: '18–25 yrs', AGE_26_PLUS: '26+ yrs',
};
const SETTING_LABELS: Record<ClientSetting, string> = {
  CLINIC: 'Clinic', SCHOOL: 'School', HOME: 'Home', COMMUNITY: 'Community',
};
const FUNCTION_COLOR: Record<BehaviorFunction, string> = {
  ATTENTION: 'bg-blue-500/10 text-blue-400',
  ESCAPE: 'bg-amber-500/10 text-amber-400',
  TANGIBLE: 'bg-emerald-500/10 text-emerald-400',
  SENSORY: 'bg-slate-700 text-slate-400',
  UNKNOWN: 'bg-slate-700 text-slate-400',
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={handleCopy} className="p-1 hover:bg-slate-700 rounded transition-colors text-slate-500 hover:text-slate-300" title="Copy">
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

export function SessionPage() {
  const { id: clientId, sessionId: routeSessionId } = useParams<{ id: string; sessionId?: string }>();
  const navigate = useNavigate();

  const [client, setClient] = useState<ClientDto | null>(null);
  const [behaviors, setBehaviors] = useState<BehaviorDto[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [module, setModule] = useState<AIModule>(AIModule.CONSULTATION);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!clientId) return;
    Promise.all([clientsApi.get(clientId), behaviorsApi.list(clientId)])
      .then(([c, b]) => { setClient(c); setBehaviors(b); })
      .catch(console.error)
      .finally(() => setIsLoading(false));

    api.get(`/clients/${clientId}/sessions`)
      .then((r) => {
        const s = r.data.sessions as Session[];
        setSessions(s);
        if (routeSessionId) {
          const found = s.find((x) => x.id === routeSessionId);
          if (found) loadSession(found);
        }
      })
      .catch(console.error);
  }, [clientId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadSession = async (session: Session) => {
    setActiveSession(session);
    setModule(session.module as AIModule);
    try {
      const r = await api.get(`/clients/${clientId}/sessions/${session.id}/messages`);
      setMessages(r.data.messages.map((m: { id: string; role: string; content: string }) => ({
        id: m.id, role: m.role as 'user' | 'assistant', content: m.content,
      })));
    } catch { setMessages([]); }
  };

  const createSession = async (mod: AIModule) => {
    try {
      const r = await api.post(`/clients/${clientId}/sessions`, { module: mod });
      const session = r.data.session as Session;
      setSessions((prev) => [session, ...prev]);
      setActiveSession(session);
      setModule(mod);
      setMessages([]);
    } catch (err) { console.error(err); }
  };

  const sendMessage = useCallback(async () => {
    if (!input.trim() || isStreaming || !clientId) return;

    let sessionToUse = activeSession;
    if (!sessionToUse) {
      try {
        const r = await api.post(`/clients/${clientId}/sessions`, { module });
        sessionToUse = r.data.session as Session;
        setSessions((prev) => [sessionToUse!, ...prev]);
        setActiveSession(sessionToUse);
      } catch { return; }
    }

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: input };
    const assistantMsg: Message = { id: (Date.now() + 1).toString(), role: 'assistant', content: '', isStreaming: true };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput('');
    setIsStreaming(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const response = await fetch(`/api/clients/${clientId}/sessions/${sessionToUse.id}/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
        body: JSON.stringify({ query: input, module }),
        signal: ctrl.signal,
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!response.body) throw new Error('No response body');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6)) as { type: string; text?: string };
            if (event.type === 'delta' && event.text) {
              setMessages((prev) => prev.map((m) =>
                m.id === assistantMsg.id ? { ...m, content: m.content + event.text! } : m
              ));
            }
            if (event.type === 'done') {
              setMessages((prev) => prev.map((m) =>
                m.id === assistantMsg.id ? { ...m, isStreaming: false } : m
              ));
            }
          } catch { /* skip malformed */ }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages((prev) => prev.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, content: 'An error occurred. Please try again.', isStreaming: false }
            : m
        ));
      }
    } finally {
      setIsStreaming(false);
    }
  }, [input, isStreaming, clientId, activeSession, module]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (isLoading || !client) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const activeBehaviors = behaviors.filter((b) => b.status === 'ACTIVE');

  return (
    <div className="flex h-full overflow-hidden">
      {/* Sessions sidebar */}
      <div className="w-56 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0">
        <div className="p-3 border-b border-slate-800">
          <button onClick={() => navigate(`/clients/${clientId}`)} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors mb-3">
            <ChevronLeft className="w-3.5 h-3.5" />
            {client.alias}
          </button>
          <button
            onClick={() => createSession(module)}
            className="btn-primary w-full justify-center text-xs py-2"
          >
            <Plus className="w-3.5 h-3.5" /> New session
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sessions.length === 0 && (
            <p className="text-xs text-slate-600 text-center py-4">No sessions yet</p>
          )}
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => loadSession(s)}
              className={clsx(
                'w-full text-left p-2.5 rounded-lg text-xs transition-colors',
                activeSession?.id === s.id
                  ? 'bg-blue-600/15 text-blue-300'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              )}
            >
              <div className="font-medium truncate">{s.title}</div>
              <div className="text-slate-600 mt-0.5 text-[10px]">{s.module.replace(/_/g, ' ')}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Context strip */}
        <div className="px-4 py-2 border-b border-slate-800 bg-slate-900/50 flex items-center gap-2 flex-wrap shrink-0">
          <Brain className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-xs text-slate-500 font-medium">{client.alias}</span>
          <span className="badge-slate text-xs">{AGE_LABELS[client.ageRange]}</span>
          <span className="badge-slate text-xs">{SETTING_LABELS[client.setting]}</span>
          {activeBehaviors.map((b) => (
            <span key={b.id} className={clsx('badge text-xs', FUNCTION_COLOR[b.functionHypothesis])}>
              {b.functionHypothesis} · {b.label}
            </span>
          ))}
        </div>

        {/* Module selector */}
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <ModuleSelector value={module} onChange={setModule} disabled={isStreaming} />
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center py-16">
              <Brain className="w-12 h-12 text-slate-700 mb-4" />
              <p className="text-slate-400 text-sm font-medium">Start a clinical consultation</p>
              <p className="text-slate-600 text-xs mt-1 max-w-sm">
                Ask about evidence-based interventions, generate a BIP, or review a treatment plan.
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <div key={msg.id} className={clsx('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
              {msg.role === 'user' ? (
                <div className="max-w-[70%] bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5">
                  <p className="text-sm leading-relaxed">{msg.content}</p>
                </div>
              ) : (
                <div className="max-w-[85%] w-full">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-tl-sm px-4 py-3">
                    <StructuredOutputRenderer text={msg.content} isStreaming={msg.isStreaming} />
                  </div>
                  {!msg.isStreaming && msg.content && (
                    <div className="flex items-center gap-1 mt-1.5 ml-1">
                      <CopyButton text={msg.content} />
                    </div>
                  )}
                  {!msg.isStreaming && <DisclaimerBanner />}
                </div>
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="px-4 pb-4 pt-2 shrink-0">
          <div className="flex items-end gap-2 bg-slate-900 border border-slate-700 rounded-xl p-3 focus-within:border-blue-500/50 transition-colors">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Ask a clinical question (${module.replace(/_/g, ' ').toLowerCase()} mode)…`}
              className="flex-1 bg-transparent text-sm text-slate-200 placeholder-slate-500 resize-none outline-none leading-relaxed min-h-[24px]"
              rows={1}
              disabled={isStreaming}
            />
            <button
              onClick={sendMessage}
              disabled={!input.trim() || isStreaming}
              className="w-8 h-8 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:cursor-not-allowed rounded-lg flex items-center justify-center transition-colors shrink-0"
            >
              {isStreaming
                ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Send className="w-3.5 h-3.5 text-white" />
              }
            </button>
          </div>
          <p className="text-xs text-slate-600 mt-1.5 text-center">
            Enter to send · Shift+Enter for new line
          </p>
        </div>
      </div>
    </div>
  );
}
