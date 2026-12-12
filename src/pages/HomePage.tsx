import React, { useEffect, useState } from 'react';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

export default function HomePage({ onNavigate }: HomePageProps) {
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem('hakiWelcomed');
    } catch {
      return false;
    }
  });
  const [fading, setFading] = useState(false);

  const hideWelcome = () => {
    setFading(true);
    try {
      sessionStorage.setItem('hakiWelcomed', '1');
    } catch {
      // ignore storage errors
    }
    setTimeout(() => {
      setShowWelcome(false);
    }, 600);
  };

  useEffect(() => {
    if (!showWelcome) return;
    const timer = setTimeout(hideWelcome, 4000);
    return () => clearTimeout(timer);
  }, [showWelcome]);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="page-home">
      {showWelcome && (
        <div id="welcome" style={{ opacity: fading ? 0 : 1 }}>
          <img
            src="/static/pwa/logo.png"
            alt="HakiConnect - Justice closer to home"
            referrerPolicy="no-referrer"
          />
          <p>Know your rights. Ask in your language. Find help near you.</p>
          <button type="button" onClick={hideWelcome}>
            Get started
          </button>
        </div>
      )}

      <header>
        <h1>HAKICONNECT</h1>
        <nav>
          <a href="/" onClick={(e) => handleNav(e, '/')}>
            Home
          </a>
          <a href="/ask/" onClick={(e) => handleNav(e, '/ask/')}>
            Ask a question
          </a>
          <a href="/find/" onClick={(e) => handleNav(e, '/find/')}>
            Find help
          </a>
          <a href="/report/" onClick={(e) => handleNav(e, '/report/')}>
            Report a case
          </a>
          <a href="/account/cases/" onClick={(e) => handleNav(e, '/account/cases/')}>
            My cases
          </a>
        </nav>
      </header>

      <section className="hero">
        <h2>Justice closer to home</h2>
        <p>Know your rights, ask legal questions in your language, and find help near you.</p>
        <a className="btn" href="/ask/" onClick={(e) => handleNav(e, '/ask/')}>
          Ask a legal question
        </a>
        <a className="btn light" href="/find/" onClick={(e) => handleNav(e, '/find/')}>
          Find help near me
        </a>
      </section>

      <section className="pillars">
        <div className="card">
          <h3>Know your law</h3>
          <p>Laws and by-laws explained simply, in your language.</p>
        </div>
        <div className="card">
          <h3>Find help near you</h3>
          <p>Your LC, police, court or a lawyer close to home.</p>
        </div>
        <div className="card">
          <h3>Report and track</h3>
          <p>Report disputes to LC courts and follow progress.</p>
        </div>
        <div className="card">
          <h3>Emergencies and rights</h3>
          <p>What to do after an accident or fire, and your patient rights.</p>
        </div>
        <div className="card">
          <h3>Justice in detention</h3>
          <p>Bail explained and families kept informed.</p>
        </div>
      </section>

      <footer>HakiConnect &middot; Justice closer to home &middot; SMS and USSD coming soon</footer>
    </div>
  );
}
