'use client';

import { useEffect, useState } from 'react';
import LoginPage from '@/components/LoginPage';
import DashboardPage from '@/components/DashboardPage';
import type { AuthUser } from '@/lib/auth';

export default function Home() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/status')
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = await res.json();
        if (active && data?.authenticated && data?.user) {
          setUser(data.user as AuthUser);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setUser(null);
  };

  if (checking) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-white dark:bg-slate-900 transition-colors">
        <div className="text-gray-500 dark:text-gray-400 text-sm">Verificando sesión...</div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white dark:bg-slate-900 transition-colors">
      {!user ? (
        <LoginPage onLogin={(loggedUser) => setUser(loggedUser)} />
      ) : (
        <DashboardPage user={user} onLogout={handleLogout} />
      )}
    </main>
  );
}
