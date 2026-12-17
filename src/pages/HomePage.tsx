import React, { useEffect, useState } from 'react';
import { ArrowRight, MessageSquare, Shield, Lock, CheckCircle2 } from 'lucide-react';
import {
  NEWS_CATEGORY_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type AppPage,
  type DelegateProfile,
  type NewsArticleItem,
  type RequestCategory,
  type RequestPriority,
  type RequestStatus,
} from '../types';
import { copy, type Lang } from '../i18n';

interface OverviewResponse {
  stats: {
    totalRequests: number;
    resolvedRequests: number;
    transmittedQuestions: number;
    openPolls: number;
  };
  delegates: DelegateProfile[];
  recentRequests: {
    id: number;
    trackingCode: string;
    title: string;
    description: string;
    category: RequestCategory | null;
    priority: RequestPriority;
    status: RequestStatus;
    upvoteCount: number;
    isAnonymous: boolean;
    updatedAt: string;
  }[];
  recentResponses: {
    responseId: number;
    questionId: number;
    questionTitle: string;
    categorySlug: string;
    bocalResponseText: string;
    actionTaken: string;
    responderRole: string;
    authorizedAt: string | null;
  }[];
  recentNews: NewsArticleItem[];
}

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
  onOpenNewsArticle?: (articleId: number) => void;
  lang: Lang;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate, onOpenNewsArticle, lang }) => {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const t = copy[lang];

  useEffect(() => {
    let active = true;
    fetch('/api/public/overview')
      .then(async (res) => {
        if (!res.ok) throw new Error('Erreur lors du chargement de la page d’accueil.');
        return res.json();
      })
      .then((json: OverviewResponse) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Erreur réseau');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const formatDate = (iso: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div>
      {/* Hero Section (Split-column with equal-height media & clean KPI row below) */}
      <section className="border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <p className="text-sm font-medium text-[#008688] dark:text-[#00BABC]">
                {t.home.kicker}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#111111] dark:text-white leading-[1.1]">
                {t.home.heroTitle}
              </h1>
              <p className="text-base sm:text-lg text-neutral-600 dark:text-neutral-300 max-w-2xl leading-relaxed">
                {t.home.heroSubtitle}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('submit')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{t.home.ctaSubmit}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md border border-neutral-300 dark:border-neutral-700 text-[#111111] dark:text-white font-semibold text-sm hover:bg-[#F5F5F5] dark:hover:bg-[#1E1E1E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{t.home.ctaContact}</span>
                </button>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-6 text-xs text-neutral-500 dark:text-neutral-400">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#00BABC]" />
                  Anonymat réel sans compte requis
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#00BABC]" />
                  Modération avant publication
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#00BABC]" />
                  Réponses autorisées du Bocal
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-full min-h-[280px] rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E]">
                <img
                  src="/src/assets/images/hero_campus_agora_1797541598608.jpg"
                  alt="Espace collaboratif étudiant 42 Agora"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-column Public Statistics Strip */}
          <div className="mt-12 pt-8 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="font-mono-tabular text-3xl font-semibold text-[#111111] dark:text-white">
                {loading ? '—' : data?.stats.totalRequests ?? 0}
              </div>
              <div className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {t.home.statTotal}
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-3xl font-semibold text-[#008688] dark:text-[#00BABC]">
                {loading ? '—' : data?.stats.resolvedRequests ?? 0}
              </div>
              <div className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {t.home.statResolved}
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-3xl font-semibold text-[#111111] dark:text-white">
                {loading ? '—' : data?.stats.transmittedQuestions ?? 0}
              </div>
              <div className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {t.home.statBocal}
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-3xl font-semibold text-[#111111] dark:text-white">
                {loading ? '—' : data?.stats.openPolls ?? 0}
              </div>
              <div className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {t.home.statPolls}
              </div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
          <div className="p-4 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        </div>
      )}

      {/* Presentation & Delegates Team */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] dark:text-white">
              {t.home.delegatesTitle}
            </h2>
            <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 mt-1">
              {t.home.delegatesSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="text-sm font-semibold text-[#008688] dark:text-[#00BABC] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            Contacter ou prendre rendez-vous →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {(data?.delegates ?? []).map((del) => (
            <article
              key={del.id}
              className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] overflow-hidden flex flex-col"
            >
              <div className="aspect-square bg-[#F5F5F5] dark:bg-[#111111] overflow-hidden">
                {del.photoUrl ? (
                  <img
                    src={del.photoUrl}
                    alt={del.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-display text-3xl font-bold text-neutral-400">
                    {del.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#111111] dark:text-white">
                    {del.fullName}
                  </h3>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 font-mono-tabular">
                    {del.campusLogin} · {del.cohort}
                  </div>
                  <p className="text-xs font-medium text-[#008688] dark:text-[#00BABC] mt-2">
                    {del.roleTitle}
                  </p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-2 line-clamp-3">
                    {del.bio}
                  </p>
                </div>
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400">
                  Permanence : {del.officeHours}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Latest Public Requests & Authorized Bocal Responses */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-b border-neutral-200 dark:border-neutral-800">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left: Latest Public Requests */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-2xl font-bold text-[#111111] dark:text-white">
                {t.home.recentRequestsTitle}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="text-sm font-semibold text-[#008688] dark:text-[#00BABC] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.home.viewAll} →
              </button>
            </div>

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-[#1E1E1E]">
              {(data?.recentRequests ?? []).map((req) => (
                <div key={req.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular">
                    <span>{req.trackingCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{req.category ? (lang === 'fr' ? req.category.labelFr : req.category.labelEn) : 'Général'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#008688] dark:text-[#00BABC]">
                      {STATUS_LABELS[req.status]?.[lang] ?? req.status}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#111111] dark:text-white">
                    {req.title}
                  </h3>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300 line-clamp-2">
                    {req.description}
                  </p>
                  <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 pt-1">
                    <span>Priorité : {PRIORITY_LABELS[req.priority]?.[lang] ?? req.priority}</span>
                    <span className="font-mono-tabular">
                      {req.upvoteCount} soutiens · {formatDate(req.updatedAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Latest Official Bocal Responses */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-2xl font-bold text-[#111111] dark:text-white">
                {t.home.recentResponsesTitle}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('bocal')}
                className="text-sm font-semibold text-[#008688] dark:text-[#00BABC] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.home.viewAll} →
              </button>
            </div>

            <div className="space-y-4">
              {(data?.recentResponses ?? []).map((resp) => (
                <article
                  key={resp.responseId}
                  className="p-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular">
                    <span>{resp.responderRole}</span>
                    <span>{formatDate(resp.authorizedAt)}</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#111111] dark:text-white">
                    {resp.questionTitle}
                  </h3>
                  <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    {resp.bocalResponseText}
                  </p>
                  {resp.actionTaken && (
                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-300">
                      <span className="font-semibold text-[#111111] dark:text-white">Action entreprise : </span>
                      {resp.actionTaken}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* News & Events */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex items-end justify-between gap-4 mb-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] dark:text-white">
            {t.home.recentNewsTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('news')}
            className="text-sm font-semibold text-[#008688] dark:text-[#00BABC] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            {t.home.viewAll} →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {(data?.recentNews ?? []).map((article) => (
            <article
              key={article.id}
              onClick={() =>
                onOpenNewsArticle ? onOpenNewsArticle(article.id) : onNavigate('news')
              }
              className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] p-5 flex flex-col justify-between space-y-4 hover:border-[#00BABC] transition-colors cursor-pointer"
            >
              <div className="space-y-2.5">
                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular">
                  {NEWS_CATEGORY_LABELS[article.category]?.[lang] ?? article.category} ·{' '}
                  {formatDate(article.publishedAt)}
                </div>
                <h3 className="font-display text-base font-semibold text-[#111111] dark:text-white leading-snug">
                  {article.title}
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 line-clamp-3">
                  {article.summary}
                </p>
              </div>
              <div className="text-xs font-medium text-[#008688] dark:text-[#00BABC]">
                Lire l’article →
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
