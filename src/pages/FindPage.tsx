import React, { useEffect, useRef, useState } from 'react';

interface FindPageProps {
  onNavigate: (path: string) => void;
}

interface NearbyPlace {
  name: string;
  type: string;
  lat: number;
  lng: number;
  d: number;
}

const NAMES: Record<string, string> = {
  police: 'Police station',
  courthouse: 'Court',
  hospital: 'Hospital',
  clinic: 'Health centre',
  townhall: 'Local government office',
};

function km(a: number, b: number, c: number, d: number): number {
  const R = 6371;
  const x = ((c - a) * Math.PI) / 180;
  const y = ((d - b) * Math.PI) / 180;
  const h =
    Math.pow(Math.sin(x / 2), 2) +
    Math.cos((a * Math.PI) / 180) * Math.cos((c * Math.PI) / 180) * Math.pow(Math.sin(y / 2), 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function getPlaces(query: string) {
  const urls = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  for (const base of urls) {
    try {
      const r = await fetch(`${base}?data=${encodeURIComponent(query)}`);
      if (!r.ok) continue;
      return await r.json();
    } catch {
      // try next mirror
    }
  }
  throw new Error('Overpass unavailable');
}

export default function FindPage({ onNavigate }: FindPageProps) {
  const [status, setStatus] = useState('');
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [fallbackCoords, setFallbackCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [emptySearch, setEmptySearch] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layerRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;
    const initMap = () => {
      if (cancelled || !mapContainerRef.current || !window.L || mapRef.current) return;
      const L = window.L;
      const map = L.map(mapContainerRef.current).setView([0.3476, 32.5825], 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);
      const layer = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerRef.current = layer;
    };

    if (window.L) {
      initMap();
    } else {
      const timer = setInterval(() => {
        if (window.L) {
          clearInterval(timer);
          initMap();
        }
      }, 150);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
    };
  }, []);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleBack = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (window.history.length > 1) {
      window.history.back();
    } else {
      onNavigate('/');
    }
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setStatus('Your phone does not support location.');
      return;
    }
    setStatus('Finding your location...');
    setPlaces([]);
    setFallbackCoords(null);
    setEmptySearch(false);

    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const lat = p.coords.latitude;
        const lng = p.coords.longitude;
        const L = window.L;
        if (L && mapRef.current && layerRef.current) {
          mapRef.current.setView([lat, lng], 14);
          layerRef.current.clearLayers();
          L.circleMarker([lat, lng], { radius: 9, color: '#5B2A86', fillOpacity: 0.9 })
            .addTo(layerRef.current)
            .bindPopup('You are here');
        }
        setStatus('Searching for help near you...');
        const f = `["amenity"~"police|courthouse|hospital|clinic|townhall"](around:5000,${lat},${lng})`;
        const q = `[out:json][timeout:25];(node${f};way${f};);out center 40;`;
        try {
          const d = await getPlaces(q);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const items: NearbyPlace[] = (d.elements || [])
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((e: any) => {
              const la = e.lat || e.center?.lat;
              const lo = e.lon || e.center?.lon;
              const amenity = e.tags?.amenity || 'police';
              return {
                name: (e.tags && e.tags.name) || NAMES[amenity] || amenity,
                type: NAMES[amenity] || amenity,
                lat: la,
                lng: lo,
                d: km(lat, lng, la, lo),
              };
            })
            .filter((x: NearbyPlace) => typeof x.lat === 'number' && typeof x.lng === 'number')
            .sort((a: NearbyPlace, b: NearbyPlace) => a.d - b.d)
            .slice(0, 15);

          if (L && layerRef.current) {
            items.forEach((i) => {
              L.marker([i.lat, i.lng])
                .addTo(layerRef.current)
                .bindPopup(`<b>${i.name}</b><br>${i.type}`);
            });
          }
          setPlaces(items);
          setEmptySearch(items.length === 0);
          setStatus(items.length ? `${items.length} places found near you.` : '');
        } catch {
          setStatus('Tap to see places near you on Google Maps:');
          setFallbackCoords({ lat, lng });
        }
      },
      () => {
        setStatus('Please allow location access, then try again.');
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  return (
    <div className="page-find">
      <header>
        <h1>HAKICONNECT</h1>
        <a href="/" onClick={(e) => handleNav(e, '/')}>
          Home
        </a>
        <a href="/ask/" onClick={(e) => handleNav(e, '/ask/')}>
          Ask
        </a>
        <a href="/report/" onClick={(e) => handleNav(e, '/report/')}>
          Report
        </a>
      </header>

      <main>
        <h2>Find help near me</h2>
        <p>Find the nearest police, court, health centre or local government office.</p>
        <button type="button" className="btn" onClick={locate}>
          &#128205; Use my location
        </button>
        <div id="status">{status}</div>
        <div id="map" ref={mapContainerRef} />
        <div id="list">
          {places.map((i, idx) => (
            <div className="place" key={`${i.name}-${idx}`}>
              <b>{i.name}</b>
              <br />
              <small>
                {i.type} &middot; {i.d.toFixed(1)} km away
              </small>
              <br />
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/maps/dir/?api=1&destination=${i.lat},${i.lng}`}
              >
                Directions &rarr;
              </a>
            </div>
          ))}
          {emptySearch && <p>No places found within 5 km. Try the helplines below.</p>}
          {fallbackCoords &&
            [
              ['Police stations', 'police station'],
              ['Courts', 'court'],
              ['Health centres', 'hospital'],
              ['Local government offices', 'sub county office'],
            ].map((x) => (
              <div className="place" key={x[0]}>
                <b>{x[0]}</b>
                <br />
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.google.com/maps/search/${encodeURIComponent(x[1])}/@${fallbackCoords.lat},${fallbackCoords.lng},15z`}
                >
                  Show near me &rarr;
                </a>
              </div>
            ))}
        </div>

        <h2>Free helplines</h2>
        <div className="line">
          <span>
            <b>Police emergency</b>
          </span>
          <a href="tel:999">Call 999</a>
        </div>
        <div className="line">
          <span>
            <b>Police (also)</b>
          </span>
          <a href="tel:112">Call 112</a>
        </div>
        <div className="line">
          <span>
            <b>Sauti 116</b>
            <br />
            <small>Children and gender-based violence, 24/7</small>
          </span>
          <a href="tel:116">Call 116</a>
        </div>
        <div className="line">
          <span>
            <b>FIDA Uganda</b>
            <br />
            <small>Women lawyers, legal help</small>
          </span>
          <a href="tel:0800111511">Call</a>
        </div>
        <div className="line">
          <span>
            <b>LASPNET legal aid</b>
          </span>
          <a href="tel:0800100155">Call</a>
        </div>
        <div className="line">
          <span>
            <b>Mental Health Uganda</b>
          </span>
          <a href="tel:0800212121">Call</a>
        </div>
        <p style={{ fontSize: '13px', color: '#4A4453' }}>
          Map data &copy; OpenStreetMap contributors. Some places may be missing or out of date.
        </p>
      </main>

      <a
        id="hkback"
        href="/"
        onClick={handleBack}
        style={{
          position: 'fixed',
          right: '14px',
          top: '14px',
          zIndex: 9999,
          background: '#fff',
          color: '#5B2A86',
          textDecoration: 'none',
          fontFamily: 'Arial',
          fontSize: '15px',
          fontWeight: 'bold',
          padding: '8px 14px',
          borderRadius: '24px',
        }}
      >
        &larr; Back
      </a>
    </div>
  );
}
