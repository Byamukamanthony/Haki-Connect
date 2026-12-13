import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileWarning,
  Mic,
  Navigation,
  PhoneCall,
  Send,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { HAKI_IMAGES, ResilientPhoto } from '../components/EditorialMedia';
import { useApp } from '../context/AppContext';
import { UGANDA_DISTRICT_COORDS, UGANDA_DISTRICTS } from '../data/legalCorpus';
import { auth, syncCaseToFirestore } from '../firebase';
import type { CaseItem } from '../types';

interface ReportPageProps {
  onNavigate: (path: string) => void;
  quotaExceeded?: boolean;
}

const DISPUTE_TYPES = [
  { id: 'Land', label: 'Land Dispute (Boundary / Eviction / Kibanja)' },
  { id: 'Family', label: 'Family / Custody / Inheritance' },
  { id: 'Violence', label: 'Domestic Violence / Assault (Urgent)' },
  { id: 'Work', label: 'Employment / Unpaid Wages' },
  { id: 'Theft', label: 'Theft / Property Loss' },
  { id: 'Other', label: 'Other Community / Neighbourhood Issue' },
];

export default function ReportPage({ onNavigate }: ReportPageProps) {
  const { user } = useApp();
  const initialCoords =
    user?.district && UGANDA_DISTRICT_COORDS[user.district]
      ? UGANDA_DISTRICT_COORDS[user.district]
      : { lat: 0.3136, lng: 32.5811 };

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(initialCoords);
  const [place, setPlace] = useState(
    user?.district ? `${user.town ? `${user.town}, ` : ''}${user.district}` : 'Kampala Central, Uganda'
  );
  const [geoNotice, setGeoNotice] = useState('');
  const [disputeType, setDisputeType] = useState('Land');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedCase, setSubmittedCase] = useState<CaseItem | null>(null);
  const [recording, setRecording] = useState(false);
  const hasPinnedRef = useRef(false);

  const reverseLookupPlace = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const data = (await res.json()) as { address?: string };
        if (data.address) {
          setPlace(data.address);
          return;
        }
      }
    } catch {
      // ignore offline reverse geocoding failure
    }
    setPlace(`Uganda (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
  }, []);

  useEffect(() => {
    if (user?.phone) {
      setPhone((prev) => prev || user.phone || '');
    }
    if (!hasPinnedRef.current && user?.district && UGANDA_DISTRICT_COORDS[user.district]) {
      const target = UGANDA_DISTRICT_COORDS[user.district];
      setCoords(target);
      setPlace(`${user.town ? `${user.town}, ` : ''}${user.district}`);
    }
  }, [user?.district, user?.town, user?.phone]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoNotice('Location unavailable. Enter the location or choose a district.');
      return;
    }
    hasPinnedRef.current = true;
    setGeoNotice('Finding location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setCoords({ lat, lng });
        setGeoNotice('Location added.');
        void reverseLookupPlace(lat, lng);
      },
      () => setGeoNotice('Location permission denied. Enter the location manually.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleDistrictJump = (districtName: string) => {
    if (!districtName) return;
    hasPinnedRef.current = true;
    setPlace(`${districtName}, Uganda`);
    const target = UGANDA_DISTRICT_COORDS[districtName];
    if (target) {
      setCoords(target);
      setGeoNotice(`${districtName} selected.`);
    }
  };

  const handleVoice = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Voice input requires Chrome or Edge. Please type your description.');
      return;
    }
    setErrorMsg('');
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-UG';
      setRecording(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setRecording(false);
      };
      rec.onerror = () => {
        setRecording(false);
        setErrorMsg('Microphone permission was denied or unavailable.');
      };
      rec.onend = () => setRecording(false);
      rec.start();
    } catch {
      setRecording(false);
      setErrorMsg('Could not start voice input. Please type your description.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!consent) {
      setErrorMsg('Please tick the consent box so we can route your complaint safely.');
      return;
    }
    setSubmitting(true);
    try {
      const firebaseToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseToken ? { Authorization: `Bearer ${firebaseToken}` } : {}),
        },
        body: JSON.stringify({
          lat: String(coords.lat),
          lng: String(coords.lng),
          place,
          dispute_type: disputeType,
          description,
          phone,
          consent,
        }),
      });
      const data = (await res.json()) as { caseItem?: CaseItem; error?: string };
      if (!res.ok || !data.caseItem) {
        setErrorMsg(data.error || 'Could not submit report.');
        return;
      }
      setSubmittedCase(data.caseItem);
      if (user) {
        void syncCaseToFirestore(data.caseItem).catch(() => undefined);
      }
    } catch {
      setErrorMsg('Network error submitting report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell currentPath="/report/" onNavigate={onNavigate}>
      <div className="mx-auto max-w-[780px] space-y-4">
        <div className="rounded-2xl border border-[#E8E7E3] bg-white overflow-hidden grid grid-cols-1 sm:grid-cols-[0.42fr_0.58fr]">
          <div className="relative h-36 sm:h-auto min-h-[132px] bg-[#EBE6DF]">
            <ResilientPhoto
              src={HAKI_IMAGES.justiceCentres}
              alt="Regional Ugandan Local Council and magistrate court courtyard"
              fallbackTitle="Local Council & Court Routing"
              fallbackSubtitle="Private Case Intake"
              className="w-full h-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#1E1A24]/80 via-[#1E1A24]/25 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E9DDF2]">
                LC1 &ndash; LC3 &middot; Magistrate Desk
              </div>
              <div className="font-display font-bold text-sm mt-0.5">
                Protected Case Intake
              </div>
            </div>
          </div>
          <div className="p-4 flex flex-col justify-between gap-3">
            <p className="text-xs leading-5 text-[#4A4453]">
              An anonymised summary of this report may be shown to verified HakiConnect legal aid advocates so they can offer assistance. Your name, phone number, exact GPS coordinates, and full statement remain private unless you explicitly approve sharing them.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F3EEF9] text-[#352446] px-3.5 py-2.5 text-xs">
              <span>
                <strong>In danger?</strong> Call police <strong>999 / 112</strong> or <strong>Sauti 116</strong>.
              </span>
              <a
                href="tel:999"
                className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#E4D9F2] text-[#1E1A24] px-3 py-1.5 font-bold shrink-0 hover:border-[#5B2A86] transition-colors"
              >
                <PhoneCall className="w-3 h-3 text-[#5B2A86]" />
                Call 999
              </a>
            </div>
          </div>
        </div>

        {submittedCase ? (
          <section className="rounded-2xl bg-white border border-[#2E7D4F]/40 p-4 space-y-4 shadow-xs">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#2E7D4F]">
              <CheckCircle2 className="w-4 h-4" />
              Report Received &amp; Tracked
            </div>
            <h2 className="font-display text-2xl font-bold text-[#1E1A24]">
              Case: <span className="text-[#5B2A86]">{submittedCase.caseNumber}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#F3EEF9] p-3">
                <div className="text-[#6B6475]">Dispute Type</div>
                <div className="font-bold text-[#1E1A24] mt-0.5">{submittedCase.disputeType}</div>
              </div>
              <div className="rounded-xl bg-[#F3EEF9] p-3">
                <div className="text-[#6B6475]">Referred to</div>
                <div className="font-bold text-[#5B2A86] mt-0.5">{submittedCase.councilLevel}</div>
              </div>
              <div className="rounded-xl bg-[#F3EEF9] p-3">
                <div className="text-[#6B6475]">Location</div>
                <div className="font-bold text-[#1E1A24] mt-0.5">{submittedCase.place}</div>
              </div>
            </div>
            <p className="text-sm text-[#4A4453]">
              Your complaint has been saved with reference{' '}
              <strong>{submittedCase.caseNumber}</strong>.{' '}
              {user
                ? 'You can view and track it anytime inside My Dashboard.'
                : 'Sign in or create an account now so this case stays linked to your personal dashboard.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate(user ? '/account/cases/' : '/account/signup/')}
                className="rounded-xl bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
              >
                {user ? 'Open My Dashboard' : 'Create account to track'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedCase(null);
                  setDescription('');
                  setConsent(false);
                }}
                className="rounded-xl border border-[#E4D9F2] text-[#1E1A24] px-5 py-2.5 text-xs font-bold cursor-pointer"
              >
                Submit Another Report
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Step 1: Location details — no map required */}
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[#5B2A86]">Step 1 of 4</span>
                  <h2 className="font-display font-bold text-base text-[#1E1A24]">Incident location</h2>
                </div>
                <button
                  type="button"
                  onClick={handleLocateMe}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3EEF9] border border-[#E4D9F2] text-[#5B2A86] px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Use GPS
                </button>
              </div>
              <input
                type="text"
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                required
                placeholder="Village, parish, district"
                aria-label="Incident location"
                className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2.5 text-sm outline-none focus:border-[#5B2A86]"
              />
              <select
                value=""
                onChange={(e) => handleDistrictJump(e.target.value)}
                aria-label="Choose district"
                className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2.5 text-sm outline-none focus:border-[#5B2A86]"
              >
                <option value="">Choose district</option>
                {UGANDA_DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              {geoNotice && <p className="text-xs font-medium text-[#5B2A86] bg-[#F3EEF9] px-3 py-2 rounded-xl">{geoNotice}</p>}
            </section>

            {/* Step 2: Type of Dispute */}
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-3">
              <div>
                <span className="text-xs font-semibold text-[#5B2A86]">Step 2 of 4</span>
                <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                  <FileWarning className="w-4 h-4 text-[#5B2A86]" />
                  Case type
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DISPUTE_TYPES.map((dt) => (
                  <button
                    key={dt.id}
                    type="button"
                    onClick={() => setDisputeType(dt.id)}
                    className={`text-left rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      disputeType === dt.id
                        ? 'bg-[#5B2A86] text-white border-[#5B2A86]'
                        : 'bg-[#FAF8FD] text-[#1E1A24] border-[#E4D9F2] hover:border-[#5B2A86]'
                    }`}
                  >
                    {dt.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Step 3 & 4: Details + Consent */}
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[#5B2A86]">Steps 3 &amp; 4</span>
                  <h2 className="font-display font-bold text-base text-[#1E1A24]">
                    Tell Us What Happened &amp; Contact Number
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleVoice}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    recording
                      ? 'bg-[#5B2A86] text-white'
                      : 'bg-[#F3EEF9] text-[#5B2A86] border border-[#E4D9F2]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  {recording ? 'Listening...' : 'Speak'}
                </button>
              </div>

              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened, when and where..."
                className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-3 text-sm outline-none focus:border-[#5B2A86]"
              />

              <div>
                <label className="block text-xs font-bold text-[#1E1A24] mb-1">
                  Phone for follow-up
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+256 7XX XXX XXX"
                  className="w-full sm:max-w-xs rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm outline-none focus:border-[#5B2A86]"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#4A4453] bg-[#F3EEF9] p-3 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#5B2A86]"
                />
                <span>
                  I confirm this report is true and consent to HakiConnect storing it under the Data Protection &amp; Privacy Act (Cap. 97) for referral to the relevant Local Council or support desk.
                </span>
              </label>

              {errorMsg && (
                <div className="text-xs font-semibold text-[#5B2A86] bg-[#FDF1EF] border border-[#5B2A86]/30 p-3 rounded-xl">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-6 py-3 text-sm font-bold shadow-sm cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting Case...' : 'Submit case'}
              </button>
            </section>
          </form>
        )}
      </div>
    </AppShell>
  );
}
