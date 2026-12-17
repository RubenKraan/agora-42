import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { roleInvites, users } from '../db/schema.ts';

export type UserRole = 'student' | 'delegate' | 'admin';

export interface DbUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  campusLogin: string | null;
  role: string;
  anonymityDefault: boolean;
  notificationsEnabled: boolean;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUserRecord;
}

const DEFAULT_OWNER_ADMIN_EMAIL = 'kraanruben@gmail.com';

function determineInitialRole(email: string): UserRole {
  const normalized = email.trim().toLowerCase();
  const envAdmin = (process.env['ADMIN_EMAIL'] || '').trim().toLowerCase();
  if (normalized === DEFAULT_OWNER_ADMIN_EMAIL || (envAdmin && normalized === envAdmin)) {
    return 'admin';
  }
  const delegateList = (process.env['DELEGATE_EMAILS'] || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (delegateList.includes(normalized)) {
    return 'delegate';
  }
  return 'student';
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<DbUserRecord> {
  const uid = decoded.uid;
  const email = decoded.email || `${uid}@42agora.local`;
  const normalizedEmail = email.trim().toLowerCase();
  const displayName = decoded.name || email.split('@')[0] || 'Étudiant 42';

  const [pendingInvite] = await db
    .select()
    .from(roleInvites)
    .where(eq(roleInvites.email, normalizedEmail))
    .limit(1);

  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing.length > 0) {
    const current = existing[0];
    const autoRole = determineInitialRole(email);
    const shouldPromoteToAdmin = autoRole === 'admin' && current.role !== 'admin';
    const nextRole = shouldPromoteToAdmin
      ? 'admin'
      : pendingInvite
        ? pendingInvite.role
        : current.role;

    if (pendingInvite) {
      await db.delete(roleInvites).where(eq(roleInvites.id, pendingInvite.id));
    }

    if (nextRole !== current.role || current.email !== email) {
      const [updated] = await db
        .update(users)
        .set({
          email,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated;
    }
    return current;
  }

  const autoRole = determineInitialRole(email);
  const initialRole = autoRole === 'admin' ? 'admin' : (pendingInvite?.role ?? autoRole);
  const initialName = pendingInvite?.displayName?.trim() || displayName;

  if (pendingInvite) {
    await db.delete(roleInvites).where(eq(roleInvites.id, pendingInvite.id));
  }

  const [inserted] = await db
    .insert(users)
    .values({
      uid,
      email,
      displayName: initialName,
      role: initialRole,
      dataRetentionAcceptedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email, updatedAt: new Date() },
    })
    .returning();

  return inserted;
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
  } catch (error) {
    console.warn('Optional auth token ignored:', error instanceof Error ? error.message : 'invalid');
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Jeton d’authentification manquant.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
    next();
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    res.status(401).json({ error: 'Session expirée ou invalide. Veuillez vous reconnecter.' });
  }
};

export const requireRole = (allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    if (!allowedRoles.includes(req.dbUser.role as UserRole)) {
      res.status(403).json({ error: 'Accès réservé aux délégués et administrateurs.' });
      return;
    }
    next();
  };
};
