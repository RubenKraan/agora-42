export type AppPage =
  | 'home'
  | 'submit'
  | 'requests'
  | 'bocal'
  | 'contact'
  | 'polls'
  | 'news'
  | 'student'
  | 'admin';

export type RequestStatus =
  | 'nouvelle'
  | 'en_analyse'
  | 'transmise_bocal'
  | 'attente_reponse'
  | 'resolue'
  | 'cloturee';

export type RequestPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  campusLogin: string | null;
  role: 'student' | 'delegate' | 'admin';
  anonymityDefault: boolean;
  notificationsEnabled: boolean;
  createdAt?: string;
}

export interface RequestCategory {
  id: number;
  slug: string;
  labelFr: string;
  labelEn: string;
  description: string;
}

export interface DelegateProfile {
  id: number;
  fullName: string;
  campusLogin: string;
  cohort: string;
  roleTitle: string;
  specialty: string;
  bio: string;
  photoUrl: string | null;
  officeHours: string;
  isActive?: boolean;
  displayOrder?: number;
}

export interface RequestHistoryItem {
  id: number;
  fromStatus: string | null;
  toStatus: string;
  note: string;
  changedByLabel: string;
  createdAt: string;
}

export interface RequestMessageItem {
  id: number;
  senderRole: string;
  senderDisplayName: string;
  message: string;
  isInternal: boolean;
  createdAt: string;
}

export interface RequestAttachmentItem {
  id: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  isPublic?: boolean;
}

export interface OfficialResponseItem {
  id: number;
  questionId: number;
  bocalResponseText: string;
  responderRole: string;
  actionTaken: string;
  delegateCommentary: string;
  documentUrl: string | null;
  documentLabel: string | null;
  isAuthorizedForPublication: boolean;
  authorizedAt: string | null;
}

export interface OfficialQuestionItem {
  id: number;
  requestId: number | null;
  title: string;
  categorySlug: string;
  studentQuestion: string;
  delegateTransmissionNote: string;
  transmittedByName: string;
  transmittedAt: string;
  status: string;
  isPublished: boolean;
  responses?: OfficialResponseItem[];
  officialResponse?: OfficialResponseItem | null;
}

export interface PublicRequestItem {
  id: number;
  trackingCode: string;
  title: string;
  description: string;
  category: RequestCategory | null;
  priority: RequestPriority;
  status: RequestStatus;
  isAnonymous: boolean;
  upvoteCount: number;
  hasUpvoted?: boolean;
  createdAt: string;
  updatedAt: string;
  history: RequestHistoryItem[];
  delegateComments: RequestMessageItem[];
  officialQuestion: OfficialQuestionItem | null;
  attachments: RequestAttachmentItem[];
}

export interface PollItem {
  id: number;
  title: string;
  description: string;
  pollType: 'poll' | 'consultation' | 'vote';
  allowMultipleChoices: boolean;
  transparencyNotice: string;
  closesAt: string;
  status: 'open' | 'closed';
  resultsPublished: boolean;
  totalVoters: number;
  userVotedOptionIds: number[];
  options: {
    id: number;
    label: string;
    voteCount: number | null;
  }[];
}

export interface NewsArticleItem {
  id: number;
  slug: string;
  title: string;
  category: 'actualite' | 'annonce' | 'compte_rendu' | 'projet' | 'evenement';
  summary: string;
  content: string;
  imageUrl: string | null;
  eventDate: string | null;
  authorName: string;
  publishedAt: string;
}

export const STATUS_LABELS: Record<RequestStatus, { fr: string; en: string }> = {
  nouvelle: { fr: 'Nouvelle', en: 'New' },
  en_analyse: { fr: 'En analyse', en: 'Under review' },
  transmise_bocal: { fr: 'Transmise au Bocal', en: 'Forwarded to Bocal' },
  attente_reponse: { fr: 'En attente de réponse', en: 'Awaiting response' },
  resolue: { fr: 'Résolue', en: 'Resolved' },
  cloturee: { fr: 'Clôturée', en: 'Closed' },
};

export const PRIORITY_LABELS: Record<RequestPriority, { fr: string; en: string }> = {
  low: { fr: 'Basse', en: 'Low' },
  medium: { fr: 'Normale', en: 'Normal' },
  high: { fr: 'Élevée', en: 'High' },
  urgent: { fr: 'Urgente', en: 'Urgent' },
};

export const NEWS_CATEGORY_LABELS: Record<NewsArticleItem['category'], { fr: string; en: string }> = {
  actualite: { fr: 'Actualité', en: 'News' },
  annonce: { fr: 'Annonce', en: 'Announcement' },
  compte_rendu: { fr: 'Compte rendu', en: 'Meeting minutes' },
  projet: { fr: 'Projet', en: 'Project' },
  evenement: { fr: 'Événement', en: 'Event' },
};
