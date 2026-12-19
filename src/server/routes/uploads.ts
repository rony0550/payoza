import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { Router } from 'express';
import {
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { apiRateLimiter } from '../middleware/rateLimit.ts';

export const uploadsRouter = Router();

const PROOF_BASE_DIR = path.resolve(process.cwd(), '.paynova-proofs');
const LOGO_BASE_DIR = path.resolve(process.cwd(), '.paynova-logos');
const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]{8,80}\.(png|jpg|webp|pdf)$/;
const SAFE_LOGO_FILENAME_RE = /^[a-zA-Z0-9_-]{8,80}\.(png|jpg|webp)$/;
const MAX_PROOF_BYTES = 2 * 1024 * 1024; // 2 MB

export interface ProofMetadata {
  ownerUid: string;
  format: 'png' | 'jpg' | 'webp' | 'pdf';
  bytes: number;
  uploadedAtUtc: string;
}

export function detectSafeExtension(buf: Buffer): 'png' | 'jpg' | 'webp' | 'pdf' | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return 'pdf';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function decodeStrictBase64(raw: string): Buffer | null {
  const cleaned = raw.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!cleaned || cleaned.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    return null;
  }
  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0) return null;
  return buffer;
}

export async function saveProofFileForOwner(
  ownerUid: string,
  buffer: Buffer,
  baseDir = PROOF_BASE_DIR
): Promise<{ fileId: string; format: 'png' | 'jpg' | 'webp' | 'pdf'; bytes: number }> {
  const ext = detectSafeExtension(buffer);
  if (!ext) {
    throw new Error(
      'Unsupported file format. Only PNG, JPG, WEBP, and PDF proofs are allowed.'
    );
  }
  if (buffer.length === 0 || buffer.length > MAX_PROOF_BYTES) {
    throw new Error('Proof file must be between 1 byte and 2 MB.');
  }

  await fs.mkdir(baseDir, { recursive: true, mode: 0o700 });
  const fileId = `proof_${Date.now()}_${crypto.randomBytes(8).toString('hex')}.${ext}`;
  const resolvedTarget = path.resolve(baseDir, fileId);
  const resolvedMeta = path.resolve(baseDir, `${fileId}.meta.json`);

  if (
    !resolvedTarget.startsWith(baseDir + path.sep) ||
    !resolvedMeta.startsWith(baseDir + path.sep)
  ) {
    throw new Error('Invalid upload path.');
  }

  const meta: ProofMetadata = {
    ownerUid,
    format: ext,
    bytes: buffer.length,
    uploadedAtUtc: new Date().toISOString(),
  };

  await fs.writeFile(resolvedTarget, buffer, { mode: 0o600 });
  await fs.writeFile(resolvedMeta, JSON.stringify(meta), { mode: 0o600 });

  return { fileId, format: ext, bytes: buffer.length };
}

export async function canAccessProofFile(
  filename: string,
  requester: { uid: string; isAdmin: boolean },
  baseDir = PROOF_BASE_DIR
): Promise<{ allowed: boolean; filePath?: string }> {
  if (!SAFE_FILENAME_RE.test(filename)) {
    return { allowed: false };
  }
  const resolvedFile = path.resolve(baseDir, filename);
  const resolvedMeta = path.resolve(baseDir, `${filename}.meta.json`);
  if (
    !resolvedFile.startsWith(baseDir + path.sep) ||
    !resolvedMeta.startsWith(baseDir + path.sep)
  ) {
    return { allowed: false };
  }

  if (requester.isAdmin) {
    return { allowed: true, filePath: resolvedFile };
  }

  try {
    const rawMeta = await fs.readFile(resolvedMeta, 'utf8');
    const parsed = JSON.parse(rawMeta) as Partial<ProofMetadata>;
    if (typeof parsed.ownerUid === 'string' && parsed.ownerUid === requester.uid) {
      return { allowed: true, filePath: resolvedFile };
    }
  } catch {
    // Missing or unreadable metadata: deny non-admin access by default
  }
  return { allowed: false };
}

uploadsRouter.post(
  '/proof',
  apiRateLimiter,
  requireAuth,
  express.json({ limit: '3mb' }),
  async (req: AuthRequest, res) => {
    const body = req.body as { dataBase64?: unknown };
    if (typeof body?.dataBase64 !== 'string' || body.dataBase64.length === 0) {
      res.status(400).json({ error: 'Missing base64 file payload.' });
      return;
    }

    const buffer = decodeStrictBase64(body.dataBase64);
    if (!buffer || buffer.length > MAX_PROOF_BYTES) {
      res.status(400).json({ error: 'Proof file must be valid base64 between 1 byte and 2 MB.' });
      return;
    }

    try {
      const saved = await saveProofFileForOwner(req.authUser!.uid, buffer);
      res.status(201).json({
        proofUrl: `/api/v1/uploads/proof/${saved.fileId}`,
        bytes: saved.bytes,
        format: saved.format,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save proof file.',
      });
    }
  }
);

uploadsRouter.get(
  '/proof/:filename',
  apiRateLimiter,
  requireAuth,
  async (req: AuthRequest, res) => {
    const rawName = req.params['filename'];
    if (typeof rawName !== 'string' || !SAFE_FILENAME_RE.test(rawName)) {
      res.status(400).json({ error: 'Invalid proof filename.' });
      return;
    }

    const access = await canAccessProofFile(rawName, {
      uid: req.authUser!.uid,
      isAdmin: req.authUser!.isAdmin,
    });
    if (!access.allowed || !access.filePath) {
      res.status(403).json({ error: 'Forbidden: You do not have permission to view this proof.' });
      return;
    }

    try {
      await fs.access(access.filePath);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Content-Disposition', `inline; filename="${rawName}"`);
      res.sendFile(access.filePath);
    } catch {
      res.status(404).json({ error: 'Proof file not found.' });
    }
  }
);

uploadsRouter.post(
  '/website-logo',
  apiRateLimiter,
  requireAuth,
  requireAdmin,
  express.json({ limit: '3mb' }),
  async (req: AuthRequest, res) => {
    const body = req.body as { dataBase64?: unknown };
    if (typeof body?.dataBase64 !== 'string' || body.dataBase64.length === 0) {
      res.status(400).json({ error: 'Missing logo image payload.' });
      return;
    }

    const buffer = decodeStrictBase64(body.dataBase64);
    if (!buffer || buffer.length > MAX_PROOF_BYTES) {
      res.status(400).json({ error: 'Logo image must be valid base64 between 1 byte and 2 MB.' });
      return;
    }

    const ext = detectSafeExtension(buffer);
    if (!ext || ext === 'pdf') {
      res.status(400).json({
        error: 'Unsupported image format. Please upload a PNG, JPG, or WEBP logo.',
      });
      return;
    }

    await fs.mkdir(LOGO_BASE_DIR, { recursive: true, mode: 0o755 });
    const fileId = `logo_${Date.now()}_${crypto.randomBytes(8).toString('hex')}.${ext}`;
    const resolvedTarget = path.resolve(LOGO_BASE_DIR, fileId);
    if (!resolvedTarget.startsWith(LOGO_BASE_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    await fs.writeFile(resolvedTarget, buffer, { mode: 0o644 });
    res.status(201).json({
      logoUrl: `/api/v1/uploads/website-logo/${fileId}`,
      bytes: buffer.length,
      format: ext,
    });
  }
);

uploadsRouter.get(
  '/website-logo/:filename',
  apiRateLimiter,
  async (req, res) => {
    const rawName = req.params['filename'];
    if (typeof rawName !== 'string' || !SAFE_LOGO_FILENAME_RE.test(rawName)) {
      res.status(400).json({ error: 'Invalid logo filename.' });
      return;
    }

    const resolvedFile = path.resolve(LOGO_BASE_DIR, rawName);
    if (!resolvedFile.startsWith(LOGO_BASE_DIR + path.sep)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    try {
      await fs.access(resolvedFile);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(resolvedFile);
    } catch {
      res.status(404).json({ error: 'Website logo not found.' });
    }
  }
);
