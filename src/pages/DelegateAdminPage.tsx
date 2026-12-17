import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  Lock,
  LogIn,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { DirectMessagingPanel } from '../components/DirectMessagingPanel';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type DelegateProfile,
  type NewsArticleItem,
  type OfficialQuestionItem,
  type RequestCategory,
  type RequestPriority,
  type RequestStatus,
  type UserProfile,
} from '../types';

interface DelegateAdminPageProps {
  user: UserProfile | null;
  onSignIn: () => void;
  initialTab?: 'requests' | 'delegates';
}

interface AdminRequestRow {
  id: number;
  trackingCode: string;
  isAnonymous: boolean;
  authorSummary: string;
  visibility: 'public' | 'private';
  title: string;
  description: string;
  publicTitle: string | null;
  publicDescription: string | null;
  category: RequestCategory | null;
  priority: RequestPriority;
  status: RequestStatus;
  isPublicApproved: boolean;
  moderationNotes: string | null;
  duplicateOfId: number | null;
  assignedDelegateId: number | null;
  upvoteCount: number;
  reportCount: number;
  createdAt: string;
  updatedAt: string;
  history: { id: number; toStatus: string; note: string; changedByLabel: string; createdAt: string }[];
  messages: {
    id: number;
    senderRole: string;
    senderDisplayName: string;
    message: string;
    isInternal: boolean;
    createdAt: string;
  }[];
  attachments: { id: number; originalName: string; sizeBytes: number }[];
}

interface AdminOverviewData {
  requests: AdminRequestRow[];
  categories: RequestCategory[];
  delegates: DelegateProfile[];
  officialQuestions: OfficialQuestionItem[];
  polls: {
    id: number;
    title: string;
    pollType: string;
    status: 'open' | 'closed';
    closesAt: string;
    options: { id: number; label: string; voteCount: number }[];
  }[];
  news: NewsArticleItem[];
  appointments: {
    id: number;
    requesterName: string;
    requesterEmail: string;
    subject: string;
    message: string;
    preferredSlot: string;
    status: string;
    delegateNotes: string | null;
    createdAt: string;
  }[];
  contactMessages: {
    id: number;
    senderName: string;
    senderEmail: string;
    subject: string;
    body: string;
    replyText: string | null;
    status: string;
    createdAt: string;
  }[];
  auditLogs: {
    id: number;
    actorRole: string;
    action: string;
    summary: string;
    createdAt: string;
  }[];
  users: {
    id: number;
    email: string;
    displayName: string;
    role: 'student' | 'delegate' | 'admin';
  }[];
  roleInvites?: {
    id: number;
    email: string;
    displayName: string;
    role: 'student' | 'delegate' | 'admin';
    createdAt: string;
  }[];
}

export const DelegateAdminPage: React.FC<DelegateAdminPageProps> = ({
  user,
  onSignIn,
  initialTab,
}) => {
  const [tab, setTab] = useState<
    'requests' | 'delegates' | 'bocal' | 'polls' | 'news' | 'contacts' | 'direct' | 'governance'
  >(initialTab || 'requests');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Request triage selection
  const [reqFilterStatus, setReqFilterStatus] = useState('');
  const [reqOnlyPendingMod, setReqOnlyPendingMod] = useState(false);
  const [selectedReqId, setSelectedReqId] = useState<number | null>(null);

  // Request editor state
  const [editStatus, setEditStatus] = useState<RequestStatus>('nouvelle');
  const [editStatusNote, setEditStatusNote] = useState('');
  const [editPriority, setEditPriority] = useState<RequestPriority>('medium');
  const [editDelegateId, setEditDelegateId] = useState<string>('');
  const [editPublicTitle, setEditPublicTitle] = useState('');
  const [editPublicDesc, setEditPublicDesc] = useState('');
  const [editModNotes, setEditModNotes] = useState('');
  const [editPublicApproved, setEditPublicApproved] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentInternal, setCommentInternal] = useState(true);

  // Transmit to Bocal form
  const [transmitNote, setTransmitNote] = useState('');

  // Standalone Bocal question / response state
  const [bocalTitle, setBocalTitle] = useState('');
  const [bocalCategory, setBocalCategory] = useState('pedagogie');
  const [bocalStudentQ, setBocalStudentQ] = useState('');
  const [bocalTransNote, setBocalTransNote] = useState('');
  const [respQuestionId, setRespQuestionId] = useState<number | null>(null);
  const [respText, setRespText] = useState('');
  const [respAction, setRespAction] = useState('');
  const [respCommentary, setRespCommentary] = useState('');
  const [respAuthorized, setRespAuthorized] = useState(false);

  // Poll form state
  const [pollTitle, setPollTitle] = useState('');
  const [pollDesc, setPollDesc] = useState('');
  const [pollType, setPollType] = useState<'poll' | 'consultation' | 'vote'>('consultation');
  const [pollClosesAt, setPollClosesAt] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('Option 1\nOption 2\nOption 3');

  // News form & reader state
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<NewsArticleItem['category']>('actualite');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsEventDate, setNewsEventDate] = useState('');
  const [previewNewsArticle, setPreviewNewsArticle] = useState<NewsArticleItem | null>(null);
  const [confirmDeleteNewsId, setConfirmDeleteNewsId] = useState<number | null>(null);

  // Admin Role Invite state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'delegate' | 'admin' | 'student'>('delegate');
  const [inviteSaving, setInviteSaving] = useState(false);

  // Delegate Team Editor state (Admin)
  const [editingDelegateId, setEditingDelegateId] = useState<number | 'new' | null>(null);
  const [delFullName, setDelFullName] = useState('');
  const [delLogin, setDelLogin] = useState('');
  const [delCohort, setDelCohort] = useState('Promo 2025');
  const [delRoleTitle, setDelRoleTitle] = useState('');
  const [delSpecialty, setDelSpecialty] = useState('');
  const [delOfficeHours, setDelOfficeHours] = useState('');
  const [delBio, setDelBio] = useState('');
  const [delPhotoUrl, setDelPhotoUrl] = useState('');
  const [delIsActive, setDelIsActive] = useState(true);
  const [delOrder, setDelOrder] = useState(1);
  const [delPhotoUpload, setDelPhotoUpload] = useState<{
    name: string;
    mimeType: 'image/png' | 'image/jpeg';
    base64Content: string;
    previewUrl: string;
  } | null>(null);
  const [confirmDeleteDelegateId, setConfirmDeleteDelegateId] = useState<number | null>(null);
  const [delSaving, setDelSaving] = useState(false);

  const loadOverview = async () => {
    if (!user || (user.role !== 'delegate' && user.role !== 'admin')) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Accès refusé.');
      setData(json);
      if (json.requests?.length && !selectedReqId) {
        selectRequest(json.requests[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [user?.id, user?.role]);

  const selectRequest = (req: AdminRequestRow) => {
    setSelectedReqId(req.id);
    setEditStatus(req.status);
    setEditStatusNote('');
    setEditPriority(req.priority);
    setEditDelegateId(req.assignedDelegateId ? String(req.assignedDelegateId) : '');
    setEditPublicTitle(req.publicTitle || req.title);
    setEditPublicDesc(req.publicDescription || req.description);
    setEditModNotes(req.moderationNotes || '');
    setEditPublicApproved(req.isPublicApproved);
  };

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-5">
        <Lock className="w-10 h-10 text-[#00BABC] mx-auto" />
        <h1 className="font-display text-3xl font-bold">Administration des délégués</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Cet espace est protégé et réservé aux délégués étudiants et administrateurs.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-sm font-semibold cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>Se connecter avec Google</span>
        </button>
      </div>
    );
  }

  if (user.role !== 'delegate' && user.role !== 'admin') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 text-neutral-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold">Accès réservé aux délégués</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Votre compte ({user.email}) dispose actuellement du rôle <strong>{user.role}</strong>. Un
          administrateur doit vous attribuer le rôle <em>delegate</em> ou <em>admin</em> pour
          accéder au tableau de bord.
        </p>
      </div>
    );
  }

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const selectedRequest = data?.requests.find((r) => r.id === selectedReqId) ?? null;

  const filteredRequests = (data?.requests || []).filter((r) => {
    if (reqFilterStatus && r.status !== reqFilterStatus) return false;
    if (reqOnlyPendingMod && !(r.visibility === 'public' && !r.isPublicApproved)) return false;
    return true;
  });

  const handleSaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    setError(null);
    const res = await authFetch(`/api/admin/requests/${selectedRequest.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: editStatus,
        statusNote: editStatusNote.trim() || undefined,
        priority: editPriority,
        assignedDelegateId: editDelegateId ? Number(editDelegateId) : null,
        publicTitle: editPublicTitle,
        publicDescription: editPublicDesc,
        moderationNotes: editModNotes,
        isPublicApproved: selectedRequest.visibility === 'public' ? editPublicApproved : false,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Mise à jour refusée.');
      return;
    }
    showNotice(`Dossier ${selectedRequest.trackingCode} mis à jour.`);
    await loadOverview();
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || !commentText.trim()) return;
    const res = await authFetch(`/api/requests/${selectedRequest.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        message: commentText.trim(),
        isInternal: commentInternal,
      }),
    });
    if (res.ok) {
      setCommentText('');
      showNotice(commentInternal ? 'Note interne ajoutée.' : 'Commentaire publié sur le dossier.');
      await loadOverview();
    }
  };

  const handleTransmitToBocal = async () => {
    if (!selectedRequest || !transmitNote.trim()) return;
    const res = await authFetch(`/api/admin/requests/${selectedRequest.id}/transmit`, {
      method: 'POST',
      body: JSON.stringify({
        title: selectedRequest.publicTitle || selectedRequest.title,
        studentQuestion: selectedRequest.publicDescription || selectedRequest.description,
        delegateTransmissionNote: transmitNote.trim(),
        categorySlug: selectedRequest.category?.slug || 'pedagogie',
        isPublished: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Échec de transmission.');
      return;
    }
    setTransmitNote('');
    showNotice('Question transmise au Bocal et publiée dans l’espace Bocal.');
    await loadOverview();
  };

  const handleCreateBocalQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/bocal-questions', {
      method: 'POST',
      body: JSON.stringify({
        title: bocalTitle,
        categorySlug: bocalCategory,
        studentQuestion: bocalStudentQ,
        delegateTransmissionNote: bocalTransNote,
        isPublished: true,
      }),
    });
    if (res.ok) {
      setBocalTitle('');
      setBocalStudentQ('');
      setBocalTransNote('');
      showNotice('Question au Bocal créée.');
      await loadOverview();
    }
  };

  const handleSaveBocalResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!respQuestionId) return;
    const res = await authFetch(`/api/admin/bocal-questions/${respQuestionId}/response`, {
      method: 'POST',
      body: JSON.stringify({
        bocalResponseText: respText,
        actionTaken: respAction,
        delegateCommentary: respCommentary,
        isAuthorizedForPublication: respAuthorized,
      }),
    });
    if (res.ok) {
      setRespQuestionId(null);
      setRespText('');
      setRespAction('');
      setRespCommentary('');
      showNotice('Réponse officielle enregistrée.');
      await loadOverview();
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = pollOptionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await authFetch('/api/admin/polls', {
      method: 'POST',
      body: JSON.stringify({
        title: pollTitle,
        description: pollDesc,
        pollType,
        closesAt: pollClosesAt || new Date(Date.now() + 7 * 86400000).toISOString(),
        options,
      }),
    });
    if (res.ok) {
      setPollTitle('');
      setPollDesc('');
      showNotice('Sondage créé.');
      await loadOverview();
    }
  };

  const handleTogglePollStatus = async (pollId: number, current: 'open' | 'closed') => {
    await authFetch(`/api/admin/polls/${pollId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: current === 'open' ? 'closed' : 'open' }),
    });
    await loadOverview();
  };

  const handlePublishNews = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/news', {
      method: 'POST',
      body: JSON.stringify({
        title: newsTitle,
        category: newsCategory,
        summary: newsSummary,
        content: newsContent,
        eventDate: newsEventDate.trim() || null,
      }),
    });
    if (res.ok) {
      setNewsTitle('');
      setNewsSummary('');
      setNewsContent('');
      setNewsEventDate('');
      showNotice('Article publié.');
      await loadOverview();
    }
  };

  const handleDeleteNews = async (id: number) => {
    const res = await authFetch(`/api/admin/news/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setConfirmDeleteNewsId(null);
      if (previewNewsArticle?.id === id) setPreviewNewsArticle(null);
      showNotice('Article supprimé.');
      await loadOverview();
    }
  };

  const handleUpdateAppointment = async (id: number, status: string, notes?: string) => {
    await authFetch(`/api/admin/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, delegateNotes: notes || null }),
    });
    showNotice('Rendez-vous mis à jour.');
    await loadOverview();
  };

  const handleReplyMessage = async (id: number, replyText: string) => {
    if (!replyText.trim()) return;
    await authFetch(`/api/admin/messages/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'repondu', replyText: replyText.trim() }),
    });
    showNotice('Réponse enregistrée.');
    await loadOverview();
  };

  const handleChangeUserRole = async (targetId: number, role: 'student' | 'delegate' | 'admin') => {
    const res = await authFetch(`/api/admin/users/${targetId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      showNotice('Rôle mis à jour.');
      await loadOverview();
    }
  };

  const handleAddRoleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInviteSaving(true);
    try {
      const res = await authFetch('/api/admin/role-invites', {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail.trim(),
          displayName: inviteName.trim() || undefined,
          role: inviteRole,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Attribution impossible.');
      showNotice(
        json.mode === 'updated_user'
          ? `Rôle « ${inviteRole} » attribué immédiatement à ${inviteEmail.trim()}.`
          : `Rôle « ${inviteRole} » pré-attribué pour ${inviteEmail.trim()} (actif dès sa prochaine connexion).`,
      );
      setInviteEmail('');
      setInviteName('');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’attribution.');
    } finally {
      setInviteSaving(false);
    }
  };

  const handleDeleteRoleInvite = async (id: number) => {
    const res = await authFetch(`/api/admin/role-invites/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showNotice('Pré-attribution supprimée.');
      await loadOverview();
    }
  };

  const startCreateDelegate = () => {
    const maxOrder = (data?.delegates || []).reduce(
      (max, d) => Math.max(max, d.displayOrder ?? 0),
      0,
    );
    setEditingDelegateId('new');
    setDelFullName('');
    setDelLogin('');
    setDelCohort('Promo 2025');
    setDelRoleTitle('Délégué étudiant');
    setDelSpecialty('Vie étudiante & Pédagogie');
    setDelOfficeHours('Mardi · 14h00–17h00');
    setDelBio('');
    setDelPhotoUrl('/src/assets/images/delegate_claire_1797541599978.jpg');
    setDelIsActive(true);
    setDelOrder(maxOrder + 1);
    setDelPhotoUpload(null);
  };

  const startEditDelegate = (del: DelegateProfile) => {
    setEditingDelegateId(del.id);
    setDelFullName(del.fullName);
    setDelLogin(del.campusLogin);
    setDelCohort(del.cohort);
    setDelRoleTitle(del.roleTitle);
    setDelSpecialty(del.specialty);
    setDelOfficeHours(del.officeHours);
    setDelBio(del.bio);
    setDelPhotoUrl(del.photoUrl || '');
    setDelIsActive(del.isActive !== false);
    setDelOrder(del.displayOrder ?? 0);
    setDelPhotoUpload(null);
  };

  const handleDelegatePhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      setError('Seules les images PNG et JPEG sont acceptées pour les photos.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('La photo dépasse 5 Mo.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.split(',')[1] || '';
      setDelPhotoUpload({
        name: file.name,
        mimeType: file.type as 'image/png' | 'image/jpeg',
        base64Content: base64,
        previewUrl: result,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDelegate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDelegateId) return;
    setError(null);
    setDelSaving(true);
    try {
      const payload = {
        fullName: delFullName,
        campusLogin: delLogin,
        cohort: delCohort,
        roleTitle: delRoleTitle,
        specialty: delSpecialty,
        officeHours: delOfficeHours,
        bio: delBio,
        photoUrl: delPhotoUrl.trim() || null,
        isActive: delIsActive,
        displayOrder: Number(delOrder) || 0,
        photoUpload: delPhotoUpload
          ? {
              name: delPhotoUpload.name,
              mimeType: delPhotoUpload.mimeType,
              base64Content: delPhotoUpload.base64Content,
            }
          : undefined,
      };
      const isNew = editingDelegateId === 'new';
      const res = await authFetch(
        isNew ? '/api/admin/delegates' : `/api/admin/delegates/${editingDelegateId}`,
        {
          method: isNew ? 'POST' : 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Enregistrement impossible.');
      showNotice(isNew ? 'Délégué ajouté avec succès.' : 'Profil délégué mis à jour.');
      setEditingDelegateId(null);
      setDelPhotoUpload(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setDelSaving(false);
    }
  };

  const handleToggleDelegateActive = async (del: DelegateProfile) => {
    const res = await authFetch(`/api/admin/delegates/${del.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: del.isActive === false }),
    });
    if (res.ok) {
      showNotice(
        del.isActive === false
          ? `${del.fullName} est maintenant visible publiquement.`
          : `${del.fullName} est masqué du site public.`,
      );
      await loadOverview();
    }
  };

  const handleMoveDelegateOrder = async (del: DelegateProfile, delta: number) => {
    const nextOrder = Math.max(0, (del.displayOrder ?? 0) + delta);
    const res = await authFetch(`/api/admin/delegates/${del.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ displayOrder: nextOrder }),
    });
    if (res.ok) {
      await loadOverview();
    }
  };

  const handleDeleteDelegate = async (id: number) => {
    const res = await authFetch(`/api/admin/delegates/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setConfirmDeleteDelegateId(null);
      if (editingDelegateId === id) setEditingDelegateId(null);
      showNotice('Délégué supprimé.');
      await loadOverview();
    }
  };

  const generatePdfReport = () => {
    if (!data) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('42 Agora — Rapport de représentation étudiante', 14, 18);
    doc.setFontSize(10);
    doc.text(`Généré le ${new Date().toLocaleDateString('fr-FR')} par ${user.displayName}`, 14, 25);

    let y = 36;
    doc.setFontSize(12);
    doc.text(`Synthèse : ${data.requests.length} demandes · ${data.officialQuestions.length} questions au Bocal`, 14, y);
    y += 10;

    doc.setFontSize(10);
    for (const req of data.requests.slice(0, 15)) {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      const line = `[${req.trackingCode}] (${STATUS_LABELS[req.status]?.fr ?? req.status}) ${req.title}`;
      const wrapped = doc.splitTextToSize(line, 180);
      doc.text(wrapped, 14, y);
      y += wrapped.length * 5 + 3;
    }

    doc.save(`rapport-42-agora-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111111] dark:text-white">
            Administration des délégués
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Modération, transmission au Bocal, consultations et rapports · Rôle actif :{' '}
            <span className="font-semibold text-[#008688] dark:text-[#00BABC]">{user.role}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={generatePdfReport}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00BABC] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Générer un rapport PDF</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-[#F5F5F5] dark:bg-[#1E1E1E]">
        {[
          { key: 'requests', label: `Demandes (${data?.requests.length ?? 0})` },
          { key: 'delegates', label: `Délégués (${data?.delegates.length ?? 0})` },
          { key: 'bocal', label: `Bocal (${data?.officialQuestions.length ?? 0})` },
          { key: 'polls', label: 'Sondages' },
          { key: 'news', label: `Actualités (${data?.news.length ?? 0})` },
          { key: 'contacts', label: 'Messages & RDV' },
          { key: 'direct', label: 'Messagerie interne' },
          { key: 'governance', label: 'Audit & Rôles' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              tab === t.key
                ? 'bg-white dark:bg-[#111111] text-[#111111] dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-md border border-[#00BABC] bg-[#00BABC]/10 text-sm font-medium flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-[#00BABC]" />
          <span>{notice}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="h-64 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] animate-pulse" />
      ) : null}

      {/* TAB 1: Requests & Moderation */}
      {data && tab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left List */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={reqFilterStatus}
                onChange={(e) => setReqFilterStatus(e.target.value)}
                className="px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs"
              >
                <option value="">Tous statuts</option>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.fr}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={reqOnlyPendingMod}
                  onChange={(e) => setReqOnlyPendingMod(e.target.checked)}
                  className="accent-[#00BABC]"
                />
                <span>En attente de modération</span>
              </label>
            </div>

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-[#1E1E1E] max-h-[700px] overflow-y-auto">
              {filteredRequests.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => selectRequest(r)}
                  className={`w-full text-left p-4 space-y-1.5 hover:bg-[#F5F5F5] dark:hover:bg-[#111111] cursor-pointer transition-colors ${
                    selectedReqId === r.id ? 'bg-[#F5F5F5] dark:bg-[#111111]' : ''
                  }`}
                >
                  <div className="flex justify-between text-[11px] font-mono-tabular text-neutral-500">
                    <span>
                      {r.trackingCode} · {r.isAnonymous ? 'Anonyme' : 'Identifiée'}
                    </span>
                    <span className="font-semibold text-[#008688] dark:text-[#00BABC]">
                      {STATUS_LABELS[r.status]?.fr}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-[#111111] dark:text-white">
                    {r.title}
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    {r.visibility === 'public'
                      ? r.isPublicApproved
                        ? 'Publique approuvée'
                        : 'À modérer avant publication'
                      : 'Confidentielle'}
                    {r.reportCount > 0 ? ` · ${r.reportCount} signalement(s)` : ''}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right Detail & Moderation */}
          <div className="lg:col-span-7">
            {!selectedRequest ? (
              <div className="p-8 rounded-lg border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500">
                Sélectionnez une demande à gauche pour la traiter.
              </div>
            ) : (
              <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-6">
                <div className="space-y-1 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                  <div className="text-xs font-mono-tabular text-neutral-500">
                    {selectedRequest.trackingCode} · Auteur : {selectedRequest.authorSummary}
                  </div>
                  <h2 className="font-display text-xl font-bold">{selectedRequest.title}</h2>
                  <p className="text-sm text-neutral-700 dark:text-neutral-300 pt-1 whitespace-pre-line">
                    {selectedRequest.description}
                  </p>
                </div>

                <form onSubmit={handleSaveRequest} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Statut</label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as RequestStatus)}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                      >
                        {Object.entries(STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.fr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Priorité</label>
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as RequestPriority)}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                      >
                        {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.fr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Délégué assigné</label>
                      <select
                        value={editDelegateId}
                        onChange={(e) => setEditDelegateId(e.target.value)}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                      >
                        <option value="">Non assigné</option>
                        {data.delegates.map((d) => (
                          <option key={d.id} value={String(d.id)}>
                            {d.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Note d’historique (si changement de statut)
                    </label>
                    <input
                      type="text"
                      value={editStatusNote}
                      onChange={(e) => setEditStatusNote(e.target.value)}
                      placeholder="Ex. Point inscrit à l’ordre du jour de jeudi"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                  </div>

                  {selectedRequest.visibility === 'public' && (
                    <div className="p-4 rounded-md bg-[#F5F5F5] dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800 space-y-3">
                      <div className="text-xs font-bold">
                        Modération & Anonymisation avant publication publique
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Titre public validé</label>
                        <input
                          type="text"
                          value={editPublicTitle}
                          onChange={(e) => setEditPublicTitle(e.target.value)}
                          className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Description publique (sans données personnelles)
                        </label>
                        <textarea
                          rows={3}
                          value={editPublicDesc}
                          onChange={(e) => setEditPublicDesc(e.target.value)}
                          className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editPublicApproved}
                          onChange={(e) => setEditPublicApproved(e.target.checked)}
                          className="accent-[#00BABC]"
                        />
                        <span>Autoriser la publication publique sur la page Suivi</span>
                      </label>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold mb-1">Notes internes de modération</label>
                    <input
                      type="text"
                      value={editModNotes}
                      onChange={(e) => setEditModNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    className="px-5 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
                  >
                    Enregistrer les modifications
                  </button>
                </form>

                {/* Transmit to Bocal */}
                <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                  <div className="text-xs font-bold">Transmettre officiellement au Bocal</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={transmitNote}
                      onChange={(e) => setTransmitNote(e.target.value)}
                      placeholder="Note de transmission des délégués…"
                      className="flex-1 px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleTransmitToBocal}
                      className="px-4 py-2 rounded bg-[#111111] text-white dark:bg-neutral-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Transmettre au Bocal
                    </button>
                  </div>
                </div>

                {/* Internal & Public Comments */}
                <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                  <div className="text-xs font-bold">Commentaires (internes & étudiants)</div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {selectedRequest.messages.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded bg-[#F5F5F5] dark:bg-[#111111] text-xs space-y-1"
                      >
                        <div className="flex justify-between font-semibold">
                          <span>
                            {m.senderDisplayName}{' '}
                            {m.isInternal ? '(Interne délégués)' : '(Visible étudiant)'}
                          </span>
                          <span className="font-mono-tabular text-neutral-500">
                            {new Date(m.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                        <p>{m.message}</p>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handlePostComment} className="space-y-2">
                    <div className="flex items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={commentInternal}
                          onChange={() => setCommentInternal(true)}
                          className="accent-[#00BABC]"
                        />
                        <span>Note interne délégués</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={!commentInternal}
                          onChange={() => setCommentInternal(false)}
                          className="accent-[#00BABC]"
                        />
                        <span>Commentaire visible sur le dossier</span>
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Écrire un commentaire…"
                        className="flex-1 px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-4 py-2 rounded bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Ajouter</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Official Bocal Q&A */}
      {data && tab === 'bocal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleCreateBocalQuestion}
              className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold">Nouvelle question au Bocal</h2>
              <input
                type="text"
                required
                value={bocalTitle}
                onChange={(e) => setBocalTitle(e.target.value)}
                placeholder="Titre de la question"
                className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
              />
              <select
                value={bocalCategory}
                onChange={(e) => setBocalCategory(e.target.value)}
                className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
              >
                {data.categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.labelFr}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                required
                value={bocalStudentQ}
                onChange={(e) => setBocalStudentQ(e.target.value)}
                placeholder="Question étudiante formulée"
                className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
              />
              <textarea
                rows={2}
                required
                value={bocalTransNote}
                onChange={(e) => setBocalTransNote(e.target.value)}
                placeholder="Contexte de transmission par les délégués"
                className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
              >
                Enregistrer la question
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {data.officialQuestions.map((q) => (
              <div
                key={q.id}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-5 space-y-3"
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="text-xs font-mono-tabular text-neutral-500">
                      #{q.id} · {q.status}
                    </div>
                    <h3 className="font-display text-base font-bold">{q.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRespQuestionId(respQuestionId === q.id ? null : q.id)}
                    className="text-xs font-semibold text-[#008688] dark:text-[#00BABC] cursor-pointer"
                  >
                    Enregistrer une réponse
                  </button>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">{q.studentQuestion}</p>

                {respQuestionId === q.id && (
                  <form
                    onSubmit={handleSaveBocalResponse}
                    className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3"
                  >
                    <textarea
                      rows={3}
                      required
                      value={respText}
                      onChange={(e) => setRespText(e.target.value)}
                      placeholder="Réponse officielle reçue du Bocal"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                    <input
                      type="text"
                      value={respAction}
                      onChange={(e) => setRespAction(e.target.value)}
                      placeholder="Actions entreprises"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                    <input
                      type="text"
                      value={respCommentary}
                      onChange={(e) => setRespCommentary(e.target.value)}
                      placeholder="Commentaire des délégués"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={respAuthorized}
                        onChange={(e) => setRespAuthorized(e.target.checked)}
                        className="accent-[#00BABC]"
                      />
                      <span>Autoriser la publication publique de cette réponse</span>
                    </label>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
                    >
                      Valider la réponse
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Polls */}
      {data && tab === 'polls' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleCreatePoll}
            className="lg:col-span-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold">Créer un sondage / vote</h2>
            <input
              type="text"
              required
              value={pollTitle}
              onChange={(e) => setPollTitle(e.target.value)}
              placeholder="Question du sondage"
              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
            <textarea
              rows={2}
              required
              value={pollDesc}
              onChange={(e) => setPollDesc(e.target.value)}
              placeholder="Description et contexte"
              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={pollType}
                onChange={(e) => setPollType(e.target.value as 'poll' | 'consultation' | 'vote')}
                className="px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
              >
                <option value="poll">Sondage</option>
                <option value="consultation">Consultation</option>
                <option value="vote">Vote</option>
              </select>
              <input
                type="date"
                required
                value={pollClosesAt}
                onChange={(e) => setPollClosesAt(e.target.value)}
                className="px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Options (1 par ligne)</label>
              <textarea
                rows={4}
                required
                value={pollOptionsText}
                onChange={(e) => setPollOptionsText(e.target.value)}
                className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
            >
              Publier le scrutin
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {data.polls.map((p) => (
              <div
                key={p.id}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-5 space-y-3"
              >
                <div className="flex justify-between items-center">
                  <h3 className="font-display text-base font-bold">{p.title}</h3>
                  <button
                    type="button"
                    onClick={() => handleTogglePollStatus(p.id, p.status)}
                    className="px-3 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-semibold cursor-pointer"
                  >
                    {p.status === 'open' ? 'Clôturer' : 'Rouvrir'}
                  </button>
                </div>
                <div className="space-y-1 text-xs">
                  {p.options.map((o) => (
                    <div key={o.id} className="flex justify-between font-mono-tabular">
                      <span>{o.label}</span>
                      <span>{o.voteCount} vote(s)</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: News */}
      {data && tab === 'news' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handlePublishNews}
            className="lg:col-span-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold">Publier une actualité</h2>
            <input
              type="text"
              required
              value={newsTitle}
              onChange={(e) => setNewsTitle(e.target.value)}
              placeholder="Titre"
              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
            <select
              value={newsCategory}
              onChange={(e) => setNewsCategory(e.target.value as NewsArticleItem['category'])}
              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            >
              <option value="actualite">Actualité</option>
              <option value="annonce">Annonce</option>
              <option value="compte_rendu">Compte rendu</option>
              <option value="projet">Projet</option>
              <option value="evenement">Événement</option>
            </select>
            <input
              type="text"
              value={newsEventDate}
              onChange={(e) => setNewsEventDate(e.target.value)}
              placeholder="Date d’événement (facultatif)"
              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
            <textarea
              rows={2}
              required
              value={newsSummary}
              onChange={(e) => setNewsSummary(e.target.value)}
              placeholder="Résumé court"
              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
            <textarea
              rows={5}
              required
              value={newsContent}
              onChange={(e) => setNewsContent(e.target.value)}
              placeholder="Contenu complet de l’article"
              className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
            >
              Publier
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {previewNewsArticle && (
              <article className="rounded-lg border border-[#00BABC] bg-white dark:bg-[#1E1E1E] p-6 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
                  <div className="text-xs font-mono-tabular text-[#008688] dark:text-[#00BABC]">
                    {previewNewsArticle.category} ·{' '}
                    {new Date(previewNewsArticle.publishedAt).toLocaleDateString('fr-FR')} ·{' '}
                    {previewNewsArticle.authorName}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewNewsArticle(null)}
                    className="text-xs font-semibold text-neutral-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
                  >
                    Fermer ×
                  </button>
                </div>
                <h3 className="font-display text-xl font-bold text-[#111111] dark:text-white">
                  {previewNewsArticle.title}
                </h3>
                <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  {previewNewsArticle.summary}
                </p>
                <div className="text-xs sm:text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed whitespace-pre-line pt-1">
                  {previewNewsArticle.content}
                </div>
              </article>
            )}

            {data.news.map((n) => (
              <div
                key={n.id}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono-tabular text-neutral-500">
                    {n.category} · {new Date(n.publishedAt).toLocaleDateString('fr-FR')} · {n.authorName}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewNewsArticle(previewNewsArticle?.id === n.id ? null : n)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00BABC] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{previewNewsArticle?.id === n.id ? 'Masquer' : 'Lire'}</span>
                    </button>
                    {confirmDeleteNewsId === n.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteNews(n.id)}
                          className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNewsId(null)}
                          className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-xs cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteNewsId(n.id)}
                        title="Supprimer l’actualité"
                        className="p-1.5 rounded border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="font-semibold text-sm text-[#111111] dark:text-white">{n.title}</div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300">{n.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Contacts & Appointments */}
      {data && tab === 'contacts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold">Messages reçus</h2>
            {data.contactMessages.length === 0 ? (
              <p className="text-sm text-neutral-500">Aucun message reçu.</p>
            ) : (
              data.contactMessages.map((m) => (
                <MessageAdminCard key={m.id} item={m} onReply={handleReplyMessage} />
              ))
            )}
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold">Demandes de rendez-vous</h2>
            {data.appointments.length === 0 ? (
              <p className="text-sm text-neutral-500">Aucune demande de rendez-vous.</p>
            ) : (
              data.appointments.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-4 space-y-2 text-xs"
                >
                  <div className="flex justify-between font-semibold">
                    <span>
                      {a.requesterName} ({a.requesterEmail})
                    </span>
                    <span className="text-[#00BABC]">{a.status}</span>
                  </div>
                  <div className="font-semibold text-sm">{a.subject}</div>
                  <div>Créneau souhaité : {a.preferredSlot}</div>
                  <p className="text-neutral-600 dark:text-neutral-300">{a.message}</p>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateAppointment(a.id, 'confirme', 'Confirmé par les délégués')}
                      className="px-3 py-1 rounded bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] font-semibold cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateAppointment(a.id, 'termine')}
                      className="px-3 py-1 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                    >
                      Terminé
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: Internal Direct Messaging */}
      {data && tab === 'direct' && (
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6">
          <DirectMessagingPanel
            currentUserId={user.id}
            title="Messagerie directe interne"
            subtitle="Contactez directement n’importe quel étudiant, délégué ou administrateur inscrit."
          />
        </div>
      )}

      {/* TAB: Delegate Team Management (Admin Easy Editor) */}
      {data && tab === 'delegates' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold">Équipe des délégués affichée sur le site</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Les modifications sont immédiatement répercutées sur la page d’accueil et la page Contacter les délégués.
              </p>
            </div>
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={startCreateDelegate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un délégué</span>
              </button>
            )}
          </div>

          {user.role !== 'admin' && (
            <div className="p-4 rounded-md border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] text-xs text-neutral-600 dark:text-neutral-300">
              Lecture seule : seul un utilisateur avec le rôle <strong>admin</strong> peut ajouter, modifier ou supprimer les fiches des délégués.
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Delegate List */}
            <div className={editingDelegateId && user.role === 'admin' ? 'lg:col-span-6 space-y-3' : 'lg:col-span-12 space-y-3'}>
              {data.delegates.length === 0 ? (
                <div className="p-8 rounded-lg border border-neutral-200 dark:border-neutral-800 text-center text-sm text-neutral-500">
                  Aucun profil délégué configuré.
                </div>
              ) : (
                data.delegates.map((del) => (
                  <div
                    key={del.id}
                    className={`rounded-lg border p-4 bg-white dark:bg-[#1E1E1E] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      editingDelegateId === del.id
                        ? 'border-[#00BABC]'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-md overflow-hidden bg-[#F5F5F5] dark:bg-[#111111] shrink-0 border border-neutral-200 dark:border-neutral-800">
                        {del.photoUrl ? (
                          <img
                            src={del.photoUrl}
                            alt={del.fullName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs font-bold text-neutral-400">
                            {del.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-sm">{del.fullName}</span>
                          <span className="text-xs font-mono-tabular text-neutral-500">
                            {del.campusLogin} · {del.cohort}
                          </span>
                          <span className="text-xs font-mono-tabular text-neutral-400">
                            · Ordre #{del.displayOrder ?? 0}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-[#008688] dark:text-[#00BABC]">
                          {del.roleTitle}
                        </div>
                        <div className="text-xs text-neutral-500">
                          {del.officeHours} · {del.isActive === false ? 'Masqué' : 'Visible'}
                        </div>
                      </div>
                    </div>

                    {user.role === 'admin' && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveDelegateOrder(del, -1)}
                          title="Monter dans l'ordre"
                          className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#00BABC] cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveDelegateOrder(del, 1)}
                          title="Descendre dans l'ordre"
                          className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#00BABC] cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleDelegateActive(del)}
                          title={del.isActive === false ? 'Afficher publiquement' : 'Masquer du site'}
                          className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#00BABC] cursor-pointer"
                        >
                          {del.isActive === false ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditDelegate(del)}
                          className="px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00BABC] cursor-pointer"
                        >
                          Modifier
                        </button>
                        {confirmDeleteDelegateId === del.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteDelegate(del.id)}
                              className="px-2.5 py-1.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDelegateId(null)}
                              className="px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-xs cursor-pointer"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDelegateId(del.id)}
                            title="Supprimer"
                            className="p-1.5 rounded border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Editor Drawer / Panel */}
            {editingDelegateId !== null && user.role === 'admin' && (
              <form
                onSubmit={handleSaveDelegate}
                className="lg:col-span-6 rounded-lg border border-[#00BABC] bg-white dark:bg-[#1E1E1E] p-6 space-y-4 h-fit"
              >
                <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                  <h3 className="font-display text-lg font-bold">
                    {editingDelegateId === 'new' ? 'Ajouter un délégué' : 'Modifier le délégué'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingDelegateId(null)}
                    className="text-xs font-semibold text-neutral-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
                  >
                    Fermer ×
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nom complet</label>
                    <input
                      type="text"
                      required
                      value={delFullName}
                      onChange={(e) => setDelFullName(e.target.value)}
                      placeholder="Ex. Claire Moreau"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Login 42</label>
                    <input
                      type="text"
                      required
                      value={delLogin}
                      onChange={(e) => setDelLogin(e.target.value)}
                      placeholder="Ex. cmoreau"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs font-mono-tabular"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Promotion</label>
                    <input
                      type="text"
                      required
                      value={delCohort}
                      onChange={(e) => setDelCohort(e.target.value)}
                      placeholder="Promo 2025"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Titre / Fonction</label>
                    <input
                      type="text"
                      required
                      value={delRoleTitle}
                      onChange={(e) => setDelRoleTitle(e.target.value)}
                      placeholder="Ex. Déléguée — Pédagogie"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Spécialité</label>
                    <input
                      type="text"
                      required
                      value={delSpecialty}
                      onChange={(e) => setDelSpecialty(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Permanences</label>
                    <input
                      type="text"
                      required
                      value={delOfficeHours}
                      onChange={(e) => setDelOfficeHours(e.target.value)}
                      placeholder="Mardi · 14h00–17h00"
                      className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Biographie</label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    value={delBio}
                    onChange={(e) => setDelBio(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                  />
                </div>

                {/* Photo Selector + Upload */}
                <div className="p-3.5 rounded-md bg-[#F5F5F5] dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Photo du délégué</span>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs font-medium cursor-pointer hover:border-[#00BABC]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Importer une photo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={handleDelegatePhotoFile}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-md overflow-hidden border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] shrink-0">
                      {(delPhotoUpload?.previewUrl || delPhotoUrl) ? (
                        <img
                          src={delPhotoUpload?.previewUrl || delPhotoUrl}
                          alt="Aperçu"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-neutral-400">
                          Aucune
                        </div>
                      )}
                    </div>
                    <div className="flex-1 space-y-1.5">
                      <input
                        type="text"
                        value={delPhotoUrl}
                        onChange={(e) => {
                          setDelPhotoUpload(null);
                          setDelPhotoUrl(e.target.value);
                        }}
                        placeholder="URL de photo ou chemin (/src/assets/images/...)"
                        className="w-full px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Portrait 1', url: '/src/assets/images/delegate_claire_1797541599978.jpg' },
                          { label: 'Portrait 2', url: '/src/assets/images/delegate_karim_1797541599934.jpg' },
                          { label: 'Portrait 3', url: '/src/assets/images/delegate_maya_1797541600525.jpg' },
                          { label: 'Portrait 4', url: '/src/assets/images/delegate_lucas_1797541600419.jpg' },
                        ].map((preset) => (
                          <button
                            key={preset.url}
                            type="button"
                            onClick={() => {
                              setDelPhotoUpload(null);
                              setDelPhotoUrl(preset.url);
                            }}
                            className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] hover:border-[#00BABC] cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={delIsActive}
                        onChange={(e) => setDelIsActive(e.target.checked)}
                        className="accent-[#00BABC]"
                      />
                      <span>Visible publiquement</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs">
                      <span>Ordre :</span>
                      <input
                        type="number"
                        min={0}
                        max={999}
                        value={delOrder}
                        onChange={(e) => setDelOrder(Number(e.target.value))}
                        className="w-16 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs font-mono-tabular"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={delSaving}
                    className="px-5 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {delSaving ? 'Enregistrement…' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: Governance (Audit Logs & Admin Role Management) */}
      {data && tab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold">Journal d’audit sécurisé</h2>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-[#1E1E1E]">
              {data.auditLogs.length === 0 ? (
                <div className="p-4 text-xs text-neutral-500">Aucune action journalisée.</div>
              ) : (
                data.auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 text-xs space-y-1">
                    <div className="flex justify-between font-mono-tabular text-neutral-500">
                      <span>
                        {log.action} ({log.actorRole})
                      </span>
                      <span>{new Date(log.createdAt).toLocaleString('fr-FR')}</span>
                    </div>
                    <div>{log.summary}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-5">
            <h2 className="font-display text-lg font-bold">Gestion des rôles (Administrateur)</h2>
            {user.role !== 'admin' ? (
              <p className="text-xs text-neutral-500">
                Seuls les administrateurs peuvent ajouter des administrateurs/délégués ou modifier
                les rôles des utilisateurs.
              </p>
            ) : (
              <>
                <form
                  onSubmit={handleAddRoleInvite}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-4 space-y-3"
                >
                  <div>
                    <div className="text-xs font-bold">
                      Ajouter un administrateur ou délégué par email
                    </div>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      Si le compte existe déjà, le rôle est appliqué immédiatement. Sinon, il sera
                      activé automatiquement dès sa première connexion Google.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="Email Google (ex. prenom.nom@gmail.com)"
                      className="sm:col-span-5 px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                    <input
                      type="text"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="Nom (facultatif)"
                      className="sm:col-span-3 px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                    <select
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(e.target.value as 'delegate' | 'admin' | 'student')
                      }
                      className="sm:col-span-2 px-2.5 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    >
                      <option value="delegate">Délégué</option>
                      <option value="admin">Admin</option>
                      <option value="student">Étudiant</option>
                    </select>
                    <button
                      type="submit"
                      disabled={inviteSaving}
                      className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{inviteSaving ? 'Ajout…' : 'Attribuer'}</span>
                    </button>
                  </div>
                </form>

                {(data.roleInvites?.length ?? 0) > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                      Attributions en attente de première connexion ({data.roleInvites!.length})
                    </div>
                    <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-[#1E1E1E]">
                      {data.roleInvites!.map((inv) => (
                        <div
                          key={inv.id}
                          className="p-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-mono-tabular font-semibold">{inv.email}</div>
                            <div className="text-neutral-500">
                              {inv.displayName ? `${inv.displayName} · ` : ''}Rôle prévu :{' '}
                              <span className="font-semibold text-[#008688] dark:text-[#00BABC]">
                                {inv.role}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteRoleInvite(inv.id)}
                            title="Retirer cette pré-attribution"
                            className="p-1.5 rounded border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                    Comptes inscrits ({data.users.length})
                  </div>
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-[#1E1E1E]">
                    {data.users.map((u) => (
                      <div key={u.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold">{u.displayName}</div>
                          <div className="text-neutral-500 font-mono-tabular">{u.email}</div>
                        </div>
                        <select
                          value={u.role}
                          disabled={u.id === user.id}
                          onChange={(e) =>
                            handleChangeUserRole(
                              u.id,
                              e.target.value as 'student' | 'delegate' | 'admin',
                            )
                          }
                          className="px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111]"
                        >
                          <option value="student">Étudiant</option>
                          <option value="delegate">Délégué</option>
                          <option value="admin">Administrateur</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const MessageAdminCard: React.FC<{
  item: AdminOverviewData['contactMessages'][number];
  onReply: (id: number, reply: string) => void;
}> = ({ item, onReply }) => {
  const [reply, setReply] = useState(item.replyText || '');
  return (
    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-4 space-y-2 text-xs">
      <div className="flex justify-between font-semibold">
        <span>
          {item.senderName} ({item.senderEmail})
        </span>
        <span className="text-[#00BABC]">{item.status}</span>
      </div>
      <div className="font-semibold text-sm">{item.subject}</div>
      <p className="text-neutral-600 dark:text-neutral-300">{item.body}</p>
      <div className="flex gap-2 pt-2">
        <input
          type="text"
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Répondre au message…"
          className="flex-1 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111]"
        />
        <button
          type="button"
          onClick={() => onReply(item.id, reply)}
          className="px-3 py-1.5 rounded bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] font-semibold cursor-pointer"
        >
          Répondre
        </button>
      </div>
    </div>
  );
};
