"use client"

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function OrgLookupPage() {
  const router = useRouter();
  const [slug, setSlug] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const value = slug.trim().toLowerCase().replace(/\s+/g, '-');
    if (!value) {
      setError('Digite o identificador da sua organização');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`/api/tenant/theme/${value}`);
      if (res.ok) {
        router.push(`/org/${value}/login`);
      } else {
        setError('Organização não encontrada. Verifique o identificador.');
        setLoading(false);
      }
    } catch {
      setError('Erro ao verificar organização. Tente novamente.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4"
      style={{ background: '#0a0a0f' }}>

      <div className="w-full max-w-sm">
        <Link href="/" className="flex items-center justify-center mb-10">
          <img src="/acelera-logo.png" alt="Acelera CRM" className="h-28 w-auto"  />
        </Link>

        <div className="rounded-2xl p-8" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.09)' }}>
          <h1 className="text-xl font-black text-white mb-1">Acessar sua conta</h1>
          <p className="text-sm text-zinc-500 mb-7">Digite o identificador da sua organização para continuar.</p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-2 uppercase tracking-wide">
                Identificador da organização
              </label>
              <input
                type="text"
                value={slug}
                onChange={e => { setSlug(e.target.value); setError(''); }}
                placeholder="ex: minha-empresa"
                autoFocus
                className="w-full rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition-all"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  border: error ? '1px solid rgba(239,68,68,0.6)' : '1px solid rgba(255,255,255,0.1)',
                }}
                onFocus={e => { if (!error) e.currentTarget.style.border = '1px solid rgba(59,130,246,0.5)'; }}
                onBlur={e => { if (!error) e.currentTarget.style.border = '1px solid rgba(255,255,255,0.1)'; }}
              />
              {error && (
                <p className="mt-2 text-xs text-red-400">{error}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(135deg,#06b6d4,#0891b2)', boxShadow: '0 0 24px rgba(59,130,246,0.4)' }}>
              {loading ? (
                <>
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4l-3 3-3-3h4z"/>
                  </svg>
                  Verificando...
                </>
              ) : 'Continuar'}
            </button>
          </form>

          <p className="text-center text-xs text-zinc-600 mt-6">
            Não tem conta?{' '}
            <Link href="/#planos" className="text-blue-400 hover:text-blue-300 transition-colors">
              Ver planos
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-zinc-700 mt-6">
          <Link href="/superadmin/login" className="hover:text-zinc-500 transition-colors">
            Acesso administrativo
          </Link>
        </p>
      </div>
    </div>
  );
}
