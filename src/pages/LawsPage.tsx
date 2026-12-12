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
      titleTop="Ugandan Law"
      titleBottom="Library"
      primaryCtaLabel={t.ctaAsk}
      primaryCtaPath="/ask/"
    >
      <div className="space-y-5">
        <div className="rounded-2xl bg-white border border-[#E4D9F2] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1E1A24]">{t.lawsTitle}</h2>
            <p className="text-xs sm:text-sm text-[#6B6475] mt-0.5">{t.lawsSub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowCaseLaw(false)}
              className={`rounded-full px-4 py-2 text-xs font-bold border ${!showCaseLaw ? 'bg-[#5B2A86] text-white border-[#5B2A86]' : 'bg-white text-[#5B2A86] border-[#E4D9F2]'}`}
            >
              Acts &amp; Statutes
            </button>
            <button
              type="button"
              onClick={() => setShowCaseLaw(true)}
              className={`rounded-full px-4 py-2 text-xs font-bold border ${showCaseLaw ? 'bg-[#5B2A86] text-white border-[#5B2A86]' : 'bg-white text-[#5B2A86] border-[#E4D9F2]'}`}
            >
              Previous Court Cases
            </button>
          </div>
          {!showCaseLaw && <div className="flex items-center gap-2 rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 w-full sm:w-80">
            <Search className="w-4 h-4 text-[#5B2A86]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sections, bail, land, succession..."
              className="w-full bg-transparent outline-none text-sm"
            />
          </div>}
        </div>

        {showCaseLaw && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-[#E4D9F2] bg-white p-5 space-y-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#1E1A24]">Ugandan Case Law Library</h3>
                <p className="text-xs text-[#6B6475] mt-1">Curated judgments linked to common legal questions. Supreme Court and Constitutional Court decisions are marked as binding. High Court authority may bind subordinate courts while carrying persuasive weight between courts of equal status; always check the applicable court hierarchy.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={caseQuery}
                  onChange={(e) => setCaseQuery(e.target.value)}
                  placeholder="Search case, principle, citation or issue..."
                  className="flex-1 min-w-[220px] rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm outline-none focus:border-[#5B2A86]"
                />
                <select
                  value={caseCategory}
                  onChange={(e) => setCaseCategory(e.target.value as CaseLawCategory | 'all')}
                  className="rounded-xl border border-[#E4D9F2] bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All categories</option>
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
                <article key={item.id} className="rounded-2xl border border-[#E4D9F2] bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-[#F3EEF9] text-[#5B2A86] px-2.5 py-1 text-[10px] font-bold">{item.category}</span>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.authority === 'Binding' ? 'bg-[#EAF6EE] text-[#24643E]' : 'bg-amber-50 text-amber-800'}`}>{item.authority} authority</span>
                  </div>
                  <div>
                    <h4 className="font-display font-bold text-sm text-[#1E1A24]">{item.title}</h4>
                    <p className="text-[11px] text-[#6B6475] mt-1">{item.citation} · {item.court} · {item.date}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#5B2A86]">Principle from the judgment</p>
                    <p className="text-xs leading-relaxed text-[#4A4453] mt-1">{item.principle}</p>
                  </div>
                  <div className="rounded-xl bg-[#FAF8FD] p-3 space-y-1">
                    <p className="text-xs font-bold text-[#1E1A24]">How HakiConnect should use it</p>
                    <p className="text-xs leading-relaxed text-[#4A4453]">{item.howToUse}</p>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#8A4B16]"><strong>Limit:</strong> {item.limits}</p>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B2A86] hover:underline">
                    <ExternalLink className="w-3.5 h-3.5" /> Read judgment on ULII
                  </a>
                </article>
              ))}
            </div>
          </section>
        )}

        {!showCaseLaw && <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start">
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
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'bg-[#F3EEF9] text-[#5B2A86]'
                      }`}
                    >
                      {topic.pdfPath ? 'PDF Attached' : 'Statutory Guide'}
                    </span>
                    <span className={`text-[11px] ${active ? 'text-[#E4D9F2]' : 'text-[#6B6475]'}`}>
                      Source review recorded {topic.lastVerified}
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
          <div className="rounded-2xl bg-white border border-[#E4D9F2] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E4D9F2]">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-[#2E7D4F]">
                  <ShieldCheck className="w-4 h-4" />
                  {selected.amendmentStatus} &middot; Verified {selected.lastVerified}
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
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#5B2A86] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      {previewPdf === selected.pdfPath ? 'Hide PDF Viewer' : 'Read Official PDF'}
                    </button>
                    <a
                      href={selected.pdfPath}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EEF9] text-[#5B2A86] px-4 py-2 text-xs font-bold"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Download PDF
                    </a>
                  </>
                )}
                <a
                  href={selected.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E4D9F2] text-[#1E1A24] px-3.5 py-2 text-xs font-semibold hover:border-[#5B2A86]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Official legal source
                </a>
              </div>
            </div>

            {previewPdf && (
              <div className="rounded-xl overflow-hidden border-2 border-[#5B2A86]">
                <div className="bg-[#F3EEF9] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B2A86] border-b border-[#E4D9F2]">
                  <span className="font-semibold">Official Statutory PDF Preview</span>
                  <a
                    href={previewPdf}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline"
                  >
                    Open / Download directly if preview is blank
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
                  <div className="font-bold text-[#2E7D4F]">Police Bond (Free at Police Station)</div>
                  <p>{POLICE_BOND_VS_COURT_BAIL.policeBond.cost}</p>
                  <p className="text-[#4A4453]">{POLICE_BOND_VS_COURT_BAIL.policeBond.requirements}</p>
                </div>
                <div className="bg-white rounded-xl p-3.5 border border-[#E4D9F2] text-xs space-y-1">
                  <div className="font-bold text-[#5B2A86]">Court Bail (In Court After Charge)</div>
                  <p>{POLICE_BOND_VS_COURT_BAIL.courtBail.requirements}</p>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <h4 className="font-display font-bold text-sm text-[#5B2A86]">
                Key Articles &amp; Sections in Plain Language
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
                  Practical Next Steps &amp; Documents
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
                  Urgent Warnings &amp; Deadlines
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
