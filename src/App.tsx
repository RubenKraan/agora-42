import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOut, optionalAuthFetch, signInWithGoogle } from './lib/firebase';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { SubmitRequestPage } from './pages/SubmitRequestPage';
import { RequestsFeedPage } from './pages/RequestsFeedPage';
import { BocalQuestionsPage } from './pages/BocalQuestionsPage';
import { ContactDelegatesPage } from './pages/ContactDelegatesPage';
import { PollsPage } from './pages/PollsPage';
import { NewsPage } from './pages/NewsPage';
import { StudentSpacePage } from './pages/StudentSpacePage';
import { DelegateAdminPage } from './pages/DelegateAdminPage';
import type { AppPage, UserProfile } from './types';
import type { Lang } from './i18n';

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
  const [adminInitialTab, setAdminInitialTab] = useState<'requests' | 'delegates'>('requests');
  const [trackingCodePrefill, setTrackingCodePrefill] = useState<string | undefined>(undefined);
  const [selectedNewsId, setSelectedNewsId] = useState<number | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('agora-theme') : null;
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [lang, setLang] = useState<Lang>('fr');
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('agora-theme', theme);
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        return;
      }
      try {
        const res = await optionalAuthFetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          setUser(data.user ?? null);
        }
      } catch {
        setUser(null);
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'La connexion Google a été annulée ou bloquée par le navigateur.',
      );
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    if (currentPage === 'admin' || currentPage === 'student') {
      setCurrentPage('home');
    }
  };

  const handleNavigate = (page: AppPage, trackingCode?: string) => {
    setAdminInitialTab('requests');
    setTrackingCodePrefill(trackingCode);
    setSelectedNewsId(null);
    setCurrentPage(page);
  };

  return (
    <Layout
      currentPage={currentPage}
      onNavigate={handleNavigate}
      user={user}
      onSignIn={handleSignIn}
      onSignOut={handleSignOut}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      lang={lang}
      onToggleLang={() => setLang((prev) => (prev === 'fr' ? 'en' : 'fr'))}
    >
      {authError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-3 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex justify-between">
            <span>{authError}</span>
            <button type="button" onClick={() => setAuthError(null)} className="font-semibold cursor-pointer">
              Fermer
            </button>
          </div>
        </div>
      )}

      {currentPage === 'home' && (
        <HomePage
          onNavigate={handleNavigate}
          onOpenNewsArticle={(articleId) => {
            setSelectedNewsId(articleId);
            setCurrentPage('news');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          lang={lang}
        />
      )}
      {currentPage === 'submit' && (
        <SubmitRequestPage user={user} onSignIn={handleSignIn} onNavigate={handleNavigate} />
      )}
      {currentPage === 'requests' && (
        <RequestsFeedPage
          user={user}
          onSignIn={handleSignIn}
          lang={lang}
          initialTrackingCode={trackingCodePrefill}
        />
      )}
      {currentPage === 'bocal' && <BocalQuestionsPage />}
      {currentPage === 'contact' && (
        <ContactDelegatesPage
          user={user}
          onManageDelegates={() => {
            setAdminInitialTab('delegates');
            setCurrentPage('admin');
          }}
        />
      )}
      {currentPage === 'polls' && <PollsPage user={user} onSignIn={handleSignIn} />}
      {currentPage === 'news' && (
        <NewsPage
          lang={lang}
          initialArticleId={selectedNewsId}
          onClearInitialArticle={() => setSelectedNewsId(null)}
        />
      )}
      {currentPage === 'student' && (
        <StudentSpacePage
          user={user}
          onSignIn={handleSignIn}
          onUserUpdated={setUser}
          lang={lang}
        />
      )}
      {currentPage === 'admin' && (
        <DelegateAdminPage user={user} onSignIn={handleSignIn} initialTab={adminInitialTab} />
      )}
    </Layout>
  );
}
