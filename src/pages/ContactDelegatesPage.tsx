import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Mail } from 'lucide-react';
import { optionalAuthFetch } from '../lib/firebase';
import type { DelegateProfile, UserProfile } from '../types';

interface ContactDelegatesPageProps {
  user: UserProfile | null;
  onManageDelegates?: () => void;
}

export const ContactDelegatesPage: React.FC<ContactDelegatesPageProps> = ({
  user,
  onManageDelegates,
}) => {
  const [delegates, setDelegates] = useState<DelegateProfile[]>([]);
  const [mode, setMode] = useState<'message' | 'appointment'>('message');
  const [targetDelegateId, setTargetDelegateId] = useState<string>('team');
  const [senderName, setSenderName] = useState(user?.displayName || '');
  const [senderEmail, setSenderEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [preferredSlot, setPreferredSlot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/delegates')
      .then((r) => r.json())
      .then((d) => setDelegates(d.delegates || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      if (!senderName) setSenderName(user.displayName);
      if (!senderEmail) setSenderEmail(user.email);
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    const delegateIdNum = targetDelegateId === 'team' ? null : Number(targetDelegateId);

    try {
      if (mode === 'message') {
        const res = await optionalAuthFetch('/api/contact/message', {
          method: 'POST',
          body: JSON.stringify({
            senderName,
            senderEmail,
            targetDelegateId: delegateIdNum,
            subject,
            body,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Échec de l’envoi.');
        setSuccess('Votre message privé a bien été transmis aux délégués.');
      } else {
        const res = await optionalAuthFetch('/api/contact/appointment', {
          method: 'POST',
          body: JSON.stringify({
            requesterName: senderName,
            requesterEmail: senderEmail,
            targetDelegateId: delegateIdNum,
            subject,
            message: body,
            preferredSlot,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Échec de la demande de rendez-vous.');
        setSuccess('Votre demande de rendez-vous a été enregistrée.');
      }
      setSubject('');
      setBody('');
      setPreferredSlot('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <h1 className="font-display text-3xl font-bold text-[#111111] dark:text-white">
            Contacter les délégués
          </h1>
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300">
            Échangez directement avec un délégué spécifique ou l’ensemble de l’équipe, ou planifiez un
            rendez-vous individuel en présentiel ou en visio.
          </p>
        </div>
        {user?.role === 'admin' && onManageDelegates && (
          <button
            type="button"
            onClick={onManageDelegates}
            className="px-4 py-2 rounded-md border border-[#00BABC] text-[#008688] dark:text-[#00BABC] text-xs font-semibold hover:bg-[#00BABC]/10 cursor-pointer whitespace-nowrap shrink-0"
          >
            Modifier les délégués
          </button>
        )}
      </div>

      {/* Delegates Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {delegates.map((del) => (
          <article
            key={del.id}
            className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] overflow-hidden flex flex-col"
          >
            <div className="aspect-square bg-[#F5F5F5] dark:bg-[#111111]">
              {del.photoUrl && (
                <img
                  src={del.photoUrl}
                  alt={del.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold">{del.fullName}</h2>
                <div className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
                  {del.campusLogin} · {del.cohort}
                </div>
                <div className="text-xs font-semibold text-[#008688] dark:text-[#00BABC] mt-1.5">
                  {del.roleTitle}
                </div>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-2">{del.bio}</p>
              </div>
              <div className="space-y-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  Permanence : {del.officeHours}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTargetDelegateId(String(del.id));
                    document.getElementById('contact-form')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="w-full py-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00BABC] cursor-pointer"
                >
                  Contacter {del.fullName.split(' ')[0]}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Contact / Appointment Form */}
      <section
        id="contact-form"
        className="max-w-3xl rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-center gap-2 p-1 rounded-lg bg-[#F5F5F5] dark:bg-[#111111] w-fit">
          <button
            type="button"
            onClick={() => setMode('message')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              mode === 'message'
                ? 'bg-white dark:bg-[#1E1E1E] text-[#111111] dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Messagerie privée sécurisée</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('appointment')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              mode === 'appointment'
                ? 'bg-white dark:bg-[#1E1E1E] text-[#111111] dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Demander un rendez-vous</span>
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {success && (
          <div className="p-3.5 rounded-md border border-[#00BABC] bg-[#00BABC]/10 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#00BABC] shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="target-delegate" className="block text-sm font-semibold mb-1.5">
              Destinataire
            </label>
            <select
              id="target-delegate"
              value={targetDelegateId}
              onChange={(e) => setTargetDelegateId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            >
              <option value="team">Ensemble de l’équipe des délégués</option>
              {delegates.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.fullName} — {d.roleTitle}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contact-name" className="block text-sm font-semibold mb-1.5">
                Nom ou pseudo campus
              </label>
              <input
                id="contact-name"
                type="text"
                required
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-sm font-semibold mb-1.5">
                Email de réponse
              </label>
              <input
                id="contact-email"
                type="email"
                required
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
              />
            </div>
          </div>

          {mode === 'appointment' && (
            <div>
              <label htmlFor="contact-slot" className="block text-sm font-semibold mb-1.5">
                Disponibilités souhaitées
              </label>
              <input
                id="contact-slot"
                type="text"
                required
                value={preferredSlot}
                onChange={(e) => setPreferredSlot(e.target.value)}
                placeholder="Ex. Jeudi entre 14h et 16h sur campus ou Discord"
                className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="contact-subject" className="block text-sm font-semibold mb-1.5">
              Objet
            </label>
            <input
              id="contact-subject"
              type="text"
              required
              minLength={4}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
          </div>

          <div>
            <label htmlFor="contact-body" className="block text-sm font-semibold mb-1.5">
              Message
            </label>
            <textarea
              id="contact-body"
              required
              minLength={10}
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-sm font-semibold hover:opacity-90 cursor-pointer"
          >
            {submitting
              ? 'Envoi en cours…'
              : mode === 'message'
                ? 'Envoyer le message privé'
                : 'Demander ce rendez-vous'}
          </button>
        </form>
      </section>
    </div>
  );
};
