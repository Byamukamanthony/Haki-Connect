import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  Mail,
  MapPin,
  Phone,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { ProviderVisualHeader } from '../components/EditorialMedia';
import { useApp } from '../context/AppContext';
import { LEGAL_SPECIALTIES, UGANDA_DISTRICTS } from '../data/legalCorpus';
import { syncReferralToFirestore } from '../firebase';
import type { LegalProvider, ReferralRequest, VerificationStatus } from '../types';

interface DirectoryPageProps {
  onNavigate: (path: string) => void;
}

function StatusLabel({ status }: { status: VerificationStatus }) {
  if (status === 'Verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2E7D4F] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Verified
      </span>
    );
  }
  if (status === 'Under review') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#5B2A86] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5" />
        Under review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#8A5A00] whitespace-nowrap">
      <ShieldAlert className="w-3.5 h-3.5" />
      {status}
    </span>
  );
}

export default function DirectoryPage({ onNavigate }: DirectoryPageProps) {
  const { user, t } = useApp();
  const [providers, setProviders] = useState<LegalProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('all');
  const [specialty, setSpecialty] = useState('all');
  const [legalAidOnly, setLegalAidOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const [selectedProfile, setSelectedProfile] = useState<LegalProvider | null>(null);
  const [referralTarget, setReferralTarget] = useState<LegalProvider | null>(null);
  const [refSummary, setRefSummary] = useState('');
  const [refSpecialty, setRefSpecialty] = useState('Criminal law');
  const [refPhone, setRefPhone] = useState('');
  const [refSending, setRefSending] = useState(false);
  const [createdReferral, setCreatedReferral] = useState<ReferralRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [pageError, setPageError] = useState('');

  const loadProviders = async () => {
    setLoading(true);
    setPageError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (district !== 'all') params.set('district', district);
      if (specialty !== 'all') params.set('specialty', specialty);
      if (legalAidOnly) params.set('legalAid', 'true');
      if (verifiedOnly) params.set('verifiedOnly', 'true');
      const res = await fetch(`/api/providers?${params.toString()}`);
      if (!res.ok) {
        setPageError('Could not load legal providers right now. Please try again.');
        return;
      }
      const data = (await res.json()) as { providers: LegalProvider[] };
      setProviders(data.providers || []);
    } catch {
      setPageError('Network error loading legal directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProviders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [district, specialty, legalAidOnly, verifiedOnly]);

  useEffect(() => {
    if (!user) {
      setSavedIds(new Set());
      return;
    }
    setRefPhone((prev) => prev || user.phone || '');
    fetch('/api/saved')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { savedProviders?: Array<{ providerId: string }> } | null) => {
        if (d?.savedProviders) {
          setSavedIds(new Set(d.savedProviders.map((s) => s.providerId)));
        }
      })
      .catch(() => {});
  }, [user]);

  const toggleSave = async (prov: LegalProvider) => {
    if (!user) {
      onNavigate('/account/login/');
      return;
    }
    setPageError('');
    try {
      if (savedIds.has(prov.id)) {
        const res = await fetch(`/api/saved/providers/${encodeURIComponent(prov.id)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          setPageError('Could not remove saved provider.');
          return;
        }
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(prov.id);
          return next;
        });
      } else {
        const res = await fetch('/api/saved/providers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ providerId: prov.id }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setPageError(data.error || 'Could not bookmark provider.');
          return;
        }
        setSavedIds((prev) => new Set(prev).add(prov.id));
      }
    } catch {
      setPageError('Network error saving provider.');
    }
  };

  const openReferralModal = (prov: LegalProvider) => {
    if (!prov.canReceivePlatformReferrals) {
      setSelectedProfile(prov);
      return;
    }
    if (!user) {
      onNavigate('/account/login/');
      return;
    }
    setReferralTarget(prov);
    setRefSpecialty(prov.specialties[0] || 'Criminal law');
    setRefPhone(user.phone || '');
    setCreatedReferral(null);
    setErrorMsg('');
  };

  useEffect(() => {
    const providerId = new URLSearchParams(window.location.search).get('providerId');
    if (!providerId || loading || providers.length === 0) return;
    const target = providers.find((provider) => provider.id === providerId);
    if (!target) return;
    window.history.replaceState({}, '', '/directory/');
    if (user && target.canReceivePlatformReferrals) openReferralModal(target);
    else setSelectedProfile(target);
    // The query parameter is consumed once so ordinary filter changes do not reopen the modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providers, loading, user?.id]);

  const submitReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!referralTarget) return;
    setErrorMsg('');
    setRefSending(true);
    try {
      const res = await fetch('/api/referrals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: referralTarget.id,
          specialty: refSpecialty,
          summary: refSummary,
          contactPhone: refPhone,
          district: user?.district || referralTarget.district,
        }),
      });
      const data = (await res.json()) as { referral?: ReferralRequest; error?: string };
      if (!res.ok || !data.referral) {
        setErrorMsg(data.error || 'Could not submit referral request.');
        return;
      }
      setCreatedReferral(data.referral);
      setRefSummary('');
      await syncReferralToFirestore(data.referral).catch(() => {});
    } catch {
      setErrorMsg('Network error submitting referral.');
    } finally {
      setRefSending(false);
    }
  };

  const groupedProviders = providers
    .filter((provider) => provider.providerType !== 'lawyer')
    .flatMap((organisation) => [
      organisation,
      ...providers.filter((provider) => provider.parentProviderId === organisation.id),
    ]);
  const groupedIds = new Set(groupedProviders.map((provider) => provider.id));
  const directoryProviders = [
    ...groupedProviders,
    ...providers.filter((provider) => !groupedIds.has(provider.id)),
  ];

  return (
    <AppShell currentPath="/directory/" onNavigate={onNavigate}>
      <div className="space-y-6">
        {/* Clean Header + Search Strip */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1A24] text-balance">
                {t.directoryTitle}
              </h1>
              <p className="text-xs sm:text-sm text-[#6B6475] mt-1">
                Verified Ugandan legal aid clinics, national referral networks, and practising advocates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/portal/')}
              className="rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Register Practice
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[#E8E7E3] p-4 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadProviders();
              }}
              className="grid grid-cols-1 md:grid-cols-[1fr_170px_190px_auto] gap-2.5"
            >
              <div className="flex items-center gap-2 rounded-xl bg-[#FAF8FD] px-3.5 py-2.5">
                <Search className="w-4 h-4 text-[#5B2A86]" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full bg-transparent outline-none text-sm"
                />
              </div>

              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                aria-label="Filter by District"
                className="rounded-xl bg-[#FAF8FD] px-3 py-2.5 text-sm outline-none"
              >
                <option value="all">{t.filterDistrict}</option>
                {UGANDA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                aria-label="Filter by Specialty"
                className="rounded-xl bg-[#FAF8FD] px-3 py-2.5 text-sm outline-none"
              >
                <option value="all">{t.filterSpecialty}</option>
                {LEGAL_SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="rounded-xl bg-[#1E1A24] hover:bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold cursor-pointer transition-colors"
              >
                Search
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#6B6475] pt-1">
              <label className="inline-flex items-center gap-2 font-semibold text-[#1E1A24] cursor-pointer">
                <input
                  type="checkbox"
                  checked={legalAidOnly}
                  onChange={(e) => setLegalAidOnly(e.target.checked)}
                  className="accent-[#5B2A86]"
                />
                {t.filterLegalAidOnly}
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-[#1E1A24] cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="accent-[#5B2A86]"
                />
                {t.filterVerifiedOnly}
              </label>
              <span className="ml-auto tabular-nums font-medium">{providers.length} agencies</span>
            </div>
          </div>
        </section>

        {pageError && (
          <div className="rounded-2xl bg-[#FDF1EF] border border-[#8A1F11]/30 text-[#8A1F11] px-4 py-3 text-xs font-semibold">
            {pageError}
          </div>
        )}

        {/* Clean Directory Cards with Agency Documentary Photography */}
        {loading ? (
          <div className="rounded-2xl bg-white border border-[#E8E7E3] p-8 text-center text-sm text-[#6B6475]">
            Loading verified legal aid agencies...
          </div>
        ) : providers.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E8E7E3] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#1E1A24]">
              No matches found.
            </p>
            <p className="text-xs text-[#6B6475]">
              Call LASPNET on{' '}
              <a href="tel:+256393513733" className="font-bold text-[#5B2A86] underline">
                +256 393 513733
              </a>{' '}
              or reset filters.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {directoryProviders.map((p) => {
              const saved = savedIds.has(p.id);
              const typeText =
                p.providerType === 'legal_aid_org'
                  ? 'Legal aid clinic'
                  : p.providerType === 'law_firm'
                    ? 'Law firm'
                    : 'Advocate';
              return (
                <article
                  key={p.id}
                  className="group rounded-2xl bg-white border border-[#E8E7E3] overflow-hidden flex flex-col justify-between transition-colors hover:border-[#C9B6E4]"
                >
                  <div>
                    <ProviderVisualHeader provider={p} heightClass="h-44 sm:h-48" />

                    <div className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs text-[#6B6475]">
                            {typeText}
                            {p.offersLegalAid ? ' · Free or subsidised aid' : ''}
                          </div>
                          <h3 className="mt-1 font-display font-bold text-base sm:text-lg text-[#1E1A24] leading-snug">
                            {p.name}
                          </h3>
                        </div>
                        <StatusLabel status={p.verificationStatus} />
                      </div>

                      {p.parentProviderName && (
                        <p className="text-xs font-semibold text-[#5B2A86]">Member of {p.parentProviderName}</p>
                      )}
                      {p.contactPerson && (
                        <p className="text-xs text-[#6B6475]">Contact: {p.contactPerson}</p>
                      )}

                      <div className="text-xs text-[#6B6475] flex flex-wrap gap-x-4 gap-y-1.5">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#5B2A86] shrink-0" />
                          {p.district} · {p.town}
                        </span>
                        {p.phone && (
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Phone className="w-3.5 h-3.5 text-[#5B2A86] shrink-0" />
                            {p.phone}
                          </span>
                        )}
                      </div>

                      <p className="text-[13px] text-[#4A4453] line-clamp-2 leading-relaxed">{p.bio}</p>

                      <div className="text-xs text-[#5B2A86] font-medium">
                        {p.specialties.slice(0, 4).join(' · ')}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-[#F0ECE6] bg-[#FCFBFE] flex items-center gap-2.5">
                    {p.canReceivePlatformReferrals ? (
                      <button
                        type="button"
                        onClick={() => openReferralModal(p)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {t.requestReferral}
                      </button>
                    ) : p.phone ? (
                      <a
                        href={`tel:${p.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Call Office
                      </a>
                    ) : (
                      <span className="text-xs font-semibold text-[#6B6475]">Direct inquiry</span>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedProfile(p)}
                      className="rounded-xl border border-[#E4D9F2] bg-white hover:bg-[#F3EEF9] text-[#5B2A86] px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleSave(p)}
                      aria-label={saved ? t.savedProvider : t.saveProvider}
                      title={saved ? t.savedProvider : t.saveProvider}
                      className={`ml-auto w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                        saved
                          ? 'bg-[#EAF6EE] border-[#2E7D4F]/30 text-[#2E7D4F]'
                          : 'bg-white border-[#E4D9F2] text-[#6B6475] hover:text-[#5B2A86]'
                      }`}
                    >
                      {saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Profile Modal */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1A24]/55 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedProfile(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-[#E8E7E3] shadow-xl max-w-lg w-full overflow-hidden max-h-[90vh] flex flex-col">
            <div className="relative">
              <ProviderVisualHeader provider={selectedProfile} heightClass="h-44 sm:h-48" />
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                aria-label="Close details"
                className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <h3 className="font-display font-bold text-lg text-[#1E1A24]">
                  {selectedProfile.name}
                </h3>
                <div className="mt-1">
                  <StatusLabel status={selectedProfile.verificationStatus} />
                </div>
              </div>
              <p className="text-sm text-[#4A4453] leading-relaxed">{selectedProfile.bio}</p>
              {selectedProfile.parentProviderName && (
                <p className="text-xs font-semibold text-[#5B2A86]">Member of {selectedProfile.parentProviderName}</p>
              )}
              <div className="space-y-2.5 text-xs bg-[#FAF8FD] border border-[#E8E2EF] p-4 rounded-xl">
                <div className="flex items-start gap-2">
                  <Building2 className="w-4 h-4 text-[#5B2A86] shrink-0 mt-0.5" />
                  <span>{selectedProfile.locationDetails || `${selectedProfile.town}, ${selectedProfile.district}`}</span>
                </div>
                {selectedProfile.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#5B2A86] shrink-0" />
                    <a href={`tel:${selectedProfile.phone}`} className="font-bold text-[#5B2A86] underline tabular-nums">
                      {selectedProfile.phone}
                    </a>
                  </div>
                )}
                {selectedProfile.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#5B2A86] shrink-0" />
                    <span>{selectedProfile.email}</span>
                  </div>
                )}
                {selectedProfile.website && (
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#5B2A86] shrink-0" />
                    <a
                      href={
                        /^https?:\/\//i.test(selectedProfile.website)
                          ? selectedProfile.website
                          : `https://${selectedProfile.website}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#5B2A86] underline truncate"
                    >
                      {selectedProfile.website}
                    </a>
                  </div>
                )}
                {selectedProfile.contactPerson && (
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#5B2A86] shrink-0" />
                    <span>Contact: {selectedProfile.contactPerson}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#5B2A86] shrink-0" />
                  <span>{selectedProfile.officeHours}</span>
                </div>
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#5B2A86] shrink-0" />
                  <span>Languages: {selectedProfile.languages.join(', ')}</span>
                </div>
              </div>
              <p className="text-xs text-[#6B6475]">{selectedProfile.verificationSourceNote}</p>
              {selectedProfile.canReceivePlatformReferrals ? (
                <div className="flex flex-wrap justify-end gap-2">
                  {selectedProfile.providerType === 'lawyer' &&
                    selectedProfile.verificationStatus === 'Verified' &&
                    selectedProfile.ownerUserId && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = selectedProfile;
                          setSelectedProfile(null);
                          onNavigate('/messages/?recipientType=lawyer&recipientId=' + encodeURIComponent(target.id));
                        }}
                        className="rounded-xl border border-[#5B2A86] px-4 py-2.5 text-xs font-bold text-[#5B2A86] cursor-pointer"
                      >
                        Message lawyer
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedProfile;
                      setSelectedProfile(null);
                      openReferralModal(target);
                    }}
                    className="rounded-xl bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
                  >
                    {t.requestReferral}
                  </button>
                </div>
              ) : (
                <p className="rounded-xl bg-[#FAF8FD] p-3 text-xs text-[#6B6475]">
                  Please contact this agency directly using the verified phone or email above to confirm local clinic hours and intake.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Referral Modal */}
      {referralTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1A24]/55 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setReferralTarget(null);
              setCreatedReferral(null);
              setErrorMsg('');
            }
          }}
        >
          <div className="bg-white rounded-2xl shadow-md max-w-lg w-full p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#1E1A24]">
                Request Referral — {referralTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setReferralTarget(null);
                  setCreatedReferral(null);
                  setErrorMsg('');
                }}
                className="text-[#6B6475] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdReferral ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#EAF6EE] p-4 text-xs text-[#1E1A24] space-y-2">
                  <div className="font-bold text-[#2E7D4F] text-sm">
                    Referral request recorded — {createdReferral.id}
                  </div>
                  <p className="leading-relaxed">{createdReferral.instructions}</p><p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] leading-5 text-amber-900"><strong>Launch mode:</strong> The planned UGX 20,000 fee has not been collected. Your referral was submitted without payment.</p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setReferralTarget(null);
                      onNavigate('/account/cases/');
                    }}
                    className="rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-5 py-2.5 text-xs font-bold cursor-pointer transition-colors"
                  >
                    Track in Dashboard
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitReferral} className="space-y-3">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><strong>Lawyer referral fee: UGX 20,000 per request.</strong> Payments are not connected yet. You can submit this request now; no payment will be taken. <button type="button" onClick={() => onNavigate('/plans/')} className="ml-1 font-bold underline">View pricing</button></div>
                <div>
                  <label className="block text-xs font-bold mb-1">Legal Area</label>
                  <select
                    value={refSpecialty}
                    onChange={(e) => setRefSpecialty(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm bg-white"
                  >
                    {LEGAL_SPECIALTIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Your Contact Phone</label>
                  <input
                    type="tel"
                    value={refPhone}
                    onChange={(e) => setRefPhone(e.target.value)}
                    placeholder="07XX XXX XXX"
                    className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Brief Summary (station, date, or legal need)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={refSummary}
                    onChange={(e) => setRefSummary(e.target.value)}
                    placeholder="Example: Arrested family member needs police bond or bail..."
                    className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
                  />
                </div>
                {errorMsg && (
                  <div className="rounded-xl bg-[#FDECEC] text-[#8A1F11] p-2.5 text-xs font-semibold">
                    {errorMsg}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReferralTarget(null)}
                    className="rounded-xl border border-[#E4D9F2] px-4 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={refSending}
                    className="rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-5 py-2.5 text-xs font-bold cursor-pointer transition-colors"
                  >
                    {refSending ? 'Sending...' : 'Confirm Referral Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
