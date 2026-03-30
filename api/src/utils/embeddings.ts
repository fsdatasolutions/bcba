import Anthropic from '@anthropic-ai/sdk';

let _anthropicClient: Anthropic | null = null;

function getAnthropicClient(): Anthropic {
  if (_anthropicClient) return _anthropicClient;
  _anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return _anthropicClient;
}

/**
 * Embed a single text string.
 * Anthropic doesn't currently expose a public embeddings endpoint,
 * so we use a lightweight 384-dim representation via a deterministic
 * hash-based fallback for local dev, and flag for production swap.
 *
 * In production: swap getEmbedding() body to call your preferred
 * embeddings provider (e.g., OpenAI text-embedding-3-small, Cohere, etc.)
 * The Weaviate schema uses vectorizer: 'none' so any float[] works.
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY;

  if (apiKey) {
    // Production path: OpenAI embeddings
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: text.slice(0, 8192), // ada-002 token limit
        model: 'text-embedding-3-small',
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI embeddings error: ${res.status} ${res.statusText}`);
    }

    const data = await res.json() as { data: { embedding: number[] }[] };
    return data.data[0].embedding;
  }

  // Dev fallback: deterministic pseudo-embedding from text hash
  // 384 dimensions to match common embedding models
  return deterministicEmbedding(text, 384);
}

/**
 * Deterministic pseudo-embedding for local dev / testing.
 * NOT suitable for semantic search — replace with real embeddings in prod.
 */
function deterministicEmbedding(text: string, dims: number): number[] {
  const vec: number[] = new Array(dims).fill(0);
  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i);
    vec[i % dims] += Math.sin(charCode * (i + 1) * 0.001);
  }
  // L2 normalize
  const magnitude = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vec.map((v) => v / magnitude);
}

export function getAnthropicForChat(): Anthropic {
  return getAnthropicClient();
}
