import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { authFetch, optionalAuthFetch } from '../lib/firebase';
import type { PollItem, UserProfile } from '../types';

interface PollsPageProps {
  user: UserProfile | null;
  onSignIn: () => void;
}

export const PollsPage: React.FC<PollsPageProps> = ({ user, onSignIn }) => {
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selections, setSelections] = useState<Record<number, number[]>>({});
  const [feedback, setFeedback] = useState<{ pollId: number; text: string; isError?: boolean } | null>(
    null,
  );
  const [votingId, setVotingId] = useState<number | null>(null);

  const loadPolls = async () => {
    setLoading(true);
    try {
      const res = await optionalAuthFetch('/api/polls');
      const data = await res.json();
      setPolls(data.polls || []);
    } catch {
      setPolls([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolls();
  }, [user?.id]);

  const toggleOption = (poll: PollItem, optionId: number) => {
    setSelections((prev) => {
      const current = prev[poll.id] || [];
      if (!poll.allowMultipleChoices) {
        return { ...prev, [poll.id]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [poll.id]: current.filter((id) => id !== optionId) };
      }
      return { ...prev, [poll.id]: [...current, optionId] };
    });
  };

  const handleVote = async (pollId: number) => {
    if (!user) {
      onSignIn();
      return;
    }
    const chosen = selections[pollId] || [];
    if (chosen.length === 0) {
      setFeedback({ pollId, text: 'Sélectionnez au moins une option avant de voter.', isError: true });
      return;
    }

    setVotingId(pollId);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionIds: chosen }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Vote impossible.');
      setFeedback({ pollId, text: 'Votre participation a bien été enregistrée.' });
      await loadPolls();
    } catch (err) {
      setFeedback({
        pollId,
        text: err instanceof Error ? err.message : 'Erreur lors du vote.',
        isError: true,
      });
    } finally {
      setVotingId(null);
    }
  };

  const pollTypeLabel: Record<PollItem['pollType'], string> = {
    poll: 'Sondage',
    consultation: 'Consultation étudiante',
    vote: 'Vote sur proposition',
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-[#111111] dark:text-white">
          Sondages & Consultations étudiantes
        </h1>
        <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 max-w-3xl">
          Participez aux consultations lancées par vos délégués. Pour empêcher les votes multiples,
          l’authentification étudiante est vérifiée côté serveur.
        </p>
      </div>

      <div className="p-4 rounded-md border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] flex items-start gap-3 text-xs text-neutral-600 dark:text-neutral-300">
        <Info className="w-4 h-4 text-[#00BABC] shrink-0 mt-0.5" />
        <p>
          <strong>Transparence sur le scrutin :</strong> 42 Agora ne prétend pas offrir un bulletin
          cryptographique à preuve nulle de connaissance. Afin de garantir un vote unique par compte
          étudiant, la table des votes associe votre identifiant utilisateur à votre choix en base de
          données ; seuls les résultats agrégés sont affichés publiquement.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-48 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {polls.map((poll) => {
            const hasVoted = poll.userVotedOptionIds.length > 0;
            const totalVotes = poll.options.reduce((acc, o) => acc + (o.voteCount || 0), 0);
            const selected = selections[poll.id] || [];

            return (
              <article
                key={poll.id}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
                    {pollTypeLabel[poll.pollType]} · Clôture le{' '}
                    {new Date(poll.closesAt).toLocaleDateString('fr-FR')} · {poll.totalVoters} participant(s)
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      poll.status === 'open'
                        ? 'text-[#008688] dark:text-[#00BABC]'
                        : 'text-neutral-500'
                    }`}
                  >
                    {poll.status === 'open' ? 'Ouvert' : 'Clôturé'}
                  </span>
                </div>

                <div>
                  <h2 className="font-display text-xl font-bold">{poll.title}</h2>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">
                    {poll.description}
                  </p>
                </div>

                <div className="space-y-2.5">
                  {poll.options.map((opt) => {
                    const count = opt.voteCount ?? 0;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const isChecked =
                      selected.includes(opt.id) || poll.userVotedOptionIds.includes(opt.id);
                    const canSelect = poll.status === 'open' && !hasVoted;

                    return (
                      <div
                        key={opt.id}
                        onClick={() => canSelect && toggleOption(poll, opt.id)}
                        className={`p-3.5 rounded-md border transition-colors ${
                          canSelect ? 'cursor-pointer' : ''
                        } ${
                          isChecked
                            ? 'border-[#00BABC] bg-[#00BABC]/5 dark:bg-[#00BABC]/10'
                            : 'border-neutral-200 dark:border-neutral-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-2.5 font-medium">
                            <input
                              type={poll.allowMultipleChoices ? 'checkbox' : 'radio'}
                              checked={isChecked}
                              disabled={!canSelect}
                              onChange={() => canSelect && toggleOption(poll, opt.id)}
                              className="accent-[#00BABC]"
                            />
                            <span>{opt.label}</span>
                          </div>
                          {poll.resultsPublished && (
                            <span className="font-mono-tabular text-xs text-neutral-600 dark:text-neutral-300">
                              {count} ({pct}%)
                            </span>
                          )}
                        </div>

                        {poll.resultsPublished && (
                          <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                            <div
                              className="h-full bg-[#00BABC] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {feedback?.pollId === poll.id && (
                  <p
                    className={`text-xs font-medium ${
                      feedback.isError
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-[#008688] dark:text-[#00BABC]'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {poll.transparencyNotice}
                  </span>

                  {poll.status === 'open' && !hasVoted ? (
                    <button
                      type="button"
                      disabled={votingId === poll.id}
                      onClick={() => handleVote(poll.id)}
                      className="px-5 py-2 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {user
                        ? votingId === poll.id
                          ? 'Enregistrement…'
                          : 'Valider mon vote'
                        : 'Se connecter pour voter'}
                    </button>
                  ) : hasVoted ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                      <CheckCircle2 className="w-4 h-4" />
                      Vote enregistré
                    </span>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
