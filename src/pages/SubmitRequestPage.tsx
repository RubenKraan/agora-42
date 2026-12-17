import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Download, Lock, Paperclip, ShieldAlert } from 'lucide-react';
import { optionalAuthFetch } from '../lib/firebase';
import type { AppPage, RequestCategory, RequestPriority, UserProfile } from '../types';

interface SubmitRequestPageProps {
  user: UserProfile | null;
  onSignIn: () => void;
  onNavigate: (page: AppPage, trackingCode?: string) => void;
}

interface SubmissionReceipt {
  trackingCode: string;
  trackingSecret: string;
  isAnonymous: boolean;
  visibility: string;
  createdAt: string;
}

export const SubmitRequestPage: React.FC<SubmitRequestPageProps> = ({
  user,
  onSignIn,
  onNavigate,
}) => {
  const [categories, setCategories] = useState<RequestCategory[]>([]);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<RequestPriority>('medium');
  const [visibility, setVisibility] = useState<'public' | 'private'>('private');
  const [isAnonymous, setIsAnonymous] = useState(user ? user.anonymityDefault : true);
  const [consent, setConsent] = useState(false);
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    base64Content: string;
    sizeBytes: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then((d) => {
        if (d.categories?.length) {
          setCategories(d.categories);
          setCategoryId(d.categories[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setAttachment(null);
      return;
    }
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain'];
    if (!allowed.includes(file.type)) {
      setError('Format refusé. Formats acceptés : PDF, PNG, JPEG, TXT.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('La pièce jointe dépasse la limite de 5 Mo.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.split(',')[1] || '';
      setAttachment({
        name: file.name,
        mimeType: file.type,
        base64Content: base64,
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isAnonymous && !user) {
      setError('Connectez-vous avec Google pour déposer une demande identifiée, ou activez le mode anonyme.');
      return;
    }
    if (!consent) {
      setError('Vous devez confirmer avoir pris connaissance de la politique de traitement des données.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await optionalAuthFetch('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          categoryId: Number(categoryId),
          priority,
          visibility,
          isAnonymous,
          dataConsentAccepted: true,
          attachment: attachment
            ? {
                name: attachment.name,
                mimeType: attachment.mimeType,
                base64Content: attachment.base64Content,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Échec lors de la soumission.');
      }
      setReceipt({
        trackingCode: data.request.trackingCode,
        trackingSecret: data.trackingSecret,
        isAnonymous: data.request.isAnonymous,
        visibility: data.request.visibility,
        createdAt: data.request.createdAt,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyReceipt = () => {
    if (!receipt) return;
    navigator.clipboard.writeText(
      `Code de suivi : ${receipt.trackingCode}\nCode secret : ${receipt.trackingSecret}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const downloadReceipt = () => {
    if (!receipt) return;
    const text = [
      '42 AGORA — RÉCÉPISSÉ DE SOUMISSION',
      '====================================',
      `Identifiant de suivi : ${receipt.trackingCode}`,
      `Code secret de suivi : ${receipt.trackingSecret}`,
      `Mode d’identité      : ${receipt.isAnonymous ? 'Anonyme (aucun compte lié)' : 'Identifié'}`,
      `Visibilité demandée  : ${receipt.visibility === 'public' ? 'Publique (soumise à modération)' : 'Confidentielle'}`,
      `Date                 : ${new Date(receipt.createdAt).toLocaleString('fr-FR')}`,
      '',
      'Conservez précieusement ce code secret : il ne pourra pas être régénéré en mode anonyme.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recu-${receipt.trackingCode}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (receipt) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-8 space-y-6">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="w-8 h-8 text-[#00BABC] shrink-0 mt-0.5" />
            <div>
              <h1 className="font-display text-2xl font-bold text-[#111111] dark:text-white">
                Demande enregistrée avec succès
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">
                {receipt.visibility === 'public'
                  ? 'Votre demande est privée pour le moment : un délégué devra la relire et la valider avant toute publication publique.'
                  : 'Votre demande est strictement confidentielle et visible uniquement par l’équipe des délégués.'}
              </p>
            </div>
          </div>

          <div className="p-5 rounded-md bg-[#F5F5F5] dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Identifiant unique de demande
              </div>
              <div className="font-mono-tabular text-xl font-bold text-[#111111] dark:text-white mt-0.5">
                {receipt.trackingCode}
              </div>
            </div>
            <div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Code secret de suivi (affiché une seule fois)
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#008688] dark:text-[#00BABC] mt-0.5 break-all">
                {receipt.trackingSecret}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>Important pour le mode anonyme :</strong> seul le condensat cryptographique (SHA-256)
            de ce code secret est conservé sur nos serveurs. Si vous perdez ce code secret, personne — pas
            même les administrateurs — ne pourra vous le restituer.
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={copyReceipt}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-sm font-medium hover:bg-[#F5F5F5] dark:hover:bg-[#111111] cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>{copied ? 'Copié dans le presse-papiers' : 'Copier les codes'}</span>
            </button>
            <button
              type="button"
              onClick={downloadReceipt}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-sm font-medium hover:bg-[#F5F5F5] dark:hover:bg-[#111111] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Télécharger le récépissé (.txt)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('requests', receipt.trackingCode)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-sm font-semibold hover:opacity-90 cursor-pointer"
            >
              <span>Suivre ma demande</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8 space-y-2">
        <h1 className="font-display text-3xl font-bold text-[#111111] dark:text-white">
          Soumettre une demande
        </h1>
        <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300">
          Transmettez un signalement, une suggestion ou une question aux délégués. Aucune demande
          n’est publiée publiquement de façon automatique.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 sm:p-8 space-y-6"
        >
          {error && (
            <div className="p-4 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Mode d'identité */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-[#111111] dark:text-white">
              Identité de soumission
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsAnonymous(true)}
                className={`p-4 rounded-md border text-left transition-colors cursor-pointer ${
                  isAnonymous
                    ? 'border-[#00BABC] bg-[#00BABC]/5 dark:bg-[#00BABC]/10'
                    : 'border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <div className="font-semibold text-sm text-[#111111] dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#00BABC]" />
                  <span>Mode anonyme</span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                  Sans compte. Aucun identifiant utilisateur enregistré dans le dossier.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setIsAnonymous(false)}
                className={`p-4 rounded-md border text-left transition-colors cursor-pointer ${
                  !isAnonymous
                    ? 'border-[#00BABC] bg-[#00BABC]/5 dark:bg-[#00BABC]/10'
                    : 'border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <div className="font-semibold text-sm text-[#111111] dark:text-white">
                  Mode identifié
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                  Lié à votre espace étudiant pour recevoir des notifications de suivi.
                </p>
              </button>
            </div>

            {!isAnonymous && !user && (
              <div className="p-3 rounded-md bg-[#F5F5F5] dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4 text-xs">
                <span className="text-neutral-600 dark:text-neutral-300">
                  Vous devez être connecté pour déposer une demande identifiée.
                </span>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-3 py-1.5 rounded bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Se connecter
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="req-title" className="block text-sm font-semibold mb-1.5">
              Titre de la demande
            </label>
            <input
              id="req-title"
              type="text"
              required
              minLength={5}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. Disponibilité des prises électriques en zone cluster E2"
              className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm focus:outline-none focus:border-[#00BABC]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="req-category" className="block text-sm font-semibold mb-1.5">
                Catégorie
              </label>
              <select
                id="req-category"
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm focus:outline-none focus:border-[#00BABC]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.labelFr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="req-priority" className="block text-sm font-semibold mb-1.5">
                Niveau de priorité proposé
              </label>
              <select
                id="req-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as RequestPriority)}
                className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm focus:outline-none focus:border-[#00BABC]"
              >
                <option value="low">Basse — Amélioration générale</option>
                <option value="medium">Normale — Sujet courant</option>
                <option value="high">Élevée — Impact collectif important</option>
                <option value="urgent">Urgente — Situation critique ou sécurité</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="req-desc" className="block text-sm font-semibold mb-1.5">
              Description détaillée
            </label>
            <textarea
              id="req-desc"
              required
              minLength={20}
              maxLength={5000}
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez précisément le contexte, les faits observés et l’attente souhaitée. Évitez de mentionner des noms tiers si vous souhaitez une publication ultérieure."
              className="w-full px-3.5 py-2.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#111111] text-sm focus:outline-none focus:border-[#00BABC]"
            />
          </div>

          {/* Visibilité */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold">
              Souhait de visibilité
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVisibility('private')}
                className={`p-3.5 rounded-md border text-left cursor-pointer ${
                  visibility === 'private'
                    ? 'border-[#00BABC] bg-[#00BABC]/5 dark:bg-[#00BABC]/10'
                    : 'border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <div className="text-sm font-semibold">Confidentielle (privée)</div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Consultable uniquement par vous (via votre code secret) et les délégués.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setVisibility('public')}
                className={`p-3.5 rounded-md border text-left cursor-pointer ${
                  visibility === 'public'
                    ? 'border-[#00BABC] bg-[#00BABC]/5 dark:bg-[#00BABC]/10'
                    : 'border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <div className="text-sm font-semibold">Publique (après validation)</div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Publiée dans le suivi public uniquement après relecture et masquage des données personnelles.
                </p>
              </button>
            </div>
          </div>

          {/* Pièce jointe facultative */}
          <div>
            <label htmlFor="req-file" className="block text-sm font-semibold mb-1.5">
              Pièce jointe facultative (PDF, PNG, JPEG, TXT · max 5 Mo)
            </label>
            <div className="flex items-center gap-3">
              <label
                htmlFor="req-file"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-[#F5F5F5] dark:hover:bg-[#111111] cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>{attachment ? attachment.name : 'Joindre un document'}</span>
              </label>
              <input
                id="req-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
              {attachment && (
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Retirer
                </button>
              )}
            </div>
          </div>

          {/* Consentement */}
          <label className="flex items-start gap-3 p-4 rounded-md bg-[#F5F5F5] dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 accent-[#00BABC]"
            />
            <span className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
              J’accepte que ces informations soient traitées par les délégués étudiants de 42 Agora
              dans le cadre de la représentation étudiante. Les demandes anonymes ne conservent aucune
              identité nominative.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-6 py-3 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] font-semibold text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Enregistrement en cours…' : 'Envoyer la demande'}
          </button>
        </form>

        {/* Transparency Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] p-6 space-y-4">
            <div className="flex items-center gap-2 font-display text-base font-semibold text-[#111111] dark:text-white">
              <ShieldAlert className="w-4 h-4 text-[#00BABC]" />
              <span>Garanties & Limites de l’anonymat</span>
            </div>
            <ul className="space-y-3 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              <li>
                <strong className="text-[#111111] dark:text-white">Aucune identité stockée :</strong>{' '}
                en mode anonyme, votre identifiant de compte n’est jamais écrit dans le dossier, même
                si vous êtes connecté.
              </li>
              <li>
                <strong className="text-[#111111] dark:text-white">Code secret haché :</strong> seul
                un condensat SHA-256 du code secret est sauvegardé pour autoriser le suivi.
              </li>
              <li>
                <strong className="text-[#111111] dark:text-white">Limites techniques :</strong>{' '}
                aucun système web standard ne peut garantir un anonymat réseau absolu face aux journaux
                d’infrastructure cloud (reverse proxy / hébergeur). Évitez d’inclure des détails
                permettant de vous reconnaître dans le texte ou les pièces jointes.
              </li>
              <li>
                <strong className="text-[#111111] dark:text-white">Aucune publication auto :</strong>{' '}
                même en choisissant « Publique », un délégué relit et anonymise le contenu avant mise
                en ligne.
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
};
