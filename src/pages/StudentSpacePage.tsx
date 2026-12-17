import React, { useEffect, useState } from 'react';
import { Bell, Check, Trash2, LogIn } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { DirectMessagingPanel } from '../components/DirectMessagingPanel';
import { STATUS_LABELS, type RequestStatus, type UserProfile } from '../types';
import type { Lang } from '../i18n';

interface StudentSpacePageProps {
  user: UserProfile | null;
  onSignIn: () => void;
  onUserUpdated: (profile: UserProfile | null) => void;
  lang: Lang;
}

interface StudentDashboardData {
  profile: UserProfile;
  requests: {
    id: number;
    trackingCode: string;
    title: string;
    status: RequestStatus;
    visibility: string;
    isPublicApproved: boolean;
    updatedAt: string;
  }[];
  messages: {
    id: number;
    subject: string;
    body: string;
    replyText: string | null;
    status: string;
    createdAt: string;
  }[];
  appointments: {
    id: number;
    subject: string;
    preferredSlot: string;
    status: string;
    delegateNotes: string | null;
    createdAt: string;
  }[];
  notifications: {
    id: number;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
  }[];
}

export const StudentSpacePage: React.FC<StudentSpacePageProps> = ({
  user,
  onSignIn,
  onUserUpdated,
  lang,
}) => {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [campusLogin, setCampusLogin] = useState('');
  const [anonymityDefault, setAnonymityDefault] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadStudentData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/student/me');
      if (res.ok) {
        const json: StudentDashboardData = await res.json();
        setData(json);
        setDisplayName(json.profile.displayName);
        setCampusLogin(json.profile.campusLogin || '');
        setAnonymityDefault(json.profile.anonymityDefault);
        setNotificationsEnabled(json.profile.notificationsEnabled);
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudentData();
  }, [user?.id]);

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-6">
        <h1 className="font-display text-3xl font-bold">Espace étudiant</h1>
        <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300">
          Connectez-vous pour retrouver vos demandes identifiées, vos échanges privés avec les
          délégués, vos demandes de rendez-vous et vos préférences de confidentialité.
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

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/student/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          campusLogin: campusLogin.trim() || null,
          anonymityDefault,
          notificationsEnabled,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        onUserUpdated(json.profile);
        setFeedback('Préférences enregistrées.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    await authFetch('/api/student/notifications/read', { method: 'POST' });
    await loadStudentData();
  };

  const handleDeletePersonalData = async () => {
    const res = await authFetch('/api/student/me', { method: 'DELETE' });
    if (res.ok) {
      onUserUpdated(null);
      setData(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Espace étudiant</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            {user.email} · Rôle : <span className="font-semibold">{user.role}</span>
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-48 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Column: Requests, Messages, Appointments */}
          <div className="lg:col-span-8 space-y-8">
            {/* Notifications */}
            <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#00BABC]" />
                  <span>Notifications</span>
                </h2>
                {data && data.notifications.some((n) => !n.isRead) && (
                  <button
                    type="button"
                    onClick={handleMarkNotificationsRead}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#008688] dark:text-[#00BABC] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Tout marquer comme lu</span>
                  </button>
                )}
              </div>
              {!data || data.notifications.length === 0 ? (
                <p className="text-sm text-neutral-500">Aucune notification récente.</p>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.notifications.map((n) => (
                    <div key={n.id} className="py-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className={n.isRead ? 'font-medium' : 'font-bold text-[#00BABC]'}>
                          {n.title}
                        </span>
                        <span className="text-xs font-mono-tabular text-neutral-500">
                          {new Date(n.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5">
                        {n.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Mes demandes identifiées */}
            <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-4">
              <h2 className="font-display text-lg font-bold">Mes demandes identifiées</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Note : les demandes déposées en mode anonyme ne sont jamais liées à votre compte et se
                consultent via leur identifiant + code secret dans « Suivi demandes ».
              </p>
              {!data || data.requests.length === 0 ? (
                <p className="text-sm text-neutral-500">Aucune demande identifiée déposée.</p>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.requests.map((r) => (
                    <div key={r.id} className="py-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono-tabular text-neutral-500">
                          {r.trackingCode} · {new Date(r.updatedAt).toLocaleDateString('fr-FR')}
                        </div>
                        <div className="font-semibold text-sm">{r.title}</div>
                      </div>
                      <span className="text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                        {STATUS_LABELS[r.status]?.[lang] ?? r.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Mes messages & rendez-vous */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-3">
                <h2 className="font-display text-base font-bold">Mes messages aux délégués</h2>
                {!data || data.messages.length === 0 ? (
                  <p className="text-xs text-neutral-500">Aucun message envoyé.</p>
                ) : (
                  <div className="space-y-3">
                    {data.messages.map((m) => (
                      <div key={m.id} className="p-3 rounded bg-[#F5F5F5] dark:bg-[#111111] text-xs space-y-1">
                        <div className="font-semibold">{m.subject}</div>
                        <p className="text-neutral-600 dark:text-neutral-300">{m.body}</p>
                        {m.replyText && (
                          <div className="pt-1.5 border-t border-neutral-200 dark:border-neutral-800 text-[#008688] dark:text-[#00BABC]">
                            Réponse : {m.replyText}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-3">
                <h2 className="font-display text-base font-bold">Mes rendez-vous</h2>
                {!data || data.appointments.length === 0 ? (
                  <p className="text-xs text-neutral-500">Aucune demande de rendez-vous.</p>
                ) : (
                  <div className="space-y-3">
                    {data.appointments.map((a) => (
                      <div key={a.id} className="p-3 rounded bg-[#F5F5F5] dark:bg-[#111111] text-xs space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span>{a.subject}</span>
                          <span className="text-[#00BABC]">{a.status}</span>
                        </div>
                        <div className="text-neutral-500">Créneau : {a.preferredSlot}</div>
                        {a.delegateNotes && (
                          <div className="text-neutral-700 dark:text-neutral-300">
                            Note délégué : {a.delegateNotes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Messagerie directe interne 1-to-1 */}
            <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6">
              <DirectMessagingPanel
                currentUserId={user.id}
                title="Messagerie directe interne"
                subtitle="Échangez en privé avec un délégué ou un administrateur directement sur la plateforme."
              />
            </section>
          </div>

          {/* Right Column: Profile, Privacy Preferences & RGPD Deletion */}
          <div className="lg:col-span-4 space-y-6">
            <form
              onSubmit={handleSavePrefs}
              className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold">Profil & Confidentialité</h2>

              <div>
                <label className="block text-xs font-semibold mb-1">Nom d’affichage</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Login campus 42 (facultatif)</label>
                <input
                  type="text"
                  value={campusLogin}
                  onChange={(e) => setCampusLogin(e.target.value)}
                  placeholder="ex. jdupont"
                  className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm font-mono-tabular"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={anonymityDefault}
                  onChange={(e) => setAnonymityDefault(e.target.checked)}
                  className="accent-[#00BABC]"
                />
                <span>Activer le mode anonyme par défaut lors des soumissions</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                  className="accent-[#00BABC]"
                />
                <span>Recevoir les notifications de suivi sur mon espace</span>
              </label>

              {feedback && <p className="text-xs text-[#008688] dark:text-[#00BABC]">{feedback}</p>}

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Enregistrement…' : 'Sauvegarder mes préférences'}
              </button>
            </form>

            {/* RGPD Erasure */}
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-red-700 dark:text-red-400">
                Suppression des données personnelles
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                Conformément au RGPD, vous pouvez supprimer votre profil, vos messages, vos
                rendez-vous et dissocier vos demandes de votre compte.
              </p>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-red-400 text-red-700 dark:text-red-400 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer mes données</span>
                </button>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                    Confirmer la suppression irréversible ?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDeletePersonalData}
                      className="px-3 py-1.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-xs cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
