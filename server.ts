import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  appointments,
  auditLogs,
  delegateMessages,
  delegateProfiles,
  directMessages,
  newsArticles,
  notifications,
  officialQuestions,
  officialResponses,
  pollOptions,
  pollVotes,
  polls,
  requestAttachments,
  requestCategories,
  requestMessages,
  requestStatusHistory,
  requestUpvotes,
  requests,
  roleInvites,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  optionalAuth,
  requireAuth,
  requireRole,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  createRateLimiter,
  generateTrackingCode,
  generateTrackingSecret,
  hashTrackingSecret,
  isSafeHttpUrl,
  resolveSafeStoragePath,
  sanitizeFilename,
  verifyTrackingSecret,
} from './src/lib/security.ts';

dotenv.config();

const PORT = Number(process.env['PORT'] || 3000);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const app = express();
app.set('trust proxy', 1);

// Basic security headers (iframe-compatible for AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '8mb' }));

const submitLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: 'submit' });
const trackLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 40, keyPrefix: 'track' });
const contactLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 15, keyPrefix: 'contact' });

const STATUS_VALUES = [
  'nouvelle',
  'en_analyse',
  'transmise_bocal',
  'attente_reponse',
  'resolue',
  'cloturee',
] as const;

const PRIORITY_VALUES = ['low', 'medium', 'high', 'urgent'] as const;

async function recordAuditLog(params: {
  actorUserId?: number | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorRole: params.actorRole,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      summary: params.summary,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: '42-agora' });
});

// Current authenticated user
app.get('/api/auth/me', optionalAuth, (req: AuthRequest, res) => {
  res.json({ user: req.dbUser ?? null });
});

// Public overview for Home Page
app.get('/api/public/overview', async (_req, res) => {
  try {
    await ensureSeeded();

    const [
      [{ totalRequests }],
      [{ resolvedRequests }],
      [{ transmittedQuestions }],
      [{ openPollsCount }],
      delegatesList,
      categoriesList,
      recentRequests,
      recentResponses,
      recentNews,
    ] = await Promise.all([
      db.select({ totalRequests: count() }).from(requests),
      db
        .select({ resolvedRequests: count() })
        .from(requests)
        .where(inArray(requests.status, ['resolue', 'cloturee'])),
      db
        .select({ transmittedQuestions: count() })
        .from(officialQuestions)
        .where(eq(officialQuestions.isPublished, true)),
      db.select({ openPollsCount: count() }).from(polls).where(eq(polls.status, 'open')),
      db
        .select()
        .from(delegateProfiles)
        .where(eq(delegateProfiles.isActive, true))
        .orderBy(delegateProfiles.displayOrder),
      db.select().from(requestCategories).orderBy(requestCategories.sortOrder),
      db
        .select({
          id: requests.id,
          trackingCode: requests.trackingCode,
          title: requests.publicTitle,
          rawTitle: requests.title,
          description: requests.publicDescription,
          rawDescription: requests.description,
          categoryId: requests.categoryId,
          priority: requests.priority,
          status: requests.status,
          upvoteCount: requests.upvoteCount,
          isAnonymous: requests.isAnonymous,
          createdAt: requests.createdAt,
          updatedAt: requests.updatedAt,
        })
        .from(requests)
        .where(and(eq(requests.visibility, 'public'), eq(requests.isPublicApproved, true)))
        .orderBy(desc(requests.updatedAt))
        .limit(4),
      db
        .select({
          responseId: officialResponses.id,
          questionId: officialQuestions.id,
          questionTitle: officialQuestions.title,
          categorySlug: officialQuestions.categorySlug,
          bocalResponseText: officialResponses.bocalResponseText,
          actionTaken: officialResponses.actionTaken,
          responderRole: officialResponses.responderRole,
          authorizedAt: officialResponses.authorizedAt,
        })
        .from(officialResponses)
        .innerJoin(officialQuestions, eq(officialResponses.questionId, officialQuestions.id))
        .where(
          and(
            eq(officialResponses.isAuthorizedForPublication, true),
            eq(officialQuestions.isPublished, true),
          ),
        )
        .orderBy(desc(officialResponses.authorizedAt))
        .limit(3),
      db
        .select()
        .from(newsArticles)
        .where(eq(newsArticles.isPublished, true))
        .orderBy(desc(newsArticles.publishedAt))
        .limit(4),
    ]);

    const catMap = Object.fromEntries(categoriesList.map((c) => [c.id, c]));

    res.json({
      stats: {
        totalRequests: Number(totalRequests),
        resolvedRequests: Number(resolvedRequests),
        transmittedQuestions: Number(transmittedQuestions),
        openPolls: Number(openPollsCount),
      },
      delegates: delegatesList,
      categories: categoriesList,
      recentRequests: recentRequests.map((r) => ({
        id: r.id,
        trackingCode: r.trackingCode,
        title: r.title || r.rawTitle,
        description: r.description || r.rawDescription,
        category: catMap[r.categoryId] ?? null,
        priority: r.priority,
        status: r.status,
        upvoteCount: r.upvoteCount,
        isAnonymous: r.isAnonymous,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
      recentResponses,
      recentNews,
    });
  } catch (error) {
    console.error('Failed to load public overview:', error);
    res.status(500).json({ error: 'Impossible de charger les données publiques.' });
  }
});

app.get('/api/categories', async (_req, res) => {
  try {
    await ensureSeeded();
    const list = await db.select().from(requestCategories).orderBy(requestCategories.sortOrder);
    res.json({ categories: list });
  } catch (error) {
    console.error('Failed to fetch categories:', error);
    res.status(500).json({ error: 'Impossible de charger les catégories.' });
  }
});

app.get('/api/delegates', async (_req, res) => {
  try {
    await ensureSeeded();
    const list = await db
      .select()
      .from(delegateProfiles)
      .where(eq(delegateProfiles.isActive, true))
      .orderBy(delegateProfiles.displayOrder);
    res.json({ delegates: list });
  } catch (error) {
    console.error('Failed to fetch delegates:', error);
    res.status(500).json({ error: 'Impossible de charger la liste des délégués.' });
  }
});

// Page 3: Public approved requests feed
app.get('/api/requests', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();

    const categorySlug = typeof req.query['category'] === 'string' ? req.query['category'] : '';
    const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'] : '';
    const priorityFilter = typeof req.query['priority'] === 'string' ? req.query['priority'] : '';
    const sortBy = req.query['sort'] === 'popular' ? 'popular' : 'recent';
    const searchQ = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';

    const categoriesList = await db.select().from(requestCategories).orderBy(requestCategories.sortOrder);
    const catById = Object.fromEntries(categoriesList.map((c) => [c.id, c]));
    const catBySlug = Object.fromEntries(categoriesList.map((c) => [c.slug, c]));

    const conditions = [eq(requests.visibility, 'public'), eq(requests.isPublicApproved, true)];

    if (categorySlug && catBySlug[categorySlug]) {
      conditions.push(eq(requests.categoryId, catBySlug[categorySlug].id));
    }
    if (statusFilter && (STATUS_VALUES as readonly string[]).includes(statusFilter)) {
      conditions.push(eq(requests.status, statusFilter));
    }
    if (priorityFilter && (PRIORITY_VALUES as readonly string[]).includes(priorityFilter)) {
      conditions.push(eq(requests.priority, priorityFilter));
    }
    if (searchQ) {
      const pattern = `%${searchQ}%`;
      conditions.push(
        or(
          ilike(requests.publicTitle, pattern),
          ilike(requests.publicDescription, pattern),
          ilike(requests.title, pattern),
          ilike(requests.trackingCode, pattern),
        )!,
      );
    }

    const rows = await db
      .select()
      .from(requests)
      .where(and(...conditions))
      .orderBy(sortBy === 'popular' ? desc(requests.upvoteCount) : desc(requests.updatedAt));

    const requestIds = rows.map((r) => r.id);
    const [histories, publicMsgs, linkedQuestions, publicAttachments, userUpvotes] =
      requestIds.length > 0
        ? await Promise.all([
            db
              .select()
              .from(requestStatusHistory)
              .where(inArray(requestStatusHistory.requestId, requestIds))
              .orderBy(requestStatusHistory.createdAt),
            db
              .select()
              .from(requestMessages)
              .where(
                and(
                  inArray(requestMessages.requestId, requestIds),
                  eq(requestMessages.isInternal, false),
                ),
              )
              .orderBy(requestMessages.createdAt),
            db
              .select()
              .from(officialQuestions)
              .where(
                and(
                  inArray(officialQuestions.requestId, requestIds),
                  eq(officialQuestions.isPublished, true),
                ),
              ),
            db
              .select()
              .from(requestAttachments)
              .where(
                and(
                  inArray(requestAttachments.requestId, requestIds),
                  eq(requestAttachments.isPublic, true),
                ),
              ),
            req.dbUser
              ? db
                  .select()
                  .from(requestUpvotes)
                  .where(
                    and(
                      inArray(requestUpvotes.requestId, requestIds),
                      eq(requestUpvotes.userId, req.dbUser.id),
                    ),
                  )
              : Promise.resolve([]),
          ])
        : [[], [], [], [], []];

    const questionIds = linkedQuestions.map((q) => q.id);
    const authorizedResponses =
      questionIds.length > 0
        ? await db
            .select()
            .from(officialResponses)
            .where(
              and(
                inArray(officialResponses.questionId, questionIds),
                eq(officialResponses.isAuthorizedForPublication, true),
              ),
            )
        : [];

    const responseByQuestionId = Object.fromEntries(
      authorizedResponses.map((resp) => [resp.questionId, resp]),
    );
    const questionByReqId = Object.fromEntries(
      linkedQuestions
        .filter((q) => q.requestId !== null)
        .map((q) => [
          q.requestId!,
          {
            ...q,
            officialResponse: responseByQuestionId[q.id] ?? null,
          },
        ]),
    );
    const upvotedSet = new Set(userUpvotes.map((u) => u.requestId));

    const items = rows.map((r) => ({
      id: r.id,
      trackingCode: r.trackingCode,
      title: r.publicTitle || r.title,
      description: r.publicDescription || r.description,
      category: catById[r.categoryId] ?? null,
      priority: r.priority,
      status: r.status,
      isAnonymous: r.isAnonymous,
      upvoteCount: r.upvoteCount,
      hasUpvoted: upvotedSet.has(r.id),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      history: histories.filter((h) => h.requestId === r.id),
      delegateComments: publicMsgs.filter((m) => m.requestId === r.id),
      officialQuestion: questionByReqId[r.id] ?? null,
      attachments: publicAttachments
        .filter((a) => a.requestId === r.id)
        .map((a) => ({
          id: a.id,
          originalName: a.originalName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
        })),
    }));

    res.json({ requests: items, categories: categoriesList });
  } catch (error) {
    console.error('Failed to list public requests:', error);
    res.status(500).json({ error: 'Impossible de charger les demandes publiques.' });
  }
});

const createRequestSchema = z.object({
  title: z.string().trim().min(5, 'Le titre doit contenir au moins 5 caractères.').max(180),
  description: z
    .string()
    .trim()
    .min(20, 'La description doit contenir au moins 20 caractères.')
    .max(5000),
  categoryId: z.number().int().positive(),
  priority: z.enum(PRIORITY_VALUES).default('medium'),
  visibility: z.enum(['public', 'private']).default('private'),
  isAnonymous: z.boolean().default(false),
  dataConsentAccepted: z.literal(true, {
    error: 'Vous devez accepter les conditions de traitement des données.',
  }),
  attachment: z
    .object({
      name: z.string().min(1).max(200),
      mimeType: z.string(),
      base64Content: z.string().min(1),
    })
    .optional(),
});

// Page 2: Submit a new request (anonymous or identified)
app.post('/api/requests', submitLimiter, optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Données de demande invalides.',
      });
      return;
    }

    const data = parsed.data;
    const categoryRow = await db
      .select()
      .from(requestCategories)
      .where(eq(requestCategories.id, data.categoryId))
      .limit(1);

    if (categoryRow.length === 0) {
      res.status(400).json({ error: 'Catégorie sélectionnée introuvable.' });
      return;
    }

    // Validate optional attachment before DB write
    let attachmentFile: {
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      storageKey: string;
      buffer: Buffer;
    } | null = null;

    if (data.attachment) {
      if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(data.attachment.mimeType)) {
        res.status(400).json({
          error: 'Format de pièce jointe refusé (autorisés : PDF, PNG, JPEG, TXT).',
        });
        return;
      }
      const buffer = Buffer.from(data.attachment.base64Content, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
        res.status(400).json({
          error: 'La pièce jointe doit faire moins de 5 Mo.',
        });
        return;
      }
      const safeName = sanitizeFilename(data.attachment.name);
      const storageKey = `${crypto.randomUUID()}_${safeName}`;
      attachmentFile = {
        originalName: safeName,
        mimeType: data.attachment.mimeType,
        sizeBytes: buffer.length,
        storageKey,
        buffer,
      };
    }

    // Enforce true anonymity: NEVER store authorUserId if isAnonymous is true
    const effectiveAuthorUserId = data.isAnonymous ? null : (req.dbUser?.id ?? null);

    // If not anonymous and not signed in, force anonymous mode or require sign-in
    if (!data.isAnonymous && !req.dbUser) {
      res.status(401).json({
        error: 'Connectez-vous pour déposer une demande identifiée, ou activez le mode anonyme.',
      });
      return;
    }

    const trackingCode = generateTrackingCode();
    const trackingSecret = generateTrackingSecret();
    const trackingSecretHash = hashTrackingSecret(trackingSecret);

    // Never auto-publish! isPublicApproved is ALWAYS false on creation.
    const [created] = await db
      .insert(requests)
      .values({
        trackingCode,
        trackingSecretHash,
        authorUserId: effectiveAuthorUserId,
        isAnonymous: data.isAnonymous,
        visibility: data.visibility,
        title: data.title,
        description: data.description,
        categoryId: data.categoryId,
        priority: data.priority,
        status: 'nouvelle',
        isPublicApproved: false,
        dataConsentAccepted: true,
      })
      .returning();

    await db.insert(requestStatusHistory).values({
      requestId: created.id,
      fromStatus: null,
      toStatus: 'nouvelle',
      note: data.isAnonymous
        ? 'Demande déposée en mode anonyme.'
        : 'Demande déposée par un étudiant identifié.',
      changedByLabel: 'Système 42 Agora',
    });

    if (attachmentFile) {
      const targetPath = resolveSafeStoragePath(UPLOADS_DIR, attachmentFile.storageKey);
      fs.writeFileSync(targetPath, attachmentFile.buffer);
      await db.insert(requestAttachments).values({
        requestId: created.id,
        originalName: attachmentFile.originalName,
        mimeType: attachmentFile.mimeType,
        sizeBytes: attachmentFile.sizeBytes,
        storageKey: attachmentFile.storageKey,
        isPublic: false,
      });
    }

    res.status(201).json({
      request: {
        id: created.id,
        trackingCode: created.trackingCode,
        status: created.status,
        visibility: created.visibility,
        isAnonymous: created.isAnonymous,
        isPublicApproved: created.isPublicApproved,
        createdAt: created.createdAt,
      },
      trackingSecret, // Returned ONCE to the submitter; never stored in plaintext!
    });
  } catch (error) {
    console.error('Failed to submit request:', error);
    res.status(500).json({ error: 'Erreur lors de l’enregistrement de la demande.' });
  }
});

// Track a specific request (anonymous with secret code OR authenticated owner/delegate)
app.post('/api/requests/track', trackLimiter, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      trackingCode: z.string().trim().min(4).max(32),
      trackingSecret: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Code de suivi invalide.' });
      return;
    }

    const code = parsed.data.trackingCode.toUpperCase();
    const rows = await db.select().from(requests).where(eq(requests.trackingCode, code)).limit(1);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Aucune demande trouvée pour ce code de suivi.' });
      return;
    }

    const reqRow = rows[0];
    const isDelegate = req.dbUser?.role === 'delegate' || req.dbUser?.role === 'admin';
    const isOwner =
      !reqRow.isAnonymous && req.dbUser && reqRow.authorUserId === req.dbUser.id;
    const hasValidSecret =
      Boolean(parsed.data.trackingSecret) &&
      verifyTrackingSecret(parsed.data.trackingSecret || '', reqRow.trackingSecretHash);

    if (!isDelegate && !isOwner && !hasValidSecret) {
      res.status(403).json({
        error:
          'Code secret requis pour consulter cette demande confidentielle ou anonyme.',
      });
      return;
    }

    const [catRow, history, messages, attachments, linkedQuestion] = await Promise.all([
      db.select().from(requestCategories).where(eq(requestCategories.id, reqRow.categoryId)).limit(1),
      db
        .select()
        .from(requestStatusHistory)
        .where(eq(requestStatusHistory.requestId, reqRow.id))
        .orderBy(requestStatusHistory.createdAt),
      db
        .select()
        .from(requestMessages)
        .where(
          isDelegate
            ? eq(requestMessages.requestId, reqRow.id)
            : and(
                eq(requestMessages.requestId, reqRow.id),
                eq(requestMessages.isInternal, false),
              ),
        )
        .orderBy(requestMessages.createdAt),
      db
        .select({
          id: requestAttachments.id,
          originalName: requestAttachments.originalName,
          mimeType: requestAttachments.mimeType,
          sizeBytes: requestAttachments.sizeBytes,
          isPublic: requestAttachments.isPublic,
        })
        .from(requestAttachments)
        .where(eq(requestAttachments.requestId, reqRow.id)),
      db
        .select()
        .from(officialQuestions)
        .where(eq(officialQuestions.requestId, reqRow.id))
        .limit(1),
    ]);

    let officialResp = null;
    if (linkedQuestion.length > 0) {
      const respRows = await db
        .select()
        .from(officialResponses)
        .where(
          and(
            eq(officialResponses.questionId, linkedQuestion[0].id),
            eq(officialResponses.isAuthorizedForPublication, true),
          ),
        )
        .limit(1);
      officialResp = respRows[0] ?? null;
    }

    res.json({
      request: {
        id: reqRow.id,
        trackingCode: reqRow.trackingCode,
        title: reqRow.title,
        description: reqRow.description,
        publicTitle: reqRow.publicTitle,
        publicDescription: reqRow.publicDescription,
        visibility: reqRow.visibility,
        isAnonymous: reqRow.isAnonymous,
        isPublicApproved: reqRow.isPublicApproved,
        priority: reqRow.priority,
        status: reqRow.status,
        upvoteCount: reqRow.upvoteCount,
        category: catRow[0] ?? null,
        createdAt: reqRow.createdAt,
        updatedAt: reqRow.updatedAt,
        history,
        messages,
        attachments,
        officialQuestion: linkedQuestion[0]
          ? { ...linkedQuestion[0], officialResponse: officialResp }
          : null,
      },
    });
  } catch (error) {
    console.error('Failed to track request:', error);
    res.status(500).json({ error: 'Impossible de consulter cette demande.' });
  }
});

// Post a follow-up message on a tracked request
app.post('/api/requests/:id/messages', submitLimiter, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const requestId = Number(req.params['id']);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }

    const schema = z.object({
      message: z.string().trim().min(2).max(2000),
      trackingSecret: z.string().trim().optional(),
      isInternal: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message invalide.' });
      return;
    }

    const [reqRow] = await db.select().from(requests).where(eq(requests.id, requestId)).limit(1);
    if (!reqRow) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }

    const isDelegate = req.dbUser?.role === 'delegate' || req.dbUser?.role === 'admin';
    const isOwner = !reqRow.isAnonymous && req.dbUser && reqRow.authorUserId === req.dbUser.id;
    const hasValidSecret =
      Boolean(parsed.data.trackingSecret) &&
      verifyTrackingSecret(parsed.data.trackingSecret || '', reqRow.trackingSecretHash);

    if (!isDelegate && !isOwner && !hasValidSecret) {
      res.status(403).json({ error: 'Accès non autorisé à cette discussion.' });
      return;
    }

    const isInternal = isDelegate ? Boolean(parsed.data.isInternal) : false;
    const senderRole = isDelegate ? req.dbUser!.role : 'student';
    const senderDisplayName = isDelegate
      ? `${req.dbUser!.displayName} (Délégué)`
      : reqRow.isAnonymous
        ? 'Étudiant (Anonyme)'
        : req.dbUser?.displayName || 'Étudiant';

    const [msg] = await db
      .insert(requestMessages)
      .values({
        requestId,
        senderRole,
        senderDisplayName,
        message: parsed.data.message,
        isInternal,
      })
      .returning();

    await db.update(requests).set({ updatedAt: new Date() }).where(eq(requests.id, requestId));

    if (isDelegate && !isInternal && reqRow.authorUserId) {
      await db.insert(notifications).values({
        userId: reqRow.authorUserId,
        title: `Nouveau message sur ${reqRow.trackingCode}`,
        body: `Un délégué a répondu à votre demande « ${reqRow.title} ».`,
        linkPath: '/espace-etudiant',
      });
    }

    res.status(201).json({ message: msg });
  } catch (error) {
    console.error('Failed to add request message:', error);
    res.status(500).json({ error: 'Impossible d’envoyer le message.' });
  }
});

// Upvote a public approved request
app.post('/api/requests/:id/upvote', requireAuth, async (req: AuthRequest, res) => {
  try {
    const requestId = Number(req.params['id']);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }

    const [reqRow] = await db
      .select()
      .from(requests)
      .where(and(eq(requests.id, requestId), eq(requests.isPublicApproved, true)))
      .limit(1);

    if (!reqRow) {
      res.status(404).json({ error: 'Demande publique introuvable.' });
      return;
    }

    const existing = await db
      .select()
      .from(requestUpvotes)
      .where(and(eq(requestUpvotes.requestId, requestId), eq(requestUpvotes.userId, req.dbUser!.id)))
      .limit(1);

    let hasUpvoted = false;
    if (existing.length > 0) {
      await db.delete(requestUpvotes).where(eq(requestUpvotes.id, existing[0].id));
      await db
        .update(requests)
        .set({ upvoteCount: sql`GREATEST(${requests.upvoteCount} - 1, 0)` })
        .where(eq(requests.id, requestId));
      hasUpvoted = false;
    } else {
      await db.insert(requestUpvotes).values({ requestId, userId: req.dbUser!.id });
      await db
        .update(requests)
        .set({ upvoteCount: sql`${requests.upvoteCount} + 1` })
        .where(eq(requests.id, requestId));
      hasUpvoted = true;
    }

    const [updated] = await db
      .select({ upvoteCount: requests.upvoteCount })
      .from(requests)
      .where(eq(requests.id, requestId));

    res.json({ hasUpvoted, upvoteCount: updated.upvoteCount });
  } catch (error) {
    console.error('Failed to toggle upvote:', error);
    res.status(500).json({ error: 'Impossible de mettre à jour le soutien.' });
  }
});

// Report inappropriate public content
app.post('/api/requests/:id/report', contactLimiter, async (req, res) => {
  try {
    const requestId = Number(req.params['id']);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }

    await db
      .update(requests)
      .set({ reportCount: sql`${requests.reportCount} + 1` })
      .where(and(eq(requests.id, requestId), eq(requests.isPublicApproved, true)));

    res.json({ ok: true, message: 'Signalement transmis à l’équipe de modération.' });
  } catch (error) {
    console.error('Failed to report request:', error);
    res.status(500).json({ error: 'Impossible d’enregistrer le signalement.' });
  }
});

// Serve attachment securely
app.get('/api/attachments/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const attachmentId = Number(req.params['id']);
    if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }

    const [attachment] = await db
      .select()
      .from(requestAttachments)
      .where(eq(requestAttachments.id, attachmentId))
      .limit(1);

    if (!attachment) {
      res.status(404).json({ error: 'Pièce jointe introuvable.' });
      return;
    }

    const [reqRow] = await db
      .select()
      .from(requests)
      .where(eq(requests.id, attachment.requestId))
      .limit(1);

    if (!reqRow) {
      res.status(404).json({ error: 'Demande associée introuvable.' });
      return;
    }

    const isDelegate = req.dbUser?.role === 'delegate' || req.dbUser?.role === 'admin';
    const isOwner = !reqRow.isAnonymous && req.dbUser && reqRow.authorUserId === req.dbUser.id;
    const isPublic = reqRow.isPublicApproved && attachment.isPublic;
    const secretParam = typeof req.query['secret'] === 'string' ? req.query['secret'] : '';
    const hasSecret =
      Boolean(secretParam) && verifyTrackingSecret(secretParam, reqRow.trackingSecretHash);

    if (!isDelegate && !isOwner && !isPublic && !hasSecret) {
      res.status(403).json({ error: 'Accès refusé à cette pièce jointe.' });
      return;
    }

    const fullPath = resolveSafeStoragePath(UPLOADS_DIR, attachment.storageKey);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Fichier introuvable sur le serveur.' });
      return;
    }

    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeFilename(attachment.originalName)}"`,
    );
    fs.createReadStream(fullPath).pipe(res);
  } catch (error) {
    console.error('Failed to serve attachment:', error);
    res.status(500).json({ error: 'Impossible de télécharger la pièce jointe.' });
  }
});

// Page 4: Official Questions to Bocal
app.get('/api/bocal-questions', async (req, res) => {
  try {
    await ensureSeeded();
    const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'] : '';
    const catFilter = typeof req.query['category'] === 'string' ? req.query['category'] : '';
    const searchQ = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';

    const conditions = [eq(officialQuestions.isPublished, true)];
    if (statusFilter) conditions.push(eq(officialQuestions.status, statusFilter));
    if (catFilter) conditions.push(eq(officialQuestions.categorySlug, catFilter));
    if (searchQ) {
      const p = `%${searchQ}%`;
      conditions.push(
        or(
          ilike(officialQuestions.title, p),
          ilike(officialQuestions.studentQuestion, p),
          ilike(officialQuestions.delegateTransmissionNote, p),
        )!,
      );
    }

    const qRows = await db
      .select()
      .from(officialQuestions)
      .where(and(...conditions))
      .orderBy(desc(officialQuestions.transmittedAt));

    const qIds = qRows.map((q) => q.id);
    const respRows =
      qIds.length > 0
        ? await db
            .select()
            .from(officialResponses)
            .where(
              and(
                inArray(officialResponses.questionId, qIds),
                eq(officialResponses.isAuthorizedForPublication, true),
              ),
            )
            .orderBy(desc(officialResponses.authorizedAt))
        : [];

    const items = qRows.map((q) => ({
      ...q,
      responses: respRows
        .filter((r) => r.questionId === q.id)
        .map((r) => ({
          ...r,
          documentUrl: isSafeHttpUrl(r.documentUrl) ? r.documentUrl : null,
        })),
    }));

    res.json({ questions: items });
  } catch (error) {
    console.error('Failed to load Bocal questions:', error);
    res.status(500).json({ error: 'Impossible de charger les questions au Bocal.' });
  }
});

// Page 6: Polls & Votes
app.get('/api/polls', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const pollRows = await db.select().from(polls).orderBy(desc(polls.createdAt));
    const pollIds = pollRows.map((p) => p.id);

    const [optionsRows, votesRows] =
      pollIds.length > 0
        ? await Promise.all([
            db
              .select()
              .from(pollOptions)
              .where(inArray(pollOptions.pollId, pollIds))
              .orderBy(pollOptions.sortOrder),
            db.select().from(pollVotes).where(inArray(pollVotes.pollId, pollIds)),
          ])
        : [[], []];

    const now = new Date();
    const items = pollRows.map((p) => {
      const effectiveStatus = p.status === 'closed' || new Date(p.closesAt) < now ? 'closed' : 'open';
      const opts = optionsRows.filter((o) => o.pollId === p.id);
      const pVotes = votesRows.filter((v) => v.pollId === p.id);
      const userVotedOptionIds = req.dbUser
        ? pVotes.filter((v) => v.userId === req.dbUser!.id).map((v) => v.optionId)
        : [];
      const uniqueVoters = new Set(pVotes.map((v) => v.userId)).size;

      return {
        id: p.id,
        title: p.title,
        description: p.description,
        pollType: p.pollType,
        allowMultipleChoices: p.allowMultipleChoices,
        transparencyNotice: p.transparencyNotice,
        closesAt: p.closesAt,
        status: effectiveStatus,
        resultsPublished: p.resultsPublished,
        totalVoters: uniqueVoters,
        userVotedOptionIds,
        options: opts.map((o) => ({
          id: o.id,
          label: o.label,
          voteCount: p.resultsPublished ? pVotes.filter((v) => v.optionId === o.id).length : null,
        })),
      };
    });

    res.json({ polls: items });
  } catch (error) {
    console.error('Failed to fetch polls:', error);
    res.status(500).json({ error: 'Impossible de charger les sondages.' });
  }
});

app.post('/api/polls/:id/vote', requireAuth, async (req: AuthRequest, res) => {
  try {
    const pollId = Number(req.params['id']);
    if (!Number.isInteger(pollId) || pollId <= 0) {
      res.status(400).json({ error: 'Sondage invalide.' });
      return;
    }

    const schema = z.object({
      optionIds: z.array(z.number().int().positive()).min(1).max(10),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez sélectionner au moins une option.' });
      return;
    }

    const [pollRow] = await db.select().from(polls).where(eq(polls.id, pollId)).limit(1);
    if (!pollRow) {
      res.status(404).json({ error: 'Sondage introuvable.' });
      return;
    }

    if (pollRow.status === 'closed' || new Date(pollRow.closesAt) < new Date()) {
      res.status(400).json({ error: 'Ce scrutin est désormais clôturé.' });
      return;
    }

    if (!pollRow.allowMultipleChoices && parsed.data.optionIds.length > 1) {
      res.status(400).json({ error: 'Une seule option peut être sélectionnée pour ce scrutin.' });
      return;
    }

    // Verify optionIds belong to this poll
    const validOptions = await db
      .select()
      .from(pollOptions)
      .where(and(eq(pollOptions.pollId, pollId), inArray(pollOptions.id, parsed.data.optionIds)));

    if (validOptions.length !== parsed.data.optionIds.length) {
      res.status(400).json({ error: 'Option de vote invalide.' });
      return;
    }

    // Prevent duplicate votes for single-participation polls
    const existingVotes = await db
      .select()
      .from(pollVotes)
      .where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.userId, req.dbUser!.id)));

    if (existingVotes.length > 0) {
      res.status(409).json({ error: 'Vous avez déjà participé à ce scrutin.' });
      return;
    }

    await db.insert(pollVotes).values(
      parsed.data.optionIds.map((optionId) => ({
        pollId,
        optionId,
        userId: req.dbUser!.id,
      })),
    );

    res.status(201).json({ ok: true, message: 'Votre vote a bien été enregistré.' });
  } catch (error) {
    console.error('Failed to record vote:', error);
    res.status(500).json({ error: 'Impossible d’enregistrer votre vote.' });
  }
});

// Page 7: News & Events
app.get('/api/news', async (req, res) => {
  try {
    await ensureSeeded();
    const catFilter = typeof req.query['category'] === 'string' ? req.query['category'] : '';
    const conditions = [eq(newsArticles.isPublished, true)];
    if (catFilter) conditions.push(eq(newsArticles.category, catFilter));

    const articles = await db
      .select()
      .from(newsArticles)
      .where(and(...conditions))
      .orderBy(desc(newsArticles.publishedAt));

    res.json({ articles });
  } catch (error) {
    console.error('Failed to load news:', error);
    res.status(500).json({ error: 'Impossible de charger les actualités.' });
  }
});

app.get('/api/news/:idOrSlug', async (req, res) => {
  try {
    await ensureSeeded();
    const param = (req.params['idOrSlug'] || '').trim();
    const numericId = Number(param);
    const [article] = await db
      .select()
      .from(newsArticles)
      .where(
        Number.isInteger(numericId) && numericId > 0
          ? and(eq(newsArticles.id, numericId), eq(newsArticles.isPublished, true))
          : and(eq(newsArticles.slug, param), eq(newsArticles.isPublished, true)),
      )
      .limit(1);

    if (!article) {
      res.status(404).json({ error: 'Article introuvable.' });
      return;
    }
    res.json({ article });
  } catch (error) {
    console.error('Failed to load article:', error);
    res.status(500).json({ error: 'Impossible de charger cet article.' });
  }
});

// Page 5: Contact delegates & Appointment requests
app.post('/api/contact/message', contactLimiter, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      senderName: z.string().trim().min(2).max(120),
      senderEmail: z.string().trim().email('Adresse email invalide.'),
      targetDelegateId: z.number().int().positive().nullable().optional(),
      subject: z.string().trim().min(4).max(180),
      body: z.string().trim().min(10).max(4000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Formulaire invalide.' });
      return;
    }

    const [created] = await db
      .insert(delegateMessages)
      .values({
        senderUserId: req.dbUser?.id ?? null,
        senderName: parsed.data.senderName,
        senderEmail: parsed.data.senderEmail,
        targetDelegateId: parsed.data.targetDelegateId ?? null,
        subject: parsed.data.subject,
        body: parsed.data.body,
      })
      .returning();

    res.status(201).json({ message: created });
  } catch (error) {
    console.error('Failed to send contact message:', error);
    res.status(500).json({ error: 'Impossible d’envoyer votre message.' });
  }
});

app.post('/api/contact/appointment', contactLimiter, optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      requesterName: z.string().trim().min(2).max(120),
      requesterEmail: z.string().trim().email('Adresse email invalide.'),
      targetDelegateId: z.number().int().positive().nullable().optional(),
      subject: z.string().trim().min(4).max(180),
      message: z.string().trim().min(10).max(3000),
      preferredSlot: z.string().trim().min(4).max(180),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
      return;
    }

    const [created] = await db
      .insert(appointments)
      .values({
        requesterUserId: req.dbUser?.id ?? null,
        requesterName: parsed.data.requesterName,
        requesterEmail: parsed.data.requesterEmail,
        targetDelegateId: parsed.data.targetDelegateId ?? null,
        subject: parsed.data.subject,
        message: parsed.data.message,
        preferredSlot: parsed.data.preferredSlot,
        status: 'demande',
      })
      .returning();

    res.status(201).json({ appointment: created });
  } catch (error) {
    console.error('Failed to request appointment:', error);
    res.status(500).json({ error: 'Impossible d’enregistrer la demande de rendez-vous.' });
  }
});

// Page 8: Student Space (Authenticated)
app.get('/api/student/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const [myRequests, myMessages, myAppointments, myNotifications, categoriesList] =
      await Promise.all([
        db
          .select()
          .from(requests)
          .where(eq(requests.authorUserId, userId))
          .orderBy(desc(requests.updatedAt)),
        db
          .select()
          .from(delegateMessages)
          .where(eq(delegateMessages.senderUserId, userId))
          .orderBy(desc(delegateMessages.createdAt)),
        db
          .select()
          .from(appointments)
          .where(eq(appointments.requesterUserId, userId))
          .orderBy(desc(appointments.createdAt)),
        db
          .select()
          .from(notifications)
          .where(eq(notifications.userId, userId))
          .orderBy(desc(notifications.createdAt))
          .limit(30),
        db.select().from(requestCategories),
      ]);

    const catMap = Object.fromEntries(categoriesList.map((c) => [c.id, c]));

    res.json({
      profile: req.dbUser,
      requests: myRequests.map((r) => ({
        id: r.id,
        trackingCode: r.trackingCode,
        title: r.title,
        description: r.description,
        category: catMap[r.categoryId] ?? null,
        priority: r.priority,
        status: r.status,
        visibility: r.visibility,
        isPublicApproved: r.isPublicApproved,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
      messages: myMessages,
      appointments: myAppointments,
      notifications: myNotifications,
    });
  } catch (error) {
    console.error('Failed to fetch student space:', error);
    res.status(500).json({ error: 'Impossible de charger votre espace étudiant.' });
  }
});

app.patch('/api/student/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      displayName: z.string().trim().min(2).max(100),
      campusLogin: z.string().trim().max(40).nullable().optional(),
      anonymityDefault: z.boolean(),
      notificationsEnabled: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Préférences invalides.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({
        displayName: parsed.data.displayName,
        campusLogin: parsed.data.campusLogin || null,
        anonymityDefault: parsed.data.anonymityDefault,
        notificationsEnabled: parsed.data.notificationsEnabled,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    res.json({ profile: updated });
  } catch (error) {
    console.error('Failed to update preferences:', error);
    res.status(500).json({ error: 'Impossible de sauvegarder vos préférences.' });
  }
});

app.post('/api/student/notifications/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to mark notifications read:', error);
    res.status(500).json({ error: 'Impossible de marquer les notifications comme lues.' });
  }
});

// RGPD Right to Erasure
app.delete('/api/student/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    await db.update(requests).set({ authorUserId: null }).where(eq(requests.authorUserId, userId));
    await db.delete(delegateMessages).where(eq(delegateMessages.senderUserId, userId));
    await db.delete(appointments).where(eq(appointments.requesterUserId, userId));
    await db.delete(notifications).where(eq(notifications.userId, userId));
    await db.delete(users).where(eq(users.id, userId));

    res.json({
      ok: true,
      message: 'Vos données personnelles et votre compte 42 Agora ont été supprimés.',
    });
  } catch (error) {
    console.error('Failed to delete personal data:', error);
    res.status(500).json({ error: 'Impossible de supprimer vos données pour le moment.' });
  }
});

// Page 9: Delegate & Admin Dashboard
app.get(
  '/api/admin/overview',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();

      const [
        allRequests,
        allCategories,
        allDelegates,
        allHistories,
        allMessages,
        allAttachments,
        allQuestions,
        allResponses,
        allPolls,
        allPollOptions,
        allPollVotes,
        allNews,
        allAppointments,
        allContactMessages,
        allAuditLogs,
        allUsers,
        allRoleInvites,
      ] = await Promise.all([
        db.select().from(requests).orderBy(desc(requests.updatedAt)),
        db.select().from(requestCategories).orderBy(requestCategories.sortOrder),
        db.select().from(delegateProfiles).orderBy(delegateProfiles.displayOrder),
        db.select().from(requestStatusHistory).orderBy(desc(requestStatusHistory.createdAt)),
        db.select().from(requestMessages).orderBy(requestMessages.createdAt),
        db.select().from(requestAttachments),
        db.select().from(officialQuestions).orderBy(desc(officialQuestions.transmittedAt)),
        db.select().from(officialResponses).orderBy(desc(officialResponses.createdAt)),
        db.select().from(polls).orderBy(desc(polls.createdAt)),
        db.select().from(pollOptions).orderBy(pollOptions.sortOrder),
        db.select().from(pollVotes),
        db.select().from(newsArticles).orderBy(desc(newsArticles.publishedAt)),
        db.select().from(appointments).orderBy(desc(appointments.createdAt)),
        db.select().from(delegateMessages).orderBy(desc(delegateMessages.createdAt)),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
        req.dbUser?.role === 'admin'
          ? db
              .select({
                id: users.id,
                email: users.email,
                displayName: users.displayName,
                campusLogin: users.campusLogin,
                role: users.role,
                createdAt: users.createdAt,
              })
              .from(users)
              .orderBy(desc(users.createdAt))
          : Promise.resolve([]),
        req.dbUser?.role === 'admin'
          ? db.select().from(roleInvites).orderBy(desc(roleInvites.createdAt))
          : Promise.resolve([]),
      ]);

      const catMap = Object.fromEntries(allCategories.map((c) => [c.id, c]));
      const userMap = Object.fromEntries(allUsers.map((u) => [u.id, u]));

      // Strictly respect anonymity: NEVER return author identity for anonymous requests!
      const formattedRequests = allRequests.map((r) => ({
        id: r.id,
        trackingCode: r.trackingCode,
        isAnonymous: r.isAnonymous,
        authorSummary:
          r.isAnonymous || !r.authorUserId
            ? 'Anonyme (aucune identité enregistrée)'
            : userMap[r.authorUserId]?.displayName || `Étudiant #${r.authorUserId}`,
        visibility: r.visibility,
        title: r.title,
        description: r.description,
        publicTitle: r.publicTitle,
        publicDescription: r.publicDescription,
        category: catMap[r.categoryId] ?? null,
        priority: r.priority,
        status: r.status,
        isPublicApproved: r.isPublicApproved,
        moderationNotes: r.moderationNotes,
        duplicateOfId: r.duplicateOfId,
        assignedDelegateId: r.assignedDelegateId,
        upvoteCount: r.upvoteCount,
        reportCount: r.reportCount,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        history: allHistories.filter((h) => h.requestId === r.id),
        messages: allMessages.filter((m) => m.requestId === r.id),
        attachments: allAttachments
          .filter((a) => a.requestId === r.id)
          .map((a) => ({
            id: a.id,
            originalName: a.originalName,
            mimeType: a.mimeType,
            sizeBytes: a.sizeBytes,
            isPublic: a.isPublic,
          })),
      }));

      res.json({
        requests: formattedRequests,
        categories: allCategories,
        delegates: allDelegates,
        officialQuestions: allQuestions.map((q) => ({
          ...q,
          responses: allResponses.filter((resp) => resp.questionId === q.id),
        })),
        polls: allPolls.map((p) => ({
          ...p,
          options: allPollOptions
            .filter((o) => o.pollId === p.id)
            .map((o) => ({
              ...o,
              voteCount: allPollVotes.filter((v) => v.optionId === o.id).length,
            })),
        })),
        news: allNews,
        appointments: allAppointments,
        contactMessages: allContactMessages,
        auditLogs: allAuditLogs,
        users: allUsers,
        roleInvites: allRoleInvites,
      });
    } catch (error) {
      console.error('Failed to load admin overview:', error);
      res.status(500).json({ error: 'Impossible de charger le tableau de bord délégué.' });
    }
  },
);

app.patch(
  '/api/admin/requests/:id',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const requestId = Number(req.params['id']);
      if (!Number.isInteger(requestId) || requestId <= 0) {
        res.status(400).json({ error: 'Identifiant de demande invalide.' });
        return;
      }

      const schema = z.object({
        status: z.enum(STATUS_VALUES).optional(),
        statusNote: z.string().trim().max(1000).optional(),
        priority: z.enum(PRIORITY_VALUES).optional(),
        assignedDelegateId: z.number().int().positive().nullable().optional(),
        publicTitle: z.string().trim().max(200).nullable().optional(),
        publicDescription: z.string().trim().max(5000).nullable().optional(),
        isPublicApproved: z.boolean().optional(),
        moderationNotes: z.string().trim().max(2000).nullable().optional(),
        duplicateOfId: z.number().int().positive().nullable().optional(),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Paramètres de mise à jour invalides.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(requests)
        .where(eq(requests.id, requestId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Demande introuvable.' });
        return;
      }

      const data = parsed.data;

      // Never allow public approval for a private request
      if (data.isPublicApproved === true && existing.visibility !== 'public') {
        res.status(400).json({
          error: 'Une demande confidentielle (privée) ne peut pas être publiée publiquement.',
        });
        return;
      }

      const [updated] = await db
        .update(requests)
        .set({
          status: data.status ?? existing.status,
          priority: data.priority ?? existing.priority,
          assignedDelegateId:
            data.assignedDelegateId !== undefined
              ? data.assignedDelegateId
              : existing.assignedDelegateId,
          publicTitle: data.publicTitle !== undefined ? data.publicTitle : existing.publicTitle,
          publicDescription:
            data.publicDescription !== undefined
              ? data.publicDescription
              : existing.publicDescription,
          isPublicApproved:
            data.isPublicApproved !== undefined ? data.isPublicApproved : existing.isPublicApproved,
          moderationNotes:
            data.moderationNotes !== undefined ? data.moderationNotes : existing.moderationNotes,
          duplicateOfId:
            data.duplicateOfId !== undefined ? data.duplicateOfId : existing.duplicateOfId,
          updatedAt: new Date(),
        })
        .where(eq(requests.id, requestId))
        .returning();

      if (data.status && data.status !== existing.status) {
        await db.insert(requestStatusHistory).values({
          requestId,
          fromStatus: existing.status,
          toStatus: data.status,
          note: data.statusNote || `Statut mis à jour vers « ${data.status} ».`,
          changedByLabel: `${req.dbUser!.displayName} (Délégué)`,
        });

        if (existing.authorUserId) {
          await db.insert(notifications).values({
            userId: existing.authorUserId,
            title: `Mise à jour de ${existing.trackingCode}`,
            body: `Votre demande « ${existing.title} » est passée au statut : ${data.status}.`,
            linkPath: '/espace-etudiant',
          });
        }
      }

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'UPDATE_REQUEST',
        targetType: 'request',
        targetId: String(requestId),
        summary: `Mise à jour de ${existing.trackingCode} (statut=${updated.status}, publié=${updated.isPublicApproved})`,
      });

      res.json({ request: updated });
    } catch (error) {
      console.error('Failed to update request:', error);
      res.status(500).json({ error: 'Impossible de mettre à jour la demande.' });
    }
  },
);

// Transmit request to Bocal
app.post(
  '/api/admin/requests/:id/transmit',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const requestId = Number(req.params['id']);
      if (!Number.isInteger(requestId) || requestId <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }

      const schema = z.object({
        title: z.string().trim().min(5).max(200),
        studentQuestion: z.string().trim().min(10).max(4000),
        delegateTransmissionNote: z.string().trim().min(5).max(2000),
        categorySlug: z.string().trim().min(2).max(60).default('pedagogie'),
        isPublished: z.boolean().default(true),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Informations de transmission invalides.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(requests)
        .where(eq(requests.id, requestId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Demande introuvable.' });
        return;
      }

      const [question] = await db
        .insert(officialQuestions)
        .values({
          requestId,
          title: parsed.data.title,
          categorySlug: parsed.data.categorySlug,
          studentQuestion: parsed.data.studentQuestion,
          delegateTransmissionNote: parsed.data.delegateTransmissionNote,
          transmittedByName: req.dbUser!.displayName,
          status: 'transmise',
          isPublished: parsed.data.isPublished,
        })
        .returning();

      await db
        .update(requests)
        .set({ status: 'transmise_bocal', updatedAt: new Date() })
        .where(eq(requests.id, requestId));

      await db.insert(requestStatusHistory).values({
        requestId,
        fromStatus: existing.status,
        toStatus: 'transmise_bocal',
        note: 'Question transmise officiellement au Bocal par les délégués.',
        changedByLabel: `${req.dbUser!.displayName} (Délégué)`,
      });

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'TRANSMIT_TO_BOCAL',
        targetType: 'official_question',
        targetId: String(question.id),
        summary: `Transmission au Bocal de la demande ${existing.trackingCode}`,
      });

      res.status(201).json({ question });
    } catch (error) {
      console.error('Failed to transmit request:', error);
      res.status(500).json({ error: 'Impossible de transmettre la question au Bocal.' });
    }
  },
);

// Create standalone Official Question to Bocal
app.post(
  '/api/admin/bocal-questions',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(5).max(200),
        categorySlug: z.string().trim().min(2).max(60),
        studentQuestion: z.string().trim().min(10).max(4000),
        delegateTransmissionNote: z.string().trim().min(5).max(2000),
        isPublished: z.boolean().default(true),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Formulaire de question invalide.' });
        return;
      }

      const [question] = await db
        .insert(officialQuestions)
        .values({
          ...parsed.data,
          transmittedByName: req.dbUser!.displayName,
          status: 'transmise',
        })
        .returning();

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'CREATE_BOCAL_QUESTION',
        targetType: 'official_question',
        targetId: String(question.id),
        summary: `Nouvelle question au Bocal : ${question.title}`,
      });

      res.status(201).json({ question });
    } catch (error) {
      console.error('Failed to create Bocal question:', error);
      res.status(500).json({ error: 'Impossible de créer la question au Bocal.' });
    }
  },
);

// Record Official Bocal Response & authorize publication
app.post(
  '/api/admin/bocal-questions/:id/response',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const questionId = Number(req.params['id']);
      if (!Number.isInteger(questionId) || questionId <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }

      const schema = z.object({
        bocalResponseText: z.string().trim().min(10).max(5000),
        responderRole: z.string().trim().min(3).max(160).default('Le Bocal — Administration 42 Paris'),
        actionTaken: z.string().trim().max(2000).default(''),
        delegateCommentary: z.string().trim().max(2000).default(''),
        documentLabel: z.string().trim().max(160).nullable().optional(),
        documentUrl: z.string().trim().max(500).nullable().optional(),
        isAuthorizedForPublication: z.boolean().default(false),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Données de réponse invalides.' });
        return;
      }

      if (parsed.data.documentUrl && !isSafeHttpUrl(parsed.data.documentUrl)) {
        res.status(400).json({ error: 'URL de document invalide.' });
        return;
      }

      const [question] = await db
        .select()
        .from(officialQuestions)
        .where(eq(officialQuestions.id, questionId))
        .limit(1);

      if (!question) {
        res.status(404).json({ error: 'Question au Bocal introuvable.' });
        return;
      }

      const [resp] = await db
        .insert(officialResponses)
        .values({
          questionId,
          bocalResponseText: parsed.data.bocalResponseText,
          responderRole: parsed.data.responderRole,
          actionTaken: parsed.data.actionTaken,
          delegateCommentary: parsed.data.delegateCommentary,
          documentLabel: parsed.data.documentLabel || null,
          documentUrl: parsed.data.documentUrl || null,
          isAuthorizedForPublication: parsed.data.isAuthorizedForPublication,
          authorizedAt: parsed.data.isAuthorizedForPublication ? new Date() : null,
        })
        .returning();

      await db
        .update(officialQuestions)
        .set({ status: 'repondue', updatedAt: new Date() })
        .where(eq(officialQuestions.id, questionId));

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'RECORD_BOCAL_RESPONSE',
        targetType: 'official_response',
        targetId: String(resp.id),
        summary: `Réponse Bocal enregistrée pour question #${questionId} (publiée=${resp.isAuthorizedForPublication})`,
      });

      res.status(201).json({ response: resp });
    } catch (error) {
      console.error('Failed to record Bocal response:', error);
      res.status(500).json({ error: 'Impossible d’enregistrer la réponse du Bocal.' });
    }
  },
);

// Create Poll / Consultation
app.post(
  '/api/admin/polls',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(5).max(200),
        description: z.string().trim().min(10).max(2000),
        pollType: z.enum(['poll', 'consultation', 'vote']).default('poll'),
        allowMultipleChoices: z.boolean().default(false),
        closesAt: z.string().min(4),
        options: z.array(z.string().trim().min(1).max(160)).min(2).max(8),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Paramètres de sondage invalides.' });
        return;
      }

      const closesAtDate = new Date(parsed.data.closesAt);
      if (Number.isNaN(closesAtDate.getTime())) {
        res.status(400).json({ error: 'Date de clôture invalide.' });
        return;
      }

      const [poll] = await db
        .insert(polls)
        .values({
          title: parsed.data.title,
          description: parsed.data.description,
          pollType: parsed.data.pollType,
          allowMultipleChoices: parsed.data.allowMultipleChoices,
          closesAt: closesAtDate,
          createdByUserId: req.dbUser!.id,
          status: 'open',
          resultsPublished: true,
        })
        .returning();

      await db.insert(pollOptions).values(
        parsed.data.options.map((label, idx) => ({
          pollId: poll.id,
          label,
          sortOrder: idx + 1,
        })),
      );

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'CREATE_POLL',
        targetType: 'poll',
        targetId: String(poll.id),
        summary: `Sondage créé : ${poll.title}`,
      });

      res.status(201).json({ poll });
    } catch (error) {
      console.error('Failed to create poll:', error);
      res.status(500).json({ error: 'Impossible de créer le sondage.' });
    }
  },
);

app.patch(
  '/api/admin/polls/:id',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const pollId = Number(req.params['id']);
      if (!Number.isInteger(pollId) || pollId <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }

      const schema = z.object({
        status: z.enum(['open', 'closed']).optional(),
        resultsPublished: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }

      const [updated] = await db
        .update(polls)
        .set(parsed.data)
        .where(eq(polls.id, pollId))
        .returning();

      res.json({ poll: updated });
    } catch (error) {
      console.error('Failed to update poll:', error);
      res.status(500).json({ error: 'Impossible de mettre à jour le scrutin.' });
    }
  },
);

// Publish News / Compte rendu / Event
app.post(
  '/api/admin/news',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        title: z.string().trim().min(5).max(200),
        category: z.enum(['actualite', 'annonce', 'compte_rendu', 'projet', 'evenement']),
        summary: z.string().trim().min(10).max(500),
        content: z.string().trim().min(20).max(10000),
        eventDate: z.string().trim().max(120).nullable().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Contenu d’actualité invalide.' });
        return;
      }

      const slugBase = parsed.data.title
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);
      const slug = `${slugBase}-${Date.now().toString(36)}`;

      const [article] = await db
        .insert(newsArticles)
        .values({
          slug,
          title: parsed.data.title,
          category: parsed.data.category,
          summary: parsed.data.summary,
          content: parsed.data.content,
          eventDate: parsed.data.eventDate || null,
          isPublished: true,
          authorName: req.dbUser!.displayName,
        })
        .returning();

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'PUBLISH_NEWS',
        targetType: 'news',
        targetId: String(article.id),
        summary: `Publication : ${article.title}`,
      });

      res.status(201).json({ article });
    } catch (error) {
      console.error('Failed to publish news:', error);
      res.status(500).json({ error: 'Impossible de publier l’article.' });
    }
  },
);

app.delete(
  '/api/admin/news/:id',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      await db.delete(newsArticles).where(eq(newsArticles.id, id));
      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'DELETE_NEWS',
        targetType: 'news',
        targetId: String(id),
        summary: `Suppression de l’article #${id}`,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete news:', error);
      res.status(500).json({ error: 'Impossible de supprimer cet article.' });
    }
  },
);

// Update Appointment & Contact Message
app.patch(
  '/api/admin/appointments/:id',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const schema = z.object({
        status: z.enum(['demande', 'confirme', 'termine', 'annule']),
        delegateNotes: z.string().trim().max(1000).nullable().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Données invalides.' });
        return;
      }

      const [updated] = await db
        .update(appointments)
        .set({
          status: parsed.data.status,
          delegateNotes: parsed.data.delegateNotes ?? null,
        })
        .where(eq(appointments.id, id))
        .returning();

      if (updated?.requesterUserId) {
        await db.insert(notifications).values({
          userId: updated.requesterUserId,
          title: 'Mise à jour de votre rendez-vous',
          body: `Votre demande de rendez-vous « ${updated.subject} » est désormais : ${updated.status}.`,
          linkPath: '/espace-etudiant',
        });
      }

      res.json({ appointment: updated });
    } catch (error) {
      console.error('Failed to update appointment:', error);
      res.status(500).json({ error: 'Impossible de mettre à jour le rendez-vous.' });
    }
  },
);

app.patch(
  '/api/admin/messages/:id',
  requireAuth,
  requireRole(['delegate', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const schema = z.object({
        status: z.enum(['nouveau', 'lu', 'repondu']),
        replyText: z.string().trim().max(3000).nullable().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Données invalides.' });
        return;
      }

      const [updated] = await db
        .update(delegateMessages)
        .set({
          status: parsed.data.status,
          replyText: parsed.data.replyText ?? null,
        })
        .where(eq(delegateMessages.id, id))
        .returning();

      if (updated?.senderUserId && parsed.data.replyText) {
        await db.insert(notifications).values({
          userId: updated.senderUserId,
          title: 'Réponse à votre message aux délégués',
          body: `Les délégués ont répondu à « ${updated.subject} ».`,
          linkPath: '/espace-etudiant',
        });
      }

      res.json({ message: updated });
    } catch (error) {
      console.error('Failed to update contact message:', error);
      res.status(500).json({ error: 'Impossible de répondre au message.' });
    }
  },
);

// Admin-only Role Management (least privilege)
app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const targetUserId = Number(req.params['id']);
      if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
        res.status(400).json({ error: 'Utilisateur invalide.' });
        return;
      }

      const schema = z.object({
        role: z.enum(['student', 'delegate', 'admin']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Rôle invalide.' });
        return;
      }

      if (targetUserId === req.dbUser!.id && parsed.data.role !== 'admin') {
        res.status(400).json({ error: 'Vous ne pouvez pas retirer votre propre rôle administrateur.' });
        return;
      }

      const [updated] = await db
        .update(users)
        .set({ role: parsed.data.role, updatedAt: new Date() })
        .where(eq(users.id, targetUserId))
        .returning({
          id: users.id,
          email: users.email,
          displayName: users.displayName,
          role: users.role,
        });

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'CHANGE_USER_ROLE',
        targetType: 'user',
        targetId: String(targetUserId),
        summary: `Rôle modifié vers ${parsed.data.role} pour utilisateur #${targetUserId}`,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Failed to update user role:', error);
      res.status(500).json({ error: 'Impossible de modifier le rôle utilisateur.' });
    }
  },
);

// Serve uploaded delegate photos safely
const DELEGATE_PHOTOS_DIR = path.resolve(UPLOADS_DIR, 'delegates');
fs.mkdirSync(DELEGATE_PHOTOS_DIR, { recursive: true });

app.get('/api/delegate-photos/:filename', (req, res) => {
  try {
    const filename = sanitizeFilename(req.params['filename'] || '');
    const fullPath = resolveSafeStoragePath(DELEGATE_PHOTOS_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Photo introuvable.' });
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.setHeader('Content-Type', ext === '.png' ? 'image/png' : 'image/jpeg');
    fs.createReadStream(fullPath).pipe(res);
  } catch {
    res.status(400).json({ error: 'Chemin de photo invalide.' });
  }
});

const delegateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Nom complet requis.').max(120),
  campusLogin: z.string().trim().min(2, 'Login campus requis.').max(40),
  cohort: z.string().trim().min(2).max(60).default('Promo 2025'),
  roleTitle: z.string().trim().min(2).max(120),
  specialty: z.string().trim().min(2).max(140),
  bio: z.string().trim().min(10, 'La biographie doit contenir au moins 10 caractères.').max(1500),
  officeHours: z.string().trim().min(2).max(140),
  photoUrl: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().default(true),
  displayOrder: z.number().int().min(0).max(999).default(0),
  photoUpload: z
    .object({
      name: z.string().min(1).max(160),
      mimeType: z.enum(['image/png', 'image/jpeg']),
      base64Content: z.string().min(1),
    })
    .optional(),
});

function saveDelegatePhotoUpload(photoUpload: {
  name: string;
  mimeType: 'image/png' | 'image/jpeg';
  base64Content: string;
}): string {
  const buffer = Buffer.from(photoUpload.base64Content, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
    throw new Error('La photo doit faire moins de 5 Mo.');
  }
  const ext = photoUpload.mimeType === 'image/png' ? '.png' : '.jpg';
  const safeBase = sanitizeFilename(path.parse(photoUpload.name).name);
  const filename = `${crypto.randomUUID()}_${safeBase}${ext}`;
  const fullPath = resolveSafeStoragePath(DELEGATE_PHOTOS_DIR, filename);
  fs.writeFileSync(fullPath, buffer);
  return `/api/delegate-photos/${filename}`;
}

// Admin-only Delegate Profile Management (Create, Update, Delete)
app.post(
  '/api/admin/delegates',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const parsed = delegateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
        return;
      }

      const data = parsed.data;
      let finalPhotoUrl: string | null = data.photoUrl || null;
      if (finalPhotoUrl && !isSafeHttpUrl(finalPhotoUrl)) {
        res.status(400).json({ error: 'URL de photo invalide.' });
        return;
      }
      if (data.photoUpload) {
        finalPhotoUrl = saveDelegatePhotoUpload(data.photoUpload);
      }

      const [created] = await db
        .insert(delegateProfiles)
        .values({
          fullName: data.fullName,
          campusLogin: data.campusLogin,
          cohort: data.cohort,
          roleTitle: data.roleTitle,
          specialty: data.specialty,
          bio: data.bio,
          officeHours: data.officeHours,
          photoUrl: finalPhotoUrl,
          isActive: data.isActive,
          displayOrder: data.displayOrder,
        })
        .returning();

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'CREATE_DELEGATE',
        targetType: 'delegate_profile',
        targetId: String(created.id),
        summary: `Ajout du délégué ${created.fullName} (${created.campusLogin})`,
      });

      res.status(201).json({ delegate: created });
    } catch (error) {
      console.error('Failed to create delegate profile:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Impossible d’ajouter le délégué.',
      });
    }
  },
);

app.patch(
  '/api/admin/delegates/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const delegateId = Number(req.params['id']);
      if (!Number.isInteger(delegateId) || delegateId <= 0) {
        res.status(400).json({ error: 'Identifiant de délégué invalide.' });
        return;
      }

      const parsed = delegateProfileSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(delegateProfiles)
        .where(eq(delegateProfiles.id, delegateId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Profil délégué introuvable.' });
        return;
      }

      const data = parsed.data;
      let finalPhotoUrl =
        data.photoUrl !== undefined ? data.photoUrl || null : existing.photoUrl;
      if (finalPhotoUrl && !isSafeHttpUrl(finalPhotoUrl)) {
        res.status(400).json({ error: 'URL de photo invalide.' });
        return;
      }
      if (data.photoUpload) {
        finalPhotoUrl = saveDelegatePhotoUpload(data.photoUpload);
      }

      const [updated] = await db
        .update(delegateProfiles)
        .set({
          fullName: data.fullName ?? existing.fullName,
          campusLogin: data.campusLogin ?? existing.campusLogin,
          cohort: data.cohort ?? existing.cohort,
          roleTitle: data.roleTitle ?? existing.roleTitle,
          specialty: data.specialty ?? existing.specialty,
          bio: data.bio ?? existing.bio,
          officeHours: data.officeHours ?? existing.officeHours,
          photoUrl: finalPhotoUrl,
          isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
          displayOrder: data.displayOrder !== undefined ? data.displayOrder : existing.displayOrder,
        })
        .where(eq(delegateProfiles.id, delegateId))
        .returning();

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'UPDATE_DELEGATE',
        targetType: 'delegate_profile',
        targetId: String(delegateId),
        summary: `Mise à jour du délégué ${updated.fullName} (actif=${updated.isActive})`,
      });

      res.json({ delegate: updated });
    } catch (error) {
      console.error('Failed to update delegate profile:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Impossible de modifier le délégué.',
      });
    }
  },
);

app.delete(
  '/api/admin/delegates/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const delegateId = Number(req.params['id']);
      if (!Number.isInteger(delegateId) || delegateId <= 0) {
        res.status(400).json({ error: 'Identifiant de délégué invalide.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(delegateProfiles)
        .where(eq(delegateProfiles.id, delegateId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Profil délégué introuvable.' });
        return;
      }

      await db.delete(delegateProfiles).where(eq(delegateProfiles.id, delegateId));

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'DELETE_DELEGATE',
        targetType: 'delegate_profile',
        targetId: String(delegateId),
        summary: `Suppression du profil délégué ${existing.fullName}`,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete delegate profile:', error);
      res.status(500).json({ error: 'Impossible de supprimer le profil délégué.' });
    }
  },
);

// Admin-only Role Invites (easily add admins & delegates by email even before first sign-in)
app.post(
  '/api/admin/role-invites',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        email: z.string().trim().email('Adresse email invalide.'),
        displayName: z.string().trim().max(100).optional(),
        role: z.enum(['student', 'delegate', 'admin']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
        return;
      }

      const emailLower = parsed.data.email.toLowerCase();
      const [existingUser] = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${emailLower}`)
        .limit(1);

      if (existingUser) {
        if (existingUser.id === req.dbUser!.id && parsed.data.role !== 'admin') {
          res.status(400).json({ error: 'Vous ne pouvez pas retirer votre propre rôle administrateur.' });
          return;
        }
        const [updated] = await db
          .update(users)
          .set({
            role: parsed.data.role,
            displayName: parsed.data.displayName?.trim() || existingUser.displayName,
            updatedAt: new Date(),
          })
          .where(eq(users.id, existingUser.id))
          .returning({
            id: users.id,
            email: users.email,
            displayName: users.displayName,
            role: users.role,
          });

        await recordAuditLog({
          actorUserId: req.dbUser!.id,
          actorRole: req.dbUser!.role,
          action: 'ASSIGN_ROLE_BY_EMAIL',
          targetType: 'user',
          targetId: String(existingUser.id),
          summary: `Attribution immédiate du rôle ${parsed.data.role} à ${emailLower}`,
        });

        res.status(200).json({ mode: 'updated_user', user: updated });
        return;
      }

      const [invite] = await db
        .insert(roleInvites)
        .values({
          email: emailLower,
          displayName: parsed.data.displayName?.trim() || '',
          role: parsed.data.role,
          addedByUserId: req.dbUser!.id,
        })
        .onConflictDoUpdate({
          target: roleInvites.email,
          set: {
            role: parsed.data.role,
            displayName: parsed.data.displayName?.trim() || '',
            addedByUserId: req.dbUser!.id,
          },
        })
        .returning();

      await recordAuditLog({
        actorUserId: req.dbUser!.id,
        actorRole: req.dbUser!.role,
        action: 'CREATE_ROLE_INVITE',
        targetType: 'role_invite',
        targetId: String(invite.id),
        summary: `Pré-attribution du rôle ${parsed.data.role} à ${emailLower}`,
      });

      res.status(201).json({ mode: 'created_invite', invite });
    } catch (error) {
      console.error('Failed to assign role invite:', error);
      res.status(500).json({ error: 'Impossible d’enregistrer cette attribution de rôle.' });
    }
  },
);

app.delete(
  '/api/admin/role-invites/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      await db.delete(roleInvites).where(eq(roleInvites.id, id));
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete role invite:', error);
      res.status(500).json({ error: 'Impossible de supprimer l’invitation.' });
    }
  },
);

// Internal Direct Messaging System (1-to-1 between authenticated users)
app.get('/api/direct-messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const isStaff = me.role === 'delegate' || me.role === 'admin';

    const [allUsersRows, msgRows] = await Promise.all([
      db
        .select({
          id: users.id,
          displayName: users.displayName,
          campusLogin: users.campusLogin,
          role: users.role,
          email: users.email,
        })
        .from(users)
        .orderBy(users.displayName),
      db
        .select()
        .from(directMessages)
        .where(
          or(
            eq(directMessages.senderUserId, me.id),
            eq(directMessages.recipientUserId, me.id),
          ),
        )
        .orderBy(directMessages.createdAt),
    ]);

    const userMap = Object.fromEntries(allUsersRows.map((u) => [u.id, u]));

    // Students can message delegates/admins or anyone they already have a thread with;
    // Delegates/admins can message any registered member directly.
    const threadCounterparts = new Set<number>();
    for (const m of msgRows) {
      threadCounterparts.add(m.senderUserId === me.id ? m.recipientUserId : m.senderUserId);
    }

    const contacts = allUsersRows
      .filter((u) => u.id !== me.id)
      .filter((u) => isStaff || u.role !== 'student' || threadCounterparts.has(u.id))
      .map((u) => ({
        id: u.id,
        displayName: u.displayName,
        campusLogin: u.campusLogin,
        role: u.role,
        email: isStaff ? u.email : undefined,
      }));

    const messages = msgRows.map((m) => ({
      id: m.id,
      senderUserId: m.senderUserId,
      recipientUserId: m.recipientUserId,
      senderName: userMap[m.senderUserId]?.displayName || `Membre #${m.senderUserId}`,
      senderRole: userMap[m.senderUserId]?.role || 'student',
      recipientName: userMap[m.recipientUserId]?.displayName || `Membre #${m.recipientUserId}`,
      recipientRole: userMap[m.recipientUserId]?.role || 'student',
      subject: m.subject,
      body: m.body,
      isRead: m.isRead,
      createdAt: m.createdAt,
    }));

    const unreadCount = msgRows.filter((m) => m.recipientUserId === me.id && !m.isRead).length;

    res.json({ contacts, messages, unreadCount });
  } catch (error) {
    console.error('Failed to load direct messages:', error);
    res.status(500).json({ error: 'Impossible de charger la messagerie directe.' });
  }
});

app.post('/api/direct-messages', contactLimiter, requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.dbUser!;
    const schema = z.object({
      recipientUserId: z.number().int().positive(),
      subject: z.string().trim().min(2, 'Objet requis.').max(180),
      body: z.string().trim().min(2, 'Message requis.').max(4000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Message invalide.' });
      return;
    }

    if (parsed.data.recipientUserId === me.id) {
      res.status(400).json({ error: 'Vous ne pouvez pas vous envoyer un message à vous-même.' });
      return;
    }

    const [recipient] = await db
      .select()
      .from(users)
      .where(eq(users.id, parsed.data.recipientUserId))
      .limit(1);

    if (!recipient) {
      res.status(404).json({ error: 'Destinataire introuvable.' });
      return;
    }

    const [created] = await db
      .insert(directMessages)
      .values({
        senderUserId: me.id,
        recipientUserId: recipient.id,
        subject: parsed.data.subject,
        body: parsed.data.body,
        isRead: false,
      })
      .returning();

    await db.insert(notifications).values({
      userId: recipient.id,
      title: `Message direct de ${me.displayName}`,
      body: `${parsed.data.subject} — ${parsed.data.body.slice(0, 120)}`,
      linkPath: '/espace-etudiant',
    });

    res.status(201).json({
      message: {
        ...created,
        senderName: me.displayName,
        senderRole: me.role,
        recipientName: recipient.displayName,
        recipientRole: recipient.role,
      },
    });
  } catch (error) {
    console.error('Failed to send direct message:', error);
    res.status(500).json({ error: 'Impossible d’envoyer le message.' });
  }
});

app.post('/api/direct-messages/mark-read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ counterpartUserId: z.number().int().positive() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Paramètre invalide.' });
      return;
    }

    await db
      .update(directMessages)
      .set({ isRead: true })
      .where(
        and(
          eq(directMessages.recipientUserId, req.dbUser!.id),
          eq(directMessages.senderUserId, parsed.data.counterpartUserId),
        ),
      );

    res.json({ ok: true });
  } catch (error) {
    console.error('Failed to mark direct messages read:', error);
    res.status(500).json({ error: 'Impossible de marquer les messages comme lus.' });
  }
});

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`42 Agora server running on http://0.0.0.0:${PORT}`);
  });
}

if (process.env['NODE_ENV'] !== 'test') {
  startServer();
}
