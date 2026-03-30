import * as Minio from 'minio';

let _minioClient: Minio.Client | null = null;

export function getMinioClient(): Minio.Client {
  if (_minioClient) return _minioClient;

  _minioClient = new Minio.Client({
    endPoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT || '9000', 10),
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
  });

  return _minioClient;
}

export const BUCKET = process.env.MINIO_BUCKET || 'bcba-documents';

export async function ensureBucket(): Promise<void> {
  const client = getMinioClient();
  const exists = await client.bucketExists(BUCKET);
  if (!exists) {
    await client.makeBucket(BUCKET, process.env.MINIO_REGION || 'us-east-1');
    console.log(`[MinIO] Created bucket: ${BUCKET}`);
  }
}
