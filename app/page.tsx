'use client';

import { useState } from 'react';
import LoginPage from '@/components/LoginPage';
import DashboardPage from '@/components/DashboardPage';

export default function Home() {
  const [logged, setLogged] = useState(false);

  return (
    <main className="min-h-screen bg-white dark:bg-slate-900 transition-colors">
      {!logged ? (
        <LoginPage onLogin={() => setLogged(true)} />
      ) : (
        <DashboardPage onLogout={() => setLogged(false)} />
      )}
    </main>
  );
}
