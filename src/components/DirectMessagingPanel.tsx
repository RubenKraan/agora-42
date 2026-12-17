import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Plus, Send } from 'lucide-react';
import { authFetch } from '../lib/firebase';

export interface DirectContact {
  id: number;
  displayName: string;
  campusLogin: string | null;
  role: 'student' | 'delegate' | 'admin';
  email?: string;
}

export interface DirectMessageItem {
  id: number;
  senderUserId: number;
  recipientUserId: number;
  senderName: string;
  senderRole: 'student' | 'delegate' | 'admin';
  recipientName: string;
  recipientRole: 'student' | 'delegate' | 'admin';
  subject: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

interface DirectMessagingPanelProps {
  currentUserId: number;
  title?: string;
  subtitle?: string;
}

const ROLE_LABELS: Record<'student' | 'delegate' | 'admin', string> = {
  student: 'Étudiant',
  delegate: 'Délégué',
  admin: 'Administrateur',
};

export const DirectMessagingPanel: React.FC<DirectMessagingPanelProps> = ({
  currentUserId,
  title = 'Messagerie directe interne',
  subtitle = 'Échangez directement en privé avec les membres de la plateforme.',
}) => {
  const [contacts, setContacts] = useState<DirectContact[]>([]);
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedCounterpartId, setSelectedCounterpartId] = useState<number | null>(null);
  const [isComposingNew, setIsComposingNew] = useState(false);

  // Composer / Reply fields
  const [newRecipientId, setNewRecipientId] = useState<string>('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const loadMessages = async () => {
    setError(null);
    try {
      const res = await authFetch('/api/direct-messages');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Impossible de charger la messagerie.');
      setContacts(json.contacts || []);
      setMessages(json.messages || []);
      setUnreadCount(json.unreadCount || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
  }, [currentUserId]);

  const threads = useMemo(() => {
    const map = new Map<
      number,
      {
        counterpartId: number;
        counterpartName: string;
        counterpartRole: 'student' | 'delegate' | 'admin';
        counterpartMeta: string;
        items: DirectMessageItem[];
        unread: number;
        lastDate: string;
        lastSubject: string;
      }
    >();

    for (const msg of messages) {
      const isMine = msg.senderUserId === currentUserId;
      const counterpartId = isMine ? msg.recipientUserId : msg.senderUserId;
      const counterpartName = isMine ? msg.recipientName : msg.senderName;
      const counterpartRole = isMine ? msg.recipientRole : msg.senderRole;
      const contactInfo = contacts.find((c) => c.id === counterpartId);
      const counterpartMeta =
        contactInfo?.email || contactInfo?.campusLogin || ROLE_LABELS[counterpartRole];

      const existing = map.get(counterpartId);
      const isUnreadIncoming = msg.recipientUserId === currentUserId && !msg.isRead;

      if (!existing) {
        map.set(counterpartId, {
          counterpartId,
          counterpartName,
          counterpartRole,
          counterpartMeta,
          items: [msg],
          unread: isUnreadIncoming ? 1 : 0,
          lastDate: msg.createdAt,
          lastSubject: msg.subject,
        });
      } else {
        existing.items.push(msg);
        if (isUnreadIncoming) existing.unread += 1;
        existing.lastDate = msg.createdAt;
        existing.lastSubject = msg.subject;
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime(),
    );
  }, [messages, contacts, currentUserId]);

  const activeThread = useMemo(
    () => threads.find((t) => t.counterpartId === selectedCounterpartId) ?? null,
    [threads, selectedCounterpartId],
  );

  // Auto-select first thread if nothing selected and not composing
  useEffect(() => {
    if (!isComposingNew && selectedCounterpartId === null && threads.length > 0) {
      setSelectedCounterpartId(threads[0].counterpartId);
    }
  }, [threads, isComposingNew, selectedCounterpartId]);

  const handleSelectThread = async (counterpartId: number, unread: number, lastSubj: string) => {
    setIsComposingNew(false);
    setSelectedCounterpartId(counterpartId);
    setSubject(lastSubj.startsWith('Re:') ? lastSubj : `Re: ${lastSubj}`);
    setNotice(null);

    if (unread > 0) {
      try {
        await authFetch('/api/direct-messages/mark-read', {
          method: 'POST',
          body: JSON.stringify({ counterpartUserId: counterpartId }),
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.senderUserId === counterpartId && m.recipientUserId === currentUserId
              ? { ...m, isRead: true }
              : m,
          ),
        );
        setUnreadCount((prev) => Math.max(0, prev - unread));
      } catch {
        // non-blocking
      }
    }
  };

  const handleStartCompose = () => {
    setIsComposingNew(true);
    setSelectedCounterpartId(null);
    setNewRecipientId(contacts[0] ? String(contacts[0].id) : '');
    setSubject('');
    setBody('');
    setNotice(null);
    setError(null);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const targetId = isComposingNew ? Number(newRecipientId) : selectedCounterpartId;
    if (!targetId || !Number.isInteger(targetId)) {
      setError('Veuillez sélectionner un destinataire.');
      return;
    }

    const finalSubject =
      subject.trim() ||
      (activeThread ? `Re: ${activeThread.lastSubject}` : 'Message direct');
    if (body.trim().length < 2) {
      setError('Votre message est trop court.');
      return;
    }

    setSending(true);
    try {
      const res = await authFetch('/api/direct-messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientUserId: targetId,
          subject: finalSubject,
          body: body.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Envoi impossible.');

      setBody('');
      if (isComposingNew) {
        setIsComposingNew(false);
        setSelectedCounterpartId(targetId);
      }
      setNotice('Message envoyé.');
      await loadMessages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’envoi.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#111111] dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#00BABC]" />
            <span>{title}</span>
            {unreadCount > 0 && (
              <span className="text-xs font-mono-tabular text-[#008688] dark:text-[#00BABC]">
                · {unreadCount} non lu(s)
              </span>
            )}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleStartCompose}
          disabled={contacts.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nouveau message</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded border border-[#00BABC] bg-[#00BABC]/10 text-xs font-medium text-[#111111] dark:text-white">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="h-56 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Conversations Sidebar */}
          <div className="lg:col-span-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              Conversations ({threads.length})
            </div>

            {threads.length === 0 ? (
              <div className="p-5 text-xs text-neutral-500 leading-relaxed">
                Aucune conversation directe pour le moment. Cliquez sur « Nouveau message » pour
                écrire à un membre.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-[420px] overflow-y-auto">
                {threads.map((t) => {
                  const isSelected = !isComposingNew && selectedCounterpartId === t.counterpartId;
                  return (
                    <button
                      key={t.counterpartId}
                      type="button"
                      onClick={() => handleSelectThread(t.counterpartId, t.unread, t.lastSubject)}
                      className={`w-full text-left p-3.5 space-y-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#F5F5F5] dark:bg-[#111111]'
                          : 'hover:bg-[#F5F5F5]/60 dark:hover:bg-[#111111]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#111111] dark:text-white truncate">
                          {t.counterpartName}
                        </span>
                        {t.unread > 0 && (
                          <span className="font-mono-tabular font-bold text-[#008688] dark:text-[#00BABC] shrink-0">
                            {t.unread} nouveau(x)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-neutral-500 truncate">
                        {ROLE_LABELS[t.counterpartRole]} ·{' '}
                        {new Date(t.lastDate).toLocaleDateString('fr-FR')}
                      </div>
                      <div className="text-xs text-neutral-600 dark:text-neutral-300 truncate">
                        {t.lastSubject}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Thread / New Message Composer */}
          <div className="lg:col-span-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-5 flex flex-col justify-between space-y-4">
            {isComposingNew || !activeThread ? (
              <form onSubmit={handleSend} className="space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                  <h3 className="font-display text-base font-bold">Nouveau message direct</h3>
                  {threads.length > 0 && isComposingNew && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsComposingNew(false);
                        setSelectedCounterpartId(threads[0].counterpartId);
                      }}
                      className="text-xs font-semibold text-neutral-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
                    >
                      Annuler
                    </button>
                  )}
                </div>

                {contacts.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    Aucun destinataire disponible pour le moment.
                  </p>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Destinataire</label>
                      <select
                        required
                        value={newRecipientId}
                        onChange={(e) => setNewRecipientId(e.target.value)}
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                      >
                        <option value="">Sélectionner un membre…</option>
                        {contacts.map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            {c.displayName} — {ROLE_LABELS[c.role]}
                            {c.email ? ` (${c.email})` : c.campusLogin ? ` (${c.campusLogin})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Objet</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={180}
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Ex. Suivi de votre demande ou question rapide"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">Message</label>
                      <textarea
                        rows={4}
                        required
                        minLength={2}
                        maxLength={4000}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="Écrivez votre message direct…"
                        className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sending ? 'Envoi…' : 'Envoyer le message'}</span>
                    </button>
                  </>
                )}
              </form>
            ) : (
              <>
                <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-base font-bold text-[#111111] dark:text-white">
                      {activeThread.counterpartName}
                    </div>
                    <div className="text-xs font-mono-tabular text-neutral-500">
                      {ROLE_LABELS[activeThread.counterpartRole]} · {activeThread.counterpartMeta}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                  {activeThread.items.map((m) => {
                    const isMine = m.senderUserId === currentUserId;
                    return (
                      <div
                        key={m.id}
                        className={`p-3.5 rounded-md border text-xs space-y-1.5 ${
                          isMine
                            ? 'bg-[#00BABC]/10 border-[#00BABC]/40 ml-6'
                            : 'bg-[#F5F5F5] dark:bg-[#111111] border-neutral-200 dark:border-neutral-800 mr-6'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[11px] text-neutral-500">
                          <span className="font-semibold text-[#111111] dark:text-white">
                            {isMine ? 'Vous' : m.senderName} · {m.subject}
                          </span>
                          <span>{new Date(m.createdAt).toLocaleString('fr-FR')}</span>
                        </div>
                        <p className="text-neutral-700 dark:text-neutral-200 whitespace-pre-line leading-relaxed">
                          {m.body}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleSend}
                  className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5"
                >
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={180}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Objet de la réponse"
                    className="w-full px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                  />
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      rows={2}
                      required
                      minLength={2}
                      maxLength={4000}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder={`Répondre à ${activeThread.counterpartName}…`}
                      className="flex-1 px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-xs"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 self-end sm:self-stretch"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sending ? 'Envoi…' : 'Envoyer'}</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
