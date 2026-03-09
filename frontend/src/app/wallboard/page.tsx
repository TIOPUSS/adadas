'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MessageSquare, Clock, Users, CheckCircle, Trophy, Building2, Radio, HeadphonesIcon } from 'lucide-react';
import { getAuthHeaders, getUserId, getUserRole, getLoginUrl } from '@/lib/auth';

interface WallboardData {
  pendingMessages: number;
  avgWaitTime: number;
  activeChats: number;
  resolvedToday: number;
  sla: { green: number; yellow: number; red: number };
  agents: Array<{
    id: string;
    name: string;
    department: string;
    chatCount: number;
    slaLevel: string;
    online: boolean;
  }>;
  departments: Array<{
    id: string;
    name: string;
    activeChats: number;
    pendingChats: number;
    avgWaitTime: number;
    onlineAgents: number;
    totalAgents: number;
    slaLevel: string;
    load: number;
  }>;
  handoffContacts?: number;
}

function LiveClock() {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dateStr = now.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <span className="text-gray-300 text-lg md:text-xl font-mono tracking-wide">
      {dateStr} — {timeStr}
    </span>
  );
}

function getRankIndicator(position: number) {
  if (position === 1) return <span className="text-blue-400 text-lg">🥇</span>;
  if (position === 2) return <span className="text-gray-300 text-lg">🥈</span>;
  if (position === 3) return <span className="text-blue-600 text-lg">🥉</span>;
  return <span className="text-gray-500 font-mono text-sm">{position}</span>;
}

function getSlaColor(level: string) {
  switch (level?.toUpperCase()) {
    case 'GREEN':
    case 'NORMAL':
      return 'border-emerald-500 bg-emerald-500/10';
    case 'YELLOW':
    case 'WARNING':
      return 'border-blue-500 bg-blue-500/10';
    case 'RED':
    case 'CRITICAL':
      return 'border-red-500 bg-red-500/10';
    default:
      return 'border-gray-700 bg-gray-800';
  }
}

function getSlaBadge(level: string) {
  switch (level?.toUpperCase()) {
    case 'GREEN':
    case 'NORMAL':
      return <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold">OK</span>;
    case 'YELLOW':
    case 'WARNING':
      return <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-xs font-bold">ALERTA</span>;
    case 'RED':
    case 'CRITICAL':
      return <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 text-xs font-bold">CRÍTICO</span>;
    default:
      return <span className="px-2 py-0.5 rounded-full bg-gray-700 text-gray-400 text-xs font-bold">—</span>;
  }
}

function getDeptLoadIntensity(load: number) {
  if (load >= 0.8) return 'bg-red-900/60 border-red-600';
  if (load >= 0.6) return 'bg-red-900/30 border-red-700';
  if (load >= 0.4) return 'bg-blue-900/30 border-blue-700';
  if (load >= 0.2) return 'bg-blue-900/15 border-blue-800';
  return 'bg-gray-900 border-gray-800';
}

export default function WallboardPage() {
  const [data, setData] = useState<WallboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard/wallboard', {
        headers: { ...getAuthHeaders() },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const userId = getUserId();
    const role = getUserRole();

    if (!userId || !role) {
      router.push(getLoginUrl());
      return;
    }

    if (role === 'AGENT') {
      router.push('/dashboard');
      return;
    }

    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [router, fetchData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 border-4 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
          <p className="text-gray-400 text-lg font-medium">Carregando Painel Operacional...</p>
        </div>
      </div>
    );
  }

  const slaTotal = (data?.sla?.green || 0) + (data?.sla?.yellow || 0) + (data?.sla?.red || 0);
  const slaGreenPct = slaTotal > 0 ? ((data?.sla?.green || 0) / slaTotal) * 100 : 33.3;
  const slaYellowPct = slaTotal > 0 ? ((data?.sla?.yellow || 0) / slaTotal) * 100 : 33.3;
  const slaRedPct = slaTotal > 0 ? ((data?.sla?.red || 0) / slaTotal) * 100 : 33.4;

  const sortedAgents = [...(data?.agents || [])].sort((a, b) => b.chatCount - a.chatCount);

  return (
    <div className="min-h-screen bg-gray-950 text-white overflow-auto">
      <div className="flex items-center justify-between px-6 py-3 bg-gray-900 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <Radio className="w-6 h-6 text-emerald-400" />
          <h1 className="text-xl font-bold tracking-tight text-white">Painel Operacional</h1>
        </div>
        <LiveClock />
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-emerald-400 font-semibold text-sm">Ao Vivo</span>
          </div>
          <button
            onClick={() => router.push('/dashboard')}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white transition-colors text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>
        </div>
      </div>

      <div className="p-4 md:p-6 space-y-4 md:space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 md:p-6">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="w-5 h-5 text-gray-400" />
              <span className="text-gray-400 text-sm font-medium">Mensagens Pendentes</span>
            </div>
            <p className={`text-5xl md:text-6xl font-bold ${(data?.pendingMessages || 0) > 0 ? 'text-red-400' : 'text-white'}`}>
              {data?.pendingMessages ?? 0}
            </p>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 md:p-6">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="w-5 h-5 text-gray-400" />
              <span className="text-gray-400 text-sm font-medium">Tempo Médio Espera</span>
            </div>
            <p className={`text-5xl md:text-6xl font-bold ${
              (data?.avgWaitTime || 0) > 10 ? 'text-red-400' : (data?.avgWaitTime || 0) > 5 ? 'text-blue-400' : 'text-emerald-400'
            }`}>
              {data?.avgWaitTime ?? 0}
              <span className="text-2xl text-gray-500 ml-1">min</span>
            </p>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 md:p-6">
            <div className="flex items-center gap-2 mb-3">
              <Users className="w-5 h-5 text-gray-400" />
              <span className="text-gray-400 text-sm font-medium">Conversas Ativas</span>
            </div>
            <p className="text-5xl md:text-6xl font-bold text-white">
              {data?.activeChats ?? 0}
            </p>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 md:p-6">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle className="w-5 h-5 text-gray-400" />
              <span className="text-gray-400 text-sm font-medium">Resolvidos Hoje</span>
            </div>
            <p className="text-5xl md:text-6xl font-bold text-emerald-400">
              {data?.resolvedToday ?? 0}
            </p>
          </div>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <Radio className="w-4 h-4 text-gray-400" />
            <span className="text-gray-400 text-sm font-semibold uppercase tracking-wider">SLA Overview</span>
          </div>
          <div className="flex h-12 rounded-lg overflow-hidden gap-1">
            {(data?.sla?.green || 0) > 0 && (
              <div
                className="bg-emerald-600 flex items-center justify-center transition-all duration-500"
                style={{ width: `${slaGreenPct}%` }}
              >
                <span className="text-white font-bold text-sm">Normal: {data?.sla?.green || 0}</span>
              </div>
            )}
            {(data?.sla?.yellow || 0) > 0 && (
              <div
                className="bg-blue-500 flex items-center justify-center transition-all duration-500"
                style={{ width: `${slaYellowPct}%` }}
              >
                <span className="text-black font-bold text-sm">Atenção: {data?.sla?.yellow || 0}</span>
              </div>
            )}
            {(data?.sla?.red || 0) > 0 && (
              <div
                className="bg-red-600 flex items-center justify-center transition-all duration-500"
                style={{ width: `${slaRedPct}%` }}
              >
                <span className="text-white font-bold text-sm">Crítico: {data?.sla?.red || 0}</span>
              </div>
            )}
            {slaTotal === 0 && (
              <div className="bg-gray-800 flex-1 flex items-center justify-center">
                <span className="text-gray-500 text-sm">Sem dados de SLA</span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div className="bg-gray-900 border border-red-900/50 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <HeadphonesIcon className="w-4 h-4 text-red-400" />
              <span className="text-gray-400 text-xs font-medium">Suporte Humano</span>
            </div>
            <p className={`text-3xl md:text-4xl font-bold ${(data?.handoffContacts ?? 0) > 0 ? 'text-red-400' : 'text-white'}`}>
              {data?.handoffContacts ?? 0}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 md:gap-6">
          <div className="lg:col-span-3 bg-gray-900 border border-gray-800 rounded-xl p-5 md:p-6">
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="w-5 h-5 text-blue-400" />
              <h2 className="text-lg font-bold text-white">Ranking de Analistas</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-800">
                    <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider pb-3 w-12">#</th>
                    <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider pb-3">Nome</th>
                    <th className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider pb-3 hidden md:table-cell">Dept</th>
                    <th className="text-center text-xs font-semibold text-gray-500 uppercase tracking-wider pb-3">Conversas</th>
                    <th className="text-center text-xs font-semibold text-gray-500 uppercase tracking-wider pb-3 hidden sm:table-cell">SLA</th>
                    <th className="text-center text-xs font-semibold text-gray-500 uppercase tracking-wider pb-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAgents.map((agent, idx) => (
                    <tr key={agent.id} className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors">
                      <td className="py-3 text-center">{getRankIndicator(idx + 1)}</td>
                      <td className="py-3 text-sm font-medium text-white">{agent.name}</td>
                      <td className="py-3 text-sm text-gray-400 hidden md:table-cell">{agent.department}</td>
                      <td className="py-3 text-center">
                        <span className="text-3xl font-bold text-white">{agent.chatCount}</span>
                      </td>
                      <td className="py-3 text-center hidden sm:table-cell">{getSlaBadge(agent.slaLevel)}</td>
                      <td className="py-3 text-center">
                        <span className={`inline-block w-3 h-3 rounded-full ${agent.online ? 'bg-emerald-500' : 'bg-gray-600'}`} />
                      </td>
                    </tr>
                  ))}
                  {sortedAgents.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-gray-500">Nenhum analista encontrado</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-2 bg-gray-900 border border-gray-800 rounded-xl p-5 md:p-6">
            <div className="flex items-center gap-2 mb-4">
              <Building2 className="w-5 h-5 text-blue-400" />
              <h2 className="text-lg font-bold text-white">Carga por Departamento</h2>
            </div>
            <div className="grid grid-cols-1 gap-3">
              {(data?.departments || []).map((dept) => (
                <div
                  key={dept.id}
                  className={`rounded-xl p-4 border-2 transition-all duration-500 ${getDeptLoadIntensity(dept.load)} ${getSlaColor(dept.slaLevel).split(' ')[0]}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-white text-sm">{dept.name}</span>
                    <span className="text-xs text-gray-400">
                      {dept.onlineAgents}/{dept.totalAgents} analistas
                    </span>
                  </div>
                  <div className="flex items-end gap-4">
                    <div>
                      <p className="text-3xl font-bold text-white">{dept.activeChats}</p>
                      <p className="text-xs text-gray-500">ativas</p>
                    </div>
                    <div>
                      <p className="text-lg font-semibold text-blue-400">{dept.pendingChats}</p>
                      <p className="text-xs text-gray-500">pendentes</p>
                    </div>
                    <div className="ml-auto text-right">
                      <p className={`text-lg font-semibold ${
                        dept.avgWaitTime > 10 ? 'text-red-400' : dept.avgWaitTime > 5 ? 'text-blue-400' : 'text-emerald-400'
                      }`}>
                        {dept.avgWaitTime}min
                      </p>
                      <p className="text-xs text-gray-500">espera</p>
                    </div>
                  </div>
                </div>
              ))}
              {(data?.departments || []).length === 0 && (
                <div className="py-8 text-center text-gray-500">Nenhum departamento encontrado</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}