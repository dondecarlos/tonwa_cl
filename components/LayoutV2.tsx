'use client';

import { useState, useEffect, ReactNode } from 'react';
import Sidebar from '@/components/Sidebar';
import ThemeToggle from '@/components/ThemeToggle';
import { useRouter } from 'next/navigation';

interface LayoutV2Props {
  children: ReactNode;
  title?: string;
  showSidebar?: boolean;
  mobileScroll?: boolean;
}

export function LayoutV2({ children, title, showSidebar = true, mobileScroll = true }: LayoutV2Props) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopHidden, setDesktopHidden] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    router.push('/');
  };

  useEffect(() => {
    // Cerrar sidebar mobile al navegar
    const handleClick = () => setMobileOpen(false);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);
  
  // Efecto para detectar si estamos en desktop o mobile
  useEffect(() => {
    const updateDesktopHidden = () => {
      setDesktopHidden(window.innerWidth < 768);
    };
    updateDesktopHidden();
    window.addEventListener('resize', updateDesktopHidden);
    return () => window.removeEventListener('resize', updateDesktopHidden);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {showSidebar && desktopHidden ? (
        <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm cursor-pointer" onClick={() => setDesktopHidden(false)} aria-hidden="true" />
      ) : null}
      
      {/* Contenedor principal */}
      <div className="flex min-h-screen">
        {/* Barra Lateral Fija (Desktop) */}
        {showSidebar && !desktopHidden ? (
          <aside
            className="fixed inset-y-0 left-0 w-60 z-30 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 h-full overflow-y-auto shadow-xl"
            aria-label="Menú lateral principal"
          >
            <Sidebar
              user={{ nombre: 'Usuario', usuario: 'user123', rol: 'administrador' } as any}
              activeSection='dashboard_general'
              onSelectSection={(section) => console.log('Seleccionado:', section)}
              onLogout={handleLogout}
              mobileOpen={mobileOpen}
              onCloseMobile={() => setMobileOpen(false)}
              desktopHidden={desktopHidden}
              onToggleDesktop={() => setDesktopHidden(!desktopHidden)}
            />
          </aside>
        ) : null}
        
        {/* Área Principal */}
        <main className="flex-1 p-6 transition-all lg:pl-64">
          {/* Header móvil */}
          {showSidebar && desktopHidden ? (
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden fixed top-4 left-4 z-50 bg-white dark:bg-zinc-900 rounded-full p-2 shadow-sm transition-colors"
              aria-label="Abrir menú lateral"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
          ) : null}
          
          {/* Título de página */}
          {title && (
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-foreground mb-2">{title}</h1>
              <p className="text-zinc-500 dark:text-zinc-400 text-sm">
                {new Date().toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </p>
            </div>
          )}
          
          {/* Flash messages y acciones */}
          <div className="flex items-start gap-3">
            {/* Acciones rápidas o estadísticas */}
            <div className="w-64 bg-card-consistent dark:bg-card-dark rounded-xl p-5 shadow-sm mb-6">
              <h3 className="text-sm font-medium text-zinc-500 dark:text-zinc-400 mb-4">Estadísticas Rápidas</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider">Total de alumnos</p>
                  <p className="text-2xl font-bold text-foreground">1,234</p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400 text-xs uppercase tracking-wider">Cupos disponibles</p>
                  <p className="text-2xl font-bold text-primary">85</p>
                </div>
              </div>
            </div>
            
            {/* Panel principal */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Panel de asistencia */}
              <div className="card-consistent dark:bg-card-dark rounded-xl p-6 shadow-sm">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-medium text-foreground">Asistencia General</h3>
                    <p className="text-zinc-500 dark:text-zinc-400 text-sm uppercase tracking-worter">Última semana</p>
                  </div>
                  <div className="w-12 h-12 rounded-lg bg-primary/10 p-3 flex items-center justify-center">
                    <svg className="w-6 h-6 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                  </div>
                </div>
              </div>
              
              {/* Panel de turnos */}
              <div className="card-consistent dark:bg-card-dark rounded-xl p-6 shadow-sm">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-medium text-foreground">Turnos Laborales</h3>
                    <p className="text-zinc-500 dark:text-zinc-400 text-sm uppercase tracking-worter">Este mes</p>
                  </div>
                  <div className="w-12 h-12 rounded-lg bg-secondary/10 p-3 flex items-center justify-center">
                    <svg className="w-6 h-6 text-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}