import React, { useEffect, useState } from 'react';
import { ArrowLeft, Calendar } from 'lucide-react';
import { NEWS_CATEGORY_LABELS, type NewsArticleItem } from '../types';
import type { Lang } from '../i18n';

interface NewsPageProps {
  lang: Lang;
  initialArticleId?: number | null;
  onClearInitialArticle?: () => void;
}

export const NewsPage: React.FC<NewsPageProps> = ({
  lang,
  initialArticleId,
  onClearInitialArticle,
}) => {
  const [articles, setArticles] = useState<NewsArticleItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticleItem | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (categoryFilter) params.set('category', categoryFilter);
    fetch(`/api/news?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setArticles(d.articles || []))
      .catch(() => setArticles([]))
      .finally(() => setLoading(false));
  }, [categoryFilter]);

  useEffect(() => {
    if (!initialArticleId) return;
    const matched = articles.find((a) => a.id === initialArticleId);
    if (matched) {
      setSelectedArticle(matched);
      return;
    }
    let active = true;
    fetch(`/api/news/${initialArticleId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.article) {
          setSelectedArticle(d.article);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialArticleId, articles]);

  const categories: { key: string; label: string }[] = [
    { key: '', label: 'Tout' },
    { key: 'actualite', label: 'Actualités' },
    { key: 'annonce', label: 'Annonces' },
    { key: 'compte_rendu', label: 'Comptes rendus' },
    { key: 'projet', label: 'Projets' },
    { key: 'evenement', label: 'Événements' },
  ];

  const handleCloseReader = () => {
    setSelectedArticle(null);
    onClearInitialArticle?.();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 max-w-3xl">
        <h1 className="font-display text-3xl font-bold text-[#111111] dark:text-white">
          Actualités, Comptes rendus & Événements
        </h1>
        <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300">
          Retrouvez les communications de vos délégués, les comptes rendus de réunions avec le Bocal
          et les chantiers en cours sur le campus.
        </p>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-[#F5F5F5] dark:bg-[#1E1E1E] w-fit">
        {categories.map((cat) => (
          <button
            key={cat.key || 'all'}
            type="button"
            onClick={() => setCategoryFilter(cat.key)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === cat.key
                ? 'bg-white dark:bg-[#111111] text-[#111111] dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-[#111111] dark:hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {selectedArticle && (
        <article className="rounded-lg border border-[#00BABC] bg-white dark:bg-[#1E1E1E] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
            <button
              type="button"
              onClick={handleCloseReader}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008688] dark:text-[#00BABC] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour aux actualités</span>
            </button>
            <div className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
              {NEWS_CATEGORY_LABELS[selectedArticle.category]?.[lang] ?? selectedArticle.category} ·{' '}
              {new Date(selectedArticle.publishedAt).toLocaleDateString('fr-FR')} ·{' '}
              {selectedArticle.authorName}
            </div>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] dark:text-white">
            {selectedArticle.title}
          </h2>
          {selectedArticle.eventDate && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#008688] dark:text-[#00BABC]">
              <Calendar className="w-3.5 h-3.5" />
              <span>{selectedArticle.eventDate}</span>
            </div>
          )}
          <p className="text-sm sm:text-base font-medium text-neutral-700 dark:text-neutral-200 max-w-3xl">
            {selectedArticle.summary}
          </p>
          {selectedArticle.imageUrl && (
            <div className="max-h-[420px] rounded-md overflow-hidden border border-neutral-200 dark:border-neutral-800">
              <img
                src={selectedArticle.imageUrl}
                alt={selectedArticle.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line max-w-3xl">
            {selectedArticle.content}
          </div>
        </article>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-44 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] animate-pulse"
            />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="p-10 text-center rounded-lg border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500">
          Aucune publication dans cette catégorie pour le moment.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {articles.map((article) => (
            <article
              key={article.id}
              onClick={() => {
                setSelectedArticle(article);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] overflow-hidden flex flex-col hover:border-[#00BABC] transition-colors cursor-pointer"
            >
              {article.imageUrl && (
                <div className="h-48 bg-[#F5F5F5] dark:bg-[#111111] overflow-hidden">
                  <img
                    src={article.imageUrl}
                    alt={article.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
                    {NEWS_CATEGORY_LABELS[article.category]?.[lang] ?? article.category} ·{' '}
                    {new Date(article.publishedAt).toLocaleDateString('fr-FR')}
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#111111] dark:text-white">
                    {article.title}
                  </h3>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300">{article.summary}</p>
                  {article.eventDate && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#008688] dark:text-[#00BABC] pt-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{article.eventDate}</span>
                    </div>
                  )}
                </div>
                <div className="text-xs font-semibold text-[#008688] dark:text-[#00BABC]">
                  Lire le dossier complet →
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
