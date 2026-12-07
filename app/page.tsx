import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-2xl p-12 max-w-2xl w-full mx-4">
        <h1 className="text-4xl font-bold text-gray-800 mb-2">🚀 Tonwa</h1>
        <p className="text-xl text-purple-600 font-semibold mb-8">Gestor de Reservas y Asistentes</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gray-50 p-6 rounded-lg border border-gray-200">
            <h3 className="font-bold text-purple-600 mb-2">📱 Frontend</h3>
            <p className="text-sm text-gray-600">Next.js + React</p>
          </div>
          <div className="bg-gray-50 p-6 rounded-lg border border-gray-200">
            <h3 className="font-bold text-purple-600 mb-2">⚡ Backend</h3>
            <p className="text-sm text-gray-600">Cloudflare Workers</p>
          </div>
          <div className="bg-gray-50 p-6 rounded-lg border border-gray-200">
            <h3 className="font-bold text-purple-600 mb-2">💾 Database</h3>
            <p className="text-sm text-gray-600">Cloudflare D1</p>
          </div>
        </div>

        <div className="bg-green-50 border-l-4 border-green-500 p-6 mb-8">
          <h3 className="font-semibold text-green-800 mb-2">✓ Status</h3>
          <ul className="text-sm text-green-700 space-y-1">
            <li>✓ Frontend en Cloudflare Pages</li>
            <li>✓ Backend en Cloudflare Workers</li>
            <li>✓ Database D1 (SQLite)</li>
            <li>✓ Dominio: www.tonwa.cl</li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <Link
            href="/login"
            className="flex-1 bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 px-6 rounded-lg text-center transition"
          >
            Login
          </Link>
          <Link
            href="/dashboard"
            className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold py-3 px-6 rounded-lg text-center transition"
          >
            Dashboard
          </Link>
        </div>

        <p className="text-xs text-gray-500 text-center mt-8">
          Cada push a main dispara deploy automático en Cloudflare Pages
        </p>
      </div>
    </main>
  );
}
