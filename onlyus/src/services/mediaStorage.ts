import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { supabase } from '@/lib/supabase';
import { compressImage } from '@/features/media/compressor';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ALLOWED_MEDIA_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
]);

export const MAX_IMAGE_AUDIO_BYTES = 25 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const SIGNED_URL_TTL_SEC = 300; // 5 minutes max per Master Prompt

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  aac: 'audio/aac',
};

export interface ValidatedUpload {
  ok: true;
  mimeType: string;
  sizeBytes: number;
}

export function normalizeMediaMime(rawMime: string, fileName?: string): string {
  const cleaned = rawMime.split(';')[0].trim().toLowerCase();
  if (cleaned === 'image/jpg' || cleaned === 'image/pjpeg') return 'image/jpeg';
  if (cleaned === 'image/x-png') return 'image/png';
  if (cleaned === 'audio/m4a') return 'audio/mp4';
  if (cleaned && cleaned !== 'application/octet-stream') return cleaned;
  if (fileName) {
    const ext = fileName.split('.').pop()?.trim().toLowerCase() || '';
    if (EXT_TO_MIME[ext]) return EXT_TO_MIME[ext];
  }
  return '';
}

async function readBlobHeaderBytes(blob: Blob, byteCount = 16): Promise<Uint8Array> {
  const head = typeof blob.slice === 'function' ? blob.slice(0, byteCount) : blob;
  if (typeof head.arrayBuffer === 'function') {
    const buf = await head.arrayBuffer();
    return new Uint8Array(buf);
  }
  if (typeof FileReader !== 'undefined') {
    const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(new Error('Failed to read blob bytes'));
      reader.readAsArrayBuffer(head);
    });
    return new Uint8Array(buf);
  }
  return new Uint8Array(0);
}

export async function sniffMediaMimeFromBlob(blob: Blob): Promise<string> {
  try {
    if (blob.size < 4) return '';
    const b = await readBlobHeaderBytes(blob, 16);
    if (b.length < 4) return '';
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
    if (
      b.length >= 12 &&
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
    ) {
      return 'image/webp';
    }
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
      return blob.type?.startsWith('audio/') ? 'audio/webm' : 'video/webm';
    }
    if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
      const brand = String.fromCharCode(b[8], b[9], b[10], b[11]).toLowerCase();
      if (brand === 'heic' || brand === 'heix' || brand === 'hevc') return 'image/heic';
      if (brand === 'heif' || brand === 'mif1') return 'image/heif';
      if (brand === 'avif') return 'image/avif';
      if (brand === 'm4a ') return 'audio/mp4';
      if (brand === 'qt  ') return 'video/quicktime';
      return 'video/mp4';
    }
  } catch {
    // ignore header sniff error
  }
  return '';
}

export function detectChatMediaKind(file: File): 'image' | 'video' | null {
  const mime = normalizeMediaMime(file.type || '', file.name);
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  return null;
}

export async function detectChatMediaKindAsync(file: File): Promise<'image' | 'video' | null> {
  const syncKind = detectChatMediaKind(file);
  if (syncKind) return syncKind;
  const sniffed = await sniffMediaMimeFromBlob(file);
  if (sniffed.startsWith('image/')) return 'image';
  if (sniffed.startsWith('video/')) return 'video';
  return null;
}

const pendingMediaBlobs = new Map<string, Blob>();

export function registerPendingMediaBlob(clientId: string, blob: Blob): void {
  pendingMediaBlobs.set(clientId, blob);
}

export function consumePendingMediaBlob(clientId: string): Blob | null {
  return pendingMediaBlobs.get(clientId) ?? null;
}

export function clearPendingMediaBlob(clientId: string): void {
  pendingMediaBlobs.delete(clientId);
}

export function validateMediaFile(
  file: Blob,
  mimeOverride?: string
): ValidatedUpload | { ok: false; error: string } {
  const fileName = 'name' in file && typeof (file as File).name === 'string' ? (file as File).name : undefined;
  const mime = normalizeMediaMime(mimeOverride || file.type || '', fileName);
  if (!ALLOWED_MEDIA_MIME_TYPES.has(mime)) {
    return { ok: false, error: `Unsupported file type (${mime || 'unknown'}).` };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'File is empty.' };
  }
  const maxBytes = mime.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_IMAGE_AUDIO_BYTES;
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File exceeds the ${mime.startsWith('video/') ? '100 MB' : '25 MB'} upload limit.`,
    };
  }
  return { ok: true, mimeType: mime, sizeBytes: file.size };
}

export async function validateMediaFileAsync(
  file: Blob,
  mimeOverride?: string
): Promise<ValidatedUpload | { ok: false; error: string }> {
  const syncCheck = validateMediaFile(file, mimeOverride);
  if (syncCheck.ok) return syncCheck;
  const sniffed = await sniffMediaMimeFromBlob(file);
  if (!sniffed) return syncCheck;
  return validateMediaFile(file, sniffed);
}

export async function getSignedMediaUrl(storagePath: string, forceRefresh = false): Promise<string | null> {
  if (!storagePath) return null;
  if (!forceRefresh) {
    const cached = signedUrlCache.get(storagePath);
    if (cached && cached.expiresAt > Date.now() + 20_000) {
      return cached.url;
    }
  }
  if (!supabase) return null;
  const { data, error } = await supabase.storage
    .from('private-media')
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SEC);
  if (error || !data?.signedUrl) return null;
  signedUrlCache.set(storagePath, {
    url: data.signedUrl,
    expiresAt: Date.now() + SIGNED_URL_TTL_SEC * 1000,
  });
  return data.signedUrl;
}

export async function getSignedMediaUrls(storagePaths: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const unique = Array.from(new Set(storagePaths.filter(Boolean)));
  if (unique.length === 0) return result;

  const now = Date.now();
  const missing: string[] = [];
  for (const p of unique) {
    const cached = signedUrlCache.get(p);
    if (cached && cached.expiresAt > now + 20_000) {
      result[p] = cached.url;
    } else {
      missing.push(p);
    }
  }

  if (missing.length === 0 || !supabase) return result;

  const { data, error } = await supabase.storage
    .from('private-media')
    .createSignedUrls(missing, SIGNED_URL_TTL_SEC);

  if (!error && Array.isArray(data)) {
    const expiresAt = Date.now() + SIGNED_URL_TTL_SEC * 1000;
    for (const entry of data) {
      if (entry.path && entry.signedUrl) {
        signedUrlCache.set(entry.path, { url: entry.signedUrl, expiresAt });
        result[entry.path] = entry.signedUrl;
      }
    }
  }
  return result;
}

export async function prepareMediaBlobForUpload(
  file: Blob,
  mimeType: string
): Promise<{ blob: Blob; mimeType: string }> {
  // Normalize large/unusual raster photos (except animated GIFs) for fast, consistent cross-device viewing
  if (
    mimeType.startsWith('image/') &&
    mimeType !== 'image/gif' &&
    typeof document !== 'undefined' &&
    (file.size > 1_200_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType))
  ) {
    try {
      const compressed = await compressImage(file, 2048, 0.85);
      return { blob: compressed.blob, mimeType: compressed.mimeType };
    } catch {
      // Fallback to raw file if browser cannot decode format natively (e.g. raw HEIC)
    }
  }
  return { blob: file, mimeType };
}

export async function uploadPrivateMedia(params: {
  conversationId: string;
  ownerId: string;
  file: Blob;
  mimeOverride?: string;
  onProgress?: (pct: number) => void;
}): Promise<
  { storagePath: string; signedUrl: string; mimeType: string; sizeBytes: number } | { error: string }
> {
  const check = await validateMediaFileAsync(params.file, params.mimeOverride);
  if (!check.ok) return { error: check.error };
  if (!supabase) return { error: 'Supabase Storage is not configured.' };
  if (!UUID_RE.test(params.conversationId)) {
    return { error: 'Link with your partner first so shared media can sync securely.' };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const authUid = sessionData.session?.user?.id;
  if (!authUid) {
    return { error: 'Sign in to upload and share media.' };
  }
  const ownerFolder = UUID_RE.test(params.ownerId) && params.ownerId === authUid ? params.ownerId : authUid;

  const prepared = await prepareMediaBlobForUpload(params.file, check.mimeType);
  const finalSize = prepared.blob.size;
  const finalMime = prepared.mimeType;

  const ext = finalMime.split('/')[1]?.replace('quicktime', 'mov').replace('mpeg', 'mp3').replace('x-m4a', 'm4a') || 'bin';
  const storagePath = `${params.conversationId}/${ownerFolder}/${crypto.randomUUID()}.${ext}`;

  params.onProgress?.(25);
  const { error: uploadErr } = await supabase.storage
    .from('private-media')
    .upload(storagePath, prepared.blob, { contentType: finalMime, upsert: false });

  if (uploadErr) {
    return { error: uploadErr.message };
  }

  params.onProgress?.(85);
  const mediaUrl = (await getSignedMediaUrl(storagePath, true)) || '';

  if (!mediaUrl) {
    return { error: 'Could not generate signed media URL.' };
  }

  try {
    await supabase.from('media_attachments').insert({
      conversation_id: params.conversationId,
      owner_id: ownerFolder,
      bucket: 'private-media',
      storage_path: storagePath,
      mime_type: finalMime,
      size_bytes: finalSize,
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Could not insert media_attachment row:', err);
  }

  params.onProgress?.(100);
  return {
    storagePath,
    signedUrl: mediaUrl,
    mimeType: finalMime,
    sizeBytes: finalSize,
  };
}

export function resolveDownloadFilename(
  baseFilename: string,
  mimeType?: string,
  storagePath?: string
): string {
  const cleanMime = normalizeMediaMime(mimeType || '');
  const mimeExt = cleanMime
    ? cleanMime.split('/')[1]?.replace('jpeg', 'jpg').replace('quicktime', 'mov').replace('mpeg', 'mp3').replace('x-m4a', 'm4a')
    : '';
  const pathExt = storagePath?.split('.').pop()?.trim().toLowerCase();
  const ext = mimeExt || (pathExt && EXT_TO_MIME[pathExt] ? pathExt : '');
  if (!ext) return baseFilename;
  return baseFilename.replace(/\.[^.]+$/, `.${ext}`);
}

export async function downloadMediaToDevice(
  url: string,
  filename: string,
  storagePath?: string
): Promise<boolean> {
  let targetUrl = url;
  if ((!targetUrl || targetUrl.startsWith('blob:')) && storagePath) {
    const signed = await getSignedMediaUrl(storagePath, true);
    if (signed) targetUrl = signed;
  }
  if (!targetUrl) return false;

  const tryFetchBlob = async (u: string): Promise<Blob | null> => {
    try {
      const resp = await fetch(u);
      if (!resp.ok) return null;
      const b = await resp.blob();
      return b.size > 0 ? b : null;
    } catch {
      return null;
    }
  };

  let blob = await tryFetchBlob(targetUrl);
  if (!blob && storagePath) {
    const refreshed = await getSignedMediaUrl(storagePath, true);
    if (refreshed) {
      blob = await tryFetchBlob(refreshed);
    }
  }

  if (!blob) return false;

  const resolvedFilename = resolveDownloadFilename(filename, blob.type, storagePath);

  if (Capacitor.isNativePlatform()) {
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          const idx = res.indexOf(',');
          resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(new Error('Failed to read media blob'));
        reader.readAsDataURL(blob);
      });
      try {
        await Filesystem.writeFile({
          path: `ONLYUS/${resolvedFilename}`,
          data: base64,
          directory: Directory.Documents,
          recursive: true,
        });
        return true;
      } catch {
        try {
          await Filesystem.writeFile({
            path: `Download/ONLYUS/${resolvedFilename}`,
            data: base64,
            directory: Directory.ExternalStorage,
            recursive: true,
          });
          return true;
        } catch {
          const cached = await Filesystem.writeFile({
            path: resolvedFilename,
            data: base64,
            directory: Directory.Cache,
          });
          await Share.share({ title: resolvedFilename, url: cached.uri });
          return true;
        }
      }
    } catch {
      return false;
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = resolvedFilename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
  return true;
}
