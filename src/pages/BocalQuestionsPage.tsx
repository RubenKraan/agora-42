import React, { useEffect, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import type { OfficialQuestionItem } from '../types';

export const BocalQuestionsPage: React.FC = () => {
  const [questions, setQuestions] = useState<OfficialQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const loadQuestions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQ.trim()) params.set('q', searchQ.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      const res = await fetch(`/api/bocal-questions?${params.toString()}`);
      const data = await res.json();
      setQuestions(data.questions || []);
    } catch {
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
  }, [statusFilter, categoryFilter]);

  const statusLabel: Record<string, string> = {
    transmise: 'Transmise au Bocal',
    en_cours: 'En cours d’instruction',
    repondue: 'Réponse officielle publiée',
    archivee: 'Archivée',
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 max-w-3xl">
        <h1 className="font-display text-3xl font-bold text-[#111111] dark:text-white">
          Questions au Bocal & Réponses officielles
        </h1>
        <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300">
          Espace de transparence regroupant les questions portées par les délégués auprès de
          l’administration et les réponses dont la publication a été autorisée.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadQuestions()}
            placeholder="Rechercher une question ou réponse…"
            className="w-full pl-10 pr-4 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-sm"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs font-medium"
        >
          <option value="">Tous les thèmes</option>
          <option value="pedagogie">Pédagogie & Évaluations</option>
          <option value="infrastructure">Campus & Clusters</option>
          <option value="administration">Administration & Bocal</option>
          <option value="vie-etudiante">Vie étudiante</option>
          <option value="bien-etre">Bien-être</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1E1E1E] text-xs font-medium"
        >
          <option value="">Tous statuts</option>
          <option value="transmise">Transmise</option>
          <option value="en_cours">En cours</option>
          <option value="repondue">Répondue</option>
        </select>

        <button
          type="button"
          onClick={loadQuestions}
          className="px-4 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold cursor-pointer"
        >
          Rechercher
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-56 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] animate-pulse"
            />
          ))}
        </div>
      ) : questions.length === 0 ? (
        <div className="p-10 text-center rounded-lg border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500">
          Aucune question transmise ne correspond à votre recherche.
        </div>
      ) : (
        <div className="space-y-8">
          {questions.map((q) => {
            const resp = q.responses?.[0] ?? null;
            return (
              <article
                key={q.id}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] overflow-hidden"
              >
                <div className="p-6 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
                      Transmise le {new Date(q.transmittedAt).toLocaleDateString('fr-FR')} · Par{' '}
                      {q.transmittedByName}
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#111111] dark:text-white mt-1">
                      {q.title}
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                    {statusLabel[q.status] || q.status}
                  </span>
                </div>

                {/* Clear 5-stage structured separation */}
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                      01. Question étudiante
                    </div>
                    <div className="md:col-span-9 text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                      {q.studentQuestion}
                    </div>
                  </div>

                  <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                      02. Transmission par les délégués
                    </div>
                    <div className="md:col-span-9 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {q.delegateTransmissionNote}
                    </div>
                  </div>

                  <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#F5F5F5] dark:bg-[#111111]/60">
                    <div className="md:col-span-3 text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                      03. Réponse officielle du Bocal
                    </div>
                    <div className="md:col-span-9 text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                      {resp ? (
                        <div className="space-y-1.5">
                          <div className="text-xs text-neutral-500 dark:text-neutral-400">
                            {resp.responderRole}
                            {resp.authorizedAt
                              ? ` · Autorisée le ${new Date(resp.authorizedAt).toLocaleDateString('fr-FR')}`
                              : ''}
                          </div>
                          <p>{resp.bocalResponseText}</p>
                        </div>
                      ) : (
                        <span className="text-neutral-500 dark:text-neutral-400 italic">
                          En attente d’une réponse autorisée du Bocal.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                      04. Commentaire des délégués
                    </div>
                    <div className="md:col-span-9 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {resp?.delegateCommentary || 'Aucun commentaire complémentaire pour le moment.'}
                    </div>
                  </div>

                  <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                      05. Actions et suivi
                    </div>
                    <div className="md:col-span-9 text-sm text-neutral-700 dark:text-neutral-300 space-y-2">
                      <p>{resp?.actionTaken || 'Suivi en cours lors des prochaines réunions hebdomadaires.'}</p>
                      {resp?.documentLabel && (
                        <div className="inline-flex items-center gap-2 text-xs text-[#008688] dark:text-[#00BABC]">
                          <FileText className="w-3.5 h-3.5" />
                          {resp.documentUrl ? (
                            <a
                              href={resp.documentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline"
                            >
                              {resp.documentLabel}
                            </a>
                          ) : (
                            <span>Document associé : {resp.documentLabel}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
