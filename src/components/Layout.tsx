import React, { useState } from 'react';
import { Menu, Moon, Sun, X, ShieldCheck, User, LogIn, LogOut } from 'lucide-react';
import type { AppPage, UserProfile } from '../types';
import { copy, type Lang } from '../i18n';

interface LayoutProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  user: UserProfile | null;
  onSignIn: () => void;
  onSignOut: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  lang: Lang;
  onToggleLang: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  currentPage,
  onNavigate,
  user,
  onSignIn,
  onSignOut,
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const t = copy[lang];

  const navItems: { page: AppPage; label: string }[] = [
    { page: 'requests', label: t.nav.requests },
    { page: 'bocal', label: t.nav.bocal },
    { page: 'contact', label: t.nav.delegates },
    { page: 'polls', label: t.nav.polls },
    { page: 'news', label: t.nav.news },
  ];

  const handleNav = (page: AppPage) => {
    setMobileMenuOpen(false);
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111] dark:bg-[#111111] dark:text-white transition-colors duration-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111111]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="font-display text-xl font-bold tracking-tight text-[#111111] dark:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00BABC]"
          >
            42 Agora
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-neutral-600 dark:text-neutral-300">
            {navItems.map((item) => {
              const active = currentPage === item.page;
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => handleNav(item.page)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#00BABC] text-[#111111] dark:text-white font-semibold'
                      : 'border-transparent hover:text-[#111111] dark:hover:text-white hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA button (+ mobile toggle on small screens) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('submit')}
              className="px-4 py-2 text-sm font-semibold rounded-md bg-[#111111] text-white dark:bg-[#00BABC] dark:text-[#111111] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.submitCta}
            </button>
            <button
              type="button"
              aria-label="Ouvrir le menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-md border border-neutral-200 dark:border-neutral-800 text-[#111111] dark:text-white cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-neutral-200 dark:border-neutral-800 px-4 py-4 space-y-2 bg-[#F5F5F5] dark:bg-[#1E1E1E]">
            {navItems.map((item) => (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`block w-full text-left px-3 py-2.5 rounded-md text-sm font-medium cursor-pointer ${
                  currentPage === item.page
                    ? 'bg-white dark:bg-[#111111] text-[#008688] dark:text-[#00BABC] font-semibold'
                    : 'text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleNav('student')}
                className="px-3 py-2 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700"
              >
                {t.nav.studentSpace}
              </button>
              <button
                type="button"
                onClick={() => handleNav('admin')}
                className="px-3 py-2 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700"
              >
                {t.nav.adminDashboard}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Compact Workspace Utility Toolbar */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleNav('student')}
              className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                currentPage === 'student'
                  ? 'text-[#008688] dark:text-[#00BABC]'
                  : 'text-neutral-700 dark:text-neutral-300 hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>{t.nav.studentSpace}</span>
            </button>
            <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                currentPage === 'admin'
                  ? 'text-[#008688] dark:text-[#00BABC]'
                  : 'text-neutral-700 dark:text-neutral-300 hover:text-[#111111] dark:hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.nav.adminDashboard}</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleLang}
              className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 font-mono-tabular text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:border-[#00BABC] cursor-pointer whitespace-nowrap shrink-0"
              title="Changer de langue"
            >
              {lang === 'fr' ? 'FR · EN' : 'EN · FR'}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Basculer le thème clair/sombre"
              className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-[#00BABC] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-neutral-600 dark:text-neutral-300 truncate max-w-[160px]">
                  {user.displayName} ({user.role})
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3 h-3" />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#111111] dark:border-neutral-600 text-[#111111] dark:text-white font-medium hover:bg-neutral-200/50 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3 h-3" />
                <span>{t.nav.signIn}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800 bg-[#F5F5F5] dark:bg-[#1E1E1E] mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <div className="font-display text-lg font-bold text-[#111111] dark:text-white">
              42 Agora
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {t.footer.disclaimer}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              {t.footer.privacy}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2 text-sm">
            <div className="font-semibold text-[#111111] dark:text-white">Plateforme</div>
            <ul className="space-y-1.5 text-neutral-600 dark:text-neutral-400">
              <li>
                <button type="button" onClick={() => handleNav('submit')} className="hover:text-[#00BABC] cursor-pointer">
                  Soumettre une demande
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('requests')} className="hover:text-[#00BABC] cursor-pointer">
                  Suivi des demandes publiques
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('bocal')} className="hover:text-[#00BABC] cursor-pointer">
                  Questions au Bocal
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('polls')} className="hover:text-[#00BABC] cursor-pointer">
                  Sondages & Consultations
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2 text-sm">
            <div className="font-semibold text-[#111111] dark:text-white">Représentation & Données</div>
            <ul className="space-y-1.5 text-neutral-600 dark:text-neutral-400">
              <li>
                <button type="button" onClick={() => handleNav('contact')} className="hover:text-[#00BABC] cursor-pointer">
                  Contacter les délégués / Prendre rendez-vous
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('news')} className="hover:text-[#00BABC] cursor-pointer">
                  Actualités & Comptes rendus
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('student')} className="hover:text-[#00BABC] cursor-pointer">
                  Espace étudiant & Gestion des données (RGPD)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('admin')} className="hover:text-[#00BABC] cursor-pointer">
                  Portail d’administration des délégués
                </button>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
};
