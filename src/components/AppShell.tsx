import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Briefcase,
  ChevronDown,
  FileWarning,
  HeartHandshake,
  Home,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquareText,
  PhoneCall,
  Scale,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppLanguage } from '../types';

interface AppShellProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  titleTop?: string;
  titleBottom?: string;
  primaryCtaLabel?: string;
  primaryCtaPath?: string;
  rightRail?: React.ReactNode;
  children: React.ReactNode;
}

export default function AppShell({
  currentPath,
  onNavigate,
  rightRail,
  children,
}: AppShellProps) {
  const { user, language, setLanguage, t, unreadCount, notifications, markNotificationRead } =
    useApp();
  const [showNotifs, setShowNotifs] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errTarget, setErrTarget] = useState('Legal Information');
  const [errDesc, setErrDesc] = useState('');
  const [errStatus, setErrStatus] = useState('');
  const [errIsError, setErrIsError] = useState(false);
  const [errBusy, setErrBusy] = useState(false);

  const primaryNav = [
    { path: '/', label: t.nav.overview, icon: Home },
    { path: '/ask/', label: t.nav.ask, icon: MessageSquareText },
    { path: '/directory/', label: t.nav.directory, icon: Scale },
    { path: '/find/', label: t.nav.find, icon: MapPin },
    { path: '/support/', label: t.nav.support, icon: HeartHandshake },
  ];

  const secondaryNav = [
    { path: '/report/', label: t.nav.report, icon: FileWarning },
    { path: '/laws/', label: t.nav.laws, icon: BookOpen },
    { path: '/account/cases/', label: t.nav.dashboard, icon: LayoutDashboard },
    { path: '/portal/', label: t.nav.portal, icon: Briefcase },
    ...(user?.role === 'admin' ? [{ path: '/admin/', label: t.nav.admin, icon: ShieldCheck }] : []),
  ];

  const isActive = (p: string) => {
    if (p === '/') return currentPath === '/';
    return currentPath.startsWith(p);
  };

  const submitErrorReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (errBusy) return;
    setErrStatus('');
    setErrIsError(false);
    setErrBusy(true);
    try {
      const res = await fetch('/api/error-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType: errTarget, description: errDesc }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrIsError(true);
        setErrStatus(data.error || 'Could not submit report.');
        return;
      }
      setErrDesc('');
      setErrIsError(false);
      setErrStatus('Thank you. Your report has been logged for review.');
      setTimeout(() => {
        setShowErrorModal(false);
        setErrStatus('');
      }, 1400);
    } catch {
      setErrIsError(true);
      setErrStatus('Network error while submitting report.');
    } finally {
      setErrBusy(false);
    }
  };

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-[#F8F8F6] text-[#25242A] flex flex-col pb-24 md:pb-6">
      {/* Clean Minimal Single-Row Top Bar (No pill clutter, generous whitespace) */}
      <header className="sticky top-0 z-30 bg-[#FBF9FD]/95 backdrop-blur-md border-b border-[#E5D9ED] shrink-0">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
          >
            <img
              src="/static/pwa/icon-192.png"
              alt="HakiConnect"
              className="w-9 h-9 rounded-xl shadow-xs group-hover:scale-105 transition-transform"
            />
            <span className="font-display font-extrabold text-lg tracking-tight text-[#1E1A24]">
              Haki<span className="text-[#5B2A86]">Connect</span>
            </span>
          </button>

          {/* Clean Typography Primary Navigation (Desktop) */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
            {primaryNav.map((item) => {
              const active = isActive(item.path);
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.path);
                  }}
                  className={`text-sm font-semibold transition-colors whitespace-nowrap py-1 border-b-2 ${
                    active
                      ? 'text-[#5B2A86] border-[#5B2A86]'
                      : 'text-[#6B6475] border-transparent hover:text-[#1E1A24]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}

            {/* Calm "More" Dropdown for Secondary Services */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                className={`inline-flex items-center gap-1 text-sm font-semibold py-1 border-b-2 cursor-pointer transition-colors ${
                  secondaryNav.some((s) => isActive(s.path))
                    ? 'text-[#5B2A86] border-[#5B2A86]'
                    : 'text-[#6B6475] border-transparent hover:text-[#1E1A24]'
                }`}
              >
                <span>More</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {showMoreMenu && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setShowMoreMenu(false)}
                  />
                  <div className="absolute left-0 mt-2 w-60 rounded-2xl bg-white border border-[#E4D9F2] shadow-lg p-2 z-40 space-y-0.5">
                    {secondaryNav.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.path);
                      return (
                        <button
                          key={item.path}
                          type="button"
                          onClick={() => {
                            setShowMoreMenu(false);
                            onNavigate(item.path);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#F3EEF9] text-[#5B2A86]'
                              : 'text-[#1E1A24] hover:bg-[#FAF8FD]'
                          }`}
                        >
                          <Icon className="w-4 h-4 text-[#5B2A86]" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-[#F3EEF9]" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        setShowErrorModal(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#6B6475] hover:text-[#5B2A86] hover:bg-[#FAF8FD] cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Report an inaccuracy</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </nav>

          {/* Compact Right Utilities */}
          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label="Choose language"
              value={language}
              onChange={(e) => void setLanguage(e.target.value as AppLanguage)}
              className="rounded-full bg-white border border-[#E4D9F2] px-3 py-1.5 text-xs font-semibold text-[#1E1A24] outline-none cursor-pointer hover:border-[#5B2A86]"
            >
              <option value="English">EN</option>
              <option value="Luganda">LG</option>
              <option value="Kiswahili">SW</option>
            </select>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowNotifs((v) => !v)}
                  title="Notifications"
                  className="relative w-9 h-9 rounded-full bg-white border border-[#E4D9F2] text-[#1E1A24] flex items-center justify-center hover:border-[#5B2A86] transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#5B2A86] text-white text-[9px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {showNotifs && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setShowNotifs(false)}
                    />
                    <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-[#E4D9F2] shadow-lg z-40 p-3">
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#F3EEF9]">
                        <span className="text-xs font-bold text-[#1E1A24]">Notifications</span>
                        <button
                          type="button"
                          onClick={() => setShowNotifs(false)}
                          className="text-[#6B6475] hover:text-[#1E1A24] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#6B6475] py-3">All caught up.</p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {notifications.slice(0, 6).map((n) => (
                            <div
                              key={n.id}
                              onClick={() => {
                                void markNotificationRead(n.id);
                                if (n.linkPath) {
                                  setShowNotifs(false);
                                  onNavigate(n.linkPath);
                                }
                              }}
                              className={`p-2.5 rounded-xl text-xs cursor-pointer transition-colors ${
                                n.read
                                  ? 'bg-[#FAF8FD] text-[#6B6475]'
                                  : 'bg-transparent text-[#6B6475]'
                              }`}
                            >
                              <div className="font-bold text-[#5B2A86]">{n.title}</div>
                              <div className="mt-0.5 leading-snug">{n.body}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* User Avatar Circle (Mirrors Reference App Top-Right Avatar) */}
            <button
              type="button"
              onClick={() => onNavigate(user ? '/account/cases/' : '/account/login/')}
              title={user ? `Dashboard (${user.fullName || user.username})` : 'Sign in'}
              className="inline-flex items-center gap-2 rounded-full bg-white border border-[#E4D9F2] hover:border-[#5B2A86] pl-1.5 pr-3 py-1 transition-colors cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-[#5B2A86] text-white text-[11px] font-bold flex items-center justify-center">
                {user ? (
                  (user.fullName || user.username).slice(0, 2).toUpperCase()
                ) : (
                  <UserCheck className="w-3.5 h-3.5" />
                )}
              </span>
              <span className="hidden sm:inline text-xs font-semibold text-[#1E1A24]">
                {user ? (user.fullName || user.username).split(' ')[0] : t.auth.signInBtn}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 mx-auto w-full max-w-[1240px] px-4 sm:px-6 pt-5 pb-8">
        {rightRail ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-4 items-start">
            <div className="min-w-0 space-y-4">{children}</div>
            <aside className="space-y-3">{rightRail}</aside>
          </div>
        ) : (
          <div className="min-w-0 space-y-4">{children}</div>
        )}
      </main>

      {/* Minimal Quiet Footer */}
      <footer className="mx-auto w-full max-w-[1160px] px-4 sm:px-6 py-4 border-t border-[#E4D9F2]/70 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B6475]">
        <span>{t.disclaimer}</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setShowErrorModal(true)}
            className="text-[#5B2A86] font-semibold hover:underline cursor-pointer"
          >
            Report inaccuracy
          </button>
          <a href="tel:999" className="inline-flex items-center gap-1 font-semibold text-[#8A1F11] hover:underline">
            <PhoneCall className="w-3.5 h-3.5" />
            999 · Sauti 116
          </a>
        </div>
      </footer>

      {/* Mobile Hamburger Slide-Up Menu Drawer (Rendered outside hidden desktop nav) */}
      {showMobileMenu && (
        <div className="md:hidden fixed inset-0 z-40">
          <div
            className="fixed inset-0 bg-[#1E1A24]/35 backdrop-blur-[2px]"
            onClick={() => setShowMobileMenu(false)}
          />
          <div
            role="dialog"
            aria-label="All HakiConnect services"
            className="fixed inset-x-3 bottom-20 z-50 rounded-3xl bg-white border border-[#E4D9F2] shadow-2xl p-4 space-y-2 max-h-[70dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F3EEF9]">
              <span className="font-display font-bold text-sm text-[#1E1A24]">
                More Services
              </span>
              <button
                type="button"
                onClick={() => setShowMobileMenu(false)}
                aria-label="Close menu"
                className="w-8 h-8 rounded-full bg-[#FAF8FD] text-[#6B6475] hover:text-[#1E1A24] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1">
              {[...primaryNav, ...secondaryNav].map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <button
                    key={`mob-${item.path}`}
                    type="button"
                    onClick={() => {
                      setShowMobileMenu(false);
                      onNavigate(item.path);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#5B2A86] text-white'
                        : 'text-[#1E1A24] hover:bg-[#FAF8FD]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#5B2A86]'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#F3EEF9] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowErrorModal(true);
                }}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#6B6475] hover:text-[#5B2A86] cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Report an inaccuracy
              </button>
              <a
                href="tel:999"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FDF1EF] text-[#8A1F11] text-xs font-bold"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                Call 999
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Full-width mobile navigation: evenly spaced, edge-to-edge and safe-area aware. */}
      <nav
        className="md:hidden fixed inset-x-0 bottom-0 z-50 w-full bg-[#FBF9FD]/98 backdrop-blur-md border-t border-[#DED0E9] shadow-[0_-4px_18px_rgba(30,26,36,0.07)] flex items-stretch gap-0 px-1 pt-1 pb-[env(safe-area-inset-bottom)]"
        aria-label="Mobile navigation"
      >
        {[
          { path: '/', icon: Home, label: 'Home' },
          { path: '/ask/', icon: MessageSquareText, label: 'Ask AI' },
          { path: '/directory/', icon: Scale, label: 'Lawyers' },
          { path: '/find/', icon: MapPin, label: 'Map' },
        ].map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                setShowMobileMenu(false);
                onNavigate(item.path);
              }}
              title={item.label}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 min-w-0 min-h-[3.6rem] flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors cursor-pointer ${
                active ? 'text-white bg-[#5B2A86] shadow-sm' : 'text-[#77727D] hover:bg-[#F1EAF6]'
              }`}
            >
              <Icon className="w-[1.15rem] h-[1.15rem]" />
              <span className="text-[10px] leading-none font-semibold truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setShowMobileMenu((v) => !v)}
          title={showMobileMenu ? 'Close menu' : 'More services'}
          aria-label={showMobileMenu ? 'Close menu' : 'More services'}
          aria-expanded={showMobileMenu}
          className={`flex-1 min-w-0 min-h-[3.6rem] flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 cursor-pointer transition-colors ${
            showMobileMenu ? 'text-white bg-[#5B2A86] shadow-sm' : 'text-[#77727D] hover:bg-[#F1EAF6]'
          }`}
        >
          {showMobileMenu ? <X className="w-[1.15rem] h-[1.15rem]" /> : <Menu className="w-[1.15rem] h-[1.15rem]" />}
          <span className="text-[10px] leading-none font-semibold">More</span>
        </button>
      </nav>

      {/* Report Error Modal */}
      {showErrorModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1A24]/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowErrorModal(false);
              setErrStatus('');
              setErrIsError(false);
            }
          }}
        >
          <div className="bg-white rounded-3xl border border-[#E4D9F2] shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-lg text-[#1E1A24] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#5B2A86]" />
                Report Inaccurate Info
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowErrorModal(false);
                  setErrStatus('');
                  setErrIsError(false);
                }}
                className="text-[#6B6475] hover:text-[#1E1A24] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitErrorReport} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#1E1A24] mb-1">Category</label>
                <select
                  value={errTarget}
                  onChange={(e) => setErrTarget(e.target.value)}
                  className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm bg-white"
                >
                  <option value="Legal Information">Legal Information / Statute Citation</option>
                  <option value="Provider Directory">Lawyer / Legal Aid Contact Details</option>
                  <option value="Police / LC Map">Police Station / LC Office Location</option>
                  <option value="Translation">Luganda / Kiswahili Translation</option>
                  <option value="Technical Bug">Technical Issue</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1E1A24] mb-1">
                  What should we verify or fix?
                </label>
                <textarea
                  rows={4}
                  required
                  value={errDesc}
                  onChange={(e) => setErrDesc(e.target.value)}
                  placeholder="Describe the page, law, office, or issue..."
                  className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
                />
              </div>
              {errStatus && (
                <div
                  className={`text-xs font-semibold p-2.5 rounded-xl ${
                    errIsError ? 'text-[#8A1F11] bg-[#FDF1EF]' : 'text-[#2E7D4F] bg-[#E8F5EE]'
                  }`}
                >
                  {errStatus}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowErrorModal(false);
                    setErrStatus('');
                    setErrIsError(false);
                  }}
                  className="px-4 py-2 rounded-full border border-[#E4D9F2] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={errBusy}
                  className="px-4 py-2 rounded-full bg-[#5B2A86] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {errBusy ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function QuickRailCard({
  title,
  desc,
  icon: Icon,
  onClick,
}: {
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left rounded-2xl bg-white border border-[#E4D9F2] hover:border-[#5B2A86] p-4 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-[#F3EEF9] text-[#5B2A86] flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <div className="font-display font-bold text-sm text-[#1E1A24]">{title}</div>
      </div>
      <div className="mt-1.5 text-xs text-[#6B6475] line-clamp-2">{desc}</div>
    </button>
  );
}
