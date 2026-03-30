import { api } from './client';
import { AIModule } from '@bcba/shared';

export interface SessionDto {
  id: string;
  clientId: string;
  accountId: string;
  userId: string;
  title: string;
  module: string;
  createdAt: string;
  updatedAt: string;
}

export const sessionsApi = {
  create: async (clientId: string, module: AIModule): Promise<SessionDto> => {
    const res = await api.post<{ session: SessionDto }>(`/clients/${clientId}/sessions`, { module });
    return res.data.session;
  },
  list: async (clientId: string): Promise<SessionDto[]> => {
    const res = await api.get<{ sessions: SessionDto[] }>(`/clients/${clientId}/sessions`);
    return res.data.sessions;
  },
};

export function streamMessage(
  clientId: string,
  sessionId: string,
  query: string,
  module: AIModule,
  onDelta: (text: string) => void,
  onDone: () => void,
  onError: (msg: string) => void
): () => void {
  const token = localStorage.getItem('access_token');
  let cancelled = false;

  const run = async () => {
    try {
      const response = await fetch(`/api/clients/${clientId}/sessions/${sessionId}/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ query, module }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: { message: 'Request failed' } }));
        onError(err?.error?.message || 'Request failed');
        return;
      }

      if (!response.body) { onError('No response body'); return; }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!cancelled) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const payload = JSON.parse(line.slice(6));
            if (payload.type === 'delta') onDelta(payload.text);
            else if (payload.type === 'done') onDone();
            else if (payload.type === 'error') onError(payload.message);
          } catch {
            // ignore malformed SSE line
          }
        }
      }
    } catch (err) {
      if (!cancelled) onError((err as Error).message);
    }
  };

  run();
  return () => { cancelled = true; };
}
