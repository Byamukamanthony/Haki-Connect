import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileWarning,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { UGANDA_DISTRICTS } from '../data/legalCorpus';
import type {
  AuditLogEntry,
  AuthUser,
  ErrorReportItem,
  LegalProvider,
  PublicInstitution,
  UserRole,
  VerificationStatus,
} from '../types';
import { downloadProtectedFile } from '../utils/download';

interface AdminPageProps {
  onNavigate: (path: string) => void;
}

interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    totalProviders: number;
    pendingVerification: number;
    verifiedProviders: number;
    totalCases: number;
    totalReferrals: number;
    totalAssessments: number;
    openErrorReports: number;
  };
  users: AuthUser[];
  providers: LegalProvider[];
  institutions: PublicInstitution[];
  errorReports: ErrorReportItem[];
  auditLogs: AuditLogEntry[];
  systemErrors: Array<{ id: string; route: string; message: string; createdAt: string }>;
  communityContacts: Array<{ id: string; name: string; officeTitle: string; district: string; subCounty: string; parish: string; village: string; phone: string; ownerUserId: string; verificationStatus: string; verificationNote: string }>;
}

const VERIFICATION_OPTIONS: VerificationStatus[] = [
  'Pending verification',
  'Under review',
  'Verified',
  'Rejected',
  'Expired or renewal required',
];

const ROLE_OPTIONS: UserRole[] = [
  'general_user',
  'lawyer',
  'law_firm',
  'legal_aid_org',
  'community_provider',
  'admin',
];

export default function AdminPage({ onNavigate }: AdminPageProps) {
  const { user } = useApp();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<
    'verification' | 'community' | 'users' | 'institutions' | 'reports' | 'logs'
  >('verification');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);
  const [notesByProvider, setNotesByProvider] = useState<Record<string, string>>({});

  // Add institution form
  const [instName, setInstName] = useState('');
  const [instCat, setInstCat] = useState<PublicInstitution['category']>('police_station');
  const [instDistrict, setInstDistrict] = useState('Kampala');
  const [instAddress, setInstAddress] = useState('');
  const [instLat, setInstLat] = useState('0.3136');
  const [instLng, setInstLng] = useState('32.5811');
  const [instPhone, setInstPhone] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/overview');
      if (res.ok) {
        const json = (await res.json()) as AdminOverviewResponse;
        setData(json);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(err.error || 'Could not load administration overview.');
      }
    } catch {
      setErrorMsg('Network error loading administration console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadOverview();
    } else {
      setLoading(false);
    }
  }, [user?.role]);

  const handleVerifyCommunityContact = async (id: string, verificationStatus: 'Pending verification' | 'Verified' | 'Rejected') => {
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/community-contacts/' + encodeURIComponent(id) + '/verify', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verificationStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update Local Council verification.');
      setFeedback('Local Council profile updated: ' + verificationStatus);
      await loadOverview();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not update Local Council verification.');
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

  const handleVerifyProvider = async (
    providerId: string,
    verificationStatus: VerificationStatus
  ) => {
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/providers/${encodeURIComponent(providerId)}/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verificationStatus,
          note: notesByProvider[providerId] || undefined,
        }),
      });
      if (res.ok) {
        setFeedback(`Updated provider status to "${verificationStatus}".`);
        await loadOverview();
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(err.error || 'Could not update verification status.');
      }
    } catch {
      setErrorMsg('Network error updating verification status.');
    }
  };

  const handleRoleUpdate = async (userId: string, role: UserRole) => {
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        setFeedback(`Updated user role to "${role}".`);
        await loadOverview();
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(err.error || 'Could not update user role.');
      }
    } catch {
      setErrorMsg('Network error updating user role.');
    }
  };

  const handleAddInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setErrorMsg('');
    const lat = Number(instLat);
    const lng = Number(instLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      setErrorMsg('Please enter valid numeric latitude and longitude coordinates.');
      return;
    }
    try {
      const res = await fetch('/api/admin/institutions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: instName,
          category: instCat,
          district: instDistrict,
          address: instAddress,
          lat,
          lng,
          phone: instPhone,
        }),
      });
      if (res.ok) {
        setInstName('');
        setInstAddress('');
        setInstPhone('');
        setFeedback('Added verified public institution.');
        await loadOverview();
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(err.error || 'Could not add public institution.');
      }
    } catch {
      setErrorMsg('Network error adding public institution.');
    }
  };

  const handleResolveReport = async (id: string, status: ErrorReportItem['status']) => {
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/error-reports/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setFeedback(`Error report ${id} marked as ${status}.`);
        await loadOverview();
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(err.error || 'Could not update error report.');
      }
    } catch {
      setErrorMsg('Network error updating error report.');
    }
  };

  return (
    <AppShell
      currentPath="/admin/"
      onNavigate={onNavigate}
      titleTop="Administration &"
      titleBottom="Verification Console"
      primaryCtaLabel="View Directory"
      primaryCtaPath="/directory/"
    >
      {user?.role !== 'admin' ? (
        <section className="rounded-2xl bg-white border border-[#8A1F11]/30 p-4 max-w-xl space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#8A1F11]">
            <ShieldAlert className="w-4 h-4" />
            Administrator Access Required
          </div>
          <h2 className="font-display text-lg font-bold text-[#1E1A24]">Restricted Console</h2>
          <p className="text-xs text-[#4A4453]">
            This governance console is strictly restricted to verified HakiConnect Administrators.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="rounded-full bg-[#5B2A86] text-white px-5 py-2 text-xs font-bold cursor-pointer"
          >
            Return Home
          </button>
        </section>
      ) : loading ? (
        <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-sm text-[#6B6475]">
          Loading administration metrics...
        </div>
      ) : !data ? (
        <div className="rounded-2xl bg-white border border-[#8A1F11]/30 p-4 space-y-3">
          <div className="text-xs font-semibold text-[#8A1F11]">
            {errorMsg || 'Unable to load administration console.'}
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="rounded-full bg-[#5B2A86] text-white px-4 py-2 text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {feedback && (
            <div className="rounded-2xl bg-[#E8F5EE] border border-[#2E7D4F]/30 text-[#2E7D4F] p-3.5 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-2xl bg-[#FDF1EF] border border-[#8A1F11]/30 text-[#8A1F11] p-3.5 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              {errorMsg}
            </div>
          )}

          {/* Top Stats Bento */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Users', value: data.stats.totalUsers },
              { label: 'Pending Verification', value: data.stats.pendingVerification },
              { label: 'Verified Providers', value: data.stats.verifiedProviders },
              { label: 'Open Error Reports', value: data.stats.openErrorReports },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl bg-white border border-[#E4D9F2] p-4 flex flex-col justify-between"
              >
                <span className="text-xs text-[#6B6475] font-semibold">{s.label}</span>
                <span className="font-display text-2xl font-bold text-[#5B2A86] mt-1">
                  {s.value}
                </span>
              </div>
            ))}
          </div>

          {/* Admin Sub-Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'verification', label: 'Verification Queue', icon: ShieldCheck },
              { id: 'community', label: 'LC Chairpersons', icon: MapPin },
              { id: 'users', label: 'Users & Roles', icon: Users },
              { id: 'institutions', label: 'Public Institutions', icon: MapPin },
              { id: 'reports', label: 'Error Reports', icon: FileWarning },
              { id: 'logs', label: 'Audit & Error Logs', icon: AlertCircle },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#1E1A24] text-white'
                      : 'bg-white border border-[#E4D9F2] text-[#4A4453]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'community' && (
            <section className="space-y-3">
              <div className="rounded-xl border border-[#E4D9F2] bg-white p-3 text-xs leading-5 text-[#6B6475]">
                Verify a Local Council office holder before they can appear in client messaging. Confirm their identity and actual office through independent local records before approving.
              </div>
              {(data.communityContacts || []).map((contact) => (
                <article key={contact.id} className="rounded-2xl border border-[#E4D9F2] bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-sm text-[#211A2B]">{contact.name}</h3>
                      <p className="mt-1 text-xs text-[#6B6475]">{contact.officeTitle} · {contact.village}, {contact.parish}, {contact.subCounty}, {contact.district}</p>
                      <p className="mt-1 text-xs text-[#6B6475]">{contact.phone}</p>
                    </div>
                    <span className="rounded-full bg-[#F3EEF9] px-3 py-1 text-[10px] font-bold text-[#5B2A86]">{contact.verificationStatus}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(['Pending verification', 'Verified', 'Rejected'] as const).map((status) => (
                      <button key={status} type="button" onClick={() => void handleVerifyCommunityContact(contact.id, status)} className={'rounded-full px-3 py-2 text-[10px] font-bold ' + (status === 'Verified' ? 'bg-[#2E7D4F] text-white' : status === 'Rejected' ? 'bg-[#8A1F11] text-white' : 'bg-[#F3EEF9] text-[#5B2A86]')}>{status}</button>
                    ))}
                  </div>
                </article>
              ))}
              {(!data.communityContacts || data.communityContacts.length === 0) && <div className="rounded-2xl border border-dashed border-[#DED5E8] p-7 text-center text-xs text-[#81778B]">No Local Council profiles have been submitted yet.</div>}
            </section>
          )}

          {activeTab === 'verification' && (
            <section className="space-y-3">
              {data.providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-display font-bold text-base text-[#1E1A24]">
                        {p.name}
                      </div>
                      <div className="text-xs text-[#6B6475]">
                        {p.providerType} &middot; {p.district} &middot;{' '}
                        {p.ulsRollNumber || 'No ULS roll no.'}
                      </div>
                    </div>
                    <span className="rounded-full bg-[#F3EEF9] text-[#5B2A86] px-3 py-1 text-xs font-bold">
                      {p.verificationStatus}
                    </span>
                  </div>

                  {p.hasPrivateCertificate && (
                    <div>
                      <button
                        type="button"
                        disabled={downloadingCertId === p.id}
                        onClick={() => void handleDownloadCert(p)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EEF9] text-[#5B2A86] px-3.5 py-1.5 text-xs font-bold hover:bg-[#E4D9F2] cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {downloadingCertId === p.id
                          ? 'Downloading...'
                          : `Inspect Private Certificate (${p.certificateOriginalName})`}
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2 items-center">
                    <input
                      type="text"
                      value={notesByProvider[p.id] ?? p.verificationSourceNote}
                      onChange={(e) =>
                        setNotesByProvider((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      placeholder="Verification source note..."
                      className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {VERIFICATION_OPTIONS.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleVerifyProvider(p.id, st)}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                            st === 'Verified'
                              ? 'bg-[#2E7D4F] text-white'
                              : st === 'Rejected'
                                ? 'bg-[#8A1F11] text-white'
                                : 'bg-[#F3EEF9] text-[#5B2A86]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )}

          {activeTab === 'users' && (
            <section className="rounded-2xl bg-white border border-[#E4D9F2] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F3EEF9] text-[#5B2A86] font-bold">
                    <tr>
                      <th className="p-3">User</th>
                      <th className="p-3">Email / Phone</th>
                      <th className="p-3">District</th>
                      <th className="p-3">Language</th>
                      <th className="p-3">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4D9F2]">
                    {data.users.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3 font-semibold">{u.fullName || u.username}</td>
                        <td className="p-3 text-[#6B6475]">
                          {u.email || '—'} / {u.phone || '—'}
                        </td>
                        <td className="p-3">{u.district || '—'}</td>
                        <td className="p-3">{u.preferredLanguage}</td>
                        <td className="p-3">
                          <select
                            value={u.role}
                            onChange={(e) => void handleRoleUpdate(u.id, e.target.value as UserRole)}
                            className="rounded-lg border border-[#E4D9F2] px-2 py-1 text-xs bg-white"
                          >
                            {ROLE_OPTIONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === 'institutions' && (
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-4">
              <h3 className="font-display font-bold text-base">
                Add Verified Police Station, LC Office, Court, or Legal Aid Clinic
              </h3>
              <form onSubmit={handleAddInstitution} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  placeholder="Institution Name"
                  className="rounded-xl border border-[#E4D9F2] px-3 py-2 text-xs"
                />
                <select
                  value={instCat}
                  onChange={(e) => setInstCat(e.target.value as PublicInstitution['category'])}
                  className="rounded-xl border border-[#E4D9F2] px-3 py-2 text-xs bg-white"
                >
                  <option value="police_station">Police Station</option>
                  <option value="court">Court</option>
                  <option value="lc_office">LC Office</option>
                  <option value="community_office">PSWO / Community Office</option>
                  <option value="legal_aid">Legal Aid Clinic</option>
                </select>
                <select
                  value={instDistrict}
                  onChange={(e) => setInstDistrict(e.target.value)}
                  className="rounded-xl border border-[#E4D9F2] px-3 py-2 text-xs bg-white"
                >
                  {UGANDA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  value={instAddress}
                  onChange={(e) => setInstAddress(e.target.value)}
                  placeholder="Physical Address"
                  className="rounded-xl border border-[#E4D9F2] px-3 py-2 text-xs"
                />
                <input
                  value={instLat}
                  onChange={(e) => setInstLat(e.target.value)}
                  placeholder="Latitude"
                  className="rounded-xl border border-[#E4D9F2] px-3 py-2 text-xs"
                />
                <input
                  value={instLng}
                  onChange={(e) => setInstLng(e.target.value)}
                  placeholder="Longitude"
                  className="rounded-xl border border-[#E4D9F2] px-3 py-2 text-xs"
                />
                <input
                  value={instPhone}
                  onChange={(e) => setInstPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="rounded-xl border border-[#E4D9F2] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[#5B2A86] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Add Institution
                </button>
              </form>
              <div className="pt-2 space-y-2">
                <div className="text-xs font-bold text-[#6B6475]">
                  Registered Public Institutions ({data.institutions.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto">
                  {data.institutions.map((inst) => (
                    <div
                      key={inst.id}
                      className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-3 text-xs"
                    >
                      <div className="font-bold text-[#1E1A24]">{inst.name}</div>
                      <div className="text-[#6B6475]">
                        {inst.category.replace(/_/g, ' ')} · {inst.district} · {inst.address}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {activeTab === 'reports' && (
            <section className="space-y-2.5">
              {data.errorReports.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                  No error reports submitted yet.
                </div>
              ) : (
                data.errorReports.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white border border-[#E4D9F2] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#5B2A86]">
                        {r.id} &middot; {r.targetType} &middot; {r.status}
                      </div>
                      <p className="text-xs text-[#1E1A24] mt-1">{r.description}</p>
                    </div>
                    <div className="flex gap-1.5">
                      {(['Open', 'Reviewing', 'Resolved'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleResolveReport(r.id, st)}
                          className="rounded-full border border-[#E4D9F2] px-3 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === 'logs' && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-2">
                <h3 className="font-display font-bold text-sm text-[#1E1A24]">Audit Log</h3>
                {data.auditLogs.map((log) => (
                  <div key={log.id} className="text-[11px] border-b border-[#E4D9F2] pb-2">
                    <div className="font-bold text-[#5B2A86]">
                      {log.action} ({log.actorEmail})
                    </div>
                    <div className="text-[#4A4453]">{log.details}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-2">
                <h3 className="font-display font-bold text-sm text-[#1E1A24]">System Error Log</h3>
                {data.systemErrors.length === 0 ? (
                  <p className="text-xs text-[#6B6475]">No runtime errors.</p>
                ) : (
                  data.systemErrors.map((err) => (
                    <div key={err.id} className="text-[11px] border-b border-[#E4D9F2] pb-2">
                      <div className="font-bold text-[#8A1F11]">{err.route}</div>
                      <div className="text-[#4A4453]">{err.message}</div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
