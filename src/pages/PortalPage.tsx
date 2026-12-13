import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileCheck2,
  FileLock2,
  Filter,
  FolderKanban,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { auth } from '../firebase';
import { useApp } from '../context/AppContext';
import { LEGAL_SPECIALTIES, UGANDA_DISTRICTS } from '../data/legalCorpus';
import type { LegalProvider, LegalSpecialty, ReferralRequest } from '../types';
import { downloadProtectedFile } from '../utils/download';

interface PortalPageProps {
  onNavigate: (path: string) => void;
}

type DashboardTab = 'overview' | 'team' | 'referrals' | 'case-pool' | 'verification' | 'register';

interface CasePoolItem {
  id: string;
  caseNumber: string;
  disputeType: string;
  district: string;
  urgency: 'Urgent' | 'Standard';
  summary: string;
  matchingSpecialties: string[];
  status: string;
  createdAt: string;
  citizenConsent?: boolean;
  canRequest?: boolean;
}

interface CasePoolDetails {
  caseNumber: string;
  disputeType: string;
  district: string;
  place: string;
  phone: string;
  description: string;
  councilLevel: string;
  createdAt: string;
}

interface CasePoolProfile {
  id: string;
  name: string;
  specialties: string[];
  parentProviderId: string;
}

const panel = 'rounded-2xl border border-[#E8E7E3] bg-white shadow-none';
const field = 'w-full rounded-xl border border-[#E2DCEB] bg-[#FCFBFE] px-3 py-2.5 text-sm text-[#211A2B] outline-none focus:border-[#68409A] focus:ring-2 focus:ring-[#68409A]/10';
const primaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B2A86] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#48206D] disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButton = 'inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2DCEB] bg-white px-3 py-2.5 text-xs font-semibold text-[#443A50] transition hover:border-[#B9A6CE] hover:bg-[#FAF8FD] disabled:opacity-50';

export default function PortalPage({ onNavigate }: PortalPageProps) {
  const { user, refreshAuth, t } = useApp();
  const [providers, setProviders] = useState<LegalProvider[]>([]);
  const [referrals, setReferrals] = useState<ReferralRequest[]>([]);
  const [poolCases, setPoolCases] = useState<CasePoolItem[]>([]);
  const [poolProfiles, setPoolProfiles] = useState<CasePoolProfile[]>([]);
  const [poolMessage, setPoolMessage] = useState('');
  const [claimingCaseId, setClaimingCaseId] = useState<string | null>(null);
  const [loadingCaseDetailsId, setLoadingCaseDetailsId] = useState<string | null>(null);
  const [selectedCaseDetails, setSelectedCaseDetails] = useState<{ id: string; details: CasePoolDetails } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [referralQuery, setReferralQuery] = useState('');
  const [referralFilter, setReferralFilter] = useState('all');

  const [name, setName] = useState('');
  const [providerType, setProviderType] = useState<'lawyer' | 'law_firm' | 'legal_aid_org'>('lawyer');
  const [parentProviderId, setParentProviderId] = useState('');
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

  const [uploadFiles, setUploadFiles] = useState<Record<string, File | null>>({});
  const [expiryDates, setExpiryDates] = useState<Record<string, string>>({});
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);
  const [uploadingCertId, setUploadingCertId] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [updatingReferralId, setUpdatingReferralId] = useState<string | null>(null);

  const loadPortalData = async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const firebaseToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      const poolHeaders = firebaseToken ? { Authorization: `Bearer ${firebaseToken}` } : undefined;
      const [pRes, rRes, poolRes] = await Promise.all([
        fetch('/api/providers'),
        user ? fetch('/api/referrals') : Promise.resolve(null),
        user && poolHeaders ? fetch('/api/case-pool', { headers: poolHeaders }) : Promise.resolve(null),
      ]);
      if (!pRes.ok) throw new Error('Could not load provider profiles.');
      const pData = (await pRes.json()) as { providers?: LegalProvider[] };
      setProviders(pData.providers || []);
      if (rRes) {
        if (!rRes.ok) throw new Error('Could not load referrals for this account.');
        const rData = (await rRes.json()) as { referrals?: ReferralRequest[] };
        setReferrals(rData.referrals || []);
      } else {
        setReferrals([]);
      }
      if (poolRes) {
        const poolData = await poolRes.json().catch(() => ({})) as {
          cases?: CasePoolItem[];
          verifiedProfiles?: CasePoolProfile[];
          error?: string;
        };
        if (poolRes.ok) {
          setPoolCases(poolData.cases || []);
          setPoolProfiles(poolData.verifiedProfiles || []);
          setPoolMessage('');
        } else {
          setPoolCases([]);
          setPoolProfiles([]);
          setPoolMessage(poolData.error || 'Case Pool access is not available for this account yet.');
        }
      } else {
        setPoolCases([]);
        setPoolProfiles([]);
        setPoolMessage(user ? 'Sign in again to check case-pool access.' : '');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error loading institutional workspace.');
    } finally {
      setLoading(false);
      setRefreshing(false);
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

  const myProfiles = useMemo(
    () => (user ? providers.filter((p) => p.ownerUserId === user.id) : []),
    [providers, user]
  );
  const organisationProfiles = myProfiles.filter(
    (p) => p.providerType === 'law_firm' || p.providerType === 'legal_aid_org'
  );
  const lawyerProfiles = myProfiles.filter((p) => p.providerType === 'lawyer');
  const teamLawyers = lawyerProfiles.filter((p) => Boolean(p.parentProviderId));
  const independentLawyers = lawyerProfiles.filter((p) => !p.parentProviderId);
  const profileIds = new Set(myProfiles.map((p) => p.id));
  const incomingReferrals = referrals.filter((r) => profileIds.has(r.providerId));
  const pendingProfiles = myProfiles.filter(
    (p) => p.verificationStatus === 'Pending verification' || p.verificationStatus === 'Under review'
  );
  const verifiedProfiles = myProfiles.filter((p) => p.verificationStatus === 'Verified');
  const openReferrals = incomingReferrals.filter(
    (r) => r.status !== 'Completed' && r.status !== 'Declined'
  );
  const scheduledReferrals = incomingReferrals.filter((r) => r.status === 'Consultation Scheduled');

  const filteredReferrals = incomingReferrals.filter((r) => {
    const matchesQuery = [r.id, r.providerName, r.specialty, r.district, r.summary]
      .join(' ')
      .toLowerCase()
      .includes(referralQuery.toLowerCase());
    const matchesStatus = referralFilter === 'all' || r.status === referralFilter;
    return matchesQuery && matchesStatus;
  });

  const toggleSpecialty = (spec: LegalSpecialty) => {
    setSpecialties((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec]
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (!specialties.length) {
      setErrorMsg('Select at least one legal specialty.');
      return;
    }
    if (providerType === 'lawyer' && parentProviderId && !organisationProfiles.some((p) => p.id === parentProviderId)) {
      setErrorMsg('Choose an organisation profile that belongs to this account.');
      return;
    }
    setRegistering(true);
    try {
      const firebaseToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      const res = await fetch('/api/providers/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseToken ? { Authorization: `Bearer ${firebaseToken}` } : {}),
        },
        body: JSON.stringify({
          name,
          providerType,
          ...(providerType === 'lawyer' && parentProviderId ? { parentProviderId } : {}),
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
        setErrorMsg(data.error || 'Could not create the profile.');
        return;
      }
      setStatusMsg(
        data.provider.parentProviderId
          ? `Lawyer profile added to ${organisationProfiles.find((p) => p.id === data.provider?.parentProviderId)?.name || 'your organisation'} and submitted for verification.`
          : `${data.provider.name} was submitted. Its status is Pending verification until reviewed by HakiConnect.`
      );
      setName('');
      setBio('');
      setUlsRollNumber('');
      setParentProviderId('');
      await refreshAuth();
      await loadPortalData(true);
      setActiveTab('team');
    } catch {
      setErrorMsg('Network error submitting the profile.');
    } finally {
      setRegistering(false);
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
    setUploadingCertId(providerId);
    const form = new FormData();
    form.append('certificate', file);
    if (expiryDates[providerId]) form.append('expiryDate', expiryDates[providerId]);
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
      setStatusMsg(`Credential uploaded for ${data.provider.name}. Status: ${data.provider.verificationStatus}.`);
      setUploadFiles((prev) => ({ ...prev, [providerId]: null }));
      await loadPortalData(true);
    } catch {
      setErrorMsg('Network error uploading the practising certificate.');
    } finally {
      setUploadingCertId(null);
    }
  };

  const handleReferralStatus = async (refId: string, status: ReferralRequest['status']) => {
    setErrorMsg('');
    setStatusMsg('');
    setUpdatingReferralId(refId);
    try {
      const res = await fetch(`/api/referrals/${encodeURIComponent(refId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update referral status.');
        return;
      }
      setStatusMsg(`Referral ${refId} updated to ${status}.`);
      await loadPortalData(true);
    } catch {
      setErrorMsg('Network error updating the referral.');
    } finally {
      setUpdatingReferralId(null);
    }
  };

  const handleClaimCase = async (item: CasePoolItem) => {
    const profile = poolProfiles.find((p) => p.specialties.some((s) => item.matchingSpecialties.includes(s)));
    if (!profile) {
      setErrorMsg('No verified lawyer profile under this account matches this case.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setClaimingCaseId(item.id);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again to request this case.');
      const res = await fetch(`/api/case-pool/${encodeURIComponent(item.id)}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ providerId: profile.id }),
      });
      const data = await res.json().catch(() => ({})) as { error?: string; status?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not request this case.');
        return;
      }
      setStatusMsg(`Your request for ${item.caseNumber} is recorded. The citizen must consent before identifying details are shared.`);
      await loadPortalData(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error requesting the case.');
    } finally {
      setClaimingCaseId(null);
    }
  };

  const handleViewCaseDetails = async (caseId: string) => {
    setErrorMsg('');
    setLoadingCaseDetailsId(caseId);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch(`/api/case-pool/${encodeURIComponent(caseId)}/details`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({})) as CasePoolDetails & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load authorised case details.');
      setSelectedCaseDetails({ id: caseId, details: data });
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not load case details.');
    } finally {
      setLoadingCaseDetailsId(null);
    }
  };

  const handleDownloadCert = async (provider: LegalProvider) => {
    setErrorMsg('');
    setDownloadingCertId(provider.id);
    try {
      await downloadProtectedFile(
        `/api/providers/${encodeURIComponent(provider.id)}/certificate`,
        provider.certificateOriginalName || 'practising-certificate.pdf'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not download the credential.');
    } finally {
      setDownloadingCertId(null);
    }
  };

  const badgeTone = (status: LegalProvider['verificationStatus']) => {
    if (status === 'Verified') return 'border-[#B8E1C9] bg-[#EFF9F2] text-[#246A42]';
    if (status === 'Under review') return 'border-[#D6C7E8] bg-[#F5F0FA] text-[#5B2A86]';
    if (status === 'Rejected' || status === 'Expired or renewal required') return 'border-[#F0C5C0] bg-[#FFF3F1] text-[#9B3024]';
    return 'border-[#F1D9A8] bg-[#FFF9EC] text-[#8A5A00]';
  };

  const referralTone = (status: ReferralRequest['status']) => {
    if (status === 'Completed') return 'bg-[#EFF9F2] text-[#246A42]';
    if (status === 'Declined') return 'bg-[#FFF3F1] text-[#9B3024]';
    if (status === 'Consultation Scheduled') return 'bg-[#F1EDFA] text-[#5B2A86]';
    if (status === 'Acknowledged') return 'bg-[#EEF5FF] text-[#315C91]';
    return 'bg-[#FFF9EC] text-[#8A5A00]';
  };

  const tabs: Array<{ id: DashboardTab; label: string; icon: React.ElementType; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: FolderKanban },
    { id: 'team', label: 'Lawyers & organisations', icon: Users, count: myProfiles.length },
    { id: 'referrals', label: 'Referrals', icon: CalendarClock, count: incomingReferrals.length },
    { id: 'case-pool', label: 'Case Pool', icon: BriefcaseBusiness, count: poolCases.filter((item) => item.status === 'Open').length },
    { id: 'verification', label: 'Credentials', icon: FileLock2, count: pendingProfiles.length },
    { id: 'register', label: 'Add profile', icon: Plus },
  ];

  const renderProfileCard = (p: LegalProvider) => (
    <article key={p.id} className="rounded-2xl border border-[#E8E2EF] bg-[#FDFBFF] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-sm text-[#211A2B]">{p.name}</h3>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${badgeTone(p.verificationStatus)} border`}>
              {p.verificationStatus}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#766D80]">
            {p.providerType === 'lawyer' ? 'Advocate / Lawyer' : p.providerType === 'law_firm' ? 'Law firm / Chambers' : 'Legal-aid organisation'}
            {p.parentProviderId ? ` · Member of ${organisationProfiles.find((org) => org.id === p.parentProviderId)?.name || 'institutional team'}` : ''}
          </p>
          <p className="mt-2 text-xs text-[#51475D]">{p.district}{p.town ? ` · ${p.town}` : ''}{p.ulsRollNumber ? ` · ULS Roll: ${p.ulsRollNumber}` : ''}</p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5B2A86]">
          {p.verificationStatus === 'Verified' ? <BadgeCheck className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}
          {p.providerType === 'lawyer' && p.hasPrivateCertificate ? 'Credential uploaded' : p.providerType === 'lawyer' ? 'Credential required' : 'Institution review'}
        </div>
      </div>
      {p.specialties?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {p.specialties.slice(0, 5).map((specialty) => (
            <span key={specialty} className="rounded-full bg-[#F2EDF8] px-2.5 py-1 text-[10px] font-semibold text-[#5B2A86]">{specialty}</span>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE9F3] pt-3">
        <span className="text-[11px] text-[#766D80]">{p.phone || p.email || 'No contact details added'}</span>
        <button type="button" onClick={() => setActiveTab('verification')} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B2A86] hover:underline">
          Review credentials <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </article>
  );

  const renderReferralCard = (r: ReferralRequest) => (
    <article key={r.id} className="rounded-2xl border border-[#E8E2EF] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-xs text-[#5B2A86]">{r.id}</span>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${referralTone(r.status)}`}>{r.status}</span>
          </div>
          <h3 className="mt-2 text-sm font-bold text-[#211A2B]">{r.specialty} · {r.district}</h3>
          <p className="mt-1 text-[11px] text-[#766D80]">Assigned profile: {r.providerName}</p>
        </div>
        <span className="text-[10px] text-[#766D80]">{new Date(r.createdAt).toLocaleDateString('en-UG', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-[#51475D]">{r.summary}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE9F3] pt-3">
        <span className="text-[11px] text-[#766D80]">Client contact: {r.contactPhone || 'Not supplied'}</span>
        <div className="flex flex-wrap gap-1.5">
          {r.status === 'Submitted' && (
            <button type="button" disabled={updatingReferralId === r.id} onClick={() => void handleReferralStatus(r.id, 'Acknowledged')} className={secondaryButton}>Acknowledge</button>
          )}
          {r.status !== 'Completed' && r.status !== 'Declined' && r.status !== 'Consultation Scheduled' && (
            <button type="button" disabled={updatingReferralId === r.id} onClick={() => void handleReferralStatus(r.id, 'Consultation Scheduled')} className={secondaryButton}>Schedule</button>
          )}
          {r.status !== 'Completed' && r.status !== 'Declined' && (
            <button type="button" disabled={updatingReferralId === r.id} onClick={() => void handleReferralStatus(r.id, 'Completed')} className={primaryButton}>Complete</button>
          )}
        </div>
      </div>
    </article>
  );

  return (
    <AppShell currentPath="/portal/" onNavigate={onNavigate} titleTop="Institutional" titleBottom="Dashboard" primaryCtaLabel="Public Directory" primaryCtaPath="/directory/">
      {!user ? (
        <section className={`${panel} mx-auto max-w-3xl overflow-hidden`}>
          <div className="bg-gradient-to-br from-[#3D1B59] via-[#5B2A86] to-[#76509B] p-6 text-white sm:p-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-[#F1E8F7]">
              <Building2 className="h-4 w-4" /> HakiConnect partner workspace
            </div>
            <h1 className="mt-5 max-w-xl font-display text-3xl font-bold tracking-tight sm:text-4xl">Legal services, one workspace.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E8DDF0]">For advocates, firms and legal-aid teams. Manage profiles, verification and referrals.</p>
          </div>
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#211A2B]">{t.portalTitle}</h2>
              <p className="mt-2 text-sm leading-6 text-[#6F6679]">Register a practice, manage profiles, upload certificates and handle referrals. New profiles need review.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" onClick={() => onNavigate('/account/login/')} className={primaryButton}>Sign in to workspace</button>
                <button type="button" onClick={() => onNavigate('/account/signup/')} className={secondaryButton}>Create account</button>
              </div>
            </div>
            <div className="rounded-2xl bg-[#F7F3FB] p-4">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#705B85]">Workspace capabilities</p>
              <ul className="mt-3 space-y-3 text-xs leading-5 text-[#51475D]">
                <li className="flex gap-2"><Users className="h-4 w-4 shrink-0 text-[#5B2A86]" /> Lawyer and organisation profiles</li>
                <li className="flex gap-2"><FileCheck2 className="h-4 w-4 shrink-0 text-[#5B2A86]" /> Private certificates</li>
                <li className="flex gap-2"><CalendarClock className="h-4 w-4 shrink-0 text-[#5B2A86]" /> Referrals and appointments</li>
                <li className="flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-[#5B2A86]" /> Verification tracking</li>
              </ul>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          <section className="relative overflow-hidden rounded-2xl border border-[#DCCBE8] bg-gradient-to-br from-[#F7F1FA] via-white to-[#F1E8F6] p-4 text-[#25242A] shadow-none sm:p-5">
            <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-[#E8E7E3]" />
            <div className="pointer-events-none absolute -right-2 -top-12 h-44 w-44 rounded-full border border-[#E8E7E3]" />
            <div className="relative flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#DCCBE8] bg-white/75 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#5B2A86]">
                  <Building2 className="h-3.5 w-3.5" /> Institutional workspace
                </div>
                <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">Good day, {user.fullName || user.username}</h1>
                <p className="mt-1 max-w-xl text-xs leading-5 text-[#74717A]/70">Manage advocates and referrals.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void loadPortalData(true)} disabled={refreshing} className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50">
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
                </button>
                <button type="button" onClick={() => setActiveTab('register')} className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs font-bold text-[#4B236C] hover:bg-[#F5EFFA]">
                  <Plus className="h-3.5 w-3.5" /> Add lawyer / organisation
                </button>
              </div>
            </div>
            <div className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Managed profiles', value: myProfiles.length, icon: BriefcaseBusiness },
                { label: 'Lawyers', value: lawyerProfiles.length, icon: Users },
                { label: 'Awaiting verification', value: pendingProfiles.length, icon: Clock3 },
                { label: 'Open referrals', value: openReferrals.length, icon: FolderKanban },
              ].map((metric) => {
                const Icon = metric.icon;
                return <div key={metric.label} className="rounded-2xl border border-[#E5D8ED] bg-white/85 p-3.5 backdrop-blur-sm">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#75677F]"><span>{metric.label}</span><Icon className="h-4 w-4 text-[#75677F]" /></div>
                  <div className="mt-2 font-display text-2xl font-bold tabular-nums">{loading ? '—' : metric.value}</div>
                </div>;
              })}
            </div>
          </section>

          {statusMsg && <div className="flex items-start gap-2 rounded-2xl border border-[#B8E1C9] bg-[#EFF9F2] p-3.5 text-xs font-semibold text-[#246A42]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{statusMsg}</div>}
          {errorMsg && <div className="flex items-start gap-2 rounded-2xl border border-[#F0C5C0] bg-[#FFF3F1] p-3.5 text-xs font-semibold text-[#9B3024]"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />{errorMsg}</div>}

          <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-[#E7E1EF] bg-white p-1.5" aria-label="Institutional dashboard sections">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-[11px] font-bold transition ${active ? 'bg-[#F0EAF4] text-[#68458A]' : 'text-[#6F6679] hover:bg-[#F7F3FB] hover:text-[#352343]'}`}>
                <Icon className="h-3.5 w-3.5" />{tab.label}{tab.count !== undefined && <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${active ? 'bg-white/15 text-white' : 'bg-[#F0EBF5] text-[#665475]'}`}>{tab.count}</span>}
              </button>;
            })}
          </nav>

          {loading ? (
            <div className={`${panel} p-8 text-center text-sm text-[#766D80]`}>Loading your institutional workspace…</div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <div className="grid gap-4 xl:grid-cols-[1.35fr_0.85fr]">
                  <section className={`${panel} p-4`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><h2 className="font-display text-lg font-bold text-[#211A2B]">Overview</h2><p className="mt-1 text-xs text-[#766D80]">Institution activity.</p></div>
                      <button type="button" onClick={() => setActiveTab('team')} className="text-xs font-bold text-[#5B2A86] hover:underline">Manage profiles <ArrowUpRight className="inline h-3.5 w-3.5" /></button>
                    </div>
                    <div className="mt-5 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-2xl bg-[#F7F3FB] p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-[#79668C]">Verified</p><p className="mt-1 font-display text-2xl font-bold text-[#3D2456]">{verifiedProfiles.length}</p><p className="mt-1 text-[10px] text-[#766D80]">Profiles approved</p></div>
                      <div className="rounded-2xl bg-[#FFF9EC] p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-[#8A6B31]">Needs attention</p><p className="mt-1 font-display text-2xl font-bold text-[#79520B]">{pendingProfiles.length}</p><p className="mt-1 text-[10px] text-[#8A6B31]">Verification pending</p></div>
                      <div className="rounded-2xl bg-[#F1F6FC] p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-[#557398]">Appointments</p><p className="mt-1 font-display text-2xl font-bold text-[#315C91]">{scheduledReferrals.length}</p><p className="mt-1 text-[10px] text-[#6D7E91]">Consultations scheduled</p></div>
                    </div>
                    <div className="mt-5 flex items-center justify-between"><h3 className="text-sm font-bold text-[#211A2B]">Recent</h3><button type="button" onClick={() => setActiveTab('referrals')} className="text-[11px] font-bold text-[#5B2A86] hover:underline">View all</button></div>
                    {incomingReferrals.length ? <div className="mt-3 space-y-2">{incomingReferrals.slice(0, 4).map((r) => <button key={r.id} type="button" onClick={() => setActiveTab('referrals')} className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#EEE9F3] p-3 text-left transition hover:border-[#C9B7DC] hover:bg-[#FCFAFE]"><div className="min-w-0"><p className="truncate text-xs font-bold text-[#3B2B4B]">{r.specialty} · {r.district}</p><p className="mt-1 truncate text-[10px] text-[#81778B]">{r.id} · {r.providerName}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${referralTone(r.status)}`}>{r.status}</span></button>)}</div> : <div className="mt-3 rounded-xl border border-dashed border-[#DED5E8] p-4 text-center text-xs text-[#81778B]">No referrals yet.</div>}
                  </section>
                  <section className={`${panel} p-4`}>
                    <h2 className="font-display text-lg font-bold text-[#211A2B]">Action centre</h2>
                    <p className="mt-1 text-xs text-[#766D80]">Prepare to receive referrals.</p>
                    <div className="mt-4 space-y-2">
                      {[
                        { title: 'Complete your organisation profile', body: organisationProfiles.length ? 'Organisation profile registered.' : 'Register a firm or legal-aid organisation.', done: organisationProfiles.length > 0, action: 'register' as DashboardTab },
                        { title: 'Add advocates to your team', body: teamLawyers.length ? `${teamLawyers.length} lawyer profile(s) linked.` : 'Create lawyer profiles under your organisation.', done: teamLawyers.length > 0, action: 'register' as DashboardTab },
                        { title: 'Complete professional verification', body: pendingProfiles.length ? `${pendingProfiles.length} profile(s) need review.` : 'No pending profiles in your workspace.', done: pendingProfiles.length === 0 && myProfiles.length > 0, action: 'verification' as DashboardTab },
                        { title: 'Respond to citizen referrals', body: openReferrals.length ? `${openReferrals.length} referral(s) need follow-up.` : 'No open referrals at the moment.', done: openReferrals.length === 0, action: 'referrals' as DashboardTab },
                      ].map((item) => <button key={item.title} type="button" onClick={() => setActiveTab(item.action)} className="flex w-full items-start gap-3 rounded-xl border border-[#EEE9F3] p-3 text-left hover:bg-[#FCFAFE]"><span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${item.done ? 'bg-[#E8F5EE] text-[#2E7D4F]' : 'bg-[#F4EEF9] text-[#5B2A86]'}`}>{item.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</span><span className="min-w-0"><span className="block text-xs font-bold text-[#3B2B4B]">{item.title}</span><span className="mt-1 block text-[10px] leading-4 text-[#81778B]">{item.body}</span></span></button>)}
                    </div>
                    <div className="mt-4 rounded-xl bg-[#F7F3FB] p-3 text-[10px] leading-4 text-[#665475]"><ShieldCheck className="mb-1 h-4 w-4 text-[#5B2A86]" /> HakiConnect verification is not a practising licence. Confirm current status with the Uganda Law Society or relevant regulator.</div>
                  </section>
                </div>
              )}

              {activeTab === 'team' && (
                <section className={`${panel} p-4`}>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div><h2 className="font-display text-lg font-bold text-[#211A2B]">Profiles</h2><p className="mt-1 text-xs text-[#766D80]">Manage profiles linked to this account.</p></div>
                    <button type="button" onClick={() => setActiveTab('register')} className={primaryButton}><Plus className="h-3.5 w-3.5" /> Add profile</button>
                  </div>
                  {myProfiles.length ? (
                    <div className="mt-5 space-y-4">
                      {organisationProfiles.length > 0 && <div><div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#78698A]"><Building2 className="h-4 w-4" /> Organisations & chambers</div><div className="grid gap-3 lg:grid-cols-2">{organisationProfiles.map(renderProfileCard)}</div></div>}
                      <div><div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#78698A]"><Users className="h-4 w-4" /> Advocates & lawyers <span className="rounded-full bg-[#F1ECF6] px-2 py-0.5 text-[9px]">{lawyerProfiles.length}</span></div>{lawyerProfiles.length ? <div className="grid gap-3 lg:grid-cols-2">{lawyerProfiles.map(renderProfileCard)}</div> : <div className="rounded-xl border border-dashed border-[#DED5E8] p-4 text-xs text-[#81778B]">No lawyer profiles yet. Add or link a lawyer.</div>}</div>
                    </div>
                  ) : <div className="mt-5 rounded-2xl border border-dashed border-[#DED5E8] p-8 text-center"><Users className="mx-auto h-8 w-8 text-[#A18DAF]" /><h3 className="mt-3 text-sm font-bold text-[#3B2B4B]">Build your legal team</h3><p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[#81778B]">Register an organisation, then add lawyers. Lawyers may also register independently.</p><button type="button" onClick={() => setActiveTab('register')} className={`${primaryButton} mt-4`}><Plus className="h-3.5 w-3.5" /> Create first profile</button></div>}
                  <div className="mt-5 rounded-xl bg-[#F7F3FB] p-3 text-[10px] leading-4 text-[#665475]">Profile links do not grant account or client-file access.</div>
                </section>
              )}

              {activeTab === 'referrals' && (
                <section className={`${panel} p-4`}>
                  <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-display text-lg font-bold text-[#211A2B]">Referrals</h2><p className="mt-1 text-xs text-[#766D80]">Track and update referrals.</p></div><span className="rounded-full bg-[#F2EDF8] px-3 py-1.5 text-[10px] font-bold text-[#5B2A86]">{incomingReferrals.length} total</span></div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_210px]"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91869C]" /><input value={referralQuery} onChange={(e) => setReferralQuery(e.target.value)} placeholder="Search reference, district, service…" className={`${field} pl-9`} /></div><div className="relative"><Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91869C]" /><select value={referralFilter} onChange={(e) => setReferralFilter(e.target.value)} className={`${field} pl-9`}><option value="all">All statuses</option>{['Submitted', 'Acknowledged', 'Consultation Scheduled', 'Completed', 'Declined'].map((s) => <option key={s} value={s}>{s}</option>)}</select></div></div>
                  <div className="mt-4 space-y-3">{filteredReferrals.length ? filteredReferrals.map(renderReferralCard) : <div className="rounded-xl border border-dashed border-[#DED5E8] p-7 text-center text-xs text-[#81778B]">{incomingReferrals.length ? 'No referrals match your current search or status filter.' : 'No referrals have been assigned to your profiles yet.'}</div>}</div>
                </section>
              )}

              {activeTab === 'case-pool' && (
                <section className={`${panel} p-4`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#211A2B]">Verified lawyer case pool</h2>
                      <p className="mt-1 max-w-2xl text-xs leading-5 text-[#766D80]">Review anonymised cases that match your registered practice areas. Personal details and the full report stay private unless the citizen separately agrees to share them.</p>
                    </div>
                    <button type="button" onClick={() => void loadPortalData(true)} disabled={refreshing} className={secondaryButton}><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>
                  </div>
                  {poolMessage ? (
                    <div className="mt-4 rounded-xl border border-dashed border-[#DED5E8] bg-[#FCFAFE] p-4 text-xs leading-5 text-[#766D80]">{poolMessage}</div>
                  ) : poolCases.length ? (
                    <div className="mt-4 space-y-3">
                      {poolCases.map((item) => {
                        const matchingProfile = poolProfiles.find((profile) => profile.specialties.some((s) => item.matchingSpecialties.includes(s)));
                        const alreadyRequested = item.status !== 'Open';
                        return (
                          <article key={item.id} className="rounded-xl border border-[#E8E2EF] bg-white p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-wide text-[#766D80]">{item.caseNumber} · {item.disputeType}</p>
                                <h3 className="mt-1 text-sm font-bold text-[#211A2B]">{item.district}</h3>
                              </div>
                              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.urgency === 'Urgent' ? 'bg-[#FFF1EF] text-[#9B3024]' : 'bg-[#F2EDF8] text-[#5B2A86]'}`}>{item.urgency}</span>
                            </div>
                            <p className="mt-2 text-xs leading-5 text-[#62596D]">{item.summary}</p>
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE9F3] pt-3">
                              <span className="text-[10px] text-[#81778B]">{item.matchingSpecialties.join(' · ')}</span>
                              {item.status === 'Assigned' && item.citizenConsent ? (
                                <button type="button" disabled={loadingCaseDetailsId === item.id} onClick={() => void handleViewCaseDetails(item.id)} className={primaryButton}>
                                  {loadingCaseDetailsId === item.id ? 'Loading…' : 'View approved case details'}
                                </button>
                              ) : alreadyRequested ? (
                                <span className="rounded-full bg-[#F2EDF8] px-3 py-2 text-[10px] font-bold text-[#5B2A86]">Request sent · Awaiting citizen consent</span>
                              ) : item.canRequest === false ? (
                                <span className="rounded-full bg-[#F7F3FB] px-3 py-2 text-[10px] font-semibold text-[#766D80]">Citizen account link required</span>
                              ) : (
                                <button type="button" disabled={!matchingProfile || claimingCaseId === item.id} onClick={() => void handleClaimCase(item)} className={primaryButton}>
                                  {claimingCaseId === item.id ? 'Requesting…' : 'Request to assist'}
                                </button>
                              )}
                            </div>
                            {selectedCaseDetails?.id === item.id && (
                              <div className="mt-3 rounded-xl border border-[#CFE4D5] bg-[#F3FAF5] p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="text-xs font-bold text-[#245A38]">Citizen-approved case details</h4>
                                  <button type="button" onClick={() => setSelectedCaseDetails(null)} className="text-[10px] font-semibold text-[#5E6E62] hover:underline">Hide</button>
                                </div>
                                <p className="mt-2 text-xs text-[#394A3D]"><strong>Location:</strong> {selectedCaseDetails.details.place}</p>
                                <p className="mt-1 text-xs text-[#394A3D]"><strong>Contact:</strong> {selectedCaseDetails.details.phone || 'No phone number provided'}</p>
                                <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-[#394A3D]">{selectedCaseDetails.details.description || 'No written description provided.'}</p>
                                <p className="mt-2 text-[10px] text-[#637568]">Routed to: {selectedCaseDetails.details.councilLevel}</p>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-[#DED5E8] p-7 text-center text-xs text-[#81778B]">No open cases currently match your verified practice areas. Matching new cases will appear here.</div>
                  )}
                  <p className="mt-4 rounded-xl bg-[#F7F3FB] p-3 text-[10px] leading-4 text-[#665475]">A request is not an appointment or confirmation of representation. HakiConnect will not disclose the citizen’s identity, phone number, exact location or full report until the citizen gives separate consent.</p>
                </section>
              )}

              {activeTab === 'verification' && (
                <section className={`${panel} p-4`}>
                  <div><h2 className="font-display text-lg font-bold text-[#211A2B]">Credentials & verification</h2><p className="mt-1 text-xs leading-5 text-[#766D80]">Upload lawyer certificates. Organisations are reviewed separately.</p></div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-[#EFF9F2] p-3"><p className="text-[10px] font-bold text-[#4A805E]">Verified</p><p className="mt-1 text-xl font-bold text-[#246A42]">{verifiedProfiles.length}</p></div><div className="rounded-xl bg-[#FFF9EC] p-3"><p className="text-[10px] font-bold text-[#8A6B31]">Pending / review</p><p className="mt-1 text-xl font-bold text-[#79520B]">{pendingProfiles.length}</p></div><div className="rounded-xl bg-[#F5F0FA] p-3"><p className="text-[10px] font-bold text-[#705B85]">Lawyer credentials</p><p className="mt-1 text-xl font-bold text-[#5B2A86]">{lawyerProfiles.filter((p) => p.hasPrivateCertificate).length}/{lawyerProfiles.length}</p></div></div>
                  <div className="mt-5 space-y-3">{myProfiles.length ? myProfiles.map((p) => <article key={p.id} className="rounded-2xl border border-[#E8E2EF] p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold text-[#211A2B]">{p.name}</h3><p className="mt-1 text-[10px] text-[#81778B]">{p.providerType === 'lawyer' ? 'Advocate / Lawyer' : p.providerType === 'law_firm' ? 'Law firm / Chambers' : 'Legal-aid organisation'} · {p.verificationStatus}</p></div><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${badgeTone(p.verificationStatus)}`}>{p.verificationStatus}</span></div>{p.providerType === 'lawyer' ? <div className="mt-3 grid gap-2 md:grid-cols-[1fr_180px_auto] md:items-end"><div><label className="mb-1 block text-[10px] font-bold text-[#51475D]">Practising certificate (PDF, JPG or PNG · max 5 MB)</label><input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setUploadFiles((prev) => ({ ...prev, [p.id]: e.target.files?.[0] || null }))} className="w-full rounded-xl border border-[#E2DCEB] bg-[#FCFBFE] p-2 text-[10px]" /></div><div><label className="mb-1 block text-[10px] font-bold text-[#51475D]">Certificate expiry date</label><input type="date" value={expiryDates[p.id] || p.certificateExpiryDate || ''} onChange={(e) => setExpiryDates((prev) => ({ ...prev, [p.id]: e.target.value }))} className={field} /></div><button type="button" disabled={uploadingCertId === p.id} onClick={() => void handleCertUpload(p.id)} className={primaryButton}><Upload className="h-3.5 w-3.5" />{uploadingCertId === p.id ? 'Uploading…' : 'Upload certificate'}</button></div> : <p className="mt-3 rounded-xl bg-[#F8F5FB] p-3 text-[10px] leading-4 text-[#6D6179]">Organisation verification is reviewed by HakiConnect. Do not upload a lawyer's practising certificate as an organisation document.</p>}{p.providerType === 'lawyer' && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE9F3] pt-3">{p.hasPrivateCertificate ? <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#246A42]"><FileCheck2 className="h-3.5 w-3.5" /> Stored privately: {p.certificateOriginalName || 'Certificate uploaded'}</span> : <span className="text-[10px] text-[#8A5A00]">No practising certificate uploaded yet.</span>}{p.hasPrivateCertificate && <button type="button" disabled={downloadingCertId === p.id} onClick={() => void handleDownloadCert(p)} className="text-[10px] font-bold text-[#5B2A86] hover:underline">{downloadingCertId === p.id ? 'Downloading…' : 'Download certificate'}</button>}</div>}<p className="mt-2 text-[10px] leading-4 text-[#81778B]">{p.verificationSourceNote}</p></article>) : <div className="rounded-xl border border-dashed border-[#DED5E8] p-4 text-center text-xs text-[#81778B]">Register a lawyer or organisation profile to begin verification.</div>}</div>
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#E7E1EF] bg-[#FAF8FD] p-3 text-[10px] leading-4 text-[#6D6179]"><FileLock2 className="mt-0.5 h-4 w-4 shrink-0 text-[#5B2A86]" /> Certificates are handled through the authenticated private-file endpoint, not a public URL. Only the profile owner and authorised HakiConnect administrators can access them. Do not upload client files here.</div>
                </section>
              )}

              {activeTab === 'register' && (
                <section className={`${panel} p-4 sm:p-4`}>
                  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-display text-lg font-bold text-[#211A2B]">Add a lawyer or organisation</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-[#766D80]">Add a lawyer, firm or legal-aid profile. All new profiles need review.</p></div><span className="rounded-full bg-[#FFF9EC] px-3 py-1.5 text-[10px] font-bold text-[#8A5A00]">Admin verification required</span></div>
                  <form onSubmit={handleRegister} className="mt-5 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Profile type *</label><select value={providerType} onChange={(e) => { setProviderType(e.target.value as 'lawyer' | 'law_firm' | 'legal_aid_org'); setParentProviderId(''); }} className={field}><option value="lawyer">Individual advocate / lawyer</option><option value="law_firm">Law firm / chambers</option><option value="legal_aid_org">Legal-aid organisation / clinic</option></select></div>
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">{providerType === 'lawyer' ? 'Advocate full name *' : 'Registered organisation name *'}</label><input required value={name} onChange={(e) => setName(e.target.value)} placeholder={providerType === 'lawyer' ? 'e.g. Sarah Namusoke' : 'e.g. Namukasa & Co. Advocates'} className={field} /></div>
                    </div>
                    {providerType === 'lawyer' && organisationProfiles.length > 0 && <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Link to an organisation (optional)</label><select value={parentProviderId} onChange={(e) => setParentProviderId(e.target.value)} className={field}><option value="">Independent / not linked</option>{organisationProfiles.map((org) => <option key={org.id} value={org.id}>{org.name} · {org.providerType === 'law_firm' ? 'Law firm' : 'Legal-aid organisation'}</option>)}</select><p className="mt-1 text-[10px] text-[#81778B]">Only your organisations appear. Linking does not grant account access.</p></div>}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">ULS roll number {providerType === 'lawyer' ? '*' : '(if applicable)'}</label><input value={ulsRollNumber} onChange={(e) => setUlsRollNumber(e.target.value)} placeholder="As recorded by ULS" className={field} /></div>
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">District *</label><select required value={district} onChange={(e) => setDistrict(e.target.value)} className={field}>{UGANDA_DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}</select></div>
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Town / sub-county</label><input value={town} onChange={(e) => setTown(e.target.value)} placeholder="e.g. Ntinda / Central" className={field} /></div>
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Office address</label><input value={locationDetails} onChange={(e) => setLocationDetails(e.target.value)} placeholder="Building, street or office" className={field} /></div>
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Contact phone</label><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+256 7XX XXX XXX" className={field} /></div>
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Contact email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} /></div>
                      <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Office hours</label><input value={officeHours} onChange={(e) => setOfficeHours(e.target.value)} className={field} /></div>
                    </div>
                    <div><label className="mb-2 block text-xs font-bold text-[#443A50]">Legal practice areas *</label><div className="flex flex-wrap gap-2">{LEGAL_SPECIALTIES.map((spec) => { const selected = specialties.includes(spec); return <button key={spec} type="button" onClick={() => toggleSpecialty(spec)} className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold transition ${selected ? 'border-[#5B2A86] bg-[#5B2A86] text-white' : 'border-[#E2DCEB] bg-white text-[#665B72] hover:border-[#B9A6CE]'}`}>{spec}</button>; })}</div></div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#443A50]"><input type="checkbox" checked={offersLegalAid} onChange={(e) => setOffersLegalAid(e.target.checked)} className="accent-[#5B2A86]" /> Offers free legal aid, pro bono or low-fee assistance to eligible clients</label>
                    {offersLegalAid && <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Legal-aid scope</label><input value={proBonoNotes} onChange={(e) => setProBonoNotes(e.target.value)} placeholder="Describe eligibility and types of assistance offered" className={field} /></div>}
                    <div><label className="mb-1.5 block text-xs font-bold text-[#443A50]">Professional profile / organisation description</label><textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Describe your experience, services and how citizens can reach you…" className={field} /></div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEE9F3] pt-4"><p className="max-w-xl text-[10px] leading-4 text-[#81778B]">Submission does not grant practising rights or guarantee verification. HakiConnect reviews each profile.</p><button type="submit" disabled={registering} className={primaryButton}><Plus className="h-3.5 w-3.5" />{registering ? 'Submitting…' : 'Submit for verification'}</button></div>
                  </form>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
