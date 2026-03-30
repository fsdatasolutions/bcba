import { useState, useRef, useCallback } from 'react';
import { Upload, FileText, CheckCircle2, AlertTriangle, Clock, X, FilePlus } from 'lucide-react';
import { api } from '../api/client';
import { DocumentDto, DocumentType, PiiScanStatus } from '@bcba/shared';
import clsx from 'clsx';

interface DocumentUploaderProps {
  clientId: string;
  onUploaded: (doc: DocumentDto) => void;
}

const DOC_TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: 'ASSESSMENT', label: 'Assessment' },
  { value: 'TREATMENT_PLAN', label: 'Treatment Plan' },
  { value: 'PROGRESS_NOTE', label: 'Progress Note' },
  { value: 'INTAKE', label: 'Intake' },
  { value: 'OTHER', label: 'Other' },
];

const PII_STATUS_BADGE: Record<PiiScanStatus, { label: string; className: string; icon: React.ElementType }> = {
  PENDING: { label: 'Scanning…', className: 'badge-yellow', icon: Clock },
  PASSED: { label: 'Scan passed', className: 'badge-green', icon: CheckCircle2 },
  FLAGGED: { label: 'PII flagged', className: 'badge-red', icon: AlertTriangle },
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentUploader({ clientId, onUploaded }: DocumentUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState<DocumentType>('OTHER');
  const [title, setTitle] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setIsDragging(false), []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) selectFile(file);
  }, []);

  const selectFile = (file: File) => {
    setSelectedFile(file);
    setError('');
    // Pre-fill title from filename (strip extension)
    if (!title) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !title.trim()) return;
    setIsUploading(true);
    setUploadProgress(0);
    setError('');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('documentType', documentType);
      formData.append('title', title.trim());

      const { data } = await api.post<{ document: DocumentDto }>(
        `/clients/${clientId}/documents/upload`,
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (e) => {
            if (e.total) {
              setUploadProgress(Math.round((e.loaded / e.total) * 100));
            }
          },
        }
      );

      onUploaded(data.document);
      setSelectedFile(null);
      setTitle('');
      setDocumentType('OTHER');
      setUploadProgress(0);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message || 'Upload failed';
      setError(msg);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !selectedFile && fileInputRef.current?.click()}
        className={clsx(
          'relative border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer',
          isDragging
            ? 'border-blue-500 bg-blue-500/5'
            : selectedFile
            ? 'border-emerald-500/40 bg-emerald-500/5 cursor-default'
            : 'border-slate-700 hover:border-slate-600 hover:bg-slate-800/30'
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && selectFile(e.target.files[0])}
        />

        {selectedFile ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-500/10 rounded-lg flex items-center justify-center">
                <FileText className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-white">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{formatBytes(selectedFile.size)}</p>
              </div>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); setSelectedFile(null); setTitle(''); }}
              className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <Upload className="w-8 h-8 text-slate-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-300">Drop a file or click to browse</p>
            <p className="text-xs text-slate-500 mt-1">PDF, DOCX, DOC, TXT — up to 50 MB</p>
          </>
        )}
      </div>

      {/* Upload config */}
      {selectedFile && (
        <div className="space-y-3">
          <div>
            <label className="label">Document title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input"
              placeholder="e.g., Initial Assessment Q1 2025"
            />
          </div>
          <div>
            <label className="label">Document type</label>
            <select
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value as DocumentType)}
              className="input"
            >
              {DOC_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {isUploading && (
            <div>
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>Uploading…</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <button
            onClick={handleUpload}
            disabled={isUploading || !title.trim()}
            className="btn-primary w-full justify-center"
          >
            {isUploading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Uploading…
              </span>
            ) : (
              <>
                <FilePlus className="w-4 h-4" />
                Upload document
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

// Document list item
interface DocumentListProps {
  documents: DocumentDto[];
  isLoading: boolean;
}

export function DocumentList({ documents, isLoading }: DocumentListProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-10">
        <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="text-center py-10">
        <FileText className="w-8 h-8 text-slate-700 mx-auto mb-2" />
        <p className="text-slate-500 text-sm">No documents uploaded yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {documents.map((doc) => {
        const piiMeta = PII_STATUS_BADGE[doc.piiScanStatus];
        const PiiIcon = piiMeta.icon;
        return (
          <div key={doc.id} className="flex items-center gap-4 p-4 bg-slate-800/50 rounded-xl border border-slate-800">
            <div className="w-9 h-9 bg-slate-800 rounded-lg flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-slate-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{doc.title}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {doc.documentType.replace('_', ' ')} · Uploaded {new Date(doc.uploadedAt).toLocaleDateString()}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {doc.chunkCount > 0 && (
                <span className="badge-slate font-mono">{doc.chunkCount} chunks</span>
              )}
              <span className={clsx(piiMeta.className, 'flex items-center gap-1')}>
                <PiiIcon className="w-3 h-3" />
                {piiMeta.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
