import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  HeartHandshake,
  Lock,
  Phone,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { UGANDA_DISTRICTS } from '../data/legalCorpus';
import { deleteAssessmentFromFirestore, syncAssessmentToFirestore } from '../firebase';
import type { FamilyAssessmentInput, FamilyAssessmentRecord } from '../types';

interface SupportPageProps {
  onNavigate: (path: string) => void;
}

export default function SupportPage({ onNavigate }: SupportPageProps) {
  const { user, t } = useApp();
  const [form, setForm] = useState<FamilyAssessmentInput>({
    dependentChildren: 3,
    childrenAgeRanges: 'Under 5, 6–12 years',
    householdIncomeSituation: 'Primary earner unavailable / income paused',
    primaryEarnerUnavailable: true,
    lostPrimaryIncome: true,
    immediateFoodNeeds: false,
    housingInsecurity: false,
    schoolFeesNeeds: true,
    medicalNeeds: false,
    disabilitySupportNeeds: false,
    urgentSafetyConcerns: false,
    hasCommunitySupport: false,
    district: user?.district || 'Kampala',
    town: user?.town || '',
    situationContext: 'Family member arrested',
    optionalNotes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<FamilyAssessmentRecord | null>(null);
  const [history, setHistory] = useState<FamilyAssessmentRecord[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        district: prev.district || user.district || 'Kampala',
        town: prev.town || user.town || '',
      }));
      fetch('/api/assessments')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { assessments?: FamilyAssessmentRecord[] } | null) => {
          if (d?.assessments) {
            setHistory(d.assessments);
            if (!result && d.assessments[0]) setResult(d.assessments[0]);
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as { assessment?: FamilyAssessmentRecord; error?: string };
      if (!res.ok || !data.assessment) {
        setError(data.error || 'Could not analyze needs right now.');
        return;
      }
      setResult(data.assessment);
      if (user) {
        setHistory((prev) => [data.assessment!, ...prev]);
        await syncAssessmentToFirestore(data.assessment).catch(() => {});
      }
    } catch {
      setError('Network error submitting assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      const res = await fetch(`/api/assessments/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || 'Could not delete assessment.');
        return;
      }
      setHistory((prev) => prev.filter((a) => a.id !== id));
      if (result?.id === id) setResult(null);
      await deleteAssessmentFromFirestore(id).catch(() => {});
    } catch {
      setError('Network error deleting assessment.');
    }
  };

  const toggleField = (key: keyof FamilyAssessmentInput) => {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <AppShell
      currentPath="/support/"
      onNavigate={onNavigate}
      titleTop="Family Support"
      titleBottom="& Pathways"
      primaryCtaLabel="Find Legal Aid"
      primaryCtaPath="/directory/"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-4 items-start">
        {/* Step 4: Confidential Needs Assessment Form */}
        <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1E1A24] flex items-center gap-2">
              <HeartHandshake className="w-5 h-5 text-[#5B2A86]" />
              {t.familyTitle}
            </h2>
            <p className="text-xs text-[#6B6475] mt-1">{t.familySub}</p>
          </div>

          <div className="rounded-xl bg-[#F3EEF9] border border-[#E4D9F2] p-3 text-xs text-[#5B2A86] flex items-start gap-2">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t.privacyNoticeFamily}</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">District</label>
                <select
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm bg-white"
                >
                  {UGANDA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Town / Sub-county (Optional)</label>
                <input
                  type="text"
                  value={form.town}
                  onChange={(e) => setForm({ ...form, town: e.target.value })}
                  placeholder="e.g. Makindye, Kira, Mbale"
                  className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Number of Dependent Children</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={form.dependentChildren}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setForm({
                      ...form,
                      dependentChildren: Number.isFinite(parsed)
                        ? Math.max(0, Math.min(30, parsed))
                        : 0,
                    });
                  }}
                  className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  Children Age Ranges (Optional)
                </label>
                <input
                  type="text"
                  value={form.childrenAgeRanges}
                  onChange={(e) => setForm({ ...form, childrenAgeRanges: e.target.value })}
                  placeholder="e.g. 2, 7, 11 years"
                  className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">
                Current Household Needs (tick all that apply)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { key: 'primaryEarnerUnavailable', label: 'Primary earner arrested or unavailable' },
                  { key: 'lostPrimaryIncome', label: 'Household lost primary source of income' },
                  { key: 'immediateFoodNeeds', label: 'Immediate food & nutrition shortfall' },
                  { key: 'housingInsecurity', label: 'Rent / housing insecurity or eviction risk' },
                  { key: 'schoolFeesNeeds', label: 'School fees & children education needs' },
                  { key: 'medicalNeeds', label: 'Urgent medical care needed (Optional)' },
                  { key: 'disabilitySupportNeeds', label: 'Disability support needs (Optional)' },
                  { key: 'urgentSafetyConcerns', label: 'Urgent safety / domestic violence concern (Optional)' },
                  { key: 'hasCommunitySupport', label: 'Currently have extended family/LC support' },
                ].map((item) => {
                  const k = item.key as keyof FamilyAssessmentInput;
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center gap-2 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                        form[k]
                          ? 'bg-[#F3EEF9] border-[#5B2A86] text-[#1E1A24] font-semibold'
                          : 'bg-[#FAF8FD] border-[#E4D9F2] text-[#4A4453]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(form[k])}
                        onChange={() => toggleField(k)}
                        className="accent-[#5B2A86]"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Additional Context (Optional — kept private)
              </label>
              <textarea
                rows={2}
                value={form.optionalNotes}
                onChange={(e) => setForm({ ...form, optionalNotes: e.target.value })}
                placeholder="Share any specific details only if helpful for matching support..."
                className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-[#FDECEC] text-[#8A1F11] p-2.5 text-xs font-semibold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#5B2A86] hover:bg-[#451E68] text-white py-3 text-sm font-bold cursor-pointer"
            >
              {submitting ? 'Matching support pathways...' : t.familySubmit}
            </button>
          </form>
        </section>

        {/* Step 5: Dynamic Matched Support Pathways */}
        <section className="space-y-4">
          <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#5B2A86]">
                Identified Support Pathways
              </h3>
              {result && (
                <span className="text-xs font-bold bg-[#F3EEF9] text-[#5B2A86] px-3 py-1 rounded-full">
                  {result.pathways.length} Pathway(s)
                </span>
              )}
            </div>

            {!result ? (
              <p className="text-xs text-[#6B6475]">
                Complete the assessment on the left to dynamically match Ugandan child welfare, LC/community, economic, and legal aid pathways for your household.
              </p>
            ) : (
              <div className="space-y-3">
                {result.pathways.map((pw, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B2A86] bg-white border border-[#E4D9F2] px-2.5 py-0.5 rounded-full">
                        {pw.category}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2E7D4F] bg-[#EAF6EE] px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        {pw.verificationLabel}
                      </span>
                    </div>
                    <h4 className="font-display font-bold text-sm text-[#1E1A24]">{pw.title}</h4>
                    <div className="text-xs text-[#5B2A86] font-semibold">
                      Why matched: {pw.whyMatched}
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-[#4A4453]">
                      {pw.actionSteps.map((st, sIdx) => (
                        <li key={sIdx}>{st}</li>
                      ))}
                    </ul>
                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-[#1E1A24]">
                        <Phone className="w-3.5 h-3.5 text-[#5B2A86]" />
                        {pw.contact}
                      </span>
                      <span className="text-[11px] text-[#6B6475]">{pw.sourceNote}</span>
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/directory/')}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#5B2A86] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    Request Legal Aid Referral
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/find/')}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EEF9] text-[#5B2A86] px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Locate Nearby PSWO / LC Office
                  </button>
                </div>
              </div>
            )}
          </div>

          {user && history.length > 0 && (
            <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#1E1A24]">
                Saved Assessments ({history.length})
              </h3>
              <div className="space-y-2">
                {history.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E4D9F2] p-3 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setResult(item)}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <div className="font-bold text-[#5B2A86]">
                        {item.district} &middot; {item.dependentChildren} child(ren)
                      </div>
                      <div className="text-[#6B6475]">
                        {new Date(item.createdAt).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      title="Delete assessment"
                      className="text-[#8A1F11] hover:bg-[#FDECEC] p-1.5 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
