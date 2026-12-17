import crypto from 'node:crypto';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
]);

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export function generateTrackingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `AGORA-${suffix}`;
}

export function generateTrackingSecret(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function hashTrackingSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret.trim()).digest('hex');
}

export function verifyTrackingSecret(secret: string, storedHash: string | null): boolean {
  if (!storedHash || !secret) return false;
  const candidateHash = hashTrackingSecret(secret);
  const bufA = Buffer.from(candidateHash, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'piece_jointe';
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveSafeStoragePath(uploadsDir: string, storageKey: string): string {
  const baseDir = path.resolve(uploadsDir);
  const safeKey = path.basename(storageKey);
  const resolved = path.resolve(baseDir, safeKey);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Chemin de fichier non autorisé.');
  }
  return resolved;
}

export function createRateLimiter(options: { windowMs: number; max: number; keyPrefix: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    // Clean expired keys opportunistically
    if (hits.size > 2000) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }

    // Use a coarse network key only in memory for anti-spam throttling; never persisted to DB
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp = Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
        ? forwarded.split(',')[0]
        : req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${crypto.createHash('sha256').update(rawIp.trim()).digest('hex').slice(0, 16)}`;

    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (entry.count >= options.max) {
      res.status(429).json({
        error: 'Trop de requêtes effectuées en peu de temps. Merci de patienter quelques instants.',
      });
      return;
    }

    entry.count += 1;
    next();
  };
}
