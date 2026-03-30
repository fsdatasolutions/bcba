import { prisma } from '../lib/prisma';
import { getWeaviateClient, CLINICAL_DOC_CLASS, buildDualScopeFilter } from '../lib/weaviate';
import { getEmbedding } from '../utils/embeddings';
import { ApiError } from '../utils/ApiError';
import { AgeRange, ClientSetting, BehaviorFunction, MeasurementType, BehaviorStatus } from '@bcba/shared';

export interface RetrievedChunk {
  documentId: string;
  documentType: string;
  chunkIndex: number;
  text: string;
  score: number;
}

export interface AssembledContext {
  clientContext: {
    id: string;
    alias: string;
    ageRange: AgeRange;
    setting: ClientSetting;
    diagnosisCodes: string[];
    active: boolean;
  };
  behaviors: {
    id: string;
    label: string;
    operationalDefinition: string;
    topography: string[];
    functionHypothesis: BehaviorFunction;
    measurementType: MeasurementType;
    status: BehaviorStatus;
    baselineFrequency: string | null;
  }[];
  interventionHistory: {
    id: string;
    title: string;
    strategySummary: string;
    generatedByAi: boolean;
  }[];
  retrievedChunks: RetrievedChunk[];
}

const TOP_K_CHUNKS = 5;
const MAX_INTERVENTIONS = 3;

export class ContextAssemblyService {
  async assembleContext(
    clientId: string,
    accountId: string,
    query: string
  ): Promise<AssembledContext> {
    // 1. Load Client record
    // SCOPE: account_id enforced
    const client = await prisma.client.findFirst({
      where: { id: clientId, accountId }, // SCOPE: account_id enforced
    });
    if (!client) throw ApiError.notFound('Client not found');

    // 2. Load active Behaviors for client
    // SCOPE: account_id enforced
    const behaviors = await prisma.behavior.findMany({
      where: { clientId, accountId, status: 'ACTIVE' }, // SCOPE: account_id enforced
      orderBy: { createdAt: 'desc' },
    });

    // 3. Load last 3 Interventions (title + strategy summary only)
    // SCOPE: account_id enforced
    const interventions = await prisma.intervention.findMany({
      where: { clientId, accountId }, // SCOPE: account_id enforced
      orderBy: { createdAt: 'desc' },
      take: MAX_INTERVENTIONS,
      select: {
        id: true,
        title: true,
        strategies: true,
        generatedByAi: true,
      },
    });

    // 4. Retrieve top 5 Weaviate chunks — DUAL account_id + client_id filter enforced
    const retrievedChunks = await this.retrieveChunks(clientId, accountId, query);

    return {
      clientContext: {
        id: client.id,
        alias: client.alias,
        ageRange: client.ageRange as AgeRange,
        setting: client.setting as ClientSetting,
        diagnosisCodes: client.diagnosisCodes,
        active: client.active,
      },
      behaviors: behaviors.map((b: {
        id: string; label: string; operationalDefinition: string; topography: string[];
        functionHypothesis: string; measurementType: string; status: string; baselineFrequency: string | null;
      }) => ({
        id: b.id,
        label: b.label,
        operationalDefinition: b.operationalDefinition,
        topography: b.topography,
        functionHypothesis: b.functionHypothesis as BehaviorFunction,
        measurementType: b.measurementType as MeasurementType,
        status: b.status as BehaviorStatus,
        baselineFrequency: b.baselineFrequency,
      })),
      interventionHistory: interventions.map((iv: {
        id: string; title: string; strategies: unknown; generatedByAi: boolean;
      }) => ({
        id: iv.id,
        title: iv.title,
        strategySummary: this.summarizeStrategies(iv.strategies),
        generatedByAi: iv.generatedByAi,
      })),
      retrievedChunks,
    };
  }

  private async retrieveChunks(
    clientId: string,
    accountId: string,
    query: string
  ): Promise<RetrievedChunk[]> {
    try {
      const queryVector = await getEmbedding(query);
      const weaviateClient = getWeaviateClient();

      // SECURITY: BOTH account_id AND client_id filters are REQUIRED — never query with only one
      const filter = buildDualScopeFilter(accountId, clientId);

      const result = await weaviateClient.graphql
        .get()
        .withClassName(CLINICAL_DOC_CLASS)
        .withFields('document_id document_type chunk_index text _additional { certainty }')
        .withNearVector({ vector: queryVector, certainty: 0.6 })
        .withWhere(filter)
        .withLimit(TOP_K_CHUNKS)
        .do();

      const hits = result?.data?.Get?.[CLINICAL_DOC_CLASS] ?? [];

      return hits.map((hit: Record<string, unknown>) => ({
        documentId: hit['document_id'] as string,
        documentType: hit['document_type'] as string,
        chunkIndex: hit['chunk_index'] as number,
        text: hit['text'] as string,
        score: (hit['_additional'] as { certainty: number })?.certainty ?? 0,
      }));
    } catch (err) {
      // Gracefully degrade if Weaviate is unavailable
      console.error('[ContextAssembly] Weaviate retrieval failed:', (err as Error).message);
      return [];
    }
  }

  private summarizeStrategies(strategies: unknown): string {
    if (!strategies || typeof strategies !== 'object') return 'No strategies recorded';
    try {
      const s = strategies as Record<string, unknown>;
      const keys = Object.keys(s).slice(0, 3);
      return keys.map((k) => `${k}: ${String(s[k]).slice(0, 80)}`).join('; ');
    } catch {
      return 'Strategies unavailable';
    }
  }
}

export const contextAssemblyService = new ContextAssemblyService();
