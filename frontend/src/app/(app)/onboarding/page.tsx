'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, FileText, Phone, User, Lock, CheckCircle, AlertTriangle, Loader2, ArrowRight, Shield } from 'lucide-react';

interface ParsedContact {
  name: string;
  phone: string;
}

export default function OnboardingPage() {
  const router = useRouter();
  const [status, setStatus] = useState<{ locked: boolean; setupDone: boolean; tenantType: string; legacyCount: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [contacts, setContacts] = useState<ParsedContact[]>([]);
  const [rawText, setRawText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState<'check' | 'input' | 'review' | 'done'>('check');

  const fetchStatus = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/contacts/legacy-status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setStatus(data);

      if (data.locked) {
        setStep('done');
      } else {
        setStep('input');
      }
    } catch {
      setError('Erro ao verificar status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const parseContacts = () => {
    setError('');
    const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
    const parsed: ParsedContact[] = [];

    for (const line of lines) {
      const parts = line.split(/[,;\t|]+/).map(p => p.trim());

      if (parts.length >= 2) {
        const hasPhoneFirst = /\d{10,}/.test(parts[0].replace(/\D/g, ''));
        if (hasPhoneFirst) {
          parsed.push({ phone: parts[0], name: parts.slice(1).join(' ') });
        } else {
          const phonePart = parts.find(p => /\d{10,}/.test(p.replace(/\D/g, '')));
          const namePart = parts.filter(p => p !== phonePart).join(' ');
          if (phonePart) {
            parsed.push({ phone: phonePart, name: namePart || phonePart });
          }
        }
      } else if (parts.length === 1) {
        const digits = parts[0].replace(/\D/g, '');
        if (digits.length >= 10) {
          parsed.push({ phone: parts[0], name: '' });
        }
      }
    }

    if (parsed.length === 0) {
      setError('Nenhum contato válido encontrado. Use o formato: Nome, Telefone (um por linha)');
      return;
    }

    setContacts(parsed);
    setStep('review');
  };

  const uploadContacts = async () => {
    setUploading(true);
    setError('');

    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/contacts/legacy-upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ contacts }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Erro no upload');
        return;
      }

      setResult(data);
      setStep('done');
    } catch {
      setError('Erro de conexão');
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-6">
      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-6 text-white">
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8" />
            <div>
              <h1 className="text-2xl font-bold">Configuração Inicial - Banco de Contatos</h1>
              <p className="text-blue-100 mt-1">
                Envie sua base de clientes existentes. Este processo é feito uma única vez.
              </p>
            </div>
          </div>
        </div>

        <div className="p-8">
          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          {step === 'done' && (
            <div className="text-center py-8">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Lock className="w-8 h-8 text-green-600" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">Banco de Contatos Legado Travado</h2>
              {result ? (
                <div className="space-y-2 text-gray-600">
                  <p>{result.imported} contatos importados como legados</p>
                  {result.skipped > 0 && <p>{result.skipped} já existiam</p>}
                  {result.errors?.length > 0 && (
                    <p className="text-amber-600">{result.errors.length} com problemas</p>
                  )}
                </div>
              ) : (
                <p className="text-gray-600">
                  {status?.legacyCount || 0} contatos marcados como legados
                </p>
              )}
              <div className="mt-6 bg-blue-50 rounded-lg p-4 text-sm text-blue-700">
                <p>Este banco não pode mais ser alterado.</p>
                <p className="mt-1">Contatos legados = {status?.legacyCount || result?.imported || 0}</p>
              </div>
              <button
                onClick={() => router.push('/dashboard')}
                className="mt-6 inline-flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition"
              >
                Ir para o Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {step === 'input' && (
            <div className="space-y-6">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                  <div className="text-sm text-amber-800">
                    <p className="font-semibold">Atenção: este processo é irreversível</p>
                    <p className="mt-1">
                      Após enviar, o banco de contatos legado será travado permanentemente.
                      Contatos nesta lista terão taxa de {status?.tenantType === 'farmacia' ? '5%' : '5%'} sobre vendas.
                      Novos contatos terão taxa de 20%.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cole a lista de contatos (Nome e Telefone, um por linha)
                </label>
                <textarea
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`João Silva, 11999887766\nMaria Santos, (21) 98765-4321\n85912345678`}
                  rows={12}
                  className="w-full border border-gray-300 rounded-lg p-4 text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <p className="mt-2 text-xs text-gray-500">
                  Aceita separação por vírgula, tab, ponto-e-vírgula ou pipe. Formato: Nome, Telefone ou apenas Telefone
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={parseContacts}
                  disabled={!rawText.trim()}
                  className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
                >
                  <FileText className="w-4 h-4" />
                  Processar Lista
                </button>
                <button
                  onClick={() => router.push('/dashboard')}
                  className="text-gray-500 hover:text-gray-700 px-4 py-3 text-sm"
                >
                  Pular por agora
                </button>
              </div>
            </div>
          )}

          {step === 'review' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">
                  Revisão: {contacts.length} contatos encontrados
                </h2>
                <button
                  onClick={() => setStep('input')}
                  className="text-sm text-blue-600 hover:underline"
                >
                  Voltar e editar
                </button>
              </div>

              <div className="border border-gray-200 rounded-lg max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-2 font-medium text-gray-600">#</th>
                      <th className="text-left px-4 py-2 font-medium text-gray-600">
                        <div className="flex items-center gap-1"><User className="w-3 h-3" /> Nome</div>
                      </th>
                      <th className="text-left px-4 py-2 font-medium text-gray-600">
                        <div className="flex items-center gap-1"><Phone className="w-3 h-3" /> Telefone</div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {contacts.slice(0, 100).map((c, i) => (
                      <tr key={i} className="border-t border-gray-100 hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-400">{i + 1}</td>
                        <td className="px-4 py-2">{c.name || '-'}</td>
                        <td className="px-4 py-2 font-mono text-gray-600">{c.phone}</td>
                      </tr>
                    ))}
                    {contacts.length > 100 && (
                      <tr className="border-t border-gray-100">
                        <td colSpan={3} className="px-4 py-2 text-center text-gray-500 text-sm">
                          ... e mais {contacts.length - 100} contatos
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-sm text-red-800 font-semibold">
                  Confirmar envio? Esta ação é PERMANENTE e não pode ser desfeita.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={uploadContacts}
                  disabled={uploading}
                  className="flex items-center gap-2 bg-red-600 text-white px-6 py-3 rounded-lg hover:bg-red-700 transition disabled:opacity-50"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  {uploading ? 'Enviando...' : `Confirmar ${contacts.length} Contatos Legados`}
                </button>
                <button
                  onClick={() => setStep('input')}
                  disabled={uploading}
                  className="text-gray-500 hover:text-gray-700 px-4 py-3 text-sm"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
