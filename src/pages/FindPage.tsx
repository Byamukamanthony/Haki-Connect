import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapCameraChangedEvent,
  MapCameraProps,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  Compass,
  ExternalLink,
  Gavel,
  Landmark,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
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

interface GroundedMapGuideResult {
  summary: string;
  mapLinks: Array<{ title: string; uri: string; snippets?: string[] }>;
}

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

let leafletAssetsPromise: Promise<void> | null = null;

function loadLeafletAssets(): Promise<void> {
  if (window.L) return Promise.resolve();
  if (leafletAssetsPromise) return leafletAssetsPromise;

  leafletAssetsPromise = new Promise<void>((resolve, reject) => {
    if (!document.querySelector('link[data-haki-leaflet]')) {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      stylesheet.dataset.hakiLeaflet = 'true';
      document.head.appendChild(stylesheet);
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-haki-leaflet]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load the map library.')), { once: true });
      if (window.L) resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.dataset.hakiLeaflet = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load the map library.'));
    document.head.appendChild(script);
  }).catch((error) => {
    leafletAssetsPromise = null;
    throw error;
  });

  return leafletAssetsPromise;
}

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

function PlaceMarkerIcon({
  item,
  selected,
  hovered,
}: {
  item: PlaceSearchResult;
  selected: boolean;
  hovered: boolean;
}) {
  const typeLower = item.type.toLowerCase();
  const Icon = typeLower.includes('police')
    ? Shield
    : typeLower.includes('court')
      ? Gavel
      : typeLower.includes('legal') || typeLower.includes('lawyer')
        ? Scale
        : Landmark;

  const isVerified = item.source === 'Verified Public Institution';
  const active = selected || hovered;

  return (
    <div className={`relative flex flex-col items-center transition-transform duration-150 ${active ? 'scale-110' : 'hover:scale-105'}`}>
      <div
        title={item.name}
        className={`h-9 w-9 rounded-full border-[3px] border-white flex items-center justify-center shadow-[0_2px_8px_rgba(60,40,80,0.4)] transition-all ${
          active
            ? 'bg-[#451E68] text-white ring-[5px] ring-[#5B2A86]/20'
            : isVerified
              ? 'bg-[#5B2A86] text-white'
              : 'bg-[#76509B] text-white'
        }`}
      >
        <Icon className="h-[17px] w-[17px] stroke-[2.4]" />
      </div>
      {selected && (
        <div className="absolute left-1/2 top-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-2 py-1 text-[10px] font-bold text-[#30263A] shadow-lg border border-[#E8E0ED]">
          {item.name}
        </div>
      )}
    </div>
  );
}

type AdvancedMarkerHandle = ReturnType<typeof useAdvancedMarkerRef>[1];

function AnchoredPlaceMarker({
  item,
  zIndex,
  selected,
  hovered,
  onHover,
  onSelect,
}: {
  item: PlaceSearchResult;
  zIndex: number;
  selected: boolean;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onSelect: (item: PlaceSearchResult, marker: AdvancedMarkerHandle) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: item.lat, lng: item.lng }}
      clickable={true}
      zIndex={zIndex}
      onClick={() => onSelect(item, marker)}
      onMouseEnter={() => onHover(item.id)}
      onMouseLeave={() => onHover(null)}
      title={item.name}
    >
      <PlaceMarkerIcon item={item} selected={selected} hovered={hovered} />
    </AdvancedMarker>
  );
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
  const [selectedAnchor, setSelectedAnchor] = useState<AdvancedMarkerHandle>(null);
  const [hoveredMarkerId, setHoveredMarkerId] = useState<string | null>(null);
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [locationNotice, setLocationNotice] = useState('');
  const [serverQuotaExceeded, setServerQuotaExceeded] = useState(false);
  const [useOsmFallback, setUseOsmFallback] = useState<boolean>(!MAPS_KEY || quotaExceeded);
  const [leafletReady, setLeafletReady] = useState(false);

  const [aiGuideQuery, setAiGuideQuery] = useState('');
  const [aiGuideLoading, setAiGuideLoading] = useState(false);
  const [aiGuideError, setAiGuideError] = useState('');
  const [aiGuideResult, setAiGuideResult] = useState<GroundedMapGuideResult | null>(null);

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

  // Load the fallback map library only on this page, when OSM mode is actually needed.
  useEffect(() => {
    if (!useOsmFallback) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletLayerRef.current = null;
      }
      setLeafletReady(false);
      return;
    }

    let cancelled = false;
    let mapInstance: any = null;

    void loadLeafletAssets()
      .then(() => {
        if (cancelled || !leafletContainerRef.current || leafletMapRef.current) return;
        const L = window.L;
        if (!L) return;

        mapInstance = L.map(leafletContainerRef.current, { attributionControl: false }).setView(
          [camera.center.lat, camera.center.lng],
          camera.zoom || 12
        );
        L.control.attribution({ prefix: false }).addTo(mapInstance);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(mapInstance);

        const layerGroup = L.layerGroup().addTo(mapInstance);
        leafletMapRef.current = mapInstance;
        leafletLayerRef.current = layerGroup;
        setLeafletReady(true);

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

        window.setTimeout(() => mapInstance?.invalidateSize(), 120);
      })
      .catch(() => {
        if (!cancelled) setLocationNotice('The fallback map could not be loaded. Please try again.');
      });

    return () => {
      cancelled = true;
      if (mapInstance) mapInstance.remove();
      if (leafletMapRef.current === mapInstance) {
        leafletMapRef.current = null;
        leafletLayerRef.current = null;
      }
      setLeafletReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useOsmFallback]);

  // 2. Sync programmatic camera jumps to Leaflet ONLY when center/zoom actually differs
  useEffect(() => {
    if (!useOsmFallback || !leafletReady || !leafletMapRef.current) return;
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
  }, [useOsmFallback, leafletReady, camera.center.lat, camera.center.lng, camera.zoom]);

  // 3. Render Leaflet markers cleanly inside layerGroup without touching map viewport
  useEffect(() => {
    if (!useOsmFallback || !leafletReady || !leafletLayerRef.current) return;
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
      const typeLower = item.type.toLowerCase();
      const symbol = typeLower.includes('police') ? '🛡' : typeLower.includes('court') ? '⚖' : typeLower.includes('legal') || typeLower.includes('lawyer') ? '⚖' : '🏛';
      const active = selectedMarker?.id === item.id;
      const markerIcon = L.divIcon({
        className: 'haki-law-map-marker',
        html: `<div style="width:${active ? 40 : 34}px;height:${active ? 40 : 34}px;border:3px solid #fff;border-radius:50%;background:${active ? '#451E68' : '#5B2A86'};display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px;line-height:1;box-shadow:0 2px 8px rgba(40,24,55,.42);">${symbol}</div>`,
        iconSize: [active ? 40 : 34, active ? 40 : 34],
        iconAnchor: [active ? 20 : 17, active ? 20 : 17],
        popupAnchor: [0, active ? -19 : -16],
      });
      const marker = L.marker([item.lat, item.lng], { icon: markerIcon, zIndexOffset: active ? 1000 : 0 }).addTo(group);
      marker.bindPopup(
        `<strong>${item.name}</strong><br/><span style="font-size:11px;color:#5B2A86">${item.source}</span><br/><span style="font-size:11px">${item.address}</span>`
      );
      marker.on('click', () => {
        setSelectedAnchor(null);
        setSelectedMarker(item);
      });
      if (selectedMarker?.id === item.id) {
        marker.openPopup();
      }
    }
  }, [useOsmFallback, leafletReady, verifiedMatches, googlePlaces, userLocation, selectedMarker]);

  const handleCameraChanged = useCallback((ev: MapCameraChangedEvent) => {
    hasInteractedRef.current = true;
    setCamera(ev.detail);
  }, []);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Location unavailable. Choose a district.');
      return;
    }
    hasInteractedRef.current = true;
    setLocationNotice('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const nextCoords = { lat, lng };
        setUserLocation(nextCoords);
        setCamera({ center: nextCoords, zoom: 13 });
        setDistrictFilter('All');
        setSelectedMarker(null);
        setSelectedAnchor(null);
        setLocationNotice(`Showing nearby offices (${lat}, ${lng}).`);
        void fetchNearby(lat, lng, category, queryText);
      },
      () => {
        setLocationNotice('Location blocked. Choose a district.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleDistrictChange = (d: string) => {
    hasInteractedRef.current = true;
    setDistrictFilter(d);
    setSelectedMarker(null);
    setSelectedAnchor(null);
    if (d !== 'All' && UGANDA_DISTRICT_COORDS[d]) {
      const target = UGANDA_DISTRICT_COORDS[d];
      setCamera({ center: target, zoom: 13 });
      setLocationNotice(`${d} selected.`);
      void fetchNearby(target.lat, target.lng, category, queryText, d);
    } else if (d === 'All') {
      const kampala = UGANDA_DISTRICT_COORDS.Kampala;
      setCamera({ center: kampala, zoom: 12 });
      setLocationNotice('Showing offices across Uganda.');
      void fetchNearby(kampala.lat, kampala.lng, category, queryText);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    hasInteractedRef.current = true;
    setSelectedMarker(null);
    setSelectedAnchor(null);
    void fetchNearby(camera.center.lat, camera.center.lng, category, queryText, districtFilter);
  };

  const handleAskMapGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = aiGuideQuery.trim();
    if (!q || aiGuideLoading) return;
    setAiGuideError('');
    setAiGuideLoading(true);
    try {
      const res = await fetch('/api/places/grounded', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          district: districtFilter,
          lat: camera.center.lat,
          lng: camera.center.lng,
        }),
      });
      const data = (await res.json()) as {
        summary?: string;
        mapLinks?: GroundedMapGuideResult['mapLinks'];
        error?: string;
      };
      if (!res.ok || !data.summary) {
        setAiGuideError(data.error || 'Could not load AI map guidance right now.');
        return;
      }
      setAiGuideResult({
        summary: data.summary,
        mapLinks: data.mapLinks || [],
      });
    } catch {
      setAiGuideError('Network error reaching AI Map Guide.');
    } finally {
      setAiGuideLoading(false);
    }
  };

  const focusPlaceOnMap = (item: PlaceSearchResult) => {
    hasInteractedRef.current = true;
    setCamera({ center: { lat: item.lat, lng: item.lng }, zoom: 15 });
    setSelectedAnchor(null);
    setSelectedMarker(item);
    mapBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const filteredInstitutions = allInstitutions.filter((inst) =>
    districtFilter === 'All'
      ? true
      : inst.district.toLowerCase().includes(districtFilter.toLowerCase().split(' ')[0])
  );

  const gmpLang = language === 'Kiswahili' ? 'sw' : 'en';

  // Sort markers by descending latitude so southern markers naturally stack above northern ones
  const combinedMarkers = useMemo(() => {
    return [...verifiedMatches, ...googlePlaces]
      .sort((a, b) => b.lat - a.lat)
      .map((item, idx) => ({ item, baseZ: idx + 10 }));
  }, [verifiedMatches, googlePlaces]);

  const routeOrigin = userLocation || camera.center;
  const nearestPlace = useMemo(() => {
    const places = [...verifiedMatches, ...googlePlaces];
    if (!places.length) return null;
    return places.map((place) => ({
      ...place,
      routeDistance: distanceKmBetween(routeOrigin, place),
    })).sort((a, b) => a.routeDistance - b.routeDistance)[0];
  }, [verifiedMatches, googlePlaces, routeOrigin.lat, routeOrigin.lng]);

  const directionsUrl = (place: PlaceSearchResult) => {
    const origin = userLocation ? `&origin=${userLocation.lat},${userLocation.lng}` : '';
    return `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}${origin}&travelmode=driving`;
  };

  const pannedFarFromSearch = distanceKmBetween(camera.center, searchedCenter) > 1.8;

  return (
    <AppShell currentPath="/find/" onNavigate={onNavigate}>
      <div className="space-y-5">
        {/* Search & Map Card */}
        <section className="rounded-[28px] bg-white border border-[#E4D9F2]/80 p-4 sm:p-6 shadow-[0_4px_20px_rgba(30,26,36,0.05)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#1E1A24]">{t.findTitle}</h1>
              <p className="text-xs sm:text-sm text-[#6B6475] mt-0.5">{t.findSub}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B2A86] hover:bg-[#451E68] text-white px-4 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shadow-xs"
              >
                <Navigation className="w-3.5 h-3.5" />
                {t.useMyLocation}
              </button>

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
                placeholder="Search police, court, LC or legal aid..."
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
              Search
            </button>
          </form>

          {/* Segmented Category Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'police_station', label: 'Police' },
              { id: 'court', label: 'Courts' },
              { id: 'community_office', label: 'LC / PSWO' },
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

          {nearestPlace && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4D9F2] bg-[#F3EEF9] px-4 py-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#5B2A86]">Nearest match · {nearestPlace.routeDistance.toFixed(1)} km</div>
                <div className="truncate text-sm font-bold text-[#1E1A24]">{nearestPlace.name}</div>
                <div className="truncate text-xs text-[#6B6475]">{nearestPlace.address}</div>
              </div>
              <a href={directionsUrl(nearestPlace)} target="_blank" rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#5B2A86] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#451E68]">
                <Navigation className="h-3.5 w-3.5" /> Navigate
              </a>
            </div>
          )}

          {/* Interactive Map Viewport */}
          <div
            ref={mapBoxRef}
            className="rounded-3xl overflow-hidden border border-[#E4D9F2] h-[410px] sm:h-[490px] relative bg-[#EAE3F4] shadow-[0_6px_24px_rgba(30,26,36,0.07)]"
          >
            {/* Floating Map Layer & GPS Quick Controls (Top-Right) */}
            <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
              {!useOsmFallback && MAPS_KEY && (
                <button type="button" onClick={() => setMapTypeId((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 text-[#1E1A24] border border-[#E4D9F2] shadow-md px-3 py-2 text-xs font-bold">
                  <Layers className="h-3.5 w-3.5 text-[#5B2A86]" />{mapTypeId === 'roadmap' ? 'Satellite' : 'Map'}
                </button>
              )}
              <button type="button" onClick={handleUseMyLocation} title="My location" aria-label="My location"
                className="h-9 w-9 rounded-xl bg-white/95 text-[#5B2A86] border border-[#E4D9F2] shadow-md flex items-center justify-center">
                <Compass className="h-4 w-4" />
              </button>
            </div>

            {/* Floating "Search here" button */}
            {pannedFarFromSearch && (
              <button
                type="button"
                onClick={() => {
                  setDistrictFilter('All');
                  void fetchNearby(camera.center.lat, camera.center.lng, category, queryText);
                }}
                disabled={loading}
                className="absolute top-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-md hover:bg-[#F3EEF9] text-[#5B2A86] border border-[#E4D9F2] shadow-lg px-4 py-2 text-xs font-bold cursor-pointer transition-colors"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                Search here
              </button>
            )}

            {/* Compact Floating Legend Bottom-Left */}
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden sm:flex items-center gap-3 rounded-xl bg-white/92 backdrop-blur-md border border-[#E4D9F2] shadow-sm px-3 py-1.5 text-[11px] font-medium text-[#4A4453]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5B2A86]" />
                Verified ({verifiedMatches.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#76509B]" />
                Nearby ({googlePlaces.length})
              </span>
              {userLocation && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2E7D4F]" />
                  You
                </span>
              )}
            </div>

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
                  mapTypeId={mapTypeId}
                  onCameraChanged={handleCameraChanged}
                  gestureHandling="greedy"
                  mapTypeControl={false}
                  streetViewControl={false}
                  fullscreenControl={false}
                  style={{ width: '100%', height: '100%' }}
                  className="w-full h-full"
                >
                  {userLocation && (
                    <AdvancedMarker position={userLocation} zIndex={1200} title="Your GPS location">
                      <div className="relative flex items-center justify-center">
                        <span className="w-7 h-7 rounded-full bg-[#2E7D4F]/25 animate-ping absolute" />
                        <span className="w-4 h-4 rounded-full bg-[#2E7D4F] border-2 border-white shadow-md relative" />
                      </div>
                    </AdvancedMarker>
                  )}

                  {combinedMarkers.map(({ item, baseZ }) => {
                    const isSelected = selectedMarker?.id === item.id;
                    const isHovered = hoveredMarkerId === item.id;
                    const zIndex = isSelected ? 1000 : isHovered ? 900 : baseZ;
                    return (
                      <AnchoredPlaceMarker
                        key={`${item.source}-${item.id}`}
                        item={item}
                        zIndex={zIndex}
                        selected={isSelected}
                        hovered={isHovered}
                        onHover={setHoveredMarkerId}
                        onSelect={(clicked, markerEl) => {
                          setSelectedMarker(clicked);
                          setSelectedAnchor(markerEl);
                        }}
                      />
                    );
                  })}

                  {selectedMarker && (
                    <InfoWindow
                      anchor={selectedAnchor ?? undefined}
                      position={selectedAnchor ? undefined : { lat: selectedMarker.lat, lng: selectedMarker.lng }}
                      pixelOffset={selectedAnchor ? [0, -4] : [0, -40]}
                      onCloseClick={() => {
                        setSelectedMarker(null);
                        setSelectedAnchor(null);
                      }}
                    >
                      <div className="p-1.5 max-w-[260px] text-[#1E1A24] space-y-1.5 font-sans">
                        <div className="text-[11px] font-semibold text-[#5B2A86]">
                          {selectedMarker.source}
                          {selectedMarker.distanceKm > 0 ? ` · ${selectedMarker.distanceKm.toFixed(1)} km` : ''}
                        </div>
                        <div className="font-bold text-sm leading-snug text-[#1E1A24]">
                          {selectedMarker.name}
                        </div>
                        <div className="text-xs text-[#6B6475] leading-relaxed">
                          {selectedMarker.address}
                        </div>
                        {selectedMarker.hours && (
                          <div className="text-[11px] text-[#4A4453]">{selectedMarker.hours}</div>
                        )}
                        <div className="pt-1 flex flex-wrap items-center gap-3">
                          {selectedMarker.phone && (
                            <a
                              href={`tel:${selectedMarker.phone.split('/')[0].trim()}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F3EEF9] text-[#5B2A86] px-2.5 py-1 text-xs font-bold hover:bg-[#E4D9F2]"
                            >
                              <PhoneCall className="w-3 h-3" />
                              Call
                            </a>
                          )}
                          <a
                            href={
                              selectedMarker.googleMapsUri ||
                              `https://www.google.com/maps/dir/?api=1&destination=${selectedMarker.lat},${selectedMarker.lng}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#5B2A86] text-white px-2.5 py-1 text-xs font-bold hover:bg-[#451E68]"
                          >
                            Directions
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

          <div className="flex sm:hidden flex-wrap items-center gap-4 text-xs text-[#6B6475]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5B2A86]" />
              Verified office
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1E1A24]" />
              Nearby place
            </span>
          </div>
        </section>

        {/* AI Maps Grounding Bar */}
        <section className="rounded-[24px] bg-white border border-[#E4D9F2]/80 p-4 sm:p-5 space-y-3 shadow-[0_2px_10px_rgba(30,26,36,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#5B2A86]" />
                Map Guide
              </h2>
              <p className="text-xs text-[#6B6475]">
                Find police bond, bail, LC or legal aid nearby.
              </p>
            </div>
          </div>

          <form onSubmit={handleAskMapGuide} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={aiGuideQuery}
              onChange={(e) => setAiGuideQuery(e.target.value)}
              placeholder="Ask about legal aid, police bond or courts nearby..."
              className="flex-1 rounded-xl border border-[#E4D9F2] bg-[#FAF8FD] px-3.5 py-2.5 text-sm outline-none focus:border-[#5B2A86]"
            />
            <button
              type="submit"
              disabled={aiGuideLoading || !aiGuideQuery.trim()}
              className="rounded-xl bg-[#5B2A86] hover:bg-[#451E68] disabled:opacity-50 text-white px-5 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {aiGuideLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MapPin className="w-3.5 h-3.5" />
              )}
              Ask
            </button>
          </form>

          {aiGuideError && (
            <div className="rounded-xl bg-[#FDF1EF] text-[#8A1F11] px-3.5 py-2 text-xs font-semibold">
              {aiGuideError}
            </div>
          )}

          {aiGuideResult && (
            <div className="rounded-2xl bg-[#FAF8FD] border border-[#E4D9F2] p-4 space-y-3">
              <div className="text-xs sm:text-sm text-[#2A2433] whitespace-pre-line leading-relaxed">
                {aiGuideResult.summary}
              </div>
              {aiGuideResult.mapLinks.length > 0 && (
                <div className="pt-2 border-t border-[#E4D9F2] grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {aiGuideResult.mapLinks.map((ml, idx) => (
                    <a
                      key={idx}
                      href={ml.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl bg-white border border-[#E4D9F2] hover:border-[#5B2A86] px-3 py-2 text-xs flex items-start justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#1E1A24] truncate">{ml.title}</div>
                        {ml.snippets?.[0] && (
                          <div className="text-[11px] text-[#6B6475] line-clamp-1 mt-0.5">
                            {ml.snippets[0]}
                          </div>
                        )}
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-[#5B2A86] shrink-0 mt-0.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Split Results: Verified Institutions vs Google Maps Places */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Verified Registry */}
          <section className="rounded-2xl bg-white border border-[#E4D9F2]/80 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#5B2A86]" />
                Verified offices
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
                  onMouseEnter={() => setHoveredMarkerId(inst.id)}
                  onMouseLeave={() => setHoveredMarkerId(null)}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    selectedMarker?.id === inst.id
                      ? 'border-[#5B2A86] bg-[#F3EEF9]/60'
                      : 'border-[#E4D9F2]/70 bg-[#FAF8FD] hover:border-[#5B2A86]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold text-[#2E7D4F]">
                        Verified · {inst.type}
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
                    <a href={directionsUrl(inst)} target="_blank" rel="noopener noreferrer"
                      className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-[#5B2A86] hover:underline">
                      <Navigation className="h-3 w-3" /> Directions
                    </a>
                    <button type="button" onClick={() => focusPlaceOnMap(inst)}
                      className="text-xs font-bold text-[#5B2A86] hover:underline cursor-pointer">Show</button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Nearby places */}
          <section className="rounded-2xl bg-white border border-[#E4D9F2]/80 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-[#1E1A24] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#1E1A24]" />
                Nearby places
              </h2>
              <span className="text-xs font-semibold text-[#6B6475] tabular-nums">
                {googlePlaces.length} places
              </span>
            </div>

            {googlePlaces.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4D9F2] p-6 text-center text-xs text-[#6B6475] space-y-2">
                <Gavel className="w-6 h-6 mx-auto text-[#5B2A86]" />
                <p>
                  Search or move the map to find places.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {googlePlaces.map((p) => (
                  <div
                    key={p.id}
                    onMouseEnter={() => setHoveredMarkerId(p.id)}
                    onMouseLeave={() => setHoveredMarkerId(null)}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      selectedMarker?.id === p.id
                        ? 'border-[#1E1A24] bg-[#F3EEF9]/40'
                        : 'border-[#E4D9F2]/70 bg-white hover:border-[#1E1A24]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold text-[#6B6475]">
                          Nearby · {p.type}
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
                      <a href={directionsUrl(p)} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#5B2A86] hover:underline">
                        <Navigation className="w-3 h-3" /> Directions
                      </a>
                      <button type="button" onClick={() => focusPlaceOnMap(p)}
                        className="ml-auto text-xs font-bold text-[#1E1A24] hover:text-[#5B2A86] hover:underline cursor-pointer">Show</button>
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
