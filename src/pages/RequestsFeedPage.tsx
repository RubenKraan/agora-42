import React, { useEffect, useState } from 'react';
import { Flag, KeyRound, Search, ThumbsUp, Send } from 'lucide-react';
import { authFetch, optionalAuthFetch } from '../lib/firebase';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type PublicRequestItem,
  type RequestCategory,
  type RequestPriority,
  type RequestStatus,
  type UserProfile,
} from '../types';
import type { Lang } from '../i18n';

interface RequestsFeedPageProps {
  user: UserProfile | null;
  onSignIn: () => void;
  lang: Lang;
  initialTrackingCode?: string;
}

interface TrackedPrivateRequest {
  id: number;
  trackingCode: string;
  title: string;
  description: string;
  publicTitle: string | null;
  publicDescription: string | null;
  visibility: string;
  isAnonymous: boolean;
  isPublicApproved: boolean;
  priority: RequestPriority;
  status: RequestStatus;
  category: RequestCategory | null;
  createdAt: string;
  updatedAt: string;
  history: { id: number; toStatus: string; note: string; changedByLabel: string; createdAt: string }[];
  messages: { id: number; senderRole: string; senderDisplayName: string; message: string; createdAt: string }[];
  attachments: { id: number; originalName: string; mimeType: string; sizeBytes: number }[];
  officialQuestion: {
    id: number;
    title: string;
    officialResponse: { bocalResponseText: string; actionTaken: string } | null;
  } | null;
}

export const RequestsFeedPage: React.FC<RequestsFeedPageProps> = ({
  user,
  onSignIn,
  lang,
  initialTrackingCode,
}) => {
  const [requests, setRequests] = useState<PublicRequestItem[]>([]);
  const [categories, setCategories] = useState<RequestCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'popular'>('recent');
  const [searchQ, setSearchQ] = useState('');

  // Private / Anonymous Tracking Lookup
  const [trackCode, setTrackCode] = useState(initialTrackingCode || '');
  const [trackSecret, setTrackSecret] = useState('');
  const [trackedResult, setTrackedResult] = useState<TrackedPrivateRequest | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [followUpMsg, setFollowUpMsg] = useState('');
  const [msgSending, setMsgSending] = useState(false);

  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [reportMessage, setReportMessage] = useState<string | null>(null);

  const loadFeed = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (categoryFilter) params.set('category', categoryFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (sortBy) params.set('sort', sortBy);
      if (searchQ.trim()) params.set('q', searchQ.trim());

      const res = await optionalAuthFetch(`/api/requests?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur de chargement.');
      setRequests(data.requests || []);
      setCategories(data.categories || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, [categoryFilter, statusFilter, priorityFilter, sortBy, user?.id]);

  const handleTrackLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedResult(null);
    setTrackingLoading(true);
    try {
      const res = await optionalAuthFetch('/api/requests/track', {
        method: 'POST',
        body: JSON.stringify({
          trackingCode: trackCode.trim(),
          trackingSecret: trackSecret.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Demande introuvable.');
      setTrackedResult(data.request);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Erreur de suivi.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleSendFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedResult || !followUpMsg.trim()) return;
    setMsgSending(true);
    try {
      const res = await optionalAuthFetch(`/api/requests/${trackedResult.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          message: followUpMsg.trim(),
          trackingSecret: trackSecret.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Envoi impossible.');
      setTrackedResult({
        ...trackedResult,
        messages: [...trackedResult.messages, data.message],
      });
      setFollowUpMsg('');
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Erreur lors de l’envoi.');
    } finally {
      setMsgSending(false);
    }
  };

  const handleUpvote = async (requestId: number) => {
    if (!user) {
      onSignIn();
      return;
    }
    try {
      const res = await authFetch(`/api/requests/${requestId}/upvote`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === requestId
              ? { ...r, hasUpvoted: data.hasUpvoted, upvoteCount: data.upvoteCount }
              : r,
          ),
        );
      }
    } catch {
      // ignore silently
    }
  };

  const handleReport = async (requestId: number) => {
    try {
      const res = await fetch(`/api/requests/${requestId}/report`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setReportMessage(data.message);
        setTimeout(() => setReportMessage(null), 4000);
      }
    } catch {
      // ignore
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-[#111111] dark:text-white">
          Suivi des demandes
        </h1>
        <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 max-w-3xl">
          Consultez les demandes publiques validées par les délégués ou suivez votre propre dossier
          anonyme/confidentiel grâce à votre identifiant et votre code secret.
        </p>
      </div>

      {/* Private / Anonymous Tracking Box */}
      <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] p-6 space-y-4">
        <div className="flex items-center gap-2 font-display text-lg font-semibold">
          <KeyRound className="w-5 h-5 text-[#00BABC]" />
          <h2>Suivre une demande privée ou anonyme</h2>
        </div>

        <form onSubmit={handleTrackLookup} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={trackCode}
            onChange={(e) => setTrackCode(e.target.value)}
            placeholder="Identifiant (ex. AGORA-DEMO01)"
            className="sm:col-span-4 px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm font-mono-tabular"
          />
          <input
            type="password"
            value={trackSecret}
            onChange={(e) => setTrackSecret(e.target.value)}
            placeholder="Code secret de suivi (si anonyme)"
            className="sm:col-span-5 px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm font-mono-tabular"
          />
          <button
            type="submit"
            disabled={trackingLoading}
            className="sm:col-span-3 px-4 py-2.5 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-sm font-semibold hover:opacity-90 cursor-pointer"
          >
            {trackingLoading ? 'Recherche…' : 'Consulter mon dossier'}
          </button>
        </form>

        {trackError && (
          <p className="text-sm text-red-600 dark:text-red-400">{trackError}</p>
        )}

        {trackedResult && (
          <div className="mt-4 p-5 rounded-md bg-white dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
                {trackedResult.trackingCode} ·{' '}
                {trackedResult.isAnonymous ? 'Anonyme' : 'Identifiée'} ·{' '}
                {trackedResult.visibility === 'public'
                  ? trackedResult.isPublicApproved
                    ? 'Publique approuvée'
                    : 'Publique (en attente de modération)'
                  : 'Confidentielle'}
              </div>
              <span className="text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                {STATUS_LABELS[trackedResult.status]?.[lang] ?? trackedResult.status}
              </span>
            </div>

            <h3 className="font-display text-lg font-bold">{trackedResult.title}</h3>
            <p className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-line">
              {trackedResult.description}
            </p>

            {trackedResult.attachments.length > 0 && (
              <div className="text-xs space-y-1">
                <div className="font-semibold">Pièces jointes :</div>
                {trackedResult.attachments.map((att) => (
                  <a
                    key={att.id}
                    href={`/api/attachments/${att.id}${
                      trackSecret ? `?secret=${encodeURIComponent(trackSecret)}` : ''
                    }`}
                    className="inline-block text-[#008688] dark:text-[#00BABC] hover:underline mr-4"
                  >
                    {att.originalName} ({Math.round(att.sizeBytes / 1024)} Ko)
                  </a>
                ))}
              </div>
            )}

            {/* Status history */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="text-xs font-semibold">Historique du traitement</div>
              {trackedResult.history.map((h) => (
                <div key={h.id} className="text-xs text-neutral-600 dark:text-neutral-400 flex flex-wrap gap-2">
                  <span className="font-mono-tabular">{formatDate(h.createdAt)}</span>
                  <span>·</span>
                  <span className="font-semibold text-[#111111] dark:text-white">
                    {STATUS_LABELS[h.toStatus as RequestStatus]?.[lang] ?? h.toStatus}
                  </span>
                  <span>— {h.note}</span>
                </div>
              ))}
            </div>

            {/* Thread messages */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="text-xs font-semibold">Échanges avec les délégués</div>
              {trackedResult.messages.length === 0 ? (
                <p className="text-xs text-neutral-500">Aucun message pour le moment.</p>
              ) : (
                <div className="space-y-2">
                  {trackedResult.messages.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded bg-[#F5F5F5] dark:bg-[#1E1E1E] text-xs space-y-1"
                    >
                      <div className="font-semibold flex justify-between">
                        <span>{m.senderDisplayName}</span>
                        <span className="font-mono-tabular text-neutral-500">
                          {formatDate(m.createdAt)}
                        </span>
                      </div>
                      <p className="text-neutral-700 dark:text-neutral-300">{m.message}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleSendFollowUp} className="flex gap-2">
                <input
                  type="text"
                  value={followUpMsg}
                  onChange={(e) => setFollowUpMsg(e.target.value)}
                  placeholder="Ajouter une précision pour les délégués…"
                  className="flex-1 px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs"
                />
                <button
                  type="submit"
                  disabled={msgSending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Envoyer</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </section>

      {/* Public Requests Filters */}
      <section className="space-y-6">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadFeed()}
              placeholder="Rechercher par titre, mot-clé ou code…"
              className="w-full pl-10 pr-4 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs font-medium"
            >
              <option value="">Toutes catégories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.labelFr}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs font-medium"
            >
              <option value="">Tous statuts</option>
              {Object.entries(STATUS_LABELS).map(([key, val]) => (
                <option key={key} value={key}>
                  {val[lang]}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs font-medium"
            >
              <option value="">Toutes priorités</option>
              {Object.entries(PRIORITY_LABELS).map(([key, val]) => (
                <option key={key} value={key}>
                  {val[lang]}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'popular')}
              className="px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs font-medium"
            >
              <option value="recent">Plus récentes</option>
              <option value="popular">Plus soutenues</option>
            </select>

            <button
              type="button"
              onClick={loadFeed}
              className="px-4 py-2 rounded-md bg-[#111111] text-white dark:bg-neutral-800 text-xs font-semibold cursor-pointer"
            >
              Filtrer
            </button>
          </div>
        </div>

        {reportMessage && (
          <div className="p-3 rounded-md border border-[#00BABC] bg-[#00BABC]/10 text-xs font-medium">
            {reportMessage}
          </div>
        )}

        {error && (
          <div className="p-4 rounded-md border border-red-300 dark:border-red-800 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-32 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] animate-pulse"
              />
            ))}
          </div>
        ) : requests.length === 0 ? (
          <div className="p-10 text-center rounded-lg border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500">
            Aucune demande publique approuvée ne correspond à ces filtres.
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((req) => {
              const isExpanded = expandedId === req.id;
              return (
                <article
                  key={req.id}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular">
                      <span>{req.trackingCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{req.category ? req.category.labelFr : 'Général'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Priorité : {PRIORITY_LABELS[req.priority]?.[lang] ?? req.priority}</span>
                      <span aria-hidden="true">·</span>
                      <span>Mis à jour le {formatDate(req.updatedAt)}</span>
                    </div>
                    <span className="text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                      {STATUS_LABELS[req.status]?.[lang] ?? req.status}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-xl font-semibold text-[#111111] dark:text-white">
                      {req.title}
                    </h3>
                    <p className="text-sm text-neutral-700 dark:text-neutral-300 mt-2 leading-relaxed">
                      {req.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleUpvote(req.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                          req.hasUpvoted
                            ? 'border-[#00BABC] bg-[#00BABC]/10 text-[#008688] dark:text-[#00BABC]'
                            : 'border-neutral-300 dark:border-neutral-700 hover:border-[#00BABC]'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span className="font-mono-tabular">Soutenir ({req.upvoteCount})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : req.id)}
                        className="text-xs font-semibold text-[#111111] dark:text-white hover:text-[#00BABC] cursor-pointer"
                      >
                        {isExpanded
                          ? 'Masquer le suivi détaillé'
                          : `Voir historique & commentaires (${req.history.length + req.delegateComments.length})`}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleReport(req.id)}
                      className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-red-600 cursor-pointer"
                      title="Signaler un contenu inapproprié"
                    >
                      <Flag className="w-3 h-3" />
                      <span>Signaler</span>
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-5">
                      {req.officialQuestion?.officialResponse && (
                        <div className="p-4 rounded-md bg-[#F5F5F5] dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800 space-y-2">
                          <div className="text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                            Réponse officielle autorisée du Bocal
                          </div>
                          <p className="text-sm text-neutral-700 dark:text-neutral-300">
                            {req.officialQuestion.officialResponse.bocalResponseText}
                          </p>
                          {req.officialQuestion.officialResponse.actionTaken && (
                            <p className="text-xs text-neutral-600 dark:text-neutral-400">
                              <strong>Action :</strong> {req.officialQuestion.officialResponse.actionTaken}
                            </p>
                          )}
                        </div>
                      )}

                      {req.delegateComments.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#111111] dark:text-white">
                            Commentaires des délégués
                          </div>
                          {req.delegateComments.map((c) => (
                            <div
                              key={c.id}
                              className="p-3 rounded-md bg-[#F5F5F5] dark:bg-[#111111] text-xs space-y-1"
                            >
                              <div className="flex justify-between font-semibold">
                                <span>{c.senderDisplayName}</span>
                                <span className="font-mono-tabular text-neutral-500">
                                  {formatDate(c.createdAt)}
                                </span>
                              </div>
                              <p className="text-neutral-700 dark:text-neutral-300">{c.message}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[#111111] dark:text-white">
                          Historique des étapes
                        </div>
                        <ul className="space-y-1.5">
                          {req.history.map((h) => (
                            <li
                              key={h.id}
                              className="text-xs text-neutral-600 dark:text-neutral-400 flex flex-wrap gap-2"
                            >
                              <span className="font-mono-tabular">{formatDate(h.createdAt)}</span>
                              <span>·</span>
                              <span className="font-semibold text-[#111111] dark:text-white">
                                {STATUS_LABELS[h.toStatus as RequestStatus]?.[lang] ?? h.toStatus}
                              </span>
                              <span>— {h.note} ({h.changedByLabel})</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
