import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import healthRouter from './routes/health';
import authRouter from './routes/auth';
import clientsRouter from './routes/clients';
import adminRouter from './routes/admin';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { ensureBucket } from './lib/minio';
import { ensureWeaviateSchema } from './lib/weaviate';

const app = express();
const PORT = process.env.PORT || 3001;

// Security & utility middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/', healthRouter);
app.use('/auth', authRouter);
app.use('/clients', clientsRouter);
app.use('/admin', adminRouter);

// Error handling (must be last)
app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  // Initialize infrastructure (non-fatal — log and continue if unavailable)
  await Promise.allSettled([
    ensureBucket().catch((e) => console.warn('[MinIO] Startup warning:', (e as Error).message)),
    ensureWeaviateSchema().catch((e) => console.warn('[Weaviate] Startup warning:', (e as Error).message)),
  ]);

  app.listen(PORT, () => {
    console.log(`[API] Server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
}

startServer().catch(console.error);

export default app;
