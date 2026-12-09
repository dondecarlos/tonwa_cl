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
    fetch('/api/auth/status', { cache: 'no-store' })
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
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
        <div className="text-center space-y-2">
          <div className="text-sm font-semibold tracking-tight">Tonwa Gym</div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Verificando sesión...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLogin={(u) => setUser(u)} />;
  }

  return <DashboardPage user={user} onLogout={handleLogout} />;
}
