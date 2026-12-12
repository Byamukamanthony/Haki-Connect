import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  MapCameraChangedEvent,
  MapCameraProps,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  FileWarning,
  MapPin,
  Mic,
  Navigation,
  PhoneCall,
  Send,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { UGANDA_DISTRICT_COORDS, UGANDA_DISTRICTS } from '../data/legalCorpus';
import { syncCaseToFirestore } from '../firebase';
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

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

function ReportMapLoadWatcher({ onFail }: { onFail: () => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      onFail();
    }
  }, [status, onFail]);
  return null;
}

export default function ReportPage({ onNavigate, quotaExceeded = false }: ReportPageProps) {
  const { user } = useApp();
  const initialCoords =
    user?.district && UGANDA_DISTRICT_COORDS[user.district]
      ? UGANDA_DISTRICT_COORDS[user.district]
      : { lat: 0.3136, lng: 32.5811 };

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(initialCoords);
  const [camera, setCamera] = useState<MapCameraProps>({
    center: initialCoords,
    zoom: 13,
  });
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
  const [useOsmFallback, setUseOsmFallback] = useState<boolean>(!MAPS_KEY || quotaExceeded);

  const hasPinnedRef = useRef(false);
  const leafletDivRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletMapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletMarkerRef = useRef<any>(null);

  useEffect(() => {
    if (quotaExceeded || !MAPS_KEY) {
      setUseOsmFallback(true);
    }
  }, [quotaExceeded]);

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
      setCamera({ center: target, zoom: 13 });
      setPlace(`${user.town ? `${user.town}, ` : ''}${user.district}`);
    }
  }, [user?.district, user?.town, user?.phone]);

  // 1. Initialize Leaflet fallback map once
  useEffect(() => {
    if (!useOsmFallback) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletMarkerRef.current = null;
      }
      return;
    }
    const L = window.L;
    if (!L || !leafletDivRef.current || leafletMapRef.current) return;

    const m = L.map(leafletDivRef.current).setView([coords.lat, coords.lng], camera.zoom || 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(m);

    const mk = L.marker([coords.lat, coords.lng], { draggable: true }).addTo(m);
    mk.on('dragend', () => {
      hasPinnedRef.current = true;
      const pos = mk.getLatLng();
      const next = { lat: Number(pos.lat.toFixed(5)), lng: Number(pos.lng.toFixed(5)) };
      setCoords(next);
      setCamera({ center: next, zoom: m.getZoom() });
      void reverseLookupPlace(next.lat, next.lng);
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    m.on('click', (e: any) => {
      hasPinnedRef.current = true;
      const next = { lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) };
      mk.setLatLng(next);
      setCoords(next);
      void reverseLookupPlace(next.lat, next.lng);
    });
    m.on('moveend', () => {
      const c = m.getCenter();
      const z = m.getZoom();
      setCamera((prev) => {
        if (
          Math.abs(prev.center.lat - c.lat) < 0.0002 &&
          Math.abs(prev.center.lng - c.lng) < 0.0002 &&
          prev.zoom === z
        ) {
          return prev;
        }
        return { center: { lat: c.lat, lng: c.lng }, zoom: z };
      });
    });

    leafletMapRef.current = m;
    leafletMarkerRef.current = mk;
    setTimeout(() => m.invalidateSize(), 120);

    return () => {
      m.remove();
      leafletMapRef.current = null;
      leafletMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useOsmFallback, reverseLookupPlace]);

  // 2. Sync programmatic camera jumps & marker coordinates in Leaflet cleanly
  useEffect(() => {
    if (!useOsmFallback || !leafletMapRef.current) return;
    leafletMarkerRef.current?.setLatLng([coords.lat, coords.lng]);
    const m = leafletMapRef.current;
    const cur = m.getCenter();
    const curZoom = m.getZoom();
    const targetZoom = camera.zoom || 13;
    if (
      Math.abs(cur.lat - camera.center.lat) > 0.0005 ||
      Math.abs(cur.lng - camera.center.lng) > 0.0005 ||
      curZoom !== targetZoom
    ) {
      m.setView([camera.center.lat, camera.center.lng], targetZoom);
    }
  }, [useOsmFallback, coords.lat, coords.lng, camera.center.lat, camera.center.lng, camera.zoom]);

  const handleCameraChanged = useCallback((ev: MapCameraChangedEvent) => {
    setCamera(ev.detail);
  }, []);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoNotice('Geolocation is unavailable in this browser. Pick a district or click the map.');
      return;
    }
    hasPinnedRef.current = true;
    setGeoNotice('Detecting GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const next = { lat, lng };
        setCoords(next);
        setCamera({ center: next, zoom: 15 });
        setGeoNotice(`Pinned your GPS location (${lat}, ${lng}).`);
        void reverseLookupPlace(lat, lng);
      },
      () => {
        setGeoNotice('Location permission declined. Click anywhere on the map or jump to your district.');
      },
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
      setCamera({ center: target, zoom: 13 });
      setGeoNotice(`Moved map pin to ${districtName} District.`);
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
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      <div className="mx-auto max-w-[780px] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#1E1A24] text-white px-5 py-3.5 text-xs">
          <span>
            <strong>Immediate danger?</strong> Call Police <strong>999 / 112</strong> or{' '}
            <strong>Sauti 116</strong> right now.
          </span>
          <a
            href="tel:999"
            className="inline-flex items-center gap-1 rounded-full bg-white text-[#1E1A24] px-3 py-1 font-bold shrink-0"
          >
            <PhoneCall className="w-3 h-3" />
            Call 999
          </a>
        </div>

        {submittedCase ? (
          <section className="rounded-2xl bg-white border border-[#2E7D4F]/40 p-6 space-y-4 shadow-xs">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#2E7D4F]">
              <CheckCircle2 className="w-4 h-4" />
              Report Received &amp; Tracked
            </div>
            <h2 className="font-display text-2xl font-bold text-[#1E1A24]">
              Case Number: <span className="text-[#5B2A86]">{submittedCase.caseNumber}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#F3EEF9] p-3">
                <div className="text-[#6B6475]">Dispute Type</div>
                <div className="font-bold text-[#1E1A24] mt-0.5">{submittedCase.disputeType}</div>
              </div>
              <div className="rounded-xl bg-[#F3EEF9] p-3">
                <div className="text-[#6B6475]">Routed Authority</div>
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
                {user ? 'Open My Dashboard' : 'Create Account to Keep Tracking'}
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
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step 1: Interactive Location Picker */}
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[#5B2A86]">Step 1 of 4</span>
                  <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#5B2A86]" />
                    Pin Where the Problem Happened
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleLocateMe}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3EEF9] border border-[#E4D9F2] text-[#5B2A86] px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Use My GPS Location
                  </button>
                  {MAPS_KEY && !quotaExceeded && (
                    <button
                      type="button"
                      onClick={() => setUseOsmFallback((v) => !v)}
                      className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] hover:bg-[#F3EEF9] text-[#5B2A86] px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      {useOsmFallback ? 'Use Google Maps' : 'Use OpenStreetMap'}
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-[#6B6475]">
                Tap anywhere on the map or drag the purple pin to the exact village, road, or LC1 area.
              </p>

              <div className="rounded-3xl overflow-hidden border border-[#E4D9F2] h-[340px] sm:h-[380px] relative bg-[#EAE3F4] shadow-[0_6px_24px_rgba(30,26,36,0.06)]">
                {!useOsmFallback && MAPS_KEY && (
                  <button
                    type="button"
                    onClick={handleLocateMe}
                    title="Center on my GPS location"
                    aria-label="Center on my GPS location"
                    className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-xl bg-white/95 backdrop-blur-md hover:bg-white text-[#5B2A86] border border-[#E4D9F2] shadow-md px-3 py-2 text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Pin My GPS
                  </button>
                )}

                {!useOsmFallback && MAPS_KEY ? (
                  <APIProvider
                    apiKey={MAPS_KEY}
                    libraries={['marker']}
                    region="UG"
                    onError={() => setUseOsmFallback(true)}
                  >
                    <ReportMapLoadWatcher onFail={() => setUseOsmFallback(true)} />
                    <GoogleMap
                      mapId="DEMO_MAP_ID"
                      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                      center={camera.center}
                      zoom={camera.zoom}
                      onCameraChanged={handleCameraChanged}
                      gestureHandling="greedy"
                      mapTypeControl={false}
                      streetViewControl={false}
                      fullscreenControl={false}
                      onClick={(ev) => {
                        const ll = ev.detail.latLng;
                        if (ll) {
                          hasPinnedRef.current = true;
                          const lat = Number(ll.lat.toFixed(5));
                          const lng = Number(ll.lng.toFixed(5));
                          setCoords({ lat, lng });
                          void reverseLookupPlace(lat, lng);
                        }
                      }}
                      style={{ width: '100%', height: '100%' }}
                      className="w-full h-full"
                    >
                      <AdvancedMarker
                        position={coords}
                        draggable={true}
                        onDragEnd={(ev) => {
                          const ll = ev.latLng;
                          if (ll) {
                            hasPinnedRef.current = true;
                            const lat = Number(ll.lat().toFixed(5));
                            const lng = Number(ll.lng().toFixed(5));
                            setCoords({ lat, lng });
                            void reverseLookupPlace(lat, lng);
                          }
                        }}
                        title="Selected incident location"
                      >
                        <div className="flex flex-col items-center cursor-grab active:cursor-grabbing">
                          <div className="rounded-full bg-[#5B2A86] text-white p-2.5 border-2 border-white shadow-[0_8px_18px_rgba(91,42,134,0.38)] ring-4 ring-[#5B2A86]/20">
                            <MapPin className="w-4 h-4" />
                          </div>
                          <div className="w-2.5 h-2.5 rotate-45 -mt-1.5 bg-[#5B2A86] border-r-2 border-b-2 border-white" />
                        </div>
                      </AdvancedMarker>
                    </GoogleMap>
                  </APIProvider>
                ) : (
                  <div ref={leafletDivRef} className="w-full h-full z-10" />
                )}
              </div>

              {geoNotice && (
                <div className="text-xs font-medium text-[#5B2A86] bg-[#F3EEF9] px-3 py-2 rounded-xl">
                  {geoNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1E1A24] mb-1">
                    Village / Parish / District Name
                  </label>
                  <input
                    type="text"
                    value={place}
                    onChange={(e) => setPlace(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm outline-none focus:border-[#5B2A86]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1E1A24] mb-1">
                    Quick District Jump
                  </label>
                  <select
                    value=""
                    onChange={(e) => handleDistrictJump(e.target.value)}
                    className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2 text-sm outline-none focus:border-[#5B2A86]"
                  >
                    <option value="">Choose Uganda district...</option>
                    {UGANDA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Step 2: Type of Dispute */}
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-5 space-y-3">
              <div>
                <span className="text-xs font-semibold text-[#5B2A86]">Step 2 of 4</span>
                <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                  <FileWarning className="w-4 h-4 text-[#5B2A86]" />
                  Type of Dispute or Complaint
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
            <section className="rounded-2xl bg-white border border-[#E4D9F2] p-5 space-y-4">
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
                      ? 'bg-[#8A1F11] text-white'
                      : 'bg-[#F3EEF9] text-[#5B2A86] border border-[#E4D9F2]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  {recording ? 'Listening...' : 'Speak instead of typing'}
                </button>
              </div>

              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe the people involved, dates, police station or LC1 village..."
                className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-3 text-sm outline-none focus:border-[#5B2A86]"
              />

              <div>
                <label className="block text-xs font-bold text-[#1E1A24] mb-1">
                  Phone number for Local Council / Case follow-up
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
                  I confirm this report is truthful to the best of my knowledge and consent to
                  HakiConnect storing it under the Data Protection &amp; Privacy Act (Cap. 97) to
                  route it to the appropriate Local Council or support desk.
                </span>
              </label>

              {errorMsg && (
                <div className="text-xs font-semibold text-[#8A1F11] bg-[#FDF1EF] border border-[#8A1F11]/30 p-3 rounded-xl">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-6 py-3 text-sm font-bold shadow-sm cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting Case...' : 'Submit Report to Local Council'}
              </button>
            </section>
          </form>
        )}
      </div>
    </AppShell>
  );
}
