import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { LEGAL_SPECIALTIES, UGANDA_DISTRICTS } from '../data/legalCorpus';
import type { LegalProvider, LegalSpecialty, ReferralRequest } from '../types';
import { downloadProtectedFile } from '../utils/download';

interface PortalPageProps {
  onNavigate: (path: string) => void;
}

export default function PortalPage({ onNavigate }: PortalPageProps) {
  const { user, refreshAuth, t } = useApp();
  const [providers, setProviders] = useState<LegalProvider[]>([]);
  const [referrals, setReferrals] = useState<ReferralRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // New provider registration form
  const [name, setName] = useState('');
  const [providerType, setProviderType] = useState<'lawyer' | 'law_firm' | 'legal_aid_org'>('lawyer');
  const [district, setDistrict] = useState(user?.district || 'Kampala');
  const [town, setTown] = useState(user?.town || '');
  const [locationDetails, setLocationDetails] = useState('');
  const [specialties, setSpecialties] = useState<LegalSpecialty[]>(['Criminal law']);
  const [offersLegalAid, setOffersLegalAid] = useState(true);
  const [proBonoNotes, setProBonoNotes] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [officeHours, setOfficeHours] = useState('Mon–Fri 8:30 AM – 5:00 PM');
  const [ulsRollNumber, setUlsRollNumber] = useState('');
  const [bio, setBio] = useState('');

  // Certificate upload / download state per provider
  const [uploadFiles, setUploadFiles] = useState<Record<string, File | null>>({});
  const [expiryDates, setExpiryDates] = useState<Record<string, string>>({});
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);

  const loadPortalData = async () => {
    setLoading(true);
    try {
      const [pRes, rRes] = await Promise.all([
        fetch('/api/providers'),
        user ? fetch('/api/referrals') : Promise.resolve(null),
      ]);
      if (pRes.ok) {
        const pData = (await pRes.json()) as { providers: LegalProvider[] };
        setProviders(pData.providers || []);
      } else {
        setErrorMsg('Could not load provider profiles.');
      }
      if (rRes) {
        if (rRes.ok) {
          const rData = (await rRes.json()) as { referrals: ReferralRequest[] };
          setReferrals(rData.referrals || []);
        } else {
          setErrorMsg('Could not load incoming referrals.');
        }
      }
    } catch {
      setErrorMsg('Network error loading portal data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setDistrict((prev) => (prev === 'Kampala' && user.district ? user.district : prev));
      setTown((prev) => prev || user.town || '');
      setPhone((prev) => prev || user.phone || '');
      setEmail((prev) => prev || user.email || '');
    }
    void loadPortalData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const myProfiles = user ? providers.filter((p) => p.ownerUserId === user.id) : [];
  const myProfileIds = new Set(myProfiles.map((p) => p.id));
  const incomingReferrals = referrals.filter((r) => myProfileIds.has(r.providerId));

  const toggleSpecialty = (spec: LegalSpecialty) => {
    setSpecialties((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec]
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (specialties.length === 0) {
      setErrorMsg('Select at least one legal specialty.');
      return;
    }
    try {
      const res = await fetch('/api/providers/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          providerType,
          district,
          town,
          locationDetails,
          specialties,
          offersLegalAid,
          proBonoNotes,
          languages: ['English', 'Luganda'],
          phone,
          email,
          officeHours,
          ulsRollNumber,
          bio,
        }),
      });
      const data = (await res.json()) as { provider?: LegalProvider; error?: string };
      if (!res.ok || !data.provider) {
        setErrorMsg(data.error || 'Could not create legal profile.');
        return;
      }
      setStatusMsg(
        `Profile "${data.provider.name}" created with status "Pending verification". Upload your Practising Certificate below for Administrator review.`
      );
      setName('');
      setBio('');
      setUlsRollNumber('');
      await refreshAuth();
      await loadPortalData();
    } catch {
      setErrorMsg('Network error submitting registration.');
    }
  };

  const handleCertUpload = async (providerId: string) => {
    const file = uploadFiles[providerId];
    if (!file) {
      setErrorMsg('Choose a PDF, JPG, or PNG practising certificate first.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    const form = new FormData();
    form.append('certificate', file);
    if (expiryDates[providerId]) {
      form.append('expiryDate', expiryDates[providerId]);
    }
    try {
      const res = await fetch(`/api/providers/${encodeURIComponent(providerId)}/certificate`, {
        method: 'POST',
        body: form,
      });
      const data = (await res.json()) as { provider?: LegalProvider; error?: string };
      if (!res.ok || !data.provider) {
        setErrorMsg(data.error || 'Certificate upload failed.');
        return;
      }
      setStatusMsg(
        `Private practising certificate uploaded for "${data.provider.name}". Status moved to "${data.provider.verificationStatus}".`
      );
      setUploadFiles((prev) => ({ ...prev, [providerId]: null }));
      await loadPortalData();
    } catch {
      setErrorMsg('Network error uploading certificate.');
    }
  };

  const handleReferralStatus = async (refId: string, status: ReferralRequest['status']) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await fetch(`/api/referrals/${encodeURIComponent(refId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'Could not update referral status.');
        return;
      }
      setStatusMsg(`Referral ${refId} marked as "${status}".`);
      await loadPortalData();
    } catch {
      setErrorMsg('Network error updating referral status.');
    }
  };

  const handleDownloadCert = async (prov: LegalProvider) => {
    setErrorMsg('');
    setDownloadingCertId(prov.id);
    try {
      await downloadProtectedFile(
        `/api/providers/${encodeURIComponent(prov.id)}/certificate`,
        prov.certificateOriginalName || 'practising-certificate.pdf'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not download certificate.');
    } finally {
      setDownloadingCertId(null);
    }
  };

  const badgeTone = (status: LegalProvider['verificationStatus']) => {
    if (status === 'Verified') return 'bg-[#E8F5EE] text-[#2E7D4F] border-[#2E7D4F]/30';
    if (status === 'Under review') return 'bg-[#F3EEF9] text-[#5B2A86] border-[#5B2A86]/30';
    if (status === 'Rejected' || status === 'Expired or renewal required') {
      return 'bg-[#FDF1EF] text-[#8A1F11] border-[#8A1F11]/30';
    }
    return 'bg-[#FFF6E6] text-[#8A5A00] border-[#8A5A00]/30';
  };

  return (
    <AppShell
      currentPath="/portal/"
      onNavigate={onNavigate}
      titleTop="Lawyers, Law Firms"
      titleBottom="& Legal Aid Portal"
      primaryCtaLabel="Public Directory"
      primaryCtaPath="/directory/"
    >
      {!user ? (
        <section className="rounded-2xl bg-white border border-[#E4D9F2] p-6 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F3EEF9] text-[#5B2A86] px-3 py-1 text-xs font-bold">
            <Briefcase className="w-4 h-4" />
            Advocate &amp; Legal Aid Provider Portal
          </div>
          <h2 className="font-display text-xl font-bold text-[#1E1A24]">{t.portalTitle}</h2>
          <p className="text-sm text-[#4A4453]">
            Sign in with Google or Email to register as an Advocate, Law Firm, or Legal Aid
            Organization in Uganda, upload your Practising Certificate securely, and receive verified
            client referrals. New registrations always start at{' '}
            <strong>Pending verification</strong> until reviewed by a HakiConnect Administrator.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/account/login/')}
              className="rounded-full bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              Sign In to Portal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/account/signup/')}
              className="rounded-full border border-[#E4D9F2] text-[#1E1A24] px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              Create Provider Account
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Status Notices */}
          {statusMsg && (
            <div className="rounded-2xl bg-[#E8F5EE] border border-[#2E7D4F]/30 text-[#2E7D4F] p-4 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-2xl bg-[#FDF1EF] border border-[#8A1F11]/30 text-[#8A1F11] p-4 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* My Registered Provider Profiles & Private Certificate Upload */}
          <section className="rounded-2xl bg-white border border-[#E4D9F2] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg text-[#1E1A24]">
                  My Legal Practice &amp; Verification Status
                </h2>
                <p className="text-xs text-[#6B6475]">
                  Practising Certificates are stored in private server storage outside `/public` and
                  only accessible to you and HakiConnect Administrators.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#5B2A86] bg-[#F3EEF9] px-3 py-1 rounded-full">
                <Lock className="w-3.5 h-3.5" />
                Confidential Credential Vault
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-[#6B6475]">Loading profiles...</p>
            ) : myProfiles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                You have not registered a lawyer, law firm, or legal aid profile yet. Use the form
                below to submit your practice for verification.
              </div>
            ) : (
              <div className="space-y-4">
                {myProfiles.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-base text-[#1E1A24]">
                          {p.name}
                        </div>
                        <div className="text-xs text-[#6B6475]">
                          {p.district} &middot; {p.town} &middot;{' '}
                          {p.ulsRollNumber ? `ULS Roll: ${p.ulsRollNumber}` : 'No ULS number entered'}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${badgeTone(
                          p.verificationStatus
                        )}`}
                      >
                        {p.verificationStatus === 'Verified' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {p.verificationStatus}
                      </span>
                    </div>

                    <div className="text-xs text-[#4A4453] bg-white border border-[#E4D9F2] rounded-xl p-3">
                      <strong>Verification Note:</strong> {p.verificationSourceNote}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-[1fr_160px_auto] gap-2 items-end pt-1">
                      <div>
                        <label className="block text-xs font-bold text-[#1E1A24] mb-1">
                          Upload / Update Practising Certificate (PDF, JPG, PNG — Private)
                        </label>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          onChange={(e) =>
                            setUploadFiles((prev) => ({
                              ...prev,
                              [p.id]: e.target.files?.[0] || null,
                            }))
                          }
                          className="w-full text-xs bg-white border border-[#E4D9F2] rounded-xl p-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#1E1A24] mb-1">
                          Certificate Expiry Date
                        </label>
                        <input
                          type="date"
                          value={expiryDates[p.id] || p.certificateExpiryDate || ''}
                          onChange={(e) =>
                            setExpiryDates((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="w-full text-xs bg-white border border-[#E4D9F2] rounded-xl px-2.5 py-2"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCertUpload(p.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2.5 text-xs font-bold cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Certificate
                      </button>
                    </div>

                    {p.hasPrivateCertificate && (
                      <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#2E7D4F]">
                          <FileCheck2 className="w-3.5 h-3.5" />
                          Stored securely: {p.certificateOriginalName}
                        </span>
                        <button
                          type="button"
                          disabled={downloadingCertId === p.id}
                          onClick={() => void handleDownloadCert(p)}
                          className="text-[#5B2A86] font-bold underline cursor-pointer disabled:opacity-60"
                        >
                          {downloadingCertId === p.id
                            ? 'Downloading...'
                            : 'Download My Certificate'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Incoming Referrals Queue */}
          {myProfiles.length > 0 && (
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-5 space-y-3">
              <h2 className="font-display font-bold text-lg text-[#1E1A24]">
                Incoming Citizen Referrals ({incomingReferrals.length})
              </h2>
              {incomingReferrals.length === 0 ? (
                <p className="text-xs text-[#6B6475]">
                  No referrals received for your practice yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {incomingReferrals.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#5B2A86]">{r.id}</span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#E4D9F2]">
                            {r.status}
                          </span>
                          <span className="text-xs text-[#6B6475]">{r.district}</span>
                        </div>
                        <div className="text-xs font-semibold text-[#1E1A24]">
                          {r.specialty} &middot; Tel: {r.contactPhone || 'Not supplied'}
                        </div>
                        <p className="text-xs text-[#4A4453]">{r.summary}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        {(['Acknowledged', 'Consultation Scheduled', 'Completed'] as const).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => void handleReferralStatus(r.id, st)}
                              className="rounded-full border border-[#E4D9F2] bg-white hover:border-[#5B2A86] text-[#1E1A24] px-3 py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              {st}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Register New Profile Form */}
          <section className="rounded-2xl bg-white border border-[#E4D9F2] p-5 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-[#1E1A24] flex items-center gap-2">
                <Plus className="w-5 h-5 text-[#5B2A86]" />
                Register Advocate, Law Firm, or Legal Aid Clinic
              </h2>
              <p className="text-xs text-[#6B6475]">
                Submitted profiles start at <strong>Pending verification</strong> and appear in the
                public directory honestly labeled until an Administrator reviews your certificate.
              </p>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Full Name / Organization Name *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Namukasa & Co. Advocates"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Provider Type</label>
                  <select
                    value={providerType}
                    onChange={(e) =>
                      setProviderType(e.target.value as 'lawyer' | 'law_firm' | 'legal_aid_org')
                    }
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  >
                    <option value="lawyer">Individual Advocate / Lawyer</option>
                    <option value="law_firm">Law Firm / Chambers</option>
                    <option value="legal_aid_org">Legal Aid Organization / Clinic</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Uganda Law Society Roll No.</label>
                  <input
                    value={ulsRollNumber}
                    onChange={(e) => setUlsRollNumber(e.target.value)}
                    placeholder="Optional for organizations"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">District *</label>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  >
                    {UGANDA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Town / Sub-county</label>
                  <input
                    value={town}
                    onChange={(e) => setTown(e.target.value)}
                    placeholder="e.g. Ntinda / Central"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Office Address</label>
                  <input
                    value={locationDetails}
                    onChange={(e) => setLocationDetails(e.target.value)}
                    placeholder="Plot / Building / Street"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Contact Phone</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+256 7XX XXX XXX"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Office Hours</label>
                  <input
                    value={officeHours}
                    onChange={(e) => setOfficeHours(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5">
                  Legal Specialties (Select at least one) *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {LEGAL_SPECIALTIES.map((spec) => {
                    const selected = specialties.includes(spec);
                    return (
                      <button
                        key={spec}
                        type="button"
                        onClick={() => toggleSpecialty(spec)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#5B2A86] text-white'
                            : 'bg-[#F3EEF9] text-[#5B2A86] border border-[#E4D9F2]'
                        }`}
                      >
                        {spec}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#1E1A24] cursor-pointer">
                <input
                  type="checkbox"
                  checked={offersLegalAid}
                  onChange={(e) => setOffersLegalAid(e.target.checked)}
                  className="accent-[#5B2A86]"
                />
                Offers free legal aid / pro bono or low-fee assistance for vulnerable clients
              </label>

              {offersLegalAid && (
                <div>
                  <label className="block text-xs font-bold mb-1">Pro Bono / Legal Aid Scope</label>
                  <input
                    value={proBonoNotes}
                    onChange={(e) => setProBonoNotes(e.target.value)}
                    placeholder="e.g. Free bail applications and domestic violence consultations for indigent families"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-1">Practice Biography</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your experience and how citizens can reach your chambers..."
                  className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-3 text-sm"
                />
              </div>

              <button
                type="submit"
                className="rounded-full bg-[#5B2A86] hover:bg-[#451E68] text-white px-6 py-2.5 text-sm font-bold cursor-pointer"
              >
                Submit Profile (Starts as Pending verification)
              </button>
            </form>
          </section>
        </div>
      )}
    </AppShell>
  );
}
