import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-3xl">
        {/* Hero section */}
        <div className="mb-16">
          <h1 className="text-5xl md:text-6xl font-black text-white mb-3 tracking-tight">
            Tonwa
          </h1>
          <p className="text-xl text-slate-300 font-light">
            Sistema moderno de gestión de reservas y asistentes en tiempo real
          </p>
        </div>

        {/* Stack cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-12">
          {[
            { icon: '📱', label: 'Frontend', desc: 'Next.js 16 + React 19', accent: 'from-blue-500/20 to-cyan-500/20' },
            { icon: '⚡', label: 'Backend', desc: 'Cloudflare Workers', accent: 'from-orange-500/20 to-red-500/20' },
            { icon: '💾', label: 'Database', desc: 'Cloudflare D1 (SQLite)', accent: 'from-emerald-500/20 to-teal-500/20' },
          ].map((item, i) => (
            <div
              key={i}
              className={`group bg-gradient-to-br ${item.accent} backdrop-blur-sm border border-slate-700 rounded-xl p-6 transition-all duration-300 hover:border-slate-500 hover:shadow-lg hover:shadow-slate-500/10 cursor-default`}
            >
              <div className="text-3xl mb-3">{item.icon}</div>
              <h3 className="font-semibold text-white mb-1 text-sm uppercase tracking-wider">{item.label}</h3>
              <p className="text-slate-400 text-sm">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Status card */}
        <div className="bg-gradient-to-br from-emerald-500/15 to-teal-500/15 border border-emerald-500/30 rounded-xl p-8 mb-12 backdrop-blur-sm">
          <div className="flex items-start gap-3 mb-4">
            <span className="text-2xl">✓</span>
            <div>
              <h3 className="font-semibold text-white text-lg">Sistema Activo</h3>
              <p className="text-emerald-200 text-sm mt-1">Desplegado y listo para producción</p>
            </div>
          </div>
          <ul className="space-y-2 text-sm text-emerald-100">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
              Frontend en Cloudflare Pages
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
              API en Cloudflare Workers
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
              Base de datos D1 sincronizada
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
              Dominio www.tonwa.cl conectado
            </li>
          </ul>
        </div>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 mb-8">
          <Link
            href="/login"
            className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-semibold py-4 px-8 rounded-xl text-center transition-all duration-200 shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40 transform hover:scale-105 active:scale-95"
          >
            Acceder
          </Link>
          <Link
            href="/dashboard"
            className="flex-1 bg-slate-700 hover:bg-slate-600 text-white font-semibold py-4 px-8 rounded-xl text-center transition-all duration-200 shadow-lg shadow-slate-900/50 hover:shadow-slate-700/50 transform hover:scale-105 active:scale-95 border border-slate-600 hover:border-slate-500"
          >
            Panel
          </Link>
        </div>

        {/* Footer note */}
        <p className="text-center text-slate-500 text-xs font-light">
          Cada commit a main dispara deploy automático • Sin downtime • Latencia global &lt;100ms
        </p>
      </div>
    </main>
  );
}
