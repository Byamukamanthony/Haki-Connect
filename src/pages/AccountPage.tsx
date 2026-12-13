import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  FileText,
  HeartHandshake,
  KeyRound,
  LogOut,
  MapPin,
  MessageSquareText,
  Phone,
  Printer,
  Scale,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { UGANDA_DISTRICTS } from '../data/legalCorpus';
import {
  auth,
  deleteAssessmentFromFirestore,
  loadUserFirestoreCases,
  sendResetEmailFirebase,
  signInWithGoogleFirebase,
  signOutFirebase,
  syncUserProfileToFirestore,
} from '../firebase';
import type {
  AppLanguage,
  AuthUser,
  CaseItem,
  FamilyAssessmentRecord,
  ReferralRequest,
  SavedConversation,
  SavedGuidanceItem,
  UserRole,
} from '../types';
import { setClientSessionToken } from '../utils/sessionToken';

interface AccountPageProps {
  mode: 'login' | 'signup' | 'cases';
  onNavigate: (path: string) => void;
}

interface SavedProviderBookmark {
  id: string;
  providerId: string;
  providerName: string;
  district: string;
  createdAt: string;
}

interface CaseAssignmentRequest {
  id: string;
  caseNumber: string;
  disputeType: string;
  district: string;
  lawyerName: string;
  requestedAt: string;
}

export default function AccountPage({ mode, onNavigate }: AccountPageProps) {
  const { user, language, setLanguage, refreshAuth, logout, t } = useApp();

  // Auth mode controls
  const [authMethod, setAuthMethod] = useState<'email' | 'otp'>('email');
  const [authError, setAuthError] = useState('');
  const [authStatus, setAuthStatus] = useState('');
  const [busy, setBusy] = useState(false);

  // Email Login/Signup inputs
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('Kampala');
  const [town, setTown] = useState('');
  const [village, setVillage] = useState('');
  const [prefLang, setPrefLang] = useState<AppLanguage>(language);
  const [accountRole, setAccountRole] = useState<UserRole>('general_user');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');

  // OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpPreview, setOtpPreview] = useState('');

  // Password Reset modal
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetPreview, setResetPreview] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetStatus, setResetStatus] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // Personal Dashboard state (Step 6)
  const [dashTab, setDashTab] = useState<
    'guidance' | 'providers' | 'referrals' | 'assessments' | 'chats' | 'cases' | 'profile'
  >('guidance');
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [caseRequests, setCaseRequests] = useState<CaseAssignmentRequest[]>([]);
  const [caseConsentBusyId, setCaseConsentBusyId] = useState<string | null>(null);
  const [savedGuidance, setSavedGuidance] = useState<SavedGuidanceItem[]>([]);
  const [savedProviders, setSavedProviders] = useState<SavedProviderBookmark[]>([]);
  const [referrals, setReferrals] = useState<ReferralRequest[]>([]);
  const [assessments, setAssessments] = useState<FamilyAssessmentRecord[]>([]);
  const [conversations, setConversations] = useState<SavedConversation[]>([]);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashMessage, setDashMessage] = useState('');
  const [dashError, setDashError] = useState('');

  // Profile editor fields
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDistrict, setEditDistrict] = useState('Kampala');
  const [editTown, setEditTown] = useState('');
  const [editVillage, setEditVillage] = useState('');
  const [editLang, setEditLang] = useState<AppLanguage>('English');

  const loadDashboard = async () => {
    if (!user) return;
    setDashLoading(true);
    setDashError('');
    try {
      const firebaseToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      const [cRes, sRes, rRes, aRes, fbCases, requestRes] = await Promise.all([
        fetch('/api/cases'),
        fetch('/api/saved'),
        fetch('/api/referrals'),
        fetch('/api/assessments'),
        loadUserFirestoreCases().catch(() => []),
        firebaseToken
          ? fetch('/api/case-pool/my-requests', { headers: { Authorization: `Bearer ${firebaseToken}` } })
          : Promise.resolve(null),
      ]);
      const cJson = cRes.ok ? ((await cRes.json()) as { cases: CaseItem[] }) : { cases: [] };
      const sJson = sRes.ok
        ? ((await sRes.json()) as {
            savedGuidance: SavedGuidanceItem[];
            savedProviders: SavedProviderBookmark[];
            conversations: SavedConversation[];
          })
        : { savedGuidance: [], savedProviders: [], conversations: [] };
      const rJson = rRes.ok
        ? ((await rRes.json()) as { referrals: ReferralRequest[] })
        : { referrals: [] };
      const aJson = aRes.ok
        ? ((await aRes.json()) as { assessments: FamilyAssessmentRecord[] })
        : { assessments: [] };

      const mergedCases = [...(cJson.cases || [])];
      for (const fc of fbCases) {
        if (!mergedCases.some((c) => c.id === fc.id)) mergedCases.push(fc);
      }
      setCases(mergedCases);
      if (requestRes?.ok) {
        const requestData = await requestRes.json() as { requests?: CaseAssignmentRequest[] };
        setCaseRequests(requestData.requests || []);
      } else {
        setCaseRequests([]);
      }
      setSavedGuidance(sJson.savedGuidance || []);
      setSavedProviders(sJson.savedProviders || []);
      setConversations(sJson.conversations || []);
      setReferrals(rJson.referrals || []);
      setAssessments(aJson.assessments || []);
    } catch {
      setDashError('Some records failed to load. Check connection and retry.');
    } finally {
      setDashLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setEditName(user.fullName || user.username);
      setEditPhone(user.phone || '');
      setEditDistrict(user.district || 'Kampala');
      setEditTown(user.town || '');
      setEditVillage(user.village || '');
      setEditLang(user.preferredLanguage || 'English');
      void loadDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthStatus('');
    setBusy(true);
    try {
      const { idToken } = await signInWithGoogleFirebase();
      const res = await fetch('/api/auth/firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, preferredLanguage: language }),
      });
      const data = (await res.json()) as {
        user?: AuthUser;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || 'Could not complete Google Sign-In.');
        return;
      }
      setClientSessionToken(data.sessionToken);
      await syncUserProfileToFirestore(data.user);
      await refreshAuth();
      onNavigate('/account/cases/');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Google sign-in popup blocked. Allow popups or use email and password.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Google sign-in popup was closed before completing.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not authorized for Google sign-in. Use email or phone, or add it in Firebase Auth settings.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Google sign-in is disabled. Use email or phone.'
        );
      } else {
        setAuthError(
          msg.includes('popup')
            ? 'Sign-in popup closed. Allow popups or use email.'
            : msg
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthStatus('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: identifier, password }),
      });
      const data = (await res.json()) as {
        user?: AuthUser;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || 'Incorrect credentials.');
        return;
      }
      await signOutFirebase().catch(() => undefined);
      setClientSessionToken(data.sessionToken);
      await refreshAuth();
      onNavigate('/account/cases/');
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthStatus('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username || email.split('@')[0],
          fullName: fullName || username,
          email,
          phone,
          district,
          town,
          village,
          preferredLanguage: prefLang,
          role: accountRole,
          password1: password,
          password2,
        }),
      });
      const data = (await res.json()) as {
        user?: AuthUser;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || 'Could not create account.');
        return;
      }
      await signOutFirebase().catch(() => undefined);
      setClientSessionToken(data.sessionToken);
      await setLanguage(prefLang);
      await refreshAuth();
      onNavigate(
        accountRole === 'lawyer' || accountRole === 'law_firm' || accountRole === 'legal_aid_org'
          ? '/portal/'
          : '/account/cases/'
      );
    } catch {
      setAuthError('Network error creating account.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthStatus('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: otpPhone }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        previewCode?: string;
        error?: string;
      };
      if (!res.ok) {
        setAuthError(data.error || 'Could not send OTP.');
        return;
      }
      setOtpSent(true);
      setOtpPreview(data.previewCode || '');
      setAuthStatus(data.message || 'Verification code ready.');
    } catch {
      setAuthError('Network error requesting OTP code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: otpPhone,
          code: otpCode,
          fullName: fullName || undefined,
          district,
        }),
      });
      const data = (await res.json()) as {
        user?: AuthUser;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || 'Invalid OTP code.');
        return;
      }
      await signOutFirebase().catch(() => undefined);
      setClientSessionToken(data.sessionToken);
      await refreshAuth();
      onNavigate('/account/cases/');
    } catch {
      setAuthError('Network error verifying OTP code.');
    } finally {
      setBusy(false);
    }
  };

  const openResetModal = () => {
    setResetError('');
    setResetStatus('');
    setResetPreview('');
    setResetToken('');
    setResetNewPass('');
    setResetStep('request');
    setShowReset(true);
  };

  const closeResetModal = () => {
    setShowReset(false);
    setResetError('');
    setResetStatus('');
    setResetPreview('');
    setResetStep('request');
    setResetBusy(false);
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetBusy) return;
    setResetError('');
    setResetStatus('');
    setResetBusy(true);
    try {
      if (resetStep === 'request') {
        void sendResetEmailFirebase(resetEmail).catch(() => undefined);
        const res = await fetch('/api/auth/password-reset/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: resetEmail }),
        });
        const data = (await res.json()) as {
          message?: string;
          previewToken?: string;
          error?: string;
        };
        if (!res.ok) {
          setResetError(data.error || 'Reset failed.');
          return;
        }
        setResetStatus(data.message || 'Recovery code generated.');
        if (data.previewToken) {
          setResetPreview(data.previewToken);
          setResetStep('confirm');
        }
      } else {
        const res = await fetch('/api/auth/password-reset/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: resetEmail, token: resetToken, newPassword: resetNewPass }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (!res.ok) {
          setResetError(data.error || 'Could not reset password.');
          return;
        }
        setAuthStatus(data.message || 'Password updated. You can now sign in.');
        closeResetModal();
      }
    } catch {
      setResetError('Network error while resetting password.');
    } finally {
      setResetBusy(false);
    }
  };

  const respondToCaseRequest = async (caseId: string, consent: boolean) => {
    setDashError('');
    setDashMessage('');
    setCaseConsentBusyId(caseId);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again to respond to the lawyer request.');
      const res = await fetch(`/api/case-pool/${encodeURIComponent(caseId)}/consent`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ consent }),
      });
      const data = await res.json().catch(() => ({})) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not save your decision.');
      setDashMessage(consent
        ? 'You approved sharing your report and contact details with the requesting lawyer.'
        : 'You declined the request. Your case is available for another verified lawyer to request.');
      await loadDashboard();
    } catch (error) {
      setDashError(error instanceof Error ? error.message : 'Could not save your decision.');
    } finally {
      setCaseConsentBusyId(null);
    }
  };

  const saveProfileSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setDashMessage('');
    setDashError('');
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editName,
          phone: editPhone,
          district: editDistrict,
          town: editTown,
          village: editVillage,
          preferredLanguage: editLang,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { user: AuthUser };
        await setLanguage(editLang);
        if (auth.currentUser) {
          await syncUserProfileToFirestore(data.user);
        }
        await refreshAuth();
        setDashMessage('Profile, residence details, and preferred language saved.');
      } else {
        setDashError('Could not update profile. Please try signing in again.');
      }
    } catch {
      setDashError('Network error while saving profile.');
    }
  };

  const escapeHtmlText = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const printGuidancePdf = (item: SavedGuidanceItem) => {
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const html = `<!doctype html><html><head><title>${escapeHtmlText(item.title)}</title>
        <style>body{font-family:Arial,sans-serif;padding:32px;color:#1E1A24;line-height:1.55;}
        h1{color:#5B2A86;font-size:20px;margin-bottom:4px;}
        .meta{font-size:12px;color:#6B6475;margin-bottom:18px;border-bottom:1px solid #E4D9F2;padding-bottom:8px;}
        pre{white-space:pre-wrap;font-family:Arial,sans-serif;font-size:13px;}</style></head>
        <body><h1>HakiConnect — ${escapeHtmlText(item.title)}</h1>
        <div class="meta">Language: ${escapeHtmlText(item.language)} · Saved ${escapeHtmlText(new Date(item.createdAt).toLocaleString())}</div>
        <pre>${escapeHtmlText(item.summary)}</pre></body></html>`;
      iframe.srcdoc = html;
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          setDashError('Unable to open browser print dialog.');
        } finally {
          setTimeout(() => iframe.remove(), 1500);
        }
      };
    } catch {
      setDashError('Could not prepare PDF preview.');
    }
  };

  const runDashDelete = async (url: string, after?: () => Promise<void>) => {
    setDashError('');
    setDashMessage('');
    try {
      const res = await fetch(url, { method: 'DELETE' });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setDashError(data.error || 'Could not remove record.');
        return;
      }
      if (after) await after();
      await loadDashboard();
    } catch {
      setDashError('Network error while deleting record.');
    }
  };

  // ==================== AUTH VIEW (WHEN LOGGED OUT OR /login OR /signup) ====================
  if (!user && mode !== 'cases') {
    const isSignup = mode === 'signup';
    return (
      <AppShell
        currentPath={isSignup ? '/account/signup/' : '/account/login/'}
        onNavigate={onNavigate}
        titleTop={isSignup ? 'Create Your' : 'Welcome Back'}
        titleBottom={isSignup ? 'HakiConnect Account' : 'to HakiConnect'}
        primaryCtaLabel={t.ctaAsk}
        primaryCtaPath="/ask/"
      >
        <div className="max-w-xl mx-auto rounded-2xl bg-white border border-[#E4D9F2] p-4 sm:p-4 shadow-xs space-y-4">
          <div className="flex items-center gap-3">
            <img
              src="/static/pwa/icon-192.png"
              alt="HakiConnect"
              className="w-12 h-12 rounded-2xl shadow-xs shrink-0"
            />
            <div>
              <h2 className="font-display font-bold text-xl text-[#1E1A24]">
                {isSignup ? t.auth.signUpTitle : t.auth.signInTitle}
              </h2>
              <p className="text-xs text-[#6B6475]">
                Save guidance, referrals and cases.
              </p>
            </div>
          </div>

          {/* Google Sign-In */}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full rounded-full bg-white border-2 border-[#E4D9F2] hover:border-[#5B2A86] py-3 px-4 text-sm font-bold text-[#1E1A24] flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {t.auth.continueWithGoogle}
          </button>

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider font-bold text-[#6B6475]">
            <div className="flex-1 h-px bg-[#E4D9F2]" />
            <span>{t.auth.orDivider}</span>
            <div className="flex-1 h-px bg-[#E4D9F2]" />
          </div>

          {/* Method Switcher: Email/Password vs Phone OTP */}
          <div className="grid grid-cols-2 gap-2 bg-[#F3EEF9] p-1 rounded-full">
            <button
              type="button"
              onClick={() => setAuthMethod('email')}
              className={`rounded-full py-2 text-xs font-bold cursor-pointer ${
                authMethod === 'email' ? 'bg-[#5B2A86] text-white' : 'text-[#5B2A86]'
              }`}
            >
              Email &amp; Password
            </button>
            <button
              type="button"
              onClick={() => setAuthMethod('otp')}
              className={`rounded-full py-2 text-xs font-bold cursor-pointer ${
                authMethod === 'otp' ? 'bg-[#5B2A86] text-white' : 'text-[#5B2A86]'
              }`}
            >
              Phone Number + OTP
            </button>
          </div>

          {authError && (
            <div className="rounded-xl bg-[#FDF1EF] border border-[#8A1F11]/30 text-[#8A1F11] p-3 text-xs font-semibold">
              {authError}
            </div>
          )}
          {authStatus && (
            <div className="rounded-xl bg-[#E8F5EE] border border-[#2E7D4F]/30 text-[#2E7D4F] p-3 text-xs font-semibold">
              {authStatus}
            </div>
          )}

          {authMethod === 'otp' ? (
            <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">{t.auth.phoneLabel}</label>
                <input
                  required
                  type="tel"
                  value={otpPhone}
                  onChange={(e) => setOtpPhone(e.target.value)}
                  placeholder="+256 772 000 000"
                  className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3.5 py-2.5 text-sm"
                />
              </div>
              {otpPreview && (
                <div className="rounded-xl bg-[#F3EEF9] border border-[#5B2A86]/30 p-3 text-xs text-[#5B2A86]">
                  <strong>Sandbox OTP Code:</strong> <span className="font-mono font-bold">{otpPreview}</span>
                </div>
              )}
              {otpSent && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold">6-Digit Verification Code</label>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtpCode('');
                        setOtpPreview('');
                        setAuthStatus('');
                      }}
                      className="text-xs font-semibold text-[#5B2A86] hover:underline cursor-pointer"
                    >
                      Change / resend
                    </button>
                  </div>
                  <input
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#5B2A86] text-white py-3 text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {otpSent ? 'Verify Code & Sign In' : 'Send OTP Code'}
              </button>
            </form>
          ) : isSignup ? (
            <form onSubmit={handleEmailSignup} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.fullNameLabel} *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Sarah Namono"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Username *</label>
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. sarah.namono"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.emailLabel} *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sarah@example.ug"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.phoneLabel}</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+256 7XX XXX XXX"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.districtLabel}</label>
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
                  <label className="block text-xs font-bold mb-1">{t.auth.townLabel}</label>
                  <input
                    value={town}
                    onChange={(e) => setTown(e.target.value)}
                    placeholder="e.g. Kira / Nansana"
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.languageLabel}</label>
                  <select
                    value={prefLang}
                    onChange={(e) => setPrefLang(e.target.value as AppLanguage)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  >
                    <option value="English">English</option>
                    <option value="Luganda">Luganda</option>
                    <option value="Kiswahili">Kiswahili</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Account Role</label>
                  <select
                    value={accountRole}
                    onChange={(e) => setAccountRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  >
                    <option value="general_user">Citizen / Family Member</option>
                    <option value="lawyer">Advocate / Lawyer</option>
                    <option value="law_firm">Law Firm</option>
                    <option value="legal_aid_org">Legal Aid Organization</option>
                    <option value="community_provider">Community Support / LC</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.passwordLabel} *</label>
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {t.auth.confirmPasswordLabel} *
                  </label>
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={password2}
                    onChange={(e) => setPassword2(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#5B2A86] hover:bg-[#451E68] text-white py-3 text-sm font-bold cursor-pointer"
              >
                {t.auth.signUpBtn}
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">{t.auth.emailOrUsername}</label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Email, username, or +256 phone"
                  className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold">{t.auth.passwordLabel}</label>
                  <button
                    type="button"
                    onClick={openResetModal}
                    className="text-xs font-semibold text-[#5B2A86] hover:underline cursor-pointer"
                  >
                    {t.auth.forgotPassword}
                  </button>
                </div>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#5B2A86] hover:bg-[#451E68] text-white py-3 text-sm font-bold cursor-pointer"
              >
                {t.auth.signInBtn}
              </button>
            </form>
          )}

          <div className="text-center text-xs text-[#6B6475] pt-2 border-t border-[#E4D9F2]">
            {isSignup ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/account/login/')}
                  className="font-bold text-[#5B2A86] hover:underline cursor-pointer"
                >
                  Sign in here
                </button>
              </>
            ) : (
              <>
                New to HakiConnect?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/account/signup/')}
                  className="font-bold text-[#5B2A86] hover:underline cursor-pointer"
                >
                  Create your free account
                </button>
              </>
            )}
          </div>
        </div>

        {/* Password Reset Modal */}
        {showReset && (
          <div
            className="fixed inset-0 z-50 bg-[#1E1A24]/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeResetModal();
            }}
          >
            <form
              onSubmit={handlePasswordReset}
              className="bg-white rounded-2xl border border-[#E4D9F2] p-4 max-w-md w-full space-y-3 shadow-md"
            >
              <div className="flex items-center gap-2 font-display font-bold text-base text-[#1E1A24]">
                <KeyRound className="w-4 h-4 text-[#5B2A86]" />
                Reset Your Password
              </div>
              <input
                required
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Enter your account email"
                className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
              />
              {resetError && (
                <div className="text-xs bg-[#FDF1EF] border border-[#8A1F11]/30 text-[#8A1F11] p-2.5 rounded-xl font-semibold">
                  {resetError}
                </div>
              )}
              {resetStatus && (
                <div className="text-xs bg-[#E8F5EE] border border-[#2E7D4F]/30 text-[#2E7D4F] p-2.5 rounded-xl font-semibold">
                  {resetStatus}
                </div>
              )}
              {resetPreview && (
                <div className="text-xs bg-[#F3EEF9] text-[#5B2A86] p-2.5 rounded-xl">
                  Sandbox Recovery Code: <strong className="font-mono">{resetPreview}</strong>
                </div>
              )}
              {resetStep === 'confirm' && (
                <>
                  <input
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Enter recovery code"
                    className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm font-mono"
                  />
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={resetNewPass}
                    onChange={(e) => setResetNewPass(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="w-full rounded-xl border border-[#E4D9F2] px-3 py-2 text-sm"
                  />
                </>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeResetModal}
                  className="rounded-full border border-[#E4D9F2] px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="rounded-full bg-[#5B2A86] text-white px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {resetBusy
                    ? 'Please wait...'
                    : resetStep === 'request'
                      ? 'Send Recovery Code'
                      : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        )}
      </AppShell>
    );
  }

  // ==================== LOGGED OUT DASHBOARD PROMPT ====================
  if (!user) {
    return (
      <AppShell
        currentPath="/account/cases/"
        onNavigate={onNavigate}
        titleTop="My Personal"
        titleBottom="Dashboard"
        primaryCtaLabel="Sign In"
        primaryCtaPath="/account/login/"
      >
        <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 max-w-xl space-y-4">
          <h2 className="font-display font-bold text-xl text-[#1E1A24]">{t.dashboardTitle}</h2>
          <p className="text-sm text-[#4A4453]">
            Sign in with Google or Email to access your saved legal guidance, bookmarked lawyers,
            referrals, confidential family support plans, reported cases, and past AI chats across
            devices.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/account/login/')}
              className="rounded-full bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/account/signup/')}
              className="rounded-full border border-[#E4D9F2] text-[#1E1A24] px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              Create account
            </button>
          </div>
        </section>
      </AppShell>
    );
  }

  // ==================== PERSONAL DASHBOARD (SARAH STEP 6) ====================
  return (
    <AppShell
      currentPath="/account/cases/"
      onNavigate={onNavigate}
      titleTop="My Personal"
      titleBottom="Justice Dashboard"
      primaryCtaLabel={t.ctaAsk}
      primaryCtaPath="/ask/"
    >
      {/* Top Account Strip + Quick Counts */}
      <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#5B2A86] text-white font-display font-bold text-lg flex items-center justify-center">
            {(user.fullName || user.username).slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#1E1A24]">
              {user.fullName || user.username}
            </h2>
            <div className="text-xs text-[#6B6475] flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#5B2A86]" />
                {user.district || 'Uganda'}
                {user.town ? ` · ${user.town}` : ''}
              </span>
              <span>&middot;</span>
              <span>{user.preferredLanguage}</span>
              <span>&middot;</span>
              <span className="font-semibold text-[#5B2A86]">{user.role}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout().then(() => onNavigate('/'))}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E4D9F2] hover:border-[#8A1F11] text-[#1E1A24] px-4 py-2 text-xs font-bold cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          {t.auth.logoutBtn}
        </button>
      </section>

      {dashMessage && (
        <div className="rounded-2xl bg-[#E8F5EE] border border-[#2E7D4F]/30 text-[#2E7D4F] p-3.5 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {dashMessage}
        </div>
      )}
      {dashError && (
        <div className="rounded-2xl bg-[#FDF1EF] border border-[#8A1F11]/30 text-[#8A1F11] p-3.5 text-xs font-semibold">
          {dashError}
        </div>
      )}

      {/* Bento Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { id: 'guidance', label: 'Saved Guides', count: savedGuidance.length, icon: BookOpen },
          { id: 'providers', label: 'Saved Lawyers', count: savedProviders.length, icon: Bookmark },
          { id: 'referrals', label: 'Referrals', count: referrals.length, icon: Scale },
          { id: 'assessments', label: 'Family Plans', count: assessments.length, icon: HeartHandshake },
          { id: 'chats', label: 'AI History', count: conversations.length, icon: MessageSquareText },
          { id: 'cases', label: 'Cases', count: cases.length, icon: FileText },
        ].map((card) => {
          const Icon = card.icon;
          const active = dashTab === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setDashTab(card.id as typeof dashTab)}
              className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                active
                  ? 'bg-[#5B2A86] text-white border-[#5B2A86]'
                  : 'bg-white text-[#1E1A24] border-[#E4D9F2] hover:border-[#5B2A86]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#E4D9F2]' : 'text-[#5B2A86]'}`} />
              <div className="font-display text-2xl font-bold mt-1">{card.count}</div>
              <div className={`text-[11px] font-semibold ${active ? 'text-white/90' : 'text-[#6B6475]'}`}>
                {card.label}
              </div>
            </button>
          );
        })}
      </div>

      {/* Tab Selector incl. Profile Settings */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'guidance', label: 'Guides' },
          { id: 'providers', label: 'Lawyers' },
          { id: 'referrals', label: 'My Referrals' },
          { id: 'assessments', label: 'Family plans' },
          { id: 'chats', label: 'AI Conversations' },
          { id: 'cases', label: 'Cases' },
          { id: 'profile', label: 'Profile & language' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDashTab(tab.id as typeof dashTab)}
            className={`rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer ${
              dashTab === tab.id
                ? 'bg-[#1E1A24] text-white'
                : 'bg-white border border-[#E4D9F2] text-[#4A4453]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {dashLoading ? (
        <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
          Loading your records...
        </div>
      ) : (
        <>
          {dashTab === 'guidance' && (
            <section className="space-y-3">
              {savedGuidance.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                  No saved legal guidance yet. Ask HakiConnect AI about an arrest or legal topic and
                  click <strong>Save Guidance</strong>.
                </div>
              ) : (
                savedGuidance.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-sm text-[#1E1A24]">{g.title}</div>
                        <div className="text-[11px] text-[#6B6475]">
                          {g.language} &middot; {new Date(g.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => printGuidancePdf(g)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#F3EEF9] text-[#5B2A86] px-3 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runDashDelete(`/api/saved/guidance/${encodeURIComponent(g.id)}`)
                          }
                          className="rounded-full border border-[#E4D9F2] p-1.5 text-[#8A1F11] cursor-pointer"
                          title="Delete guidance"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[#4A4453] whitespace-pre-line line-clamp-4">
                      {g.summary}
                    </p>
                  </div>
                ))
              )}
            </section>
          )}

          {dashTab === 'providers' && (
            <section className="space-y-3">
              {savedProviders.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                  No bookmarked lawyers or legal aid clinics yet. Browse the Directory to save
                  providers for quick access.
                </div>
              ) : (
                savedProviders.map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded-2xl bg-white border border-[#E4D9F2] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#1E1A24]">{sp.providerName}</div>
                      <div className="text-xs text-[#6B6475]">{sp.district}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate('/directory/')}
                        className="rounded-full bg-[#F3EEF9] text-[#5B2A86] px-3 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        View profile
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runDashDelete(
                            `/api/saved/providers/${encodeURIComponent(sp.providerId)}`
                          )
                        }
                        className="rounded-full border border-[#E4D9F2] px-2.5 py-1.5 text-xs text-[#8A1F11] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {dashTab === 'referrals' && (
            <section className="space-y-3">
              {referrals.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                  You have not requested a legal referral yet.
                </div>
              ) : (
                referrals.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-display font-bold text-sm text-[#1E1A24]">
                        {r.providerName}{' '}
                        <span className="text-xs font-normal text-[#6B6475]">({r.id})</span>
                      </div>
                      <span className="rounded-full bg-[#F3EEF9] text-[#5B2A86] px-3 py-1 text-xs font-bold">
                        {r.status}
                      </span>
                    </div>
                    <div className="text-xs text-[#6B6475]">
                      {r.specialty} &middot; {r.district}
                    </div>
                    <p className="text-xs text-[#4A4453] bg-[#FAF8FD] p-3 rounded-xl border border-[#E4D9F2]">
                      <strong>Referral Instructions:</strong> {r.instructions}
                    </p>
                  </div>
                ))
              )}
            </section>
          )}

          {dashTab === 'assessments' && (
            <section className="space-y-3">
              {assessments.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                  No family needs assessments saved yet. Complete one on the Family Support page.
                </div>
              ) : (
                assessments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-sm text-[#1E1A24]">
                          Family Plan ({a.dependentChildren} children · {a.district})
                        </div>
                        <div className="text-xs text-[#6B6475]">
                          {a.lostPrimaryIncome ? 'Primary income lost · ' : ''}
                          {a.primaryEarnerUnavailable ? 'Earner unavailable · ' : ''}
                          {a.pathways.length} support pathways matched
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void runDashDelete(`/api/assessments/${encodeURIComponent(a.id)}`, () =>
                            deleteAssessmentFromFirestore(a.id).catch(() => undefined)
                          )
                        }
                        className="rounded-full border border-[#E4D9F2] p-1.5 text-[#8A1F11] cursor-pointer"
                        title="Delete assessment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {a.pathways.map((p, idx) => (
                        <div
                          key={`${a.id}-${idx}`}
                          className="rounded-xl bg-[#FAF8FD] border border-[#E4D9F2] p-3 text-xs"
                        >
                          <div className="text-[10px] font-bold uppercase text-[#5B2A86]">
                            {p.category}
                          </div>
                          <div className="font-bold text-[#1E1A24] mt-0.5">{p.title}</div>
                          <div className="text-[#6B6475] mt-0.5">
                            {p.organization} ({p.contact})
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {dashTab === 'chats' && (
            <section className="space-y-3">
              {conversations.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                  No past AI consultations recorded yet.
                </div>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-white border border-[#E4D9F2] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#1E1A24]">{c.title}</div>
                      <div className="text-xs text-[#6B6475]">
                        {c.language} &middot; {c.messages.length} messages &middot;{' '}
                        {new Date(c.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          sessionStorage.setItem('hakiChatMessages', JSON.stringify(c.messages));
                          sessionStorage.setItem('hakiConversationId', c.id);
                          onNavigate('/ask/');
                        }}
                        className="rounded-full bg-[#5B2A86] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        Resume
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runDashDelete(`/api/conversations/${encodeURIComponent(c.id)}`)
                        }
                        className="rounded-full border border-[#E4D9F2] p-1.5 text-[#8A1F11] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {dashTab === 'cases' && (
            <section className="space-y-3">
              {caseRequests.length > 0 && (
                <div className="rounded-2xl border border-[#DCCBEA] bg-[#FCFAFE] p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#4B2B66]">Lawyer requests — your approval needed</h3>
                    <p className="mt-1 text-xs leading-5 text-[#6B6475]">A verified lawyer has requested to assist with your case. Your full report and contact details remain private until you approve.</p>
                  </div>
                  {caseRequests.map((request) => (
                    <article key={request.id} className="rounded-xl border border-[#E8E2EF] bg-white p-3">
                      <p className="text-xs font-bold text-[#3B2B4B]">{request.caseNumber} · {request.disputeType}</p>
                      <p className="mt-1 text-xs text-[#6B6475]">{request.lawyerName} · {request.district}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" disabled={caseConsentBusyId === request.id} onClick={() => void respondToCaseRequest(request.id, true)} className="rounded-full bg-[#5B2A86] px-4 py-2 text-[11px] font-bold text-white disabled:opacity-50">{caseConsentBusyId === request.id ? 'Saving…' : 'Approve sharing details'}</button>
                        <button type="button" disabled={caseConsentBusyId === request.id} onClick={() => void respondToCaseRequest(request.id, false)} className="rounded-full border border-[#E4D9F2] px-4 py-2 text-[11px] font-semibold text-[#5D5268] disabled:opacity-50">Decline</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {cases.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E4D9F2] p-4 text-xs text-[#6B6475]">
                  No cases reported yet. Use Report Case to submit a Local Council / Police report.
                </div>
              ) : (
                cases.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-white border border-[#E4D9F2] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-display font-bold text-sm text-[#5B2A86]">
                        {c.caseNumber} &middot; {c.disputeType}
                      </div>
                      <div className="text-xs text-[#6B6475]">
                        {c.place} &middot; Routed to {c.councilLevel} &middot; {c.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void runDashDelete(`/api/cases/${encodeURIComponent(c.id)}`)}
                      className="rounded-full border border-[#E4D9F2] p-1.5 text-[#8A1F11] cursor-pointer"
                      title="Delete case"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </section>
          )}

          {dashTab === 'profile' && (
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 max-w-2xl space-y-4">
              <div className="flex items-center gap-2 font-display font-bold text-base text-[#1E1A24]">
                <UserIcon className="w-4 h-4 text-[#5B2A86]" />
                Account Profile, Uganda Residence &amp; Language Settings
              </div>
              <form onSubmit={saveProfileSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.fullNameLabel}</label>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1 flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {t.auth.phoneLabel}
                  </label>
                  <input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.districtLabel}</label>
                  <select
                    value={editDistrict}
                    onChange={(e) => setEditDistrict(e.target.value)}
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
                  <label className="block text-xs font-bold mb-1">{t.auth.townLabel}</label>
                  <input
                    value={editTown}
                    onChange={(e) => setEditTown(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Village / Cell / LC1</label>
                  <input
                    value={editVillage}
                    onChange={(e) => setEditVillage(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">{t.auth.languageLabel}</label>
                  <select
                    value={editLang}
                    onChange={(e) => setEditLang(e.target.value as AppLanguage)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm"
                  >
                    <option value="English">English</option>
                    <option value="Luganda">Luganda</option>
                    <option value="Kiswahili">Kiswahili</option>
                  </select>
                </div>
                <div className="sm:col-span-2 pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-full bg-[#5B2A86] hover:bg-[#451E68] text-white px-6 py-2.5 text-xs font-bold cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Save Profile &amp; Language Permanently
                  </button>
                </div>
              </form>
            </section>
          )}
        </>
      )}
    </AppShell>
  );
}
