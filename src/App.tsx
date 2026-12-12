import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AppProvider } from './context/AppContext';
const AccountPage = lazy(() => import('./pages/AccountPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const AskPage = lazy(() => import('./pages/AskPage'));
const DirectoryPage = lazy(() => import('./pages/DirectoryPage'));
const FindPage = lazy(() => import('./pages/FindPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const LawsPage = lazy(() => import('./pages/LawsPage'));
const PortalPage = lazy(() => import('./pages/PortalPage'));
const ReportPage = lazy(() => import('./pages/ReportPage'));
const SupportPage = lazy(() => import('./pages/SupportPage'));

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F3EEF9] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white border border-[#E4D9F2] p-6 text-center space-y-3">
            <h1 className="font-display font-bold text-xl text-[#5B2A86]">
              HakiConnect Recovered From an Error
            </h1>
            <p className="text-xs text-[#6B6475]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="rounded-full bg-[#5B2A86] text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RouterView({ quotaExceeded }: { quotaExceeded: boolean }) {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const target = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setPathname(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const norm = pathname.endsWith('/') ? pathname : `${pathname}/`;

  if (norm === '/' || norm === '//') {
    return <HomePage onNavigate={navigate} />;
  }
  if (norm.startsWith('/ask/')) {
    return <AskPage onNavigate={navigate} />;
  }
  if (norm.startsWith('/directory/')) {
    return <DirectoryPage onNavigate={navigate} />;
  }
  if (norm.startsWith('/find/')) {
    return <FindPage onNavigate={navigate} quotaExceeded={quotaExceeded} />;
  }
  if (norm.startsWith('/support/')) {
    return <SupportPage onNavigate={navigate} />;
  }
  if (norm.startsWith('/report/')) {
    return <ReportPage onNavigate={navigate} quotaExceeded={quotaExceeded} />;
  }
  if (norm.startsWith('/laws/')) {
    return <LawsPage onNavigate={navigate} />;
  }
  if (norm.startsWith('/portal/')) {
    return <PortalPage onNavigate={navigate} />;
  }
  if (norm.startsWith('/admin/')) {
    return <AdminPage onNavigate={navigate} />;
  }
  if (norm.startsWith('/account/login/')) {
    return <AccountPage mode="login" onNavigate={navigate} />;
  }
  if (norm.startsWith('/account/signup/')) {
    return <AccountPage mode="signup" onNavigate={navigate} />;
  }
  if (norm.startsWith('/account/')) {
    return <AccountPage mode="cases" onNavigate={navigate} />;
  }

  return <HomePage onNavigate={navigate} />;
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <ErrorBoundary>
      <AppProvider>
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account. OpenStreetMap &amp; verified Ugandan
              institutions remain available below.
            </span>
          </div>
        )}
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#F3EEF9] text-[#5B2A86] text-sm font-semibold">
              Loading HakiConnect…
            </div>
          }
        >
          <RouterView quotaExceeded={quotaExceeded} />
        </Suspense>
      </AppProvider>
    </ErrorBoundary>
  );
}
