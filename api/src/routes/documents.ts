import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { documentService } from '../services/DocumentService';
import { auditService } from '../services/AuditService';
import { DocumentType } from '@bcba/shared';

const router = Router({ mergeParams: true });

// Memory storage — buffer passed directly to MinIO / pdf-parse
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB
  },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, DOCX, DOC, and TXT files are allowed'));
    }
  },
});

const uploadSchema = z.object({
  documentType: z.nativeEnum(DocumentType).default(DocumentType.OTHER),
  title: z.string().min(1).max(255),
});

// POST /clients/:id/documents/upload
router.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: { message: 'No file uploaded', code: 'NO_FILE' } });
        return;
      }

      const { accountId, userId } = req.user!;
      const clientId = req.params.id;
      const body = uploadSchema.parse(req.body);

      const doc = await documentService.uploadDocument({
        clientId,
        accountId,
        userId,
        documentType: body.documentType,
        title: body.title,
        file: req.file,
      });

      await auditService.log({
        accountId,
        userId,
        clientId,
        eventType: 'document_uploaded',
        module: 'documents',
        metadata: { documentId: doc.id, documentType: body.documentType },
      });

      res.status(201).json({ document: doc });
    } catch (err) {
      next(err);
    }
  }
);

// GET /clients/:id/documents
router.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { accountId } = req.user!;
    const clientId = req.params.id;

    const documents = await documentService.listByClient(clientId, accountId);
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

export default router;
