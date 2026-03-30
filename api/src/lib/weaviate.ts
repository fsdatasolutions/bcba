import weaviate, { WeaviateClient } from 'weaviate-ts-client';

let _weaviateClient: WeaviateClient | null = null;

export function getWeaviateClient(): WeaviateClient {
  if (_weaviateClient) return _weaviateClient;

  _weaviateClient = weaviate.client({
    scheme: 'http',
    host: (process.env.WEAVIATE_URL || 'http://localhost:8080').replace(/^https?:\/\//, ''),
  });

  return _weaviateClient;
}

export const CLINICAL_DOC_CLASS = 'ClinicalDocument';

// Schema definition for ClinicalDocument
const clinicalDocSchema = {
  class: CLINICAL_DOC_CLASS,
  description: 'Clinical document chunks with client-scoped embeddings',
  vectorizer: 'none', // We supply our own vectors
  properties: [
    { name: 'account_id', dataType: ['text'], description: 'Account namespace for multi-tenant isolation' },
    { name: 'client_id', dataType: ['text'], description: 'Client identifier' },
    { name: 'document_id', dataType: ['text'], description: 'Document identifier' },
    { name: 'chunk_index', dataType: ['int'], description: 'Zero-based chunk position in document' },
    { name: 'text', dataType: ['text'], description: 'Raw chunk text' },
    { name: 'document_type', dataType: ['text'], description: 'DocumentType enum value' },
  ],
};

export async function ensureWeaviateSchema(): Promise<void> {
  const client = getWeaviateClient();
  try {
    const schema = await client.schema.getter().do();
    const exists = schema.classes?.some((c) => c.class === CLINICAL_DOC_CLASS);
    if (!exists) {
      await client.schema.classCreator().withClass(clinicalDocSchema).do();
      console.log(`[Weaviate] Created class: ${CLINICAL_DOC_CLASS}`);
    }
  } catch (err) {
    console.error('[Weaviate] Schema setup error:', (err as Error).message);
  }
}

/**
 * SECURITY: Every Weaviate query MUST include BOTH account_id AND client_id filters.
 * Never query with only one filter — this is enforced here.
 */
export function buildDualScopeFilter(accountId: string, clientId: string) {
  return {
    operator: 'And' as const,
    operands: [
      { path: ['account_id'], operator: 'Equal' as const, valueText: accountId },
      { path: ['client_id'], operator: 'Equal' as const, valueText: clientId },
    ],
  };
}
