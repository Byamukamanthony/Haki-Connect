import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapCameraChangedEvent,
  MapCameraProps,
  Pin,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  ExternalLink,
  Gavel,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  Search,
  ShieldCheck,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useApp } from '../context/AppContext';
import {
  OFFICIAL_HELPLINES,
  UGANDA_DISTRICT_COORDS,
  UGANDA_DISTRICTS,
} from '../data/legalCorpus';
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

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

function distanceKmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function MapLoadWatcher({ onFail }: { onFail: () => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      onFail();
    }
  }, [status, onFail]);
  return null;
}

export default function FindPage({ onNavigate, quotaExceeded = false }: FindPageProps) {
  const { user, language, t } = useApp();
  const initialCenter =
    user?.district && UGANDA_DISTRICT_COORDS[user.district]
      ? UGANDA_DISTRICT_COORDS[user.district]
      : { lat: 0.3136, lng: 32.5811 };

  const [camera, setCamera] = useState<MapCameraProps>({
    center: initialCenter,
    zoom: 12,
  });
  const [searchedCenter, setSearchedCenter] = useState<{ lat: number; lng: number }>(initialCenter);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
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

  const hasInteractedRef = useRef(false);
  const syncedDistrictRef = useRef(false);
  const mapBoxRef = useRef<HTMLDivElement | null>(null);
  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletMapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletLayerRef = useRef<any>(null);

  useEffect(() => {
    if (quotaExceeded || serverQuotaExceeded || !MAPS_KEY) {
      setUseOsmFallback(true);
    }
  }, [quotaExceeded, serverQuotaExceeded]);

  const fetchNearby = useCallback(
    async (lat: number, lng: number, cat: string, searchQ: string, distName?: string) => {
      setLoading(true);
      setSearchedCenter({ lat, lng });
      try {
        const [placesRes, instRes] = await Promise.all([
          fetch('/api/places/nearby', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lat,
              lng,
              category: cat,
              queryText: searchQ,
              district: distName && distName !== 'All' ? distName : '',
            }),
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

  // Sync user's saved district once auth finishes loading (if user hasn't panned/selected yet)
  useEffect(() => {
    if (
      !syncedDistrictRef.current &&
      !hasInteractedRef.current &&
      user?.district &&
      UGANDA_DISTRICT_COORDS[user.district]
    ) {
      syncedDistrictRef.current = true;
      const target = UGANDA_DISTRICT_COORDS[user.district];
      setDistrictFilter(user.district);
      setCamera({ center: target, zoom: 13 });
      void fetchNearby(target.lat, target.lng, category, queryText, user.district);
    }
  }, [user?.district, category, queryText, fetchNearby]);

  useEffect(() => {
    void fetchNearby(searchedCenter.lat, searchedCenter.lng, category, queryText, districtFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  // 1. Initialize / destroy Leaflet instance ONLY when toggling OSM mode
  useEffect(() => {
    if (!useOsmFallback) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletLayerRef.current = null;
      }
      return;
    }
    const L = window.L;
    if (!L || !leafletContainerRef.current || leafletMapRef.current) return;

    const mapInstance = L.map(leafletContainerRef.current).setView(
      [camera.center.lat, camera.center.lng],
      camera.zoom || 12
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(mapInstance);

    const layerGroup = L.layerGroup().addTo(mapInstance);
    leafletMapRef.current = mapInstance;
    leafletLayerRef.current = layerGroup;

    mapInstance.on('moveend', () => {
      const c = mapInstance.getCenter();
      const z = mapInstance.getZoom();
      hasInteractedRef.current = true;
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

    setTimeout(() => mapInstance.invalidateSize(), 120);

    return () => {
      mapInstance.remove();
      leafletMapRef.current = null;
      leafletLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useOsmFallback]);

  // 2. Sync programmatic camera jumps to Leaflet ONLY when center/zoom actually differs
  useEffect(() => {
    if (!useOsmFallback || !leafletMapRef.current) return;
    const mapInstance = leafletMapRef.current;
    const cur = mapInstance.getCenter();
    const curZoom = mapInstance.getZoom();
    const targetZoom = camera.zoom || 12;
    if (
      Math.abs(cur.lat - camera.center.lat) > 0.0005 ||
      Math.abs(cur.lng - camera.center.lng) > 0.0005 ||
      curZoom !== targetZoom
    ) {
      mapInstance.setView([camera.center.lat, camera.center.lng], targetZoom);
    }
  }, [useOsmFallback, camera.center.lat, camera.center.lng, camera.zoom]);

  // 3. Render Leaflet markers cleanly inside layerGroup without touching map viewport
  useEffect(() => {
    if (!useOsmFallback || !leafletLayerRef.current) return;
    const L = window.L;
    if (!L) return;
    const group = leafletLayerRef.current;
    group.clearLayers();

    if (userLocation) {
      L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 9,
        color: '#FFFFFF',
        fillColor: '#2E7D4F',
        fillOpacity: 1,
        weight: 3,
      })
        .addTo(group)
        .bindPopup('<strong>Your GPS Location</strong>');
    }

    const combined = [...verifiedMatches, ...googlePlaces];
    for (const item of combined) {
      const marker = L.circleMarker([item.lat, item.lng], {
        radius: selectedMarker?.id === item.id ? 10 : 8,
        color: '#FFFFFF',
        fillColor: item.source === 'Verified Public Institution' ? '#5B2A86' : '#1E1A24',
        fillOpacity: 0.95,
        weight: 2,
      }).addTo(group);
      marker.bindPopup(
        `<strong>${item.name}</strong><br/><span style="font-size:11px;color:#5B2A86">${item.source}</span><br/><span style="font-size:11px">${item.address}</span>`
      );
      marker.on('click', () => setSelectedMarker(item));
      if (selectedMarker?.id === item.id) {
        marker.openPopup();
      }
    }
  }, [useOsmFallback, verifiedMatches, googlePlaces, userLocation, selectedMarker]);

  const handleCameraChanged = useCallback((ev: MapCameraChangedEvent) => {
    hasInteractedRef.current = true;
    setCamera(ev.detail);
  }, []);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is not supported in this browser. Pick a district instead.');
      return;
    }
    hasInteractedRef.current = true;
    setLocationNotice('Detecting your current coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const nextCoords = { lat, lng };
        setUserLocation(nextCoords);
        setCamera({ center: nextCoords, zoom: 13 });
        setDistrictFilter('All');
        setSelectedMarker(null);
        setLocationNotice(`Showing justice offices near your GPS location (${lat}, ${lng}).`);
        void fetchNearby(lat, lng, category, queryText);
      },
      () => {
        setLocationNotice('Location permission was declined. Use the District selector below.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleDistrictChange = (d: string) => {
    hasInteractedRef.current = true;
    setDistrictFilter(d);
    setSelectedMarker(null);
    if (d !== 'All' && UGANDA_DISTRICT_COORDS[d]) {
      const target = UGANDA_DISTRICT_COORDS[d];
      setCamera({ center: target, zoom: 13 });
      setLocationNotice(`Centered on ${d} District.`);
      void fetchNearby(target.lat, target.lng, category, queryText, d);
    } else if (d === 'All') {
      const kampala = UGANDA_DISTRICT_COORDS.Kampala;
      setCamera({ center: kampala, zoom: 12 });
      setLocationNotice('Showing verified offices across Uganda.');
      void fetchNearby(kampala.lat, kampala.lng, category, queryText);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    hasInteractedRef.current = true;
    setSelectedMarker(null);
    void fetchNearby(camera.center.lat, camera.center.lng, category, queryText, districtFilter);
  };

  const focusPlaceOnMap = (item: PlaceSearchResult) => {
    hasInteractedRef.current = true;
    setCamera({ center: { lat: item.lat, lng: item.lng }, zoom: 15 });
    setSelectedMarker(item);
    mapBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const filteredInstitutions = allInstitutions.filter((inst) =>
    districtFilter === 'All'
      ? true
      : inst.district.toLowerCase().includes(districtFilter.toLowerCase().split(' ')[0])
  );

  const gmpLang = language === 'Kiswahili' ? 'sw' : 'en';
  const combinedMarkers: PlaceSearchResult[] = [...verifiedMatches, ...googlePlaces];
  const pannedFarFromSearch = distanceKmBetween(camera.center, searchedCenter) > 1.8;

  return (
    <AppShell currentPath="/find/" onNavigate={onNavigate}>
      <div className="space-y-5">
        {/* Search & Map Card */}
        <section className="rounded-[28px] bg-white border border-[#E4D9F2]/70 p-5 sm:p-6 shadow-[0_2px_10px_rgba(30,26,36,0.04)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#1E1A24]">{t.findTitle}</h1>
              <p className="text-xs sm:text-sm text-[#6B6475] mt-0.5">{t.findSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                {t.useMyLocation}
              </button>
              {MAPS_KEY && !quotaExceeded && !serverQuotaExceeded && (
                <button
                  type="button"
                  onClick={() => setUseOsmFallback((v) => !v)}
                  className="rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] hover:bg-[#F3EEF9] text-[#5B2A86] px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                >
                  {useOsmFallback ? 'Use Google Maps' : 'Use OpenStreetMap'}
                </button>
              )}
            </div>
          </div>

          {/* Search Bar & District Picker */}
          <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-[1fr_200px_auto] gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B6475] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search police station, LC1 office, magistrate court, PSWO..."
                className="w-full rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] pl-10 pr-3 py-2.5 text-sm outline-none focus:border-[#5B2A86]"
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
              className="rounded-xl bg-[#1E1A24] hover:bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              Search Area
            </button>
          </form>

          {/* Segmented Category Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All Services' },
              { id: 'police_station', label: 'Police Stations' },
              { id: 'court', label: 'Courts' },
              { id: 'community_office', label: 'LC & PSWO Offices' },
              { id: 'legal_aid', label: 'Legal Aid Clinics' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  category === tab.id
                    ? 'bg-[#5B2A86] text-white'
                    : 'bg-[#FAF8FD] text-[#4A4453] hover:bg-[#F3EEF9] hover:text-[#5B2A86]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {locationNotice && (
            <div className="text-xs font-medium text-[#5B2A86] bg-[#F3EEF9] px-3.5 py-2 rounded-xl">
              {locationNotice}
            </div>
          )}

          {/* Interactive Map Canvas */}
          <div
            ref={mapBoxRef}
            className="rounded-2xl overflow-hidden border border-[#E4D9F2] h-[380px] sm:h-[440px] relative bg-[#F3EEF9]"
          >
            {pannedFarFromSearch && (
              <button
                type="button"
                onClick={() => {
                  setDistrictFilter('All');
                  void fetchNearby(camera.center.lat, camera.center.lng, category, queryText);
                }}
                disabled={loading}
                className="absolute top-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-[#F3EEF9] text-[#5B2A86] border border-[#E4D9F2] shadow-md px-4 py-2 text-xs font-bold cursor-pointer transition-colors"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                Search this area
              </button>
            )}

            {!useOsmFallback && MAPS_KEY ? (
              <APIProvider
                apiKey={MAPS_KEY}
                libraries={['marker']}
                language={gmpLang}
                region="UG"
                onError={() => setUseOsmFallback(true)}
              >
                <MapLoadWatcher onFail={() => setUseOsmFallback(true)} />
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  center={camera.center}
                  zoom={camera.zoom}
                  onCameraChanged={handleCameraChanged}
                  gestureHandling="greedy"
                  mapTypeControl={false}
                  streetViewControl={false}
                  style={{ width: '100%', height: '100%' }}
                  className="w-full h-full"
                >
                  {userLocation && (
                    <AdvancedMarker position={userLocation} zIndex={120} title="Your GPS location">
                      <Pin background="#2E7D4F" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                    </AdvancedMarker>
                  )}

                  {combinedMarkers.map((item) => (
                    <AdvancedMarker
                      key={`${item.source}-${item.id}`}
                      position={{ lat: item.lat, lng: item.lng }}
                      clickable={true}
                      zIndex={
                        selectedMarker?.id === item.id
                          ? 100
                          : item.source === 'Verified Public Institution'
                            ? 20
                            : 10
                      }
                      onClick={() => setSelectedMarker(item)}
                      title={item.name}
                    >
                      <Pin
                        background={
                          selectedMarker?.id === item.id
                            ? '#7D3AC1'
                            : item.source === 'Verified Public Institution'
                              ? '#5B2A86'
                              : '#1E1A24'
                        }
                        borderColor="#FFFFFF"
                        glyphColor="#FFFFFF"
                      />
                    </AdvancedMarker>
                  ))}

                  {selectedMarker && (
                    <InfoWindow
                      position={{ lat: selectedMarker.lat, lng: selectedMarker.lng }}
                      pixelOffset={[0, -34]}
                      onCloseClick={() => setSelectedMarker(null)}
                    >
                      <div className="p-1 max-w-[240px] text-[#1E1A24] space-y-1">
                        <div className="text-[11px] font-semibold text-[#5B2A86]">
                          {selectedMarker.source}
                          {selectedMarker.distanceKm > 0 ? ` · ${selectedMarker.distanceKm.toFixed(1)} km` : ''}
                        </div>
                        <div className="font-bold text-sm leading-snug">{selectedMarker.name}</div>
                        <div className="text-xs text-[#6B6475]">{selectedMarker.address}</div>
                        {selectedMarker.phone && (
                          <a
                            href={`tel:${selectedMarker.phone.split('/')[0].trim()}`}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#5B2A86] hover:underline pt-0.5"
                          >
                            <PhoneCall className="w-3 h-3" />
                            {selectedMarker.phone}
                          </a>
                        )}
                        <div className="pt-1">
                          <a
                            href={
                              selectedMarker.googleMapsUri ||
                              `https://www.google.com/maps/dir/?api=1&destination=${selectedMarker.lat},${selectedMarker.lng}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#1E1A24] hover:text-[#5B2A86] hover:underline"
                          >
                            Get directions
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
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
              <span className="w-2.5 h-2.5 rounded-full bg-[#5B2A86]" />
              Verified Ugandan Public Institution
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1E1A24]" />
              Google Maps Live Place
            </span>
            {userLocation && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2E7D4F]" />
                Your GPS Location
              </span>
            )}
          </div>
        </section>

        {/* Split Results: Verified Institutions vs Google Maps Places */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Verified Registry */}
          <section className="rounded-2xl bg-white border border-[#E4D9F2]/80 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#5B2A86]" />
                Verified Public Institutions
              </h2>
              <span className="text-xs font-semibold text-[#5B2A86] tabular-nums">
                {verifiedMatches.length} nearby
              </span>
            </div>

            <div className="space-y-2.5">
              {(verifiedMatches.length > 0
                ? verifiedMatches
                : filteredInstitutions.map((i) => ({
                    id: i.id,
                    name: i.name,
                    type: i.category.replace(/_/g, ' '),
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
                  className={`rounded-xl border p-3.5 transition-colors ${
                    selectedMarker?.id === inst.id
                      ? 'border-[#5B2A86] bg-[#F3EEF9]/60'
                      : 'border-[#E4D9F2]/70 bg-[#FAF8FD] hover:border-[#5B2A86]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold text-[#2E7D4F]">
                        Verified Institution · {inst.type}
                      </div>
                      <div className="font-bold text-sm text-[#1E1A24] mt-0.5">{inst.name}</div>
                    </div>
                    {inst.distanceKm > 0 && (
                      <span className="text-xs font-bold text-[#5B2A86] shrink-0 tabular-nums">
                        {inst.distanceKm.toFixed(1)} km
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6B6475] mt-1">{inst.address}</p>
                  {inst.notes && <p className="text-xs text-[#4A4453] mt-1">{inst.notes}</p>}
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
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
                      onClick={() => focusPlaceOnMap(inst)}
                      className="ml-auto text-xs font-bold text-[#5B2A86] hover:underline cursor-pointer"
                    >
                      Focus on map
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Google Maps Places Results */}
          <section className="rounded-2xl bg-white border border-[#E4D9F2]/80 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#1E1A24]" />
                Google Maps Places Results
              </h2>
              <span className="text-xs font-semibold text-[#6B6475] tabular-nums">
                {googlePlaces.length} live results
              </span>
            </div>

            {googlePlaces.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4D9F2] p-6 text-center text-xs text-[#6B6475] space-y-2">
                <Gavel className="w-6 h-6 mx-auto text-[#5B2A86]" />
                <p>
                  Live Google Places results appear here when searching an area or panning the map.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {googlePlaces.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      selectedMarker?.id === p.id
                        ? 'border-[#1E1A24] bg-[#F3EEF9]/40'
                        : 'border-[#E4D9F2]/70 bg-white hover:border-[#1E1A24]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold text-[#6B6475]">
                          Google Maps · {p.type}
                        </div>
                        <div className="font-bold text-sm text-[#1E1A24] mt-0.5">{p.name}</div>
                      </div>
                      <span className="text-xs font-bold text-[#5B2A86] shrink-0 tabular-nums">
                        {p.distanceKm.toFixed(1)} km
                      </span>
                    </div>
                    <p className="text-xs text-[#6B6475] mt-1">{p.address}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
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
                        onClick={() => focusPlaceOnMap(p)}
                        className="ml-auto text-xs font-bold text-[#1E1A24] hover:text-[#5B2A86] hover:underline cursor-pointer"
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

        {/* Emergency Helplines */}
        <section className="rounded-[24px] bg-[#1E1A24] text-white p-5">
          <div className="text-xs font-bold text-[#C9B6E4] mb-3">{t.helplinesTitle}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {OFFICIAL_HELPLINES.map((h) => (
              <div
                key={h.name}
                className="rounded-xl bg-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-xs font-medium text-white truncate">{h.name}</span>
                <a
                  href={`tel:${h.number.replace(/\s+/g, '')}`}
                  className="text-xs font-bold text-[#E4D9F2] underline shrink-0 tabular-nums"
                >
                  {h.number}
                </a>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
