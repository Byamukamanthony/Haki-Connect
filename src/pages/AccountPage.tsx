import React, { useCallback, useEffect, useState } from 'react';
import type { AuthUser, CaseItem } from '../types';

interface AccountPageProps {
  mode: 'cases' | 'login' | 'signup';
  onNavigate: (path: string) => void;
}

export default function AccountPage({ mode, onNavigate }: AccountPageProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAccountState = useCallback(async () => {
    setCheckingAuth(true);
    try {
      const meRes = await fetch('/api/auth/me');
      const meData = (await meRes.json()) as { user: AuthUser | null };
      setUser(meData.user);
      if (meData.user) {
        const casesRes = await fetch('/api/cases');
        if (casesRes.ok) {
          const casesData = (await casesRes.json()) as { cases: CaseItem[] };
          setCases(casesData.cases || []);
        }
      } else {
        setCases([]);
      }
    } catch {
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    setError('');
    void loadAccountState();
  }, [mode, loadAccountState]);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not log in.');
        return;
      }
      setUsername('');
      setPassword('');
      await loadAccountState();
      onNavigate('/account/cases/');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password1: password, password2 }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Could not create account.');
        return;
      }
      setUsername('');
      setPassword('');
      setPassword2('');
      await loadAccountState();
      onNavigate('/account/cases/');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setCases([]);
    onNavigate('/account/login/');
  };

  const renderContent = () => {
    if (checkingAuth) {
      return (
        <div className="box">
          <h2>Loading...</h2>
          <p>Checking your account.</p>
        </div>
      );
    }

    if (mode === 'signup') {
      return (
        <div className="box">
          <h2>Create your account</h2>
          <p>Save your reports and follow your cases in one place.</p>
          {error && <div className="err">{error}</div>}
          <form onSubmit={handleSignup}>
            <label htmlFor="id_username">Username</label>
            <input
              type="text"
              name="username"
              id="id_username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
            <label htmlFor="id_password1">Password</label>
            <input
              type="password"
              name="password1"
              id="id_password1"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="help">At least 8 characters. Not too simple.</div>
            <label htmlFor="id_password2">Confirm password</label>
            <input
              type="password"
              name="password2"
              id="id_password2"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              required
            />
            <button type="submit" disabled={submitting}>
              {submitting ? 'Creating account...' : 'Create account'}
            </button>
          </form>
          <p style={{ marginTop: '18px' }}>
            Already have an account?{' '}
            <a href="/account/login/" onClick={(e) => handleNav(e, '/account/login/')}>
              Log in
            </a>
          </p>
        </div>
      );
    }

    if (mode === 'login' || !user) {
      return (
        <div className="box">
          <h2>Log in</h2>
          <p>Welcome back. Log in to see your cases.</p>
          {error && <div className="err">{error}</div>}
          <form onSubmit={handleLogin}>
            <label htmlFor="id_username">Username</label>
            <input
              type="text"
              name="username"
              id="id_username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
            <label htmlFor="id_password">Password</label>
            <input
              type="password"
              name="password"
              id="id_password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="submit" disabled={submitting}>
              {submitting ? 'Logging in...' : 'Log in'}
            </button>
          </form>
          <p style={{ marginTop: '18px' }}>
            New here?{' '}
            <a href="/account/signup/" onClick={(e) => handleNav(e, '/account/signup/')}>
              Create an account
            </a>
          </p>
        </div>
      );
    }

    return (
      <div className="box box-wide">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <h2>My cases</h2>
            <p style={{ margin: 0 }}>Signed in as {user.username}</p>
          </div>
          <button type="button" className="secondary" onClick={handleLogout}>
            Log out
          </button>
        </div>

        {cases.length === 0 ? (
          <div style={{ marginTop: '18px' }}>
            <p>You have not reported any cases yet.</p>
            <a
              href="/report/"
              onClick={(e) => handleNav(e, '/report/')}
              style={{ fontWeight: 'bold' }}
            >
              Report a case &rarr;
            </a>
          </div>
        ) : (
          <div style={{ marginTop: '16px' }}>
            {cases.map((c) => (
              <div className="case" key={c.id}>
                <span className="lvl">{c.councilLevel}</span>
                <div className="num">
                  {c.caseNumber} &middot; {c.disputeType}
                </div>
                <div className="meta">
                  {c.place} &middot; {c.status}
                </div>
                {c.description && <div className="meta">{c.description}</div>}
                <div className="meta">
                  {new Date(c.createdAt).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="page-account">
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
      {renderContent()}
    </div>
  );
}
