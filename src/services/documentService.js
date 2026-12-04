import { supabase } from '../utils/supabase';

const BUCKET = 'procurement-documents';
const MAX_SIZE_BYTES = 25 * 1024 * 1024; // 25MB
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'application/zip',
  'application/x-zip-compressed',
  'text/csv',
  'text/plain',
]);
const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'xlsx', 'png', 'jpg', 'jpeg', 'zip', 'csv', 'txt',
]);

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function sanitizeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function extractExtension(filename) {
  const parts = String(filename || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

function validateFile(file) {
  if (!file) throw new Error('No file selected.');
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error(`File "${file.name}" exceeds the 25MB limit.`);
  }
  const ext = extractExtension(file.name);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file type ".${ext || 'unknown'}". Allowed formats: PDF, DOC, DOCX, XLSX, PNG, JPG, ZIP, CSV, TXT.`
    );
  }
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error(`File MIME type "${file.type}" is not permitted by security policy.`);
  }
  return ext;
}

function generateOpaqueId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export const documentService = {
  async uploadFile(file, folderPath) {
    validateFile(file);

    const safeName = `${Date.now()}_${sanitizeName(file.name)}`;
    const storagePath = `${folderPath}/${safeName}`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (error) throw error;

    return {
      name: file.name,
      size: formatBytes(file.size),
      type: file.type || 'application/octet-stream',
      path: storagePath,
      uploadedAt: new Date().toISOString(),
    };
  },

  // Anonymous bid upload: stores under bids/<org_id>/<tender_id>/<opaque_uuid>.<ext>
  // Never includes supplierId, userId, or original vendor filename in the storage path.
  async uploadAnonymousBidFile(file, organizationId, tenderId) {
    const ext = validateFile(file);
    if (!organizationId || !tenderId) {
      throw new Error('Organization and tender context are required for sealed uploads.');
    }

    const opaqueName = `${generateOpaqueId()}.${ext}`;
    const storagePath = `bids/${organizationId}/${tenderId}/${opaqueName}`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (error) throw error;

    return {
      name: file.name,
      size: formatBytes(file.size),
      type: file.type || 'application/octet-stream',
      path: storagePath,
      uploadedAt: new Date().toISOString(),
    };
  },

  async getSignedUrl(storagePath, expiresInSeconds = 300) {
    if (!storagePath) throw new Error('Document storage path is unavailable.');
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(storagePath, expiresInSeconds);
    if (error) throw error;
    return data.signedUrl;
  },

  async openDocument(doc) {
    if (!doc?.path) {
      throw new Error('This attachment is a legacy reference without an uploaded file.');
    }
    const url = await this.getSignedUrl(doc.path);
    window.open(url, '_blank', 'noopener,noreferrer');
    return url;
  },
};
