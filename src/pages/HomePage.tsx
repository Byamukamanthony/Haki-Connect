import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  const [activeScenarioIndex, setActiveScenarioIndex] = useState(0);
  const [showImpactStory, setShowImpactStory] = useState(false);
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
  const featuredScenarios = [
    { id: 'family_arrested', title: 'Arrest & Bail', eyebrow: 'URGENT LEGAL GUIDE', description: 'What to do after an arrest, how police bond works and how to apply for court bail.', detail: 'Know the 48-hour rule and the difference between police bond and court bail.', action: 'A family member has been arrested.' },
    { id: 'land_dispute', title: 'Land Disputes', eyebrow: 'PROPERTY & LAND', description: 'Get guidance on boundary conflicts, ownership claims, evictions and land documents.', detail: 'Understand your options before signing, paying or leaving land.', action: 'I need help with a land dispute.' },
    { id: 'domestic_violence', title: 'Domestic Violence', eyebrow: 'SAFETY & PROTECTION', description: 'Learn about protection, reporting abuse and finding legal or community support.', detail: 'Your safety comes first. Find practical steps and support.', action: 'I am experiencing domestic violence.' },
    { id: 'child_protection', title: 'Child Protection', eyebrow: 'CHILDREN & FAMILY', description: 'Know where to seek help when a child is unsafe, neglected or exploited.', detail: 'Understand reporting options and ways to protect a child.', action: 'My child needs legal protection.' },
    { id: 'court_procedures', title: 'Court Procedures', eyebrow: 'GOING TO COURT', description: 'Get a clearer idea of court processes, documents, hearings and what to expect.', detail: 'Prepare for the next step and understand the process.', action: 'I need information about court procedures.' },
    { id: 'fraud_scams', title: 'Fraud & Scams', eyebrow: 'MONEY & FRAUD', description: 'Get guidance if you have been conned, defrauded or targeted by an online scam.', detail: 'Learn how to preserve evidence and report the matter.', action: 'I have been affected by fraud or a scam.' },
    { id: 'family_support', title: 'Family & Child Support', eyebrow: 'FAMILY MATTERS', description: 'Understand child maintenance, custody and family support issues.', detail: 'Explore practical legal steps for protecting family interests.', action: 'I need help with child maintenance or custody.' },
    { id: 'employment_dispute', title: 'Workplace Disputes', eyebrow: 'EMPLOYMENT RIGHTS', description: 'Get help with unpaid wages, unfair dismissal and workplace disputes.', detail: 'Understand your options when your employment rights are affected.', action: 'I have an employment or workplace dispute.' },
    { id: 'traffic_offence', title: 'Traffic & Road Offences', eyebrow: 'ROAD & TRAFFIC', description: 'Understand what to do after a traffic offence, road accident or police stop.', detail: 'Get clear guidance on the process and your next steps.', action: 'I need help with a traffic or road matter.' },
  ].map((scenario) => ({
    ...scenario,
    label: t.situations.find((item) => item.id === scenario.id)?.label ?? scenario.action,
  }));
  const activeScenario = featuredScenarios[activeScenarioIndex];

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

            {/* Featured legal help carousel */}
            <div className="md:col-span-6 relative isolate overflow-hidden rounded-[26px] border border-[#5B2A86]/25 bg-gradient-to-br from-[#32164B] via-[#5B2A86] to-[#76509B] p-5 text-white shadow-[0_16px_40px_rgba(69,30,104,0.18)] sm:p-6 flex min-h-[300px] flex-col">
              <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full border border-white/10" />
              <div className="relative flex items-center justify-between gap-3">
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F2EAF8]">{activeScenario.eyebrow}</span>
                <span className="text-[11px] font-semibold text-white/75">UGANDA</span>
              </div>
              <div className="relative mt-6 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E5D4F2]">Legal help for real-life situations</p>
                <h2 className="mt-1 font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]">{activeScenario.title}</h2>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/85">{activeScenario.description}</p>
                <div className="mt-4 rounded-xl border border-white/15 bg-white/10 px-3.5 py-3">
                  <p className="text-xs leading-relaxed text-white/90">{activeScenario.detail}</p>
                  {activeScenario.id === 'family_arrested' && <p className="mt-2 text-[11px] font-semibold text-[#F0E4F8]">Constitution · Article 23(4) · 48-hour rule</p>}
                </div>
              </div>
              <div className="relative mt-5 flex items-center justify-between gap-2 border-t border-white/20 pt-4">
                <div className="flex items-center gap-1.5" aria-label={'Slide ' + (activeScenarioIndex + 1) + ' of ' + featuredScenarios.length}>
                  {featuredScenarios.map((scenario, index) => (
                    <button key={scenario.id} type="button" aria-label={'Show ' + scenario.title} aria-current={index === activeScenarioIndex ? 'true' : undefined} onClick={() => setActiveScenarioIndex(index)} className={'h-1.5 rounded-full transition-all ' + (index === activeScenarioIndex ? 'w-6 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75')} />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" aria-label="Previous legal topic" onClick={() => setActiveScenarioIndex((index) => (index - 1 + featuredScenarios.length) % featuredScenarios.length)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white transition hover:bg-white/20"><ChevronLeft className="h-4 w-4" /></button>
                  <button type="button" aria-label="Next legal topic" onClick={() => setActiveScenarioIndex((index) => (index + 1) % featuredScenarios.length)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white transition hover:bg-white/20"><ChevronRight className="h-4 w-4" /></button>
                  <button type="button" onClick={() => launchSituation(activeScenario.id, activeScenario.label)} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#4B236C] shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-[#F4ECFA] focus:outline-none focus:ring-2 focus:ring-white/70">View guide <span aria-hidden="true">→</span></button>
                </div>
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
                <span className="w-9 h-9 rounded-full bg-[#5B2A86] text-white flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </button>

              <div className="grid grid-cols-2 gap-3 flex-none md:mt-auto">
                <button
                  type="button"
                  onClick={() => onNavigate('/directory/')}
                  className="min-h-[104px] md:min-h-[112px] text-left rounded-2xl bg-white hover:bg-[#F7F4F9] border border-[#E8E7E3] text-[#1E1A24] px-3.5 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#6B6475]">Legal aid</div>
                    <div className="text-xs font-semibold text-[#5B2A86] mt-1">Lawyers <span aria-hidden="true">→</span></div>
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-extrabold text-[#1E1A24] shrink-0">7+</div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('/find/')}
                  className="min-h-[104px] md:min-h-[112px] text-left rounded-2xl bg-white hover:bg-[#F7F4F9] border border-[#E8E7E3] text-[#25242A] px-3.5 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#5B2A86]">Police &amp; LC</div>
                    <div className="text-xs font-semibold text-[#5B2A86] mt-1">Map <span aria-hidden="true">→</span></div>
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-extrabold text-[#5B2A86] shrink-0">999</div>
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
              Report case
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>

          {/* Why HakiConnect exists: a compact, optional story linked to the app's real tools. */}
          <section className="overflow-hidden rounded-2xl border border-[#E6DDED] bg-white shadow-[0_2px_10px_rgba(69,30,104,0.04)]">
            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#76509B]">
                  <HeartHandshake className="h-3.5 w-3.5" />
                  Why HakiConnect matters
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#77727D]">
                  <MapPin className="h-3 w-3" />
                  Kitgum District · Uganda
                </span>
              </div>
              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-xl">
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#211A28] sm:text-xl">Finding help should not be another struggle.</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B6475]">
                    Alice’s experience shows what can happen when people know where to turn. HakiConnect helps bridge that gap by bringing legal information, professionals and support closer together.
                  </p>
                </div>
                <button
                  type="button"
                  aria-expanded={showImpactStory}
                  aria-controls="alice-impact-story"
                  onClick={() => setShowImpactStory((value) => !value)}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#DCCCE8] px-3.5 py-2 text-xs font-bold text-[#5B2A86] transition-colors hover:bg-[#F7F2FA]"
                >
                  {showImpactStory ? 'Close story' : 'Read Alice’s story'}
                  {showImpactStory ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#F6F1F9] p-3">
                  <div className="font-display text-2xl font-extrabold leading-none text-[#5B2A86] sm:text-3xl">56%</div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#51485A]">do not know where to obtain legal services.</p>
                </div>
                <div className="rounded-xl bg-[#F6F1F9] p-3">
                  <div className="font-display text-2xl font-extrabold leading-none text-[#5B2A86] sm:text-3xl">85%</div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#51485A]">are unaware of free legal assistance in their subcounty.</p>
                </div>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-[#81798A]">
                Rounded from UBOS 2024/25 findings for people aged 18+: 44.2% knew where to obtain legal services; 15.4% knew of free legal assistance in their subcounty.{' '}
                <a href="https://www.ubos.org/wp-content/uploads/publications/02_2026NGPSS_REPORT_2024-2025.pdf#page=62" target="_blank" rel="noreferrer" className="font-semibold text-[#5B2A86] underline underline-offset-2 hover:text-[#451E68]">View UBOS report</a>
              </p>

              {showImpactStory && (
                <div id="alice-impact-story" className="mt-4 border-t border-[#EEE8F2] pt-4">
                  <div className="rounded-xl bg-[#FBF9FC] p-3.5 sm:p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#76509B]">A story from Kitgum</p>
                    <h3 className="mt-1 font-display text-base font-bold text-[#211A28]">A mother’s search for a fair chance</h3>
                    <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#5F5868]">
                      <p>After her husband died, Alice was left to raise five children. Her late husband’s relatives gradually denied her access to the family land on which they depended. Clan mediation failed, and the dispute began affecting her children too.</p>
                      <p>For years, the challenge was not simply that legal protections did not exist. It was knowing what options were available, where to find the right support and how to navigate the system.</p>
                      <p>In 2025, Alice heard about a legal aid programme on the radio. She reached out, received guidance and eventually accessed legal support. By December 2025, she and her children had secured 20 hectares of land.</p>
                    </div>
                    <p className="mt-3 border-t border-[#E9E1EF] pt-2.5 text-[10px] text-[#81798A]">“Alice” is a changed name to protect privacy. This account is based on the case story supplied for the HakiConnect pitch.</p>
                  </div>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <button type="button" onClick={() => onNavigate('/directory/')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B2A86] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#451E68]">
                      Find legal help <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => onNavigate('/ask/')} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCCCE8] px-4 py-2.5 text-xs font-bold text-[#5B2A86] transition-colors hover:bg-[#F7F2FA]">
                      Understand your rights <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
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
                <span>{showAllSituations ? 'Fewer' : 'All'}</span>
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
