import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS, type TranslationBundle } from '../i18n';
import {
  auth,
  signOutFirebase,
  subscribeFirebaseAuth,
  syncUserProfileToFirestore,
} from '../firebase';
import type { AppLanguage, AuthUser, NotificationItem } from '../types';
import {
  clearClientSessionToken,
  setClientSessionToken,
} from '../utils/sessionToken';

interface AppContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  language: AppLanguage;
  t: TranslationBundle;
  notifications: NotificationItem[];
  unreadCount: number;
  refreshAuth: () => Promise<void>;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  logout: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  errorModalOpen: boolean;
  setErrorModalOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('hakiPreferredLanguage');
      if (saved === 'Luganda' || saved === 'Kiswahili' || saved === 'English') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'English';
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [errorModalOpen, setErrorModalOpen] = useState(false);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      let data = (await res.json()) as { user: AuthUser | null };

      if (!data.user && auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          const syncRes = await fetch('/api/auth/firebase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          });
          if (syncRes.ok) {
            const syncData = (await syncRes.json()) as {
              user?: AuthUser;
              sessionToken?: string;
            };
            if (syncData.sessionToken) setClientSessionToken(syncData.sessionToken);
            if (syncData.user) {
              data = { user: syncData.user };
              await syncUserProfileToFirestore(syncData.user);
            }
          }
        } catch {
          // ignore
        }
      }

      if (!data.user && !auth.currentUser) {
        clearClientSessionToken();
      }

      setUser(data.user);
      if (data.user) {
        if (
          data.user.preferredLanguage === 'English' ||
          data.user.preferredLanguage === 'Luganda' ||
          data.user.preferredLanguage === 'Kiswahili'
        ) {
          setLanguageState(data.user.preferredLanguage);
          try {
            localStorage.setItem('hakiPreferredLanguage', data.user.preferredLanguage);
          } catch {
            // ignore
          }
        }
        const savedRes = await fetch('/api/saved');
        if (savedRes.ok) {
          const savedData = (await savedRes.json()) as { notifications?: NotificationItem[] };
          setNotifications(savedData.notifications || []);
        }
      } else {
        setNotifications([]);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
    const unsub = subscribeFirebaseAuth(async (fbUser) => {
      if (fbUser) {
        try {
          const meRes = await fetch('/api/auth/me');
          const meData = (await meRes.json()) as { user: AuthUser | null };
          if (!meData.user) {
            const idToken = await fbUser.getIdToken();
            const syncRes = await fetch('/api/auth/firebase', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken }),
            });
            if (syncRes.ok) {
              const syncData = (await syncRes.json()) as {
                user?: AuthUser;
                sessionToken?: string;
              };
              if (syncData.sessionToken) setClientSessionToken(syncData.sessionToken);
              if (syncData.user) {
                await syncUserProfileToFirestore(syncData.user);
                await refreshAuth();
              }
            }
          }
        } catch {
          // ignore silent background sync errors
        }
      }
    });
    return unsub;
  }, [refreshAuth]);

  const setLanguage = useCallback(
    async (lang: AppLanguage) => {
      setLanguageState(lang);
      try {
        localStorage.setItem('hakiPreferredLanguage', lang);
        sessionStorage.setItem('hakiChatLanguage', lang);
      } catch {
        // ignore
      }
      if (user) {
        try {
          const res = await fetch('/api/auth/profile', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ preferredLanguage: lang }),
          });
          if (res.ok) {
            const data = (await res.json()) as { user: AuthUser };
            setUser(data.user);
            if (auth.currentUser) {
              await syncUserProfileToFirestore(data.user);
            }
          }
        } catch {
          // ignore
        }
      }
    },
    [user]
  );

  const logout = useCallback(async () => {
    clearClientSessionToken();
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error during logout
    }
    await signOutFirebase().catch(() => undefined);
    setUser(null);
    setNotifications([]);
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
    } catch {
      // ignore transient network failure when marking notification read
    }
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        language,
        t: TRANSLATIONS[language],
        notifications,
        unreadCount,
        refreshAuth,
        setLanguage,
        logout,
        markNotificationRead,
        errorModalOpen,
        setErrorModalOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
