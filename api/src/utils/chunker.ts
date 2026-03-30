/**
 * Splits text into overlapping chunks.
 * Uses a simple whitespace tokenizer approximation:
 *   1 token ≈ 4 characters (conservative estimate for clinical text)
 *
 * Target: 512 tokens per chunk, 50-token overlap.
 */

const CHARS_PER_TOKEN = 4;
const CHUNK_TOKENS = 512;
const OVERLAP_TOKENS = 50;

const CHUNK_CHARS = CHUNK_TOKENS * CHARS_PER_TOKEN; // 2048
const OVERLAP_CHARS = OVERLAP_TOKENS * CHARS_PER_TOKEN; // 200

export function chunkText(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
  if (normalized.length === 0) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    const end = Math.min(start + CHUNK_CHARS, normalized.length);
    let chunkEnd = end;

    // Try to break at a sentence boundary if not at the very end
    if (end < normalized.length) {
      const sentenceBreak = normalized.lastIndexOf('. ', end);
      const newlineBreak = normalized.lastIndexOf('\n', end);
      const boundary = Math.max(sentenceBreak, newlineBreak);
      if (boundary > start + CHUNK_CHARS * 0.5) {
        chunkEnd = boundary + 1; // include the period/newline
      }
    }

    const chunk = normalized.slice(start, chunkEnd).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    // Advance with overlap
    start = Math.max(start + 1, chunkEnd - OVERLAP_CHARS);
  }

  return chunks;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}
