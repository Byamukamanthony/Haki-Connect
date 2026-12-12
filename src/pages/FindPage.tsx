import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  Compass,
  ExternalLink,
  Gavel,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  Scale,
  Search,
  ShieldCheck,
} from 'lucide-react';
import AppShell, { QuickRailCard } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { OFFICIAL_HELPLINES, UGANDA_DISTRICTS } from '../data/legalCorpus';
import type { PublicInstitution } from '../types';

interface FindPageProps {
  onNavigate: (path: string) => void;
  quotaExceeded?: boolean;
}

interface PlaceSearchResult {
  id: string;
  name: string;
  type: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  hours?: string;
  distanceKm: number;
  source: 'Verified Public Institution' | 'Google Maps Places Result';
  notes?: string;
  googleMapsUri?: string;
}

const DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  Kampala: { lat: 0.3136, lng: 32.5811 },
  Wakiso: { lat: 0.3991, lng: 32.4789 },
  Mukono: { lat: 0.3533, lng: 32.7553 },
  Jinja: { lat: 0.4244, lng: 33.2041 },
  Mbarara: { lat: -0.6072, lng: 30.6545 },
  Gulu: { lat: 2.7724, lng: 32.2881 },
  Lira: { lat: 2.2499, lng: 32.8998 },
  Mbale: { lat: 1.0821, lng: 34.175 },
  Arua: { lat: 3.0201, lng: 30.9111 },
  Masaka: { lat: -0.3338, lng: 31.7341 },
  'Fort Portal (Kabarole)': { lat: 0.671, lng: 30.275 },
  Hoima: { lat: 1.4331, lng: 31.3524 },
  Soroti: { lat: 1.7146, lng: 33.6111 },
  Kabale: { lat: -1.2486, lng: 29.9899 },
  'Entebbe (Wakiso)': { lat: 0.0512, lng: 32.4637 },
  Tororo: { lat: 0.6929, lng: 34.181 },
  Iganga: { lat: 0.6092, lng: 33.4686 },
  Kasese: { lat: 0.1833, lng: 30.0833 },
  Masindi: { lat: 1.6744, lng: 31.715 },
  Moroto: { lat: 2.5345, lng: 34.6666 },
};

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

export default function FindPage({ onNavigate, quotaExceeded = false }: FindPageProps) {
  const { user, language, t } = useApp();
  const [center, setCenter] = useState<{ lat: number; lng: number }>(() => {
    if (user?.district && DISTRICT_COORDS[user.district]) {
      return DISTRICT_COORDS[user.district];
    }
    return { lat: 0.3136, lng: 32.5811 };
  });
  const [category, setCategory] = useState<string>('all');
  const [districtFilter, setDistrictFilter] = useState<string>(user?.district || 'All');
  const [queryText, setQueryText] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifiedMatches, setVerifiedMatches] = useState<PlaceSearchResult[]>([]);
  const [googlePlaces, setGooglePlaces] = useState<PlaceSearchResult[]>([]);
  const [allInstitutions, setAllInstitutions] = useState<PublicInstitution[]>([]);
  const [selectedMarker, setSelectedMarker] = useState<PlaceSearchResult | null>(null);
  const [locationNotice, setLocationNotice] = useState('');
  const [serverQuotaExceeded, setServerQuotaExceeded] = useState(false);
  const [useOsmFallback, setUseOsmFallback] = useState<boolean>(!MAPS_KEY || quotaExceeded);

  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletMapRef = useRef<any>(null);

  useEffect(() => {
    if (quotaExceeded || serverQuotaExceeded || !MAPS_KEY) {
      setUseOsmFallback(true);
    }
  }, [quotaExceeded, serverQuotaExceeded]);

  const fetchNearby = useCallback(
    async (lat: number, lng: number, cat: string, searchQ: string) => {
      setLoading(true);
      try {
        const [placesRes, instRes] = await Promise.all([
          fetch('/api/places/nearby', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat, lng, category: cat, queryText: searchQ }),
          }),
          fetch(`/api/institutions?category=${encodeURIComponent(cat)}`),
        ]);
        if (placesRes.ok) {
          const data = (await placesRes.json()) as {
            verifiedMatches: PlaceSearchResult[];
            googlePlaces: PlaceSearchResult[];
            quotaExceeded?: boolean;
          };
          setVerifiedMatches(data.verifiedMatches || []);
          setGooglePlaces(data.googlePlaces || []);
          if (data.quotaExceeded) setServerQuotaExceeded(true);
        }
        if (instRes.ok) {
          const instData = (await instRes.json()) as { institutions: PublicInstitution[] };
          setAllInstitutions(instData.institutions || []);
        }
      } catch {
        // retain existing items
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchNearby(center.lat, center.lng, category, '');
  }, [center.lat, center.lng, category, fetchNearby]);

  // Leaflet fallback renderer when Google Maps key is unavailable or quota exceeded
  useEffect(() => {
    if (!useOsmFallback) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      return;
    }
    const L = window.L;
    if (!L || !leafletContainerRef.current) return;

    if (!leafletMapRef.current) {
      leafletMapRef.current = L.map(leafletContainerRef.current).setView([center.lat, center.lng], 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(leafletMapRef.current);
    } else {
      leafletMapRef.current.setView([center.lat, center.lng], 12);
    }

    const mapInstance = leafletMapRef.current;
    // Clear existing layers except base tile
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mapInstance.eachLayer((layer: any) => {
      if (layer instanceof L.Marker || layer instanceof L.CircleMarker) {
        mapInstance.removeLayer(layer);
      }
    });

    const combined = [...verifiedMatches, ...googlePlaces];
    for (const item of combined) {
      const marker = L.circleMarker([item.lat, item.lng], {
        radius: 8,
        color: item.source === 'Verified Public Institution' ? '#5B2A86' : '#1E1A24',
        fillColor: item.source === 'Verified Public Institution' ? '#5B2A86' : '#8A5CF6',
        fillOpacity: 0.9,
        weight: 2,
      }).addTo(mapInstance);
      marker.bindPopup(
        `<strong>${item.name}</strong><br/><span style="font-size:11px;color:#5B2A86">${item.source}</span><br/><span style="font-size:11px">${item.address}</span>`
      );
    }
  }, [useOsmFallback, center.lat, center.lng, verifiedMatches, googlePlaces]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is not supported in this browser. Pick a district instead.');
      return;
    }
    setLocationNotice('Detecting your current coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setCenter({ lat, lng });
        setDistrictFilter('All');
        setLocationNotice(`Showing justice offices within 15 km of (${lat}, ${lng}).`);
      },
      () => {
        setLocationNotice('Location permission was declined. Use the District selector below.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleDistrictChange = (d: string) => {
    setDistrictFilter(d);
    if (d !== 'All' && DISTRICT_COORDS[d]) {
      setCenter(DISTRICT_COORDS[d]);
      setLocationNotice(`Centered on ${d} District.`);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchNearby(center.lat, center.lng, category, queryText);
  };

  const filteredInstitutions = allInstitutions.filter((inst) =>
    districtFilter === 'All'
      ? true
      : inst.district.toLowerCase().includes(districtFilter.toLowerCase().split(' ')[0])
  );

  const gmpLang = language === 'Kiswahili' ? 'sw' : 'en';
  const combinedMarkers: PlaceSearchResult[] = [...verifiedMatches, ...googlePlaces];

  return (
    <AppShell currentPath="/find/" onNavigate={onNavigate}>
      {/* Hero Filter Card */}
      <section className="rounded-[28px] bg-white p-5 sm:p-6 shadow-[0_1px_4px_rgba(30,26,36,0.04)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#1E1A24]">{t.findTitle}</h1>
            <p className="text-xs sm:text-sm text-[#6B6475] mt-0.5">{t.findSub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUseMyLocation}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              {t.useMyLocation}
            </button>
            {MAPS_KEY && !quotaExceeded && !serverQuotaExceeded && (
              <button
                type="button"
                onClick={() => setUseOsmFallback((v) => !v)}
                className="rounded-full border border-[#E4D9F2] bg-[#F3EEF9] text-[#5B2A86] px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                {useOsmFallback ? 'Switch to Google Maps' : 'Switch to OpenStreetMap'}
              </button>
            )}
          </div>
        </div>

        {/* Category & District Filters */}
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-[1fr_190px_auto] gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B6475] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search police station, LC1 office, magistrate court, PSWO..."
              className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] pl-9 pr-3 py-2.5 text-sm outline-none focus:border-[#5B2A86]"
            />
          </div>
          <select
            aria-label="Select District"
            value={districtFilter}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3 py-2.5 text-sm outline-none focus:border-[#5B2A86]"
          >
            <option value="All">All Uganda Districts</option>
            {UGANDA_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-[#1E1A24] hover:bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Search Area
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'All Services' },
            { id: 'police_station', label: 'Police Stations' },
            { id: 'court', label: 'Courts' },
            { id: 'community_office', label: 'LC / PSWO & Community Offices' },
            { id: 'legal_aid', label: 'Legal Aid Clinics' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                category === tab.id
                  ? 'bg-[#5B2A86] text-white'
                  : 'bg-[#F3EEF9] text-[#5B2A86] hover:bg-[#E4D9F2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {locationNotice && (
          <div className="text-xs font-medium text-[#5B2A86] bg-[#F3EEF9] px-3 py-2 rounded-xl">
            {locationNotice}
          </div>
        )}

        {/* Map Canvas */}
        <div className="rounded-2xl overflow-hidden border border-[#E4D9F2] h-[380px] relative bg-[#F3EEF9]">
          {!useOsmFallback && MAPS_KEY ? (
            <APIProvider apiKey={MAPS_KEY} libraries={['marker']} language={gmpLang} region="UG">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                center={center}
                defaultZoom={12}
                gestureHandling="greedy"
                className="w-full h-full"
              >
                {combinedMarkers.map((item) => (
                  <AdvancedMarker
                    key={`${item.source}-${item.id}`}
                    position={{ lat: item.lat, lng: item.lng }}
                    onClick={() => setSelectedMarker(item)}
                    title={item.name}
                  >
                    <Pin
                      background={
                        item.source === 'Verified Public Institution' ? '#5B2A86' : '#1E1A24'
                      }
                      borderColor="#FFFFFF"
                      glyphColor="#FFFFFF"
                    />
                  </AdvancedMarker>
                ))}
                {selectedMarker && (
                  <InfoWindow
                    position={{ lat: selectedMarker.lat, lng: selectedMarker.lng }}
                    onCloseClick={() => setSelectedMarker(null)}
                  >
                    <div className="p-1 max-w-[230px] text-[#1E1A24]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#5B2A86]">
                        {selectedMarker.source}
                      </div>
                      <div className="font-bold text-sm mt-0.5">{selectedMarker.name}</div>
                      <div className="text-xs text-[#6B6475] mt-0.5">{selectedMarker.address}</div>
                      {selectedMarker.phone && (
                        <div className="text-xs font-semibold mt-1">Tel: {selectedMarker.phone}</div>
                      )}
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          ) : (
            <div ref={leafletContainerRef} className="w-full h-full z-10" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#6B6475]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#5B2A86]" />
            Verified Public Institution (Curated Uganda Registry)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#1E1A24]" />
            Google Maps Places Result (Live Geospatial Search)
          </span>
        </div>
      </section>

      {/* Split Columns: Verified Institutions vs Google Places Results */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Verified Registry */}
        <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#5B2A86]" />
              Verified Ugandan Public Institutions
            </h3>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F3EEF9] text-[#5B2A86]">
              {verifiedMatches.length} nearby
            </span>
          </div>

          <div className="space-y-2.5">
            {(verifiedMatches.length > 0
              ? verifiedMatches
              : filteredInstitutions.map((i) => ({
                  id: i.id,
                  name: i.name,
                  type: i.category.replace('_', ' '),
                  address: i.address,
                  lat: i.lat,
                  lng: i.lng,
                  phone: i.phone,
                  hours: i.hours,
                  distanceKm: 0,
                  source: 'Verified Public Institution' as const,
                  notes: i.notes,
                }))
            ).map((inst) => (
              <div
                key={inst.id}
                className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] p-3.5 hover:border-[#5B2A86] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#2E7D4F] bg-[#E8F5EE] px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" />
                      Verified Public Institution
                    </span>
                    <div className="font-bold text-sm text-[#1E1A24] mt-1">{inst.name}</div>
                  </div>
                  {inst.distanceKm > 0 && (
                    <span className="text-xs font-bold text-[#5B2A86] shrink-0">
                      {inst.distanceKm.toFixed(1)} km
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6B6475] mt-1">{inst.address}</p>
                {inst.notes && <p className="text-xs text-[#4A4453] mt-1">{inst.notes}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  {inst.phone && (
                    <a
                      href={`tel:${inst.phone.split('/')[0].trim()}`}
                      className="inline-flex items-center gap-1 font-bold text-[#5B2A86] hover:underline"
                    >
                      <PhoneCall className="w-3 h-3" />
                      {inst.phone}
                    </a>
                  )}
                  {inst.hours && <span className="text-[#6B6475]">{inst.hours}</span>}
                  <button
                    type="button"
                    onClick={() => {
                      setCenter({ lat: inst.lat, lng: inst.lng });
                      setSelectedMarker(inst);
                    }}
                    className="ml-auto text-xs font-bold text-[#5B2A86] hover:underline cursor-pointer"
                  >
                    Center on map
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Google Maps Places Results */}
        <section className="rounded-2xl bg-white border border-[#E4D9F2] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#1E1A24]" />
              Google Maps Places Results
            </h3>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F3EEF9] text-[#1E1A24]">
              {googlePlaces.length} live results
            </span>
          </div>

          {googlePlaces.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4D9F2] p-5 text-center text-xs text-[#6B6475]">
              <Gavel className="w-6 h-6 mx-auto text-[#5B2A86] mb-2" />
              Live Places results appear here when searching an area with Google Maps Places API
              active. Verified Ugandan Police Stations, Courts, and PSWO offices are always listed on
              the left.
            </div>
          ) : (
            <div className="space-y-2.5">
              {googlePlaces.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#E4D9F2] bg-white p-3.5 hover:border-[#1E1A24] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#1E1A24] bg-[#F3EEF9] px-2 py-0.5 rounded-full">
                        Google Maps Places Result
                      </span>
                      <div className="font-bold text-sm text-[#1E1A24] mt-1">{p.name}</div>
                    </div>
                    <span className="text-xs font-bold text-[#5B2A86] shrink-0">
                      {p.distanceKm.toFixed(1)} km
                    </span>
                  </div>
                  <p className="text-xs text-[#6B6475] mt-1">{p.address}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                    {p.phone && (
                      <a
                        href={`tel:${p.phone}`}
                        className="inline-flex items-center gap-1 font-bold text-[#5B2A86] hover:underline"
                      >
                        <PhoneCall className="w-3 h-3" />
                        {p.phone}
                      </a>
                    )}
                    {p.googleMapsUri && (
                      <a
                        href={p.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#5B2A86] hover:underline"
                      >
                        Open in Google Maps
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCenter({ lat: p.lat, lng: p.lng });
                        setSelectedMarker(p);
                      }}
                      className="ml-auto text-xs font-bold text-[#1E1A24] hover:underline cursor-pointer"
                    >
                      Focus pin
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Compact Uganda Helplines Strip */}
      <section className="rounded-[24px] bg-[#1E1A24] text-white p-5">
        <div className="text-xs font-bold text-[#C9B6E4] mb-3">{t.helplinesTitle}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {OFFICIAL_HELPLINES.map((h) => (
            <div key={h.name} className="rounded-xl bg-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white truncate">{h.name}</span>
              <a
                href={`tel:${h.number.replace(/\s+/g, '')}`}
                className="text-xs font-bold text-[#E4D9F2] underline shrink-0"
              >
                {h.number}
              </a>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
