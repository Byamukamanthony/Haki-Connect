const SESSION_TOKEN_KEY = 'haki_session_token';

export function getClientSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setClientSessionToken(token: string | undefined | null): void {
  if (!token) return;
  try {
    localStorage.setItem(SESSION_TOKEN_KEY, token);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function clearClientSessionToken(): void {
  try {
    localStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // ignore
  }
}

let interceptorInstalled = false;

export function installAuthFetchInterceptor(): void {
  if (interceptorInstalled || typeof window === 'undefined') return;
  interceptorInstalled = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const isSameOriginApi =
      rawUrl.startsWith('/api/') ||
      rawUrl.startsWith(`${window.location.origin}/api/`);

    if (!isSameOriginApi) {
      return originalFetch(input, init);
    }

    const token = getClientSessionToken();
    if (!token) {
      return originalFetch(input, init);
    }

    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined)
    );
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    return originalFetch(input, {
      ...init,
      headers,
      credentials: init?.credentials ?? 'same-origin',
    });
  };
}
