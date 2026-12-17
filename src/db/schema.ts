import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Étudiant 42'),
  campusLogin: text('campus_login'),
  role: text('role').notNull().default('student'), // 'student' | 'delegate' | 'admin'
  anonymityDefault: boolean('anonymity_default').notNull().default(false),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
  dataRetentionAcceptedAt: timestamp('data_retention_accepted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const delegateProfiles = pgTable('delegate_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  fullName: text('full_name').notNull(),
  campusLogin: text('campus_login').notNull(),
  cohort: text('cohort').notNull().default('Promo 2025'),
  roleTitle: text('role_title').notNull().default('Délégué étudiant'),
  specialty: text('specialty').notNull().default('Vie étudiante & Pédagogie'),
  bio: text('bio').notNull(),
  photoUrl: text('photo_url'),
  officeHours: text('office_hours').notNull().default('Mardi & Jeudi · 14h–17h'),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const requestCategories = pgTable('request_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  labelFr: text('label_fr').notNull(),
  labelEn: text('label_en').notNull(),
  description: text('description').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const requests = pgTable('requests', {
  id: serial('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  trackingSecretHash: text('tracking_secret_hash'), // SHA-256 hash of anonymous secret code
  authorUserId: integer('author_user_id').references(() => users.id, { onDelete: 'set null' }), // ALWAYS NULL for anonymous requests
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  visibility: text('visibility').notNull().default('private'), // 'public' | 'private'
  title: text('title').notNull(),
  description: text('description').notNull(),
  publicTitle: text('public_title'),
  publicDescription: text('public_description'),
  categoryId: integer('category_id')
    .references(() => requestCategories.id)
    .notNull(),
  priority: text('priority').notNull().default('medium'), // 'low' | 'medium' | 'high' | 'urgent'
  status: text('status').notNull().default('nouvelle'), // 'nouvelle' | 'en_analyse' | 'transmise_bocal' | 'attente_reponse' | 'resolue' | 'cloturee'
  isPublicApproved: boolean('is_public_approved').notNull().default(false),
  moderationNotes: text('moderation_notes'),
  duplicateOfId: integer('duplicate_of_id'),
  assignedDelegateId: integer('assigned_delegate_id').references(() => delegateProfiles.id, {
    onDelete: 'set null',
  }),
  upvoteCount: integer('upvote_count').notNull().default(0),
  reportCount: integer('report_count').notNull().default(0),
  dataConsentAccepted: boolean('data_consent_accepted').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const requestUpvotes = pgTable(
  'request_upvotes',
  {
    id: serial('id').primaryKey(),
    requestId: integer('request_id')
      .references(() => requests.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('request_upvote_user_idx').on(table.requestId, table.userId)],
);

export const requestStatusHistory = pgTable('request_status_history', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull(),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  note: text('note').notNull(),
  changedByLabel: text('changed_by_label').notNull().default('Équipe des délégués'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const requestAttachments = pgTable('request_attachments', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storageKey: text('storage_key').notNull(),
  isPublic: boolean('is_public').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const requestMessages = pgTable('request_messages', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id')
    .references(() => requests.id, { onDelete: 'cascade' })
    .notNull(),
  senderRole: text('sender_role').notNull(), // 'student' | 'delegate' | 'admin'
  senderDisplayName: text('sender_display_name').notNull(),
  message: text('message').notNull(),
  isInternal: boolean('is_internal').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const officialQuestions = pgTable('official_questions', {
  id: serial('id').primaryKey(),
  requestId: integer('request_id').references(() => requests.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  categorySlug: text('category_slug').notNull().default('pedagogie'),
  studentQuestion: text('student_question').notNull(),
  delegateTransmissionNote: text('delegate_transmission_note').notNull(),
  transmittedByName: text('transmitted_by_name').notNull(),
  transmittedAt: timestamp('transmitted_at').defaultNow().notNull(),
  status: text('status').notNull().default('transmise'), // 'transmise' | 'en_cours' | 'repondue' | 'archivee'
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const officialResponses = pgTable('official_responses', {
  id: serial('id').primaryKey(),
  questionId: integer('question_id')
    .references(() => officialQuestions.id, { onDelete: 'cascade' })
    .notNull(),
  bocalResponseText: text('bocal_response_text').notNull(),
  responderRole: text('responder_role').notNull().default('Le Bocal — Administration 42 Paris'),
  actionTaken: text('action_taken').notNull().default(''),
  delegateCommentary: text('delegate_commentary').notNull().default(''),
  documentUrl: text('document_url'),
  documentLabel: text('document_label'),
  isAuthorizedForPublication: boolean('is_authorized_for_publication').notNull().default(false),
  authorizedAt: timestamp('authorized_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const polls = pgTable('polls', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  pollType: text('poll_type').notNull().default('poll'), // 'poll' | 'consultation' | 'vote'
  allowMultipleChoices: boolean('allow_multiple_choices').notNull().default(false),
  transparencyNotice: text('transparency_notice')
    .notNull()
    .default(
      'Votre identifiant étudiant est enregistré uniquement pour garantir un vote unique par personne ; seuls les totaux agrégés sont publiés.',
    ),
  closesAt: timestamp('closes_at').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'closed'
  resultsPublished: boolean('results_published').notNull().default(true),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pollOptions = pgTable('poll_options', {
  id: serial('id').primaryKey(),
  pollId: integer('poll_id')
    .references(() => polls.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const pollVotes = pgTable(
  'poll_votes',
  {
    id: serial('id').primaryKey(),
    pollId: integer('poll_id')
      .references(() => polls.id, { onDelete: 'cascade' })
      .notNull(),
    optionId: integer('option_id')
      .references(() => pollOptions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('poll_vote_unique_user_option_idx').on(table.pollId, table.userId, table.optionId)],
);

export const newsArticles = pgTable('news_articles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull().default('actualite'), // 'actualite' | 'annonce' | 'compte_rendu' | 'projet' | 'evenement'
  summary: text('summary').notNull(),
  content: text('content').notNull(),
  imageUrl: text('image_url'),
  eventDate: text('event_date'),
  isPublished: boolean('is_published').notNull().default(true),
  authorName: text('author_name').notNull().default('Équipe des délégués 42 Paris'),
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appointments = pgTable('appointments', {
  id: serial('id').primaryKey(),
  requesterUserId: integer('requester_user_id').references(() => users.id, { onDelete: 'set null' }),
  requesterName: text('requester_name').notNull(),
  requesterEmail: text('requester_email').notNull(),
  targetDelegateId: integer('target_delegate_id').references(() => delegateProfiles.id, {
    onDelete: 'set null',
  }),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  preferredSlot: text('preferred_slot').notNull(),
  status: text('status').notNull().default('demande'), // 'demande' | 'confirme' | 'termine' | 'annule'
  delegateNotes: text('delegate_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const delegateMessages = pgTable('delegate_messages', {
  id: serial('id').primaryKey(),
  senderUserId: integer('sender_user_id').references(() => users.id, { onDelete: 'set null' }),
  senderName: text('sender_name').notNull(),
  senderEmail: text('sender_email').notNull(),
  targetDelegateId: integer('target_delegate_id').references(() => delegateProfiles.id, {
    onDelete: 'set null',
  }),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  replyText: text('reply_text'),
  status: text('status').notNull().default('nouveau'), // 'nouveau' | 'lu' | 'repondu'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  linkPath: text('link_path').notNull().default('/espace-etudiant'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roleInvites = pgTable('role_invites', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('delegate'), // 'student' | 'delegate' | 'admin'
  addedByUserId: integer('added_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const directMessages = pgTable('direct_messages', {
  id: serial('id').primaryKey(),
  senderUserId: integer('sender_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recipientUserId: integer('recipient_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  requests: many(requests),
  notifications: many(notifications),
  appointments: many(appointments),
  pollVotes: many(pollVotes),
}));

export const requestsRelations = relations(requests, ({ one, many }) => ({
  author: one(users, {
    fields: [requests.authorUserId],
    references: [users.id],
  }),
  category: one(requestCategories, {
    fields: [requests.categoryId],
    references: [requestCategories.id],
  }),
  assignedDelegate: one(delegateProfiles, {
    fields: [requests.assignedDelegateId],
    references: [delegateProfiles.id],
  }),
  history: many(requestStatusHistory),
  attachments: many(requestAttachments),
  messages: many(requestMessages),
}));

export const requestStatusHistoryRelations = relations(requestStatusHistory, ({ one }) => ({
  request: one(requests, {
    fields: [requestStatusHistory.requestId],
    references: [requests.id],
  }),
}));

export const requestAttachmentsRelations = relations(requestAttachments, ({ one }) => ({
  request: one(requests, {
    fields: [requestAttachments.requestId],
    references: [requests.id],
  }),
}));

export const requestMessagesRelations = relations(requestMessages, ({ one }) => ({
  request: one(requests, {
    fields: [requestMessages.requestId],
    references: [requests.id],
  }),
}));

export const officialQuestionsRelations = relations(officialQuestions, ({ one, many }) => ({
  request: one(requests, {
    fields: [officialQuestions.requestId],
    references: [requests.id],
  }),
  responses: many(officialResponses),
}));

export const officialResponsesRelations = relations(officialResponses, ({ one }) => ({
  question: one(officialQuestions, {
    fields: [officialResponses.questionId],
    references: [officialQuestions.id],
  }),
}));

export const pollsRelations = relations(polls, ({ many }) => ({
  options: many(pollOptions),
  votes: many(pollVotes),
}));

export const pollOptionsRelations = relations(pollOptions, ({ one, many }) => ({
  poll: one(polls, {
    fields: [pollOptions.pollId],
    references: [polls.id],
  }),
  votes: many(pollVotes),
}));

export const pollVotesRelations = relations(pollVotes, ({ one }) => ({
  poll: one(polls, {
    fields: [pollVotes.pollId],
    references: [polls.id],
  }),
  option: one(pollOptions, {
    fields: [pollVotes.optionId],
    references: [pollOptions.id],
  }),
  user: one(users, {
    fields: [pollVotes.userId],
    references: [users.id],
  }),
}));
