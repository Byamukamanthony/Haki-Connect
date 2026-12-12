import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { CaseItem } from '../types';

interface ReportPageProps {
  onNavigate: (path: string) => void;
}

const DISPUTE_TYPES = [
  { value: 'Land', icon: '🏡', label: 'Land' },
  { value: 'Family', icon: '👪', label: 'Family' },
  { value: 'Money or debt', icon: '💰', label: 'Money / debt' },
  { value: 'Theft', icon: '🔓', label: 'Theft' },
  { value: 'Violence', icon: '⚠️', label: 'Violence' },
  { value: 'Other', icon: '❓', label: 'Other' },
];

export default function ReportPage({ onNavigate }: ReportPageProps) {
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [place, setPlace] = useState('');
  const [placeDisplay, setPlaceDisplay] = useState('No location chosen yet.');
  const [disputeType, setDisputeType] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedCase, setSubmittedCase] = useState<CaseItem | null>(null);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markerRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recRef = useRef<any>(null);

  const setPoint = useCallback((nextLat: number, nextLng: number) => {
    const latStr = nextLat.toFixed(6);
    const lngStr = nextLng.toFixed(6);
    setLat(latStr);
    setLng(lngStr);

    const L = window.L;
    if (L && mapRef.current) {
      if (markerRef.current) {
        markerRef.current.setLatLng([nextLat, nextLng]);
      } else {
        const marker = L.marker([nextLat, nextLng], { draggable: true }).addTo(mapRef.current);
        marker.on('dragend', () => {
          const p = marker.getLatLng();
          setPoint(p.lat, p.lng);
        });
        markerRef.current = marker;
      }
      mapRef.current.setView([nextLat, nextLng], 16);
    }

    setPlaceDisplay('Finding the place name...');
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=en&lat=${nextLat}&lon=${nextLng}`
    )
      .then((r) => r.json())
      .then((data) => {
        const a = data.address || {};
        const parts = [
          a.village || a.hamlet || a.neighbourhood || a.suburb,
          a.town || a.city || a.municipality,
          a.county || a.state_district,
          a.state || a.region,
        ].filter(Boolean);
        const name = parts.length ? parts.join(', ') : data.display_name || 'Location chosen';
        setPlaceDisplay(`📍 ${name}`);
        setPlace(name);
      })
      .catch(() => {
        const name = `Location ${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}`;
        setPlaceDisplay(`📍 ${name}`);
        setPlace(name);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const initMap = () => {
      if (cancelled || !mapContainerRef.current || !window.L || mapRef.current) return;
      const L = window.L;
      const map = L.map(mapContainerRef.current).setView([0.3476, 32.5825], 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      map.on('click', (e: any) => {
        setPoint(e.latlng.lat, e.latlng.lng);
      });
      mapRef.current = map;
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
        markerRef.current = null;
      }
    };
  }, [setPoint]);

  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechSupported(false);
      return;
    }
    const rec = new Recognition();
    rec.lang = 'en-UG';
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recRef.current = rec;
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore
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

  const handleLocate = () => {
    if (!navigator.geolocation) {
      setPlaceDisplay('Your phone or browser cannot share location. Please tap the map instead.');
      return;
    }
    setPlaceDisplay('Getting your location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => setPoint(pos.coords.latitude, pos.coords.longitude),
      () =>
        setPlaceDisplay('Location was not allowed. Please tap the map to place the pin.'),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const toggleMic = () => {
    if (!recRef.current) return;
    if (listening) {
      recRef.current.stop();
    } else {
      recRef.current.start();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problems: string[] = [];
    if (!lat) problems.push('choose your location');
    if (!disputeType) problems.push('choose the type of problem');
    if (!consent) problems.push('tick the agreement box');
    if (problems.length > 0) {
      setError(`Please ${problems.join(', ')}.`);
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat,
          lng,
          place,
          dispute_type: disputeType,
          description,
          phone,
          consent,
        }),
      });
      const data = (await res.json()) as { caseItem?: CaseItem; error?: string };
      if (!res.ok || !data.caseItem) {
        setError(data.error || 'Could not send your report right now.');
        return;
      }
      setSubmittedCase(data.caseItem);
      window.scrollTo(0, 0);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-report">
      <header>
        <h1>
          <a href="/" style={{ margin: 0 }} onClick={(e) => handleNav(e, '/')}>
            HAKICONNECT
          </a>
        </h1>
        <nav>
          <a href="/" onClick={(e) => handleNav(e, '/')}>
            Home
          </a>
          <a href="/ask/" onClick={(e) => handleNav(e, '/ask/')}>
            Ask
          </a>
          <a href="/report/" onClick={(e) => handleNav(e, '/report/')}>
            Report
          </a>
        </nav>
      </header>

      <main>
        <h2>Report a case</h2>
        <p>Tell us where you are and what happened. We will send it to the right Local Council.</p>

        {submittedCase && (
          <div className="done">
            <b>Report received — Case {submittedCase.caseNumber}</b>
            <br />
            Sent to <b>{submittedCase.councilLevel}</b> near {submittedCase.place}.
            <br />
            Problem: {submittedCase.disputeType}.{' '}
            <a
              href="/account/cases/"
              onClick={(e) => handleNav(e, '/account/cases/')}
              style={{ color: '#5B2A86', fontWeight: 'bold' }}
            >
              Track your case in My cases &rarr;
            </a>
          </div>
        )}

        <form id="reportform" onSubmit={handleSubmit}>
          <div className="step">1. Where are you?</div>
          <button type="button" className="bigbtn" id="locate" onClick={handleLocate}>
            📍 Use my location
          </button>
          <div className="hint">
            Or tap the map to place the pin. You can drag the pin to the exact spot.
          </div>
          <div id="map" ref={mapContainerRef} />
          <div className="place" id="placebox">
            {placeDisplay}
          </div>

          <div className="step">2. What is the problem?</div>
          <div className="types">
            {DISPUTE_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`type ${disputeType === t.value ? 'chosen' : ''}`}
                data-type={t.value}
                onClick={() => setDisputeType(t.value)}
              >
                <span className="icon">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>

          <div className="step">3. Tell us what happened (you can speak)</div>
          <div className="row">
            <textarea
              name="description"
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Press 🎤 and speak, or type here..."
            />
            {speechSupported && (
              <button
                type="button"
                className={`mic ${listening ? 'listening' : ''}`}
                id="micbtn"
                title="Speak"
                onClick={toggleMic}
              >
                {listening ? '⏹' : '🎤'}
              </button>
            )}
          </div>

          <div className="step">4. Your phone number</div>
          <input
            type="tel"
            name="phone"
            id="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="07XX XXX XXX"
          />

          <label className="consent">
            <input
              type="checkbox"
              name="consent"
              id="consent"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              I agree that HakiConnect may share this report with my Local Council court to help
              solve my case.
            </span>
          </label>

          <div className="error" id="error">
            {error}
          </div>

          <button
            type="submit"
            className="bigbtn"
            style={{ marginTop: '16px' }}
            disabled={submitting}
          >
            {submitting ? 'Sending...' : 'Send my report'}
          </button>
        </form>
      </main>

      <a
        id="hkback"
        href="/"
        onClick={handleBack}
        style={{
          position: 'fixed',
          left: '14px',
          bottom: '18px',
          zIndex: 9999,
          background: '#5B2A86',
          color: '#fff',
          textDecoration: 'none',
          fontFamily: 'Arial',
          fontSize: '15px',
          padding: '10px 16px',
          borderRadius: '24px',
          boxShadow: '0 2px 8px rgba(0,0,0,.25)',
        }}
      >
        &larr; Back
      </a>
    </div>
  );
}
