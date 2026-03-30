import { v4 as uuidv4 } from 'uuid';
import { Readable } from 'stream';
import { prisma } from '../lib/prisma';
import { getMinioClient, BUCKET } from '../lib/minio';
import { getWeaviateClient, CLINICAL_DOC_CLASS, buildDualScopeFilter } from '../lib/weaviate';
import { chunkText } from '../utils/chunker';
import { getEmbedding } from '../utils/embeddings';
import { ApiError } from '../utils/ApiError';
import { DocumentType, DocumentDto, PiiScanStatus } from '@bcba/shared';

export interface UploadDocumentParams {
  clientId: string;
  accountId: string;
  userId: string;
  documentType: DocumentType;
  title: string;
  file: Express.Multer.File;
}

// Basic PII pattern scan for flagging uploaded content
const PII_SCAN_PATTERNS = [
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN
  /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/, // Phone
  /\b[A-Z][a-z]+ [A-Z][a-z]+, (MD|DO|PhD|BCBA|RN|NP)\b/, // Clinician names with credentials
];

function scanForPii(text: string): PiiScanStatus {
  const hasPii = PII_SCAN_PATTERNS.some((p) => p.test(text));
  return hasPii ? PiiScanStatus.FLAGGED : PiiScanStatus.PASSED;
}

function toDto(doc: {
  id: string; clientId: string; accountId: string; documentType: string;
  title: string; storageKey: string; vectorNamespace: string; chunkCount: number;
  piiScanStatus: string; uploadedBy: string; uploadedAt: Date;
}): DocumentDto {
  return {
    id: doc.id,
    clientId: doc.clientId,
    accountId: doc.accountId,
    documentType: doc.documentType as DocumentType,
    title: doc.title,
    storageKey: doc.storageKey,
    vectorNamespace: doc.vectorNamespace,
    chunkCount: doc.chunkCount,
    piiScanStatus: doc.piiScanStatus as PiiScanStatus,
    uploadedBy: doc.uploadedBy,
    uploadedAt: doc.uploadedAt.toISOString(),
  };
}

export class DocumentService {
  async uploadDocument(params: UploadDocumentParams): Promise<DocumentDto> {
    const { clientId, accountId, userId, documentType, title, file } = params;

    // SCOPE: account_id enforced — verify client belongs to account
    const client = await prisma.client.findFirst({
      where: { id: clientId, accountId }, // SCOPE: account_id enforced
    });
    if (!client) throw ApiError.notFound('Client not found');

    const documentId = uuidv4();
    const storageKey = `${accountId}/${clientId}/${documentId}/${file.originalname}`;
    const vectorNamespace = `${accountId}_${clientId}`;

    // Upload to MinIO
    const minio = getMinioClient();
    const stream = Readable.from(file.buffer);
    await minio.putObject(BUCKET, storageKey, stream, file.size, {
      'Content-Type': file.mimetype,
    });

    // Create document record (chunking happens async)
    const doc = await prisma.document.create({
      data: {
        id: documentId,
        clientId,
        accountId,
        documentType,
        title,
        storageKey,
        vectorNamespace,
        chunkCount: 0,
        piiScanStatus: 'PENDING',
        uploadedBy: userId,
        uploadedAt: new Date(),
      },
    });

    // Kick off async chunking (fire-and-forget with error logging)
    this.chunkAndEmbed(documentId, file.buffer, file.mimetype, documentType)
      .catch((err) => console.error(`[DocumentService] Chunk/embed failed for doc ${documentId}:`, (err as Error).message));

    return toDto(doc);
  }

  async chunkAndEmbed(
    documentId: string,
    buffer: Buffer,
    mimetype: string,
    documentType: string
  ): Promise<void> {
    // Fetch document to get account/client context
    // SCOPE: account_id enforced via documentId lookup
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (!doc) throw new Error(`Document ${documentId} not found`);

    // Extract text based on file type
    let text = '';
    if (mimetype === 'application/pdf' || mimetype === 'pdf') {
      const pdfParse = await import('pdf-parse');
      const result = await pdfParse.default(buffer);
      text = result.text;
    } else if (
      mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimetype === 'application/msword'
    ) {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      text = result.value;
    } else if (mimetype === 'text/plain') {
      text = buffer.toString('utf-8');
    } else {
      // Attempt UTF-8 decode for unknown types
      text = buffer.toString('utf-8');
    }

    if (!text.trim()) {
      await prisma.document.update({
        where: { id: documentId },
        data: { piiScanStatus: PiiScanStatus.PASSED, chunkCount: 0 },
      });
      return;
    }

    // PII scan
    const piiStatus = scanForPii(text);

    // Chunk
    const chunks = chunkText(text);

    // Embed and upsert into Weaviate
    const weaviateClient = getWeaviateClient();
    let embeddedCount = 0;

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const vector = await getEmbedding(chunk);

      await weaviateClient.data
        .creator()
        .withClassName(CLINICAL_DOC_CLASS)
        .withProperties({
          account_id: doc.accountId,
          client_id: doc.clientId,
          document_id: documentId,
          chunk_index: i,
          text: chunk,
          document_type: documentType,
        })
        .withVector(vector)
        .do();

      embeddedCount++;
    }

    // Update document record with chunk count and PII status
    await prisma.document.update({
      where: { id: documentId },
      data: { chunkCount: embeddedCount, piiScanStatus: piiStatus },
    });

    console.log(`[DocumentService] Embedded ${embeddedCount} chunks for document ${documentId}`);
  }

  async listByClient(clientId: string, accountId: string): Promise<DocumentDto[]> {
    // SCOPE: account_id enforced
    const docs = await prisma.document.findMany({
      where: { clientId, accountId }, // SCOPE: account_id enforced
      orderBy: { uploadedAt: 'desc' },
    });
    return docs.map(toDto);
  }

  async getById(documentId: string, accountId: string): Promise<DocumentDto> {
    // SCOPE: account_id enforced
    const doc = await prisma.document.findFirst({
      where: { id: documentId, accountId }, // SCOPE: account_id enforced
    });
    if (!doc) throw ApiError.notFound('Document not found');
    return toDto(doc);
  }
}

export const documentService = new DocumentService();
