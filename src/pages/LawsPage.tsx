import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Search,
  ShieldCheck,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { HAKI_IMAGES, ResilientPhoto } from '../components/EditorialMedia';
import { useApp } from '../context/AppContext';
import { LEGAL_LIBRARY, POLICE_BOND_VS_COURT_BAIL } from '../data/legalCorpus';
import type { LegalResourceTopic } from '../types';
import { UGANDA_CASE_LAW, type CaseLawCategory } from '../data/caseLaw';

interface LawsPageProps {
  onNavigate: (path: string) => void;
}

export default function LawsPage({ onNavigate }: LawsPageProps) {
  const { t } = useApp();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<LegalResourceTopic>(LEGAL_LIBRARY[0]);
  const [previewPdf, setPreviewPdf] = useState<string | null>(null);
  const [showCaseLaw, setShowCaseLaw] = useState(false);
  const [caseQuery, setCaseQuery] = useState('');
  const [caseCategory, setCaseCategory] = useState<CaseLawCategory | 'all'>('all');

  const filtered = query.trim()
    ? LEGAL_LIBRARY.filter(
        (item) =>
          item.title.toLowerCase().includes(query.toLowerCase()) ||
          item.summary.toLowerCase().includes(query.toLowerCase()) ||
          item.keyProvisions.some(
            (p) =>
              p.section.toLowerCase().includes(query.toLowerCase()) ||
              p.plainEnglish.toLowerCase().includes(query.toLowerCase())
          )
      )
    : LEGAL_LIBRARY;

  return (
    <AppShell
      currentPath="/laws/"
      onNavigate={onNavigate}
      titleTop="Law"
      titleBottom="Library"
      primaryCtaLabel={t.ctaAsk}
      primaryCtaPath="/ask/"
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-white border border-[#E8E7E3] overflow-hidden grid grid-cols-1 md:grid-cols-[1.35fr_0.65fr] items-stretch">
          <div className="p-5 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1E1A24] text-balance">{t.lawsTitle}</h2>
              <p className="text-xs sm:text-sm text-[#6B6475] mt-1">{t.lawsSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F3EEF9] rounded-xl">
                <button
                  type="button"
                  onClick={() => setShowCaseLaw(false)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${!showCaseLaw ? 'bg-[#5B2A86] text-white' : 'text-[#5B2A86] hover:bg-white/60'}`}
                >
                  Acts &amp; Statutes
                </button>
                <button
                  type="button"
                  onClick={() => setShowCaseLaw(true)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${showCaseLaw ? 'bg-[#5B2A86] text-white' : 'text-[#5B2A86] hover:bg-white/60'}`}
                >
                  Case Law
                </button>
              </div>
              {!showCaseLaw && (
                <div className="flex items-center gap-2 rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#5B2A86] shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search laws..."
                    className="w-full bg-transparent outline-none text-sm"
                  />
                </div>
              )}
            </div>
          </div>
          <div className="relative min-h-[140px] hidden md:block bg-[#EBE6DF]">
            <ResilientPhoto
              src={HAKI_IMAGES.heroJustice}
              alt="Ugandan legal resource library with bound statutes and mediation desk"
              fallbackTitle="Uganda Law Library"
              className="w-full h-full object-cover object-center"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#1E1A24]/75 via-[#1E1A24]/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 px-4 py-2.5 text-[11px] font-medium text-white/90">
              Constitution &amp; Principal Ugandan Acts
            </div>
          </div>
        </div>

        {showCaseLaw && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-[#E4D9F2] bg-white p-4 space-y-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#1E1A24]">Case Law</h3>
                <p className="text-xs text-[#6B6475] mt-1">Grouped by topic. Check later rulings before relying on a case.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={caseQuery}
                  onChange={(e) => setCaseQuery(e.target.value)}
                  placeholder="Search cases..."
                  className="flex-1 min-w-[220px] rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm outline-none focus:border-[#5B2A86]"
                />
                <select
                  value={caseCategory}
                  onChange={(e) => setCaseCategory(e.target.value as CaseLawCategory | 'all')}
                  className="rounded-xl border border-[#E4D9F2] bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All topics</option>
                  {[...new Set(UGANDA_CASE_LAW.map((item) => item.category))].map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {UGANDA_CASE_LAW.filter((item) => {
                const matchesCategory = caseCategory === 'all' || item.category === caseCategory;
                const searchText = [item.title, item.citation, item.court, item.category, item.principle, item.tags.join(' ')].join(' ').toLowerCase();
                return matchesCategory && (!caseQuery.trim() || searchText.includes(caseQuery.toLowerCase()));
              }).map((item) => (
                <article key={item.id} className="rounded-2xl border border-[#E8E7E3] bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="uppercase tracking-wider text-[#5B2A86]">{item.category}</span>
                    <span className={item.authority === 'Binding' ? 'text-[#24643E]' : 'text-[#8A4B16]'}>
                      {item.authority} precedent
                    </span>
                  </div>
                  <div>
                    <h4 className="font-display font-bold text-sm text-[#1E1A24]">{item.title}</h4>
                    <p className="text-[11px] text-[#6B6475] mt-1">{item.citation} · {item.court} · {item.date}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#5B2A86]">Key principle</p>
                    <p className="text-xs leading-relaxed text-[#4A4453] mt-1">{item.principle}</p>
                  </div>
                  <div className="rounded-xl bg-[#FAF8FD] p-3 space-y-1">
                    <p className="text-xs font-bold text-[#1E1A24]">HakiConnect use</p>
                    <p className="text-xs leading-relaxed text-[#4A4453]">{item.howToUse}</p>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#8A4B16]"><strong>Note:</strong> {item.limits}</p>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B2A86] hover:underline">
                    <ExternalLink className="w-3.5 h-3.5" /> Read on ULII
                  </a>
                </article>
              ))}
            </div>
          </section>
        )}

        {!showCaseLaw && <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 items-start">
          {/* Left Statute Selector */}
          <div className="space-y-2.5">
            {filtered.map((topic) => {
              const active = selected.id === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    setSelected(topic);
                    setPreviewPdf(null);
                  }}
                  className={`w-full text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#5B2A86] text-white border-[#5B2A86] shadow-sm'
                      : 'bg-white text-[#1E1A24] border-[#E4D9F2] hover:border-[#5B2A86]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-bold ${active ? 'text-[#EFE4FA]' : 'text-[#5B2A86]'}`}>
                      {topic.pdfPath ? 'Official PDF' : 'Statute Guide'}
                    </span>
                    <span className={active ? 'text-[#E4D9F2]' : 'text-[#6B6475]'}>
                      Reviewed {topic.lastVerified}
                    </span>
                  </div>
                  <div className="mt-2 font-display font-bold text-sm">{topic.shortTitle}</div>
                  <div className={`mt-1 text-xs line-clamp-2 ${active ? 'text-white/85' : 'text-[#6B6475]'}`}>
                    {topic.actCitation}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Detailed Act Breakdown & PDF Viewer */}
          <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 sm:p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E4D9F2]">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-[#2E7D4F]">
                  <ShieldCheck className="w-4 h-4" />
                  {selected.amendmentStatus} · {selected.lastVerified}
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[#1E1A24]">
                  {selected.title}
                </h3>
                <p className="mt-2 text-sm text-[#4A4453] leading-relaxed">{selected.summary}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.pdfPath && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPdf(previewPdf === selected.pdfPath ? null : selected.pdfPath!)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2 text-xs font-bold cursor-pointer transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      {previewPdf === selected.pdfPath ? 'Hide PDF' : 'Read PDF'}
                    </button>
                    <a
                      href={selected.pdfPath}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3EEF9] hover:bg-[#E7DBF4] text-[#5B2A86] px-4 py-2 text-xs font-bold transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Download
                    </a>
                  </>
                )}
                <a
                  href={selected.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4D9F2] text-[#1E1A24] px-3.5 py-2 text-xs font-semibold hover:border-[#5B2A86] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Official source
                </a>
              </div>
            </div>

            {previewPdf && (
              <div className="rounded-xl overflow-hidden border-2 border-[#5B2A86]">
                <div className="bg-[#F3EEF9] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B2A86] border-b border-[#E4D9F2]">
                  <span className="font-semibold">PDF preview</span>
                  <a
                    href={previewPdf}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline"
                  >
                    Open PDF
                  </a>
                </div>
                <iframe
                  title={selected.title}
                  src={previewPdf}
                  className="w-full h-[540px] bg-white"
                />
              </div>
            )}

            {/* Police Bond vs Court Bail Highlight for Constitution / Bail */}
            {(selected.id === 'constitution-1995' || selected.id === 'bail-guidelines-2022') && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#F3EEF9] p-4 rounded-2xl border border-[#E4D9F2]">
                <div className="bg-white rounded-xl p-3.5 border border-[#E4D9F2] text-xs space-y-1">
                  <div className="font-bold text-[#2E7D4F]">Police bond · Free</div>
                  <p>{POLICE_BOND_VS_COURT_BAIL.policeBond.cost}</p>
                  <p className="text-[#4A4453]">{POLICE_BOND_VS_COURT_BAIL.policeBond.requirements}</p>
                </div>
                <div className="bg-white rounded-xl p-3.5 border border-[#E4D9F2] text-xs space-y-1">
                  <div className="font-bold text-[#5B2A86]">Court bail</div>
                  <p>{POLICE_BOND_VS_COURT_BAIL.courtBail.requirements}</p>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <h4 className="font-display font-bold text-sm text-[#5B2A86]">
                Key sections
              </h4>
              {selected.keyProvisions.map((kp, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-4 space-y-1.5"
                >
                  <div className="font-bold text-sm text-[#1E1A24]">{kp.section}</div>
                  <div className="text-xs font-semibold text-[#5B2A86]">{kp.plainEnglish}</div>
                  <p className="text-xs text-[#4A4453] leading-relaxed">{kp.detail}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#EAF6EE]/60 border border-[#2E7D4F]/25 p-4 space-y-2">
                <div className="font-display font-bold text-xs text-[#2E7D4F] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Next steps
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-[#1E1A24]">
                  {selected.practicalNextSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                  {selected.documentsToPrepare.map((d, i) => (
                    <li key={`d-${i}`}>
                      <strong>Prepare:</strong> {d}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-[#FDECEC]/60 border border-[#8A1F11]/20 p-4 space-y-2">
                <div className="font-display font-bold text-xs text-[#8A1F11] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Warnings &amp; deadlines
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-[#1E1A24]">
                  {selected.urgentWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>}
      </div>
    </AppShell>
  );
}
