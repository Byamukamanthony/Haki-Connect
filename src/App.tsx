import { useCallback, useEffect, useState } from 'react';
import AccountPage from './pages/AccountPage';
import AskPage from './pages/AskPage';
import FindPage from './pages/FindPage';
import HomePage from './pages/HomePage';
import ReportPage from './pages/ReportPage';

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

const TITLES: Record<string, string> = {
  '/': 'HakiConnect | Justice closer to home',
  '/ask/': 'Ask a legal question | HakiConnect',
  '/find/': 'Find help near me | HakiConnect',
  '/report/': 'Report a case | HakiConnect',
  '/account/cases/': 'My cases | HakiConnect',
  '/account/login/': 'Log in | HakiConnect',
  '/account/signup/': 'Create account | HakiConnect',
};

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPop = () => {
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.title = TITLES[path] || 'HakiConnect | Justice closer to home';
  }, [path]);

  const navigate = useCallback((nextPath: string) => {
    const normalized = normalizePath(nextPath);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPath(normalized);
    window.scrollTo(0, 0);
  }, []);

  if (path === '/ask/') {
    return <AskPage onNavigate={navigate} />;
  }
  if (path === '/find/') {
    return <FindPage onNavigate={navigate} />;
  }
  if (path === '/report/') {
    return <ReportPage onNavigate={navigate} />;
  }
  if (path === '/account/signup/') {
    return <AccountPage mode="signup" onNavigate={navigate} />;
  }
  if (path === '/account/login/') {
    return <AccountPage mode="login" onNavigate={navigate} />;
  }
  if (path === '/account/cases/') {
    return <AccountPage mode="cases" onNavigate={navigate} />;
  }

  return <HomePage onNavigate={navigate} />;
}
