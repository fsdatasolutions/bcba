import { api } from './client';
import {
  LoginRequest,
  RegisterRequest,
  AuthTokens,
  UserDto,
  ClientDto,
  BehaviorDto,
  DocumentDto,
  CreateClientRequest,
  CreateBehaviorRequest,
  AgeRange,
  ClientSetting,
  BehaviorFunction,
  MeasurementType,
} from '@bcba/shared';

interface SessionDto {
  id: string;
  clientId: string;
  accountId: string;
  userId: string;
  title: string;
  module: string;
  createdAt: string;
  updatedAt: string;
}

interface MessageDto {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export type { SessionDto, MessageDto };

// Auth
export const authApi = {
  register: async (data: RegisterRequest) => {
    const res = await api.post<{ user: UserDto; tokens: AuthTokens }>('/auth/register', data);
    return res.data;
  },
  login: async (data: LoginRequest) => {
    const res = await api.post<{ user: UserDto & { accountId: string }; tokens: AuthTokens }>('/auth/login', data);
    return res.data;
  },
  refresh: async (refreshToken: string) => {
    const res = await api.post<AuthTokens>('/auth/refresh', { refreshToken });
    return res.data;
  },
};

// Clients
export const clientsApi = {
  list: async () => {
    const res = await api.get<{ clients: ClientDto[] }>('/clients');
    return res.data.clients;
  },
  get: async (id: string) => {
    const res = await api.get<{ client: ClientDto }>(`/clients/${id}`);
    return res.data.client;
  },
  create: async (data: CreateClientRequest) => {
    const res = await api.post<{ client: ClientDto }>('/clients', data);
    return res.data.client;
  },
};

// Behaviors
export const behaviorsApi = {
  list: async (clientId: string) => {
    const res = await api.get<{ behaviors: BehaviorDto[] }>(`/clients/${clientId}/behaviors`);
    return res.data.behaviors;
  },
  create: async (clientId: string, data: CreateBehaviorRequest) => {
    const res = await api.post<{ behavior: BehaviorDto }>(`/clients/${clientId}/behaviors`, data);
    return res.data.behavior;
  },
  update: async (clientId: string, behaviorId: string, data: Partial<CreateBehaviorRequest & { status: string }>) => {
    const res = await api.put<{ behavior: BehaviorDto }>(`/clients/${clientId}/behaviors/${behaviorId}`, data);
    return res.data.behavior;
  },
};

// Documents
export const documentsApi = {
  list: async (clientId: string) => {
    const res = await api.get<{ documents: DocumentDto[] }>(`/clients/${clientId}/documents`);
    return res.data.documents;
  },
};

// Sessions
export const sessionsApi = {
  list: async (clientId: string) => {
    const res = await api.get<{ sessions: SessionDto[] }>(`/clients/${clientId}/sessions`);
    return res.data.sessions;
  },
  create: async (clientId: string, data: { module: string; title?: string }) => {
    const res = await api.post<{ session: SessionDto }>(`/clients/${clientId}/sessions`, data);
    return res.data.session;
  },
  getMessages: async (clientId: string, sessionId: string) => {
    const res = await api.get<{ messages: MessageDto[] }>(`/clients/${clientId}/sessions/${sessionId}/messages`);
    return res.data.messages;
  },
};

export type { AgeRange, ClientSetting, BehaviorFunction, MeasurementType };
