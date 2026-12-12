import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileWarning,
  HeartHandshake,
  MapPin,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

function getTimeGreeting(lang: string): string {
  const hr = new Date().getHours();
  if (lang === 'Luganda') {
    if (hr < 12) return 'Wasuze otya nno';
    if (hr < 17) return 'Osiibye otya';
    return 'Oraire otya';
  }
  if (lang === 'Kiswahili') {
    if (hr < 12) return 'Habari ya asubuhi';
    if (hr < 17) return 'Habari ya mchana';
    return 'Habari ya jioni';
  }
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomePage({ onNavigate }: HomePageProps) {
  const { user, language, t } = useApp();
  const [showAllSituations, setShowAllSituations] = useState(false);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem('hakiWelcomed');
    } catch {
      return false;
    }
  });

  const hideWelcome = () => {
    try {
      sessionStorage.setItem('hakiWelcomed', '1');
    } catch {
      // ignore
    }
    setShowWelcome(false);
  };

  useEffect(() => {
    if (!showWelcome) return;
    const timer = setTimeout(hideWelcome, 2600);
    return () => clearTimeout(timer);
  }, [showWelcome]);

  const launchSituation = (situationId: string, label: string) => {
    if (situationId === 'need_lawyer' || situationId === 'legal_aid') {
      onNavigate('/directory/');
      return;
    }
    if (situationId === 'lost_income') {
      onNavigate('/support/');
      return;
    }
    if (situationId === 'police_assistance') {
      onNavigate('/find/');
      return;
    }
    try {
      sessionStorage.setItem('hakiPendingPrompt', label);
      sessionStorage.setItem('hakiPendingSituationId', situationId);
    } catch {
      // ignore
    }
    onNavigate('/ask/');
  };

  const firstName = user ? (user.fullName || user.username).split(' ')[0] : '';
  const greeting = getTimeGreeting(language);
  const visibleSituations = showAllSituations ? t.situations : t.situations.slice(0, 4);

  return (
    <>
      {showWelcome && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center gap-5 p-6 text-center">
          <img
            src="/static/pwa/logo.png"
            alt="HakiConnect - Justice closer to home"
            className="w-[min(78vw,310px)] h-auto"
          />
          <p className="text-[#5B2A86] text-base font-medium max-w-sm">
            {t.tagline}
          </p>
          <button
            type="button"
            onClick={hideWelcome}
            className="bg-[#5B2A86] text-white rounded-full px-8 py-3 font-semibold text-sm hover:bg-[#451E68] transition-colors cursor-pointer"
          >
            Continue
          </button>
        </div>
      )}

      <AppShell currentPath="/" onNavigate={onNavigate}>
        <div className="mx-auto max-w-[920px] space-y-5 sm:space-y-6 py-1 sm:py-2">
          {/* 1. Spacious Display Greeting */}
          <section className="space-y-1 px-1">
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight leading-[1.08] text-[#1E1A24]">
              {greeting}
              {firstName ? (
                <>
                  , <span className="text-[#5B2A86]">{firstName}</span>
                </>
              ) : (
                <>
                  .<br />
                  <span className="text-[#5B2A86]">{t.tagline}.</span>
                </>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B6475]">
              {user?.district ? `${user.district}, Uganda` : 'Uganda Legal Aid'}
            </p>
          </section>

          {/* 2. Signature Bento Grid — Law-First Visual + 50% Fewer Words */}
          <section className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
            {/* CSS selector 1: Constitutional Arrest & Bail Visual Card (Replaces map route with Scales & 48h Law Graphic) */}
            <div className="md:col-span-6 rounded-2xl bg-gradient-to-br from-[#4B236C] via-[#5B2A86] to-[#76509B] text-white border border-[#5B2A86] p-5 sm:p-6 flex flex-col justify-between min-h-[215px] sm:min-h-[270px] relative overflow-hidden">
              {/* Law-native backdrop: subtle radial halo + constitutional scales & 48h beacon */}
              <svg
                aria-hidden="true"
                viewBox="0 0 400 260"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <defs>
                  <radialGradient id="lawGlow" cx="78%" cy="28%" r="55%">
                    <stop offset="0%" stopColor="#D8B9F0" stopOpacity="0.30" />
                    <stop offset="100%" stopColor="#1E1A24" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="400" height="260" fill="url(#lawGlow)" />
                {/* Architectural legal scales motif (top-right, calm low-contrast watermark) */}
                <g transform="translate(275, 42)" stroke="#E7D5F5" strokeOpacity="0.24" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="40" y1="8" x2="40" y2="86" />
                  <line x1="18" y1="86" x2="62" y2="86" />
                  <line x1="6" y1="26" x2="74" y2="26" />
                  <path d="M6 26 L-6 54 A12 12 0 0 0 18 54 Z" />
                  <path d="M74 26 L62 54 A12 12 0 0 0 86 54 Z" />
                  <circle cx="40" cy="8" r="3" fill="#A87FE0" stroke="none" />
                </g>
              </svg>

              <div className="relative flex items-center justify-between text-xs text-[#E9DDF2] font-semibold">
                <span>Constitution Art. 23</span>
                <span className="inline-flex items-center gap-1.5 text-[#F5EDF9]">
                  <span className="w-2 h-2 rounded-full bg-[#A87FE0]" />
                  Know your rights
                </span>
              </div>

              <div className="relative mt-auto pt-8 flex items-end justify-between gap-3">
                <div className="max-w-[230px]">
                  <h2 className="font-display text-2xl sm:text-[26px] font-bold leading-tight">
                    Arrest &amp; Bail
                  </h2>
                  <p className="mt-1 text-xs text-[#E9DDF2]">
                    48h court rule · Free Police Bond
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    launchSituation('family_arrested', 'A family member has been arrested.')
                  }
                  className="shrink-0 rounded-full bg-white text-[#4B236C] hover:bg-[#F2ECF7] px-5 py-2.5 text-xs font-bold shadow-sm transition-colors cursor-pointer"
                >
                  Open Guide
                </button>
              </div>
            </div>

            {/* Right Column: Purple AI Strip + 2 Clean Action Tiles */}
            <div className="md:col-span-6 flex flex-col gap-3.5 sm:gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/ask/')}
                className="w-full text-left rounded-2xl bg-[#EDE3F4] hover:bg-[#E4D5EF] text-[#25242A] border border-[#E6DDEB] p-5 sm:p-6 flex items-center justify-between gap-4 transition-colors cursor-pointer group"
              >
                <div>
                  <div className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                    {t.ctaAsk}
                  </div>
                  <div className="mt-0.5 text-xs text-[#74717A]">
                    EN · Luganda · Kiswahili
                  </div>
                </div>
                <span className="w-9 h-9 rounded-full bg-[#68458A] text-white flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </button>

              <div className="grid grid-cols-2 gap-3.5 sm:gap-4 flex-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/directory/')}
                  className="text-left rounded-2xl bg-white hover:bg-[#F7F4F9] border border-[#E8E7E3] text-[#1E1A24] p-4 sm:p-5 flex flex-col justify-between transition-colors cursor-pointer"
                >
                  <span className="text-xs text-[#6B6475]">Legal aid</span>
                  <div className="pt-2">
                    <div className="font-display text-2xl sm:text-4xl font-extrabold text-[#1E1A24]">
                      7+
                    </div>
                    <div className="text-xs font-semibold text-[#5B2A86]">Lawyers →</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('/find/')}
                  className="text-left rounded-2xl bg-white hover:bg-[#F7F4F9] border border-[#E8E7E3] text-[#25242A] p-4 sm:p-5 flex flex-col justify-between transition-colors cursor-pointer"
                >
                  <span className="text-xs text-[#68458A]">Police &amp; LC</span>
                  <div className="pt-2">
                    <div className="font-display text-2xl sm:text-4xl font-extrabold text-[#C9B6E4]">
                      999
                    </div>
                    <div className="text-xs font-semibold text-[#68458A]">Nearby Map →</div>
                  </div>
                </button>
              </div>
            </div>
          </section>

          <section className="flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate('/report/')}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-5 py-3 text-sm font-bold shadow-sm transition-colors cursor-pointer"
            >
              <FileWarning className="w-4 h-4" />
              Report a Case
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>

          {/* 3. Ultra-Clean Situation Selector (3 Default on Mobile/Desktop + Expandable) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#1E1A24]">
                Quick help
              </h2>
              <button
                type="button"
                onClick={() => setShowAllSituations((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#5B2A86] hover:underline cursor-pointer"
              >
                <span>{showAllSituations ? 'Fewer' : 'All situations'}</span>
                {showAllSituations ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(showAllSituations ? t.situations : visibleSituations.slice(0, 3)).map((sit) => (
                <button
                  key={sit.id}
                  type="button"
                  onClick={() => launchSituation(sit.id, sit.label)}
                  className="text-left rounded-xl bg-white hover:bg-[#F7F4F9] border border-[#E8E7E3] px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer shadow-[0_1px_2px_rgba(30,26,36,0.04)]"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#6B6475] truncate">{sit.category}</div>
                    <div className="text-xs sm:text-sm font-semibold text-[#1E1A24] truncate">
                      {sit.label}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#5B2A86] shrink-0" />
                </button>
              ))}
            </div>
          </section>
        </div>
      </AppShell>
    </>
  );
}
