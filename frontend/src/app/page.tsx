"use client"

import { useState } from 'react';
import Link from 'next/link';

/* ── Icons ── */
const Ico = {
  Check: (p: { cls?: string }) => (
    <svg viewBox="0 0 16 16" fill="currentColor" className={p.cls ?? 'w-4 h-4'}>
      <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/>
    </svg>
  ),
  X: () => (
    <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
      <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/>
    </svg>
  ),
  Arrow: () => (
    <svg viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4">
      <path fillRule="evenodd" d="M8.22 2.97a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06l2.97-2.97H3.75a.75.75 0 0 1 0-1.5h7.44L8.22 4.03a.75.75 0 0 1 0-1.06Z" clipRule="evenodd"/>
    </svg>
  ),
  Menu: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
      <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16"/>
    </svg>
  ),
};

/* ── Feature icons as components ── */
const FIcon = ({ d, vb = "0 0 24 24" }: { d: string; vb?: string }) => (
  <svg viewBox={vb} fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const featureIcons = [
  "M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.3 24.3 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23-.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.31 48.31 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5",
  "M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 8.25h3m-3 3h3m-3 3h3",
  "M21 21l-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 15.803 7.5 7.5 0 0 0 15.803 15.803Z",
  "M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z",
  "M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z",
  "M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z",
  "M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z",
  "M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75v-.7V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0",
  "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z",
  "M6 20.25h12m-7.5-3v3m3-3v3m-10.125-3h17.25c.621 0 1.125-.504 1.125-1.125V4.875c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125Z",
  "M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z",
  "M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z",
  "M3 3v1.5M3 21v-6m0 0 2.77-.693a9 9 0 0 1 6.208.682l.108.054a9 9 0 0 0 6.086.71l3.114-.732a48.524 48.524 0 0 1-.005-10.499l-3.11.732a9 9 0 0 1-6.085-.711l-.108-.054a9 9 0 0 0-6.208-.682L3 4.5M3 15V4.5",
  "M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z",
];

const features = [
  { title: 'Multi-IA + fallback automático',       desc: '3 providers em paralelo. Gemini, OpenAI e Groq. Se um falha, outro assume em milissegundos.' },
  { title: 'Dual WhatsApp (Meta API + Baileys)',    desc: 'API oficial com fallback para conexão direta. Sem interrupções no atendimento.' },
  { title: 'RAG híbrido semântico + full-text',     desc: 'pgvector + busca textual com reranking RRF + MMR. Respostas precisas da sua base de conhecimento.' },
  { title: 'Visão computacional',                   desc: 'Analisa fotos de receitas, documentos e comprovantes diretamente no chat.' },
  { title: 'Transcrição de áudio (Whisper)',        desc: 'Áudios viram texto automaticamente. O agente processa como mensagem normal.' },
  { title: 'Motor comercial completo',              desc: 'Cotação automática com margem configurável, carrinho de compras e checkout integrado.' },
  { title: 'Pagamentos integrados',                 desc: 'Asaas e MercadoPago nativos. PIX, boleto e cartão gerados automaticamente.' },
  { title: 'Recovery de abandono (2h/24h/48h)',     desc: 'Sequência de follow-up com desconto progressivo. Reativa leads que pararam de responder.' },
  { title: 'Detecção de concorrentes',              desc: 'Identifica menções a concorrentes e aciona protocolo de retenção automaticamente.' },
  { title: 'Wallboard em tempo real',               desc: 'Dashboard em TV com métricas de atendimento ao vivo para gestores.' },
  { title: 'Hierarquia organizacional dinâmica',    desc: 'Visibilidade e permissões por cargo. Cada pessoa vê o que precisa ver.' },
  { title: 'Criptografia AES-256-GCM',             desc: 'Dados sensíveis criptografados ponta-a-ponta, além do HTTPS.' },
  { title: 'Feature flags por tenant',              desc: 'Liga e desliga funcionalidades individualmente por cliente, sem redeploy.' },
  { title: 'Impersonation (SuperAdmin)',            desc: 'Suporte acessa conta do cliente sem precisar da senha. Log completo de auditoria.' },
];

const plans = [
  { name: 'Starter',    price: 197,  annual: 1970,  contacts: '1.000',   pct: '3%',       pop: false },
  { name: 'Growth',     price: 497,  annual: 4970,  contacts: '5.000',   pct: '2,5%',     pop: true  },
  { name: 'Scale',      price: 997,  annual: 9970,  contacts: '20.000',  pct: '2%',       pop: false },
  { name: 'Enterprise', price: null, annual: null,  contacts: '+20.000', pct: 'Negociável', pop: false },
];

const included = [
  'CRM Omnichannel — contatos, tags, lifecycle, CSV, LGPD',
  'Chat WhatsApp — Meta API + Baileys, tempo real, mídia',
  'Agente IA — Gemini + OpenAI + Groq com fallback automático',
  'Flow Builder visual drag-and-drop',
  'RAG — base de conhecimento com busca semântica híbrida',
  'Transcrição de áudio via Whisper',
  'Visão Computacional — receitas e documentos',
  'Motor Comercial — cotação, carrinho, checkout',
  'Pagamentos — PIX, Boleto, Cartão (Asaas + MercadoPago)',
  'Recovery de abandono — follow-up 2h/24h/48h',
  'Detecção de Sentimento + Handoff inteligente',
  'Kanban + Dashboard Analytics + Wallboard',
  'Hierarquia Organizacional + SLA Metrics',
  'Gestão de Equipe com RBAC',
  'Segurança AES-256-GCM + JWT + audit logs',
  'White-label — logo e cores por tenant',
];

const compRows = [
  { f: 'CRM integrado',         blip: false, zenvia: 'p', sleek: true,  wati: 'p',  respond: true,  botpress: false },
  { f: 'WhatsApp API oficial',  blip: true,  zenvia: true, sleek: true,  wati: true, respond: true,  botpress: false },
  { f: 'Agente IA autônomo',    blip: false, zenvia: false, sleek: false, wati: false, respond: 'p', botpress: false },
  { f: 'RAG / busca semântica', blip: false, zenvia: false, sleek: false, wati: false, respond: false, botpress: 'p' },
  { f: 'Visão computacional',   blip: false, zenvia: false, sleek: false, wati: false, respond: false, botpress: false },
  { f: 'Transcrição de áudio',  blip: false, zenvia: false, sleek: false, wati: false, respond: false, botpress: false },
  { f: 'Motor comercial',       blip: false, zenvia: false, sleek: false, wati: false, respond: false, botpress: false },
  { f: 'Pagamentos integrados', blip: false, zenvia: false, sleek: 'p',  wati: false, respond: false, botpress: false },
  { f: 'Follow-up automático',  blip: false, zenvia: false, sleek: false, wati: false, respond: false, botpress: false },
  { f: 'Multi-provider IA',     blip: false, zenvia: false, sleek: false, wati: false, respond: false, botpress: false },
];

type CellVal = boolean | string;
function Cell({ v }: { v: CellVal }) {
  if (v === true)  return <span className="text-emerald-500 flex justify-center"><Ico.Check /></span>;
  if (v === false) return <span className="text-zinc-300 dark:text-zinc-600 flex justify-center"><Ico.X /></span>;
  return <span className="text-[11px] font-semibold text-amber-500">Parcial</span>;
}

/* ── Chat Mockup ── */
function ChatMockup() {
  const msgs = [
    { from: 'user',  text: 'Preciso de um orçamento urgente' },
    { from: 'ai',    text: 'Claro! Pode me enviar a foto da receita?' },
    { from: 'user',  text: '📎 receita.jpg', img: true },
    { from: 'ai',    text: 'Analisando...', typing: true },
    { from: 'ai',    text: 'Cotação gerada: R$ 127,50. PIX disponível:', pix: true },
  ];
  return (
    <div className="relative w-full max-w-[340px] lg:max-w-[380px] mx-auto lg:mx-0 lg:ml-auto">
      {/* glow */}
      <div className="absolute -inset-8 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="relative rounded-2xl overflow-hidden border border-white/10 shadow-2xl shadow-black/50" style={{ background: 'linear-gradient(180deg,#1e2433 0%,#161b29 100%)' }}>
        {/* header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/8" style={{ background: 'rgba(255,255,255,0.04)' }}>
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400 to-cyan-600 flex items-center justify-center shrink-0">
            <span className="text-white text-[11px] font-black">AI</span>
          </div>
          <div>
            <p className="text-white text-xs font-semibold leading-none">Agente Acelera</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] text-emerald-400 font-medium">Online 24h</span>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {['bg-red-500/60','bg-yellow-500/60','bg-green-500/60'].map(c=><span key={c} className={`w-2.5 h-2.5 rounded-full ${c}`}/>)}
          </div>
        </div>
        {/* messages */}
        <div className="p-4 space-y-3 min-h-[280px]">
          {msgs.map((m, i) => (
            <div key={i} className={`flex gap-2 ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.from === 'ai' && (
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-cyan-500 to-cyan-700 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-white text-[8px] font-black">AI</span>
                </div>
              )}
              <div className={`max-w-[75%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                m.from === 'user'
                  ? 'bg-cyan-600 text-white rounded-tr-sm'
                  : m.pix
                  ? 'bg-emerald-900/60 border border-emerald-500/40 text-emerald-100 rounded-tl-sm'
                  : 'text-zinc-200 rounded-tl-sm'
              }`} style={m.from==='ai' && !m.pix ? { background: 'rgba(255,255,255,0.07)' } : {}}>
                {m.typing ? (
                  <span className="flex gap-1 items-center h-3">
                    {[0,1,2].map(j=><span key={j} className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-bounce" style={{animationDelay:`${j*0.15}s`}}/>)}
                  </span>
                ) : m.img ? (
                  <span className="flex items-center gap-1.5 text-cyan-200">
                    <svg className="w-3 h-3" viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 1A1.5 1.5 0 0 0 1 2.5v11A1.5 1.5 0 0 0 2.5 15h11a1.5 1.5 0 0 0 1.5-1.5v-11A1.5 1.5 0 0 0 13.5 1h-11Zm5.5 3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM3.5 12l2.5-3 2 2.5 2.5-3.5 3.5 4H3.5Z"/></svg>
                    receita.jpg
                  </span>
                ) : m.pix ? (
                  <div>
                    <p className="mb-1.5">{m.text}</p>
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-900/80 border border-emerald-400/30">
                      <div className="w-8 h-8 rounded bg-white p-0.5">
                        <div className="w-full h-full bg-black rounded-sm grid grid-cols-4 gap-px p-0.5">
                          {[...Array(16)].map((_, k) => <span key={k} className={`rounded-[1px] ${k % 3 === 0 || k % 5 === 0 ?'bg-white':'bg-black'}`}/>)}
                        </div>
                      </div>
                      <div>
                        <p className="text-emerald-400 font-bold text-xs">R$ 127,50</p>
                        <p className="text-emerald-300/70 text-[10px]">PIX — expira em 30min</p>
                      </div>
                    </div>
                  </div>
                ) : m.text}
              </div>
            </div>
          ))}
        </div>
        {/* input bar */}
        <div className="px-4 py-3 border-t border-white/8 flex items-center gap-2" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <div className="flex-1 h-8 rounded-full px-3 flex items-center" style={{ background: 'rgba(255,255,255,0.06)' }}>
            <span className="text-zinc-500 text-xs">Mensagem...</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-cyan-600 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5 text-white -rotate-45">
              <path d="M8 0a.75.75 0 0 1 .75.75v6.5h6.5a.75.75 0 0 1 0 1.5H8.75v6.5a.75.75 0 0 1-1.5 0V8.75H.75a.75.75 0 0 1 0-1.5h6.5V.75A.75.75 0 0 1 8 0Z"/>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Page ── */
export default function Landing() {
  const [annual, setAnnual] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen font-sans antialiased" style={{ background: '#0a0a0f', color: '#f4f4f5' }}>

      {/* ══ NAV ══ */}
      <nav className="fixed top-0 inset-x-0 z-50 flex items-center justify-between px-4 sm:px-8 lg:px-10 h-20 overflow-visible"
        style={{ background: 'rgba(10,10,15,0.92)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
        <Link href="/" className="flex items-center shrink-0">
          <img src="/acelera-logo.png" alt="Acelera CRM" className="h-16 sm:h-20 md:h-28 lg:h-36 xl:h-44 w-auto" />
        </Link>

        <div className="hidden md:flex items-center gap-0.5">
          {[['#funcionalidades','Funcionalidades'],['#planos','Planos'],['#comparativo','Comparativo']].map(([h,l])=>(
            <a key={l} href={h} className="px-3 py-2 text-sm rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors font-medium">{l}</a>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link href="/org/login" className="hidden sm:block text-sm text-zinc-400 hover:text-white px-3 py-2 transition-colors font-medium">
            Entrar
          </Link>
          <Link href="/org/login" className="text-xs sm:text-sm font-bold px-3 sm:px-5 py-2 rounded-xl text-white transition-all hover:opacity-90 whitespace-nowrap"
            style={{ background: 'linear-gradient(135deg,#06b6d4,#0891b2)', boxShadow: '0 0 20px rgba(6,182,212,0.4)' }}>
            Começar grátis
          </Link>
          <button className="md:hidden p-2 text-zinc-400 hover:text-white" onClick={()=>setMenuOpen(v=>!v)}>
            <Ico.Menu />
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div className="fixed top-16 inset-x-0 z-40 flex flex-col p-3 gap-1 md:hidden"
          style={{ background: 'rgba(10,10,15,0.97)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          {[['#funcionalidades','Funcionalidades'],['#planos','Planos'],['#comparativo','Comparativo'],['/org/login','Entrar']].map(([h,l])=>(
            <a key={l} href={h} onClick={()=>setMenuOpen(false)}
              className="px-4 py-2.5 text-sm rounded-lg text-zinc-300 hover:text-white hover:bg-white/5 transition-colors">{l}</a>
          ))}
        </div>
      )}

      {/* ══ HERO ══ */}
      <section className="relative pt-20 overflow-hidden">
        {/* background gradients */}
        <div className="absolute inset-0 pointer-events-none">
          <div style={{ position:'absolute', top:'-20%', left:'50%', transform:'translateX(-50%)', width:'800px', height:'600px', background:'radial-gradient(ellipse at center, rgba(6,182,212,0.25) 0%, transparent 70%)', borderRadius:'50%' }}/>
          <div style={{ position:'absolute', bottom:'10%', right:'-10%', width:'400px', height:'400px', background:'radial-gradient(ellipse at center, rgba(99,37,235,0.12) 0%, transparent 70%)' }}/>
          <div style={{ position:'absolute', bottom:'0', left:'0', right:'0', height:'1px', background:'linear-gradient(90deg,transparent,rgba(6,182,212,0.3),transparent)' }}/>
        </div>

        <div className="relative w-full mx-auto px-6 sm:px-10 lg:px-16 xl:px-24 py-10 sm:py-14">
          <div className="grid lg:grid-cols-[1fr_auto] gap-8 lg:gap-12 items-start">

            {/* copy */}
            <div>
              <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-black leading-[1.05] tracking-[-0.03em] mb-6">
                <span className="text-white">Não é um</span>{' '}
                <br className="hidden sm:block" />
                <span style={{ background:'linear-gradient(135deg, #67e8f9 0%, #22d3ee 50%, #06b6d4 100%)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
                  chatbot.
                </span>
                <br />
                <span className="text-white">Fecha vendas.</span>
              </h1>

              <p className="text-base sm:text-lg text-zinc-400 leading-relaxed mb-6 max-w-xl">
                Do "oi" ao pagamento confirmado — sem intervenção humana. O Acelera triagem, analisa documentos, monta cotações, cobra e faz follow-up pelo WhatsApp. Sozinho, 24h por dia.
              </p>

              <div className="flex flex-wrap gap-3 mb-8">
                <Link href="/org/login"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white font-semibold text-sm transition-all hover:scale-105"
                  style={{ background:'linear-gradient(135deg,#06b6d4,#0891b2)', boxShadow:'0 8px 32px rgba(6,182,212,0.4)' }}>
                  Começar grátis por 14 dias <Ico.Arrow />
                </Link>
                <a href="#planos"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-zinc-300 hover:text-white font-semibold text-sm transition-colors"
                  style={{ border:'1px solid rgba(255,255,255,0.1)' }}>
                  Ver planos e preços
                </a>
              </div>

              {/* stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { n: '14', l: 'capacidades exclusivas' },
                  { n: '3',  l: 'providers de IA com fallback' },
                  { n: 'R$197', l: 'plano inicial/mês' },
                  { n: '0%',  l: 'markup no gateway de pagamento' },
                ].map(s => (
                  <div key={s.l} className="p-3 rounded-xl" style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.07)' }}>
                    <p className="text-2xl font-black text-white leading-none mb-1"
                      style={{ background:'linear-gradient(135deg,#22d3ee,#a78bfa)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
                      {s.n}
                    </p>
                    <p className="text-[11px] text-zinc-500 leading-tight">{s.l}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* mockup */}
            <ChatMockup />
          </div>
        </div>
      </section>

      {/* ══ BOT vs AGENTE ══ */}
      <section className="py-14 sm:py-20" style={{ background:'#0d0d14', borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <div className="mx-auto px-6 sm:px-10 lg:px-16 xl:px-24">
          <div className="text-center mb-16">
            <p className="text-xs font-bold uppercase tracking-[0.2em] mb-4" style={{ color:'#22d3ee' }}>Posicionamento</p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-4">Bot vs. Agente de IA</h2>
            <p className="text-zinc-500 max-w-md mx-auto">Chatbots executam scripts. O Acelera raciocina, decide e age sozinho.</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {/* bot */}
            <div className="rounded-2xl overflow-hidden" style={{ border:'1px solid rgba(255,255,255,0.07)', background:'rgba(255,255,255,0.02)' }}>
              <div className="px-6 py-4 flex items-center gap-3" style={{ borderBottom:'1px solid rgba(255,255,255,0.05)', background:'rgba(255,255,255,0.02)' }}>
                <span className="w-2 h-2 rounded-full bg-zinc-500 shrink-0"/>
                <p className="text-sm font-semibold text-zinc-400">Bot / Chatbot tradicional</p>
              </div>
              <div className="p-6 space-y-4">
                {[
                  ['Decisão','Fluxograma fixo (se/então)'],
                  ['Conhecimento','Respostas pré-escritas'],
                  ['Áudio','Ignora completamente'],
                  ['Imagem','Ignora completamente'],
                  ['Vendas','Não vende'],
                  ['Quando falha','"Não entendi, tente novamente"'],
                  ['Disponibilidade','1 provider — quando cai, para'],
                ].map(([k,v])=>(
                  <div key={k} className="flex gap-3">
                    <span className="text-[11px] font-semibold text-zinc-600 uppercase tracking-wide w-24 shrink-0 pt-0.5">{k}</span>
                    <span className="text-sm text-zinc-500">{v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* acelera */}
            <div className="rounded-2xl overflow-hidden relative" style={{ border:'1px solid rgba(6,182,212,0.4)', background:'rgba(6,182,212,0.05)' }}>
              <div className="absolute top-0 left-0 right-0 h-px" style={{ background:'linear-gradient(90deg,transparent,rgba(6,182,212,0.8),transparent)' }}/>
              <div className="px-6 py-4 flex items-center gap-3" style={{ borderBottom:'1px solid rgba(6,182,212,0.15)', background:'rgba(6,182,212,0.08)' }}>
                <span className="w-2 h-2 rounded-full bg-cyan-500 shrink-0 shadow-lg shadow-cyan-500/50"/>
                <p className="text-sm font-semibold text-cyan-300">Agente de IA — Acelera</p>
              </div>
              <div className="p-6 space-y-4">
                {[
                  ['Decisão','Autônomo — usa contexto e histórico completo'],
                  ['Conhecimento','RAG híbrido: semântica + full-text + reranking'],
                  ['Áudio','Transcreve via Whisper e processa normalmente'],
                  ['Imagem','Analisa receitas, documentos, comprovantes'],
                  ['Vendas','Extrai dados, cota, gera PIX, faz follow-up'],
                  ['Quando falha','Detecta sentimento e transfere com contexto'],
                  ['Disponibilidade','3 providers com fallback em milissegundos'],
                ].map(([k,v])=>(
                  <div key={k} className="flex gap-3">
                    <span className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wide w-24 shrink-0 pt-0.5">{k}</span>
                    <span className="text-sm text-white font-medium">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══ FLUXO ══ */}
      <section className="py-14 sm:py-20" style={{ borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <div className="mx-auto px-6 sm:px-10 lg:px-16 xl:px-24">
          <div className="text-center mb-16">
            <p className="text-xs font-bold uppercase tracking-[0.2em] mb-4" style={{ color:'#22d3ee' }}>Fluxo completo</p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-4">Do "oi" ao pagamento confirmado</h2>
            <p className="text-zinc-500">Zero intervenção humana. Nenhum concorrente entrega isso.</p>
          </div>

          <div className="relative flex flex-col sm:flex-row items-stretch sm:items-start gap-3 sm:gap-0">
            {[
              { n:'01', t:'Cliente manda WhatsApp', s:'Qualquer hora, qualquer dia' },
              { n:'02', t:'Agente identifica intenção', s:'Raciocina com contexto' },
              { n:'03', t:'Analisa foto da receita', s:'Visão computacional' },
              { n:'04', t:'Cota e gera o PIX', s:'Motor comercial integrado' },
              { n:'05', t:'Pagamento confirmado', s:'Webhook automático' },
            ].map((s, i, arr) => (
              <div key={s.n} className="flex sm:flex-col items-center sm:items-start flex-1 gap-4 sm:gap-0">
                <div className="flex sm:flex-col items-center sm:items-center w-full sm:text-center">
                  <div className="relative shrink-0 sm:mx-auto">
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl"
                      style={{ background:'linear-gradient(135deg,rgba(6,182,212,0.3),rgba(6,182,212,0.1))', border:'1px solid rgba(6,182,212,0.3)', color:'#67e8f9' }}>
                      {s.n}
                    </div>
                    {i < arr.length - 1 && (
                      <div className="hidden sm:block absolute top-1/2 left-full w-[calc(100%+1.5rem)] h-px -translate-y-1/2 ml-2"
                        style={{ background:'linear-gradient(90deg,rgba(6,182,212,0.4),rgba(6,182,212,0.1))' }}/>
                    )}
                  </div>
                  <div className="sm:mt-4 ml-4 sm:ml-0 sm:px-2">
                    <p className="text-sm font-semibold text-white leading-snug">{s.t}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">{s.s}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 p-5 rounded-2xl flex items-start sm:items-center gap-4"
            style={{ background:'rgba(245,158,11,0.07)', border:'1px solid rgba(245,158,11,0.2)' }}>
            <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-amber-400"
              style={{ background:'rgba(245,158,11,0.15)' }}>
              <svg viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4">
                <path d="M8 1a6.8 6.8 0 0 0-6.8 6.8c0 3.75 3.05 6.8 6.8 6.8S14.8 11.55 14.8 7.8 11.75 1 8 1Zm0 2.5a.5.5 0 0 1 .5.5v4a.5.5 0 0 1-1 0V4a.5.5 0 0 1 .5-.5Zm0 7.5a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Z"/>
              </svg>
            </div>
            <p className="text-sm text-amber-300/80 font-medium">
              Se o cliente não responder: follow-up automático em <strong className="text-amber-300">2h, 24h e 48h</strong> com desconto progressivo — nenhuma venda perdida por inatividade.
            </p>
          </div>
        </div>
      </section>

      {/* ══ 14 FEATURES ══ */}
      <section id="funcionalidades" className="py-14 sm:py-20" style={{ background:'#0d0d14', borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <div className="mx-auto px-6 sm:px-10 lg:px-16 xl:px-24">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-[0.15em] mb-5"
              style={{ background:'rgba(6,182,212,0.1)', border:'1px solid rgba(6,182,212,0.25)', color:'#67e8f9' }}>
              Exclusivo no mercado
            </div>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-4">
              14 capacidades que nenhum<br className="hidden sm:block" /> concorrente tem
            </h2>
            <p className="text-zinc-500 max-w-lg mx-auto">
              Todas numa única plataforma. Sem add-ons, sem cobrança por token, sem surpresas na fatura.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {features.map((f, i) => (
              <div key={i} className="group p-5 rounded-2xl transition-all hover:scale-[1.02]"
                style={{ background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)' }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLElement).style.border = '1px solid rgba(6,182,212,0.35)';
                  (e.currentTarget as HTMLElement).style.background = 'rgba(6,182,212,0.06)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLElement).style.border = '1px solid rgba(255,255,255,0.07)';
                  (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)';
                }}>
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background:'rgba(6,182,212,0.15)', color:'#22d3ee' }}>
                    <FIcon d={featureIcons[i]} />
                  </div>
                  <span className="text-[10px] font-black text-zinc-600 uppercase tracking-widest">#{String(i+1).padStart(2,'0')}</span>
                </div>
                <p className="text-sm font-semibold text-white mb-1.5 leading-snug">{f.title}</p>
                <p className="text-xs text-zinc-500 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ TUDO INCLUÍDO ══ */}
      <section className="py-14 sm:py-20" style={{ borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <div className="mx-auto px-6 sm:px-10 lg:px-16 xl:px-24">
          <div className="text-center mb-14">
            <p className="text-xs font-bold uppercase tracking-[0.2em] mb-4" style={{ color:'#22d3ee' }}>Sem surpresas</p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-4">Tudo incluído em todos os planos</h2>
            <p className="text-zinc-500">Zero módulo bloqueado. Sistema completo desde o primeiro dia.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12">
            {included.map((item, i) => (
              <div key={i} className="flex items-center gap-3 py-3" style={{ borderBottom:'1px solid rgba(255,255,255,0.05)' }}>
                <span className="text-emerald-400 shrink-0"><Ico.Check /></span>
                <span className="text-sm text-zinc-300">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ PRICING ══ */}
      <section id="planos" className="py-14 sm:py-20" style={{ background:'#0d0d14', borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <div className="mx-auto px-6 sm:px-10 lg:px-16 xl:px-24">
          <div className="text-center mb-12">
            <p className="text-xs font-bold uppercase tracking-[0.2em] mb-4" style={{ color:'#22d3ee' }}>Precificação</p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-4">Planos simples, modelo único</h2>
            <p className="text-zinc-500 max-w-md mx-auto mb-8">
              Mensalidade pela base de contatos + porcentagem do que o agente vender pra você. Nenhum concorrente faz isso.
            </p>
            {/* toggle */}
            <div className="inline-flex items-center p-1 rounded-xl gap-1" style={{ background:'rgba(255,255,255,0.05)', border:'1px solid rgba(255,255,255,0.08)' }}>
              {[['Mensal', false],['Anual', true]].map(([label, val])=>(
                <button key={String(label)} onClick={()=>setAnnual(val as boolean)}
                  className="px-5 py-2 rounded-lg text-sm font-semibold transition-all"
                  style={annual===val ? { background:'rgba(6,182,212,0.9)', color:'#fff', boxShadow:'0 2px 8px rgba(6,182,212,0.4)' } : { color:'#71717a' }}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
            {plans.map(p => {
              const mo = annual && p.annual ? Math.round(p.annual/12) : p.price;
              return (
                <div key={p.name} className="relative rounded-2xl flex flex-col transition-transform hover:scale-[1.02]"
                  style={p.pop
                    ? { background:'linear-gradient(160deg,#0c4a6e,#0891b2,#0c4a6e)', border:'1px solid rgba(34,211,238,0.35)', boxShadow:'0 0 50px rgba(6,182,212,0.35)' }
                    : { background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.09)' }}>
                  {p.pop && (
                    <div className="absolute top-0 left-0 right-0 h-px rounded-t-2xl" style={{ background:'linear-gradient(90deg,transparent,rgba(103,232,249,0.7),transparent)' }}/>
                  )}
                  {p.pop && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs font-bold text-white whitespace-nowrap"
                      style={{ background:'linear-gradient(135deg,#06b6d4,#0891b2)', boxShadow:'0 4px 16px rgba(6,182,212,0.6)' }}>
                      Mais popular
                    </div>
                  )}

                  <div className="p-6 flex flex-col flex-1 gap-5">
                    <div>
                      <p className={`text-[11px] font-black uppercase tracking-[0.18em] mb-1.5 ${p.pop ? 'text-cyan-200' : 'text-zinc-500'}`}>{p.name}</p>
                      <p className={`text-sm font-medium ${p.pop ? 'text-cyan-200' : 'text-zinc-400'}`}>até <span className="font-bold text-white">{p.contacts}</span> contatos/mês</p>
                    </div>

                    <div>
                      {mo ? (
                        <>
                          <div className="flex items-end gap-1 leading-none mb-1">
                            <span className={`text-4xl font-black ${p.pop ? 'text-white' : 'text-white'}`}>R${mo}</span>
                            <span className={`text-sm mb-1 ${p.pop ? 'text-cyan-300' : 'text-zinc-500'}`}>/mês</span>
                          </div>
                          {annual && p.annual && (
                            <p className={`text-xs font-medium ${p.pop ? 'text-cyan-200' : 'text-emerald-400'}`}>
                              R${p.annual.toLocaleString('pt-BR')}/ano
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-3xl font-black text-white">Sob consulta</p>
                      )}
                    </div>

                    <div className="p-3 rounded-xl" style={{ background: p.pop ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.04)', border: p.pop ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(255,255,255,0.06)' }}>
                      <p className={`text-xs ${p.pop ? 'text-cyan-300' : 'text-zinc-500'}`}>% sobre finalização</p>
                      <p className={`text-lg font-black mt-0.5 ${p.pop ? 'text-white' : 'text-white'}`}>{p.pct}</p>
                      <p className={`text-[11px] mt-1 ${p.pop ? 'text-cyan-400' : 'text-zinc-600'}`}>Cobrado só quando o agente vende</p>
                    </div>

                    <Link href="/org/login" className="mt-auto flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all"
                      style={p.pop
                        ? { background:'#fff', color:'#0891b2' }
                        : { background:'rgba(6,182,212,0.15)', color:'#67e8f9', border:'1px solid rgba(6,182,212,0.3)' }}>
                      {p.price ? 'Começar agora' : 'Falar com vendas'}
                      <Ico.Arrow />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* volume table */}
          <div className="mt-8 rounded-2xl overflow-hidden" style={{ border:'1px solid rgba(255,255,255,0.07)', background:'rgba(255,255,255,0.02)' }}>
            <div className="px-6 py-4" style={{ borderBottom:'1px solid rgba(255,255,255,0.05)' }}>
              <p className="text-sm font-semibold text-white">Desconto progressivo — quanto mais o agente vende, menor a taxa</p>
              <p className="text-xs text-zinc-500 mt-0.5">Alinhamento total de incentivos: o Acelera só ganha mais quando você ganha mais</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ borderBottom:'1px solid rgba(255,255,255,0.05)', background:'rgba(255,255,255,0.02)' }}>
                    <th className="text-left px-6 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wide">Faturamento via agente/mês</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wide text-center">Starter</th>
                    <th className="px-4 py-3 text-xs font-bold text-cyan-400 uppercase tracking-wide text-center">Growth</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wide text-center">Scale</th>
                    <th className="px-4 py-3 text-xs font-semibold text-zinc-500 uppercase tracking-wide text-center">Enterprise</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Até R$ 10.000','3%','2,5%','2%','Negociável'],
                    ['R$ 10.001 a R$ 50.000','2,5%','2%','1,5%','Negociável'],
                    ['R$ 50.001 a R$ 150.000','2%','1,5%','1%','Negociável'],
                    ['Acima de R$ 150.000','1,5%','1%','Sob consulta','Negociável'],
                  ].map(([f,st,gr,sc,en],ri)=>(
                    <tr key={f} style={{ borderTop:'1px solid rgba(255,255,255,0.04)', background: ri%2===0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                      <td className="px-6 py-3.5 text-zinc-400">{f}</td>
                      <td className="px-4 py-3.5 text-center font-medium text-zinc-300">{st}</td>
                      <td className="px-4 py-3.5 text-center font-bold text-cyan-400">{gr}</td>
                      <td className="px-4 py-3.5 text-center font-medium text-zinc-300">{sc}</td>
                      <td className="px-4 py-3.5 text-center text-zinc-600">{en}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-6 text-sm text-zinc-500">
            <span><span className="text-zinc-300 font-semibold">+R$ 67/mês</span> — pacote adicional de +2.000 contatos</span>
            <span className="hidden sm:block w-px h-5 my-auto" style={{ background:'rgba(255,255,255,0.1)' }}/>
            <span><span className="text-zinc-300 font-semibold">R$ 200/hora</span> — consultoria e integrações sob demanda</span>
          </div>
        </div>
      </section>

      {/* ══ COMPARATIVO ══ */}
      <section id="comparativo" className="py-14 sm:py-20" style={{ borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <div className="mx-auto px-6 sm:px-10 lg:px-16 xl:px-24">
          <div className="text-center mb-14">
            <p className="text-xs font-bold uppercase tracking-[0.2em] mb-4" style={{ color:'#22d3ee' }}>Comparativo</p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white mb-4">Acelera vs. mercado</h2>
            <p className="text-zinc-500 max-w-xl mx-auto">
              O único CRM com agente IA autônomo + visão computacional + motor comercial + pagamentos integrados na mesma plataforma.
            </p>
          </div>

          {/* feature comparison */}
          <div className="rounded-2xl overflow-hidden mb-4" style={{ border:'1px solid rgba(255,255,255,0.07)', background:'rgba(255,255,255,0.02)' }}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ borderBottom:'1px solid rgba(255,255,255,0.06)', background:'rgba(255,255,255,0.03)' }}>
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-zinc-500 uppercase tracking-wide min-w-[160px]">Funcionalidade</th>
                    {['Blip','Zenvia','SleekFlow','WATI','Respond.io','Botpress'].map(h=>(
                      <th key={h} className="px-3 py-3.5 text-xs font-semibold text-zinc-600 uppercase tracking-wide text-center">{h}</th>
                    ))}
                    <th className="px-5 py-3.5 text-xs font-bold text-cyan-400 uppercase tracking-wide text-center" style={{ background:'rgba(6,182,212,0.08)' }}>Acelera</th>
                  </tr>
                </thead>
                <tbody>
                  {compRows.map((r,ri)=>(
                    <tr key={r.f} style={{ borderTop:'1px solid rgba(255,255,255,0.04)', background: ri%2===0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                      <td className="px-5 py-3 font-medium text-zinc-300">{r.f}</td>
                      <td className="px-3 py-3 text-center"><Cell v={r.blip}/></td>
                      <td className="px-3 py-3 text-center"><Cell v={r.zenvia}/></td>
                      <td className="px-3 py-3 text-center"><Cell v={r.sleek}/></td>
                      <td className="px-3 py-3 text-center"><Cell v={r.wati}/></td>
                      <td className="px-3 py-3 text-center"><Cell v={r.respond}/></td>
                      <td className="px-3 py-3 text-center"><Cell v={r.botpress}/></td>
                      <td className="px-5 py-3 text-center" style={{ background:'rgba(6,182,212,0.06)' }}><Cell v={true}/></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* price comparison */}
          <div className="rounded-2xl overflow-hidden" style={{ border:'1px solid rgba(255,255,255,0.07)', background:'rgba(255,255,255,0.02)' }}>
            <div className="px-5 py-4" style={{ borderBottom:'1px solid rgba(255,255,255,0.05)', background:'rgba(255,255,255,0.02)' }}>
              <p className="text-sm font-semibold text-white">Comparativo de preço de entrada</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-zinc-600 uppercase tracking-wide">Plataforma</th>
                    <th className="text-right px-5 py-3 text-xs font-semibold text-zinc-600 uppercase tracking-wide">Entrada</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-zinc-600 uppercase tracking-wide hidden sm:table-cell">O que entrega</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Manychat Pro','~R$ 80/mês','500 contatos, automação básica, sem IA, sem CRM'],
                    ['Kommo Base','~R$ 80/user/mês','CRM básico, 1 usuário, sem IA'],
                    ['Tidio Lyro','~R$ 207/mês','50 conversas IA, sem CRM, sem WhatsApp'],
                    ['Blip Go','R$ 299/mês','100 disparos, sem CRM, sem IA real'],
                    ['WATI Growth','~R$ 314/mês','5 users, 1.000 sessions chatbot, sem CRM'],
                    ['Zenvia Essential','R$ 610/mês + R$649 setup','10 users, 500 interações, sem IA autônoma'],
                    ['SleekFlow Pro','~R$ 1.060/mês','2.000 MACs, CRM, AI Assistant, Flow Builder'],
                    ['Blip Startup','~R$ 1.199/mês','Franquia conversas, chatbot, sem CRM de vendas'],
                  ].map(([n,p,d],ri)=>(
                    <tr key={n} style={{ borderTop:'1px solid rgba(255,255,255,0.04)', background: ri%2===0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                      <td className="px-5 py-3 font-medium text-zinc-300">{n}</td>
                      <td className="px-5 py-3 text-right text-zinc-500 whitespace-nowrap">{p}</td>
                      <td className="px-5 py-3 text-zinc-500 hidden sm:table-cell">{d}</td>
                    </tr>
                  ))}
                  <tr style={{ borderTop:'1px solid rgba(6,182,212,0.2)', background:'rgba(6,182,212,0.08)' }}>
                    <td className="px-5 py-4 font-bold text-cyan-300">Acelera Starter</td>
                    <td className="px-5 py-4 text-right font-black text-cyan-300 whitespace-nowrap">R$ 197/mês</td>
                    <td className="px-5 py-4 text-cyan-400 hidden sm:table-cell">1.000 contatos, CRM completo, agente IA, RAG, WhatsApp, Flow Builder — tudo incluso</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ══ CTA FINAL ══ */}
      <section className="py-14 sm:py-20 relative overflow-hidden" style={{ background:'#0d0d14', borderTop:'1px solid rgba(255,255,255,0.05)' }}>
        <div className="absolute inset-0 pointer-events-none">
          <div style={{ position:'absolute', top:'50%', left:'50%', transform:'translate(-50%,-50%)', width:'600px', height:'400px', background:'radial-gradient(ellipse at center, rgba(6,182,212,0.2) 0%, transparent 70%)' }}/>
        </div>
        <div className="relative mx-auto px-6 sm:px-10 lg:px-16 xl:px-24 text-center">
          <h2 className="text-4xl sm:text-5xl font-black text-white tracking-tight leading-tight mb-5">
            Venda enquanto<br />
            <span style={{ background:'linear-gradient(135deg,#22d3ee,#a78bfa)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
              você dorme.
            </span>
          </h2>
          <p className="text-lg text-zinc-400 mb-10 max-w-md mx-auto leading-relaxed">
            14 dias grátis, sem cartão de crédito. O agente começa a trabalhar no mesmo dia da ativação.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/org/login"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl text-white font-bold text-base transition-all hover:scale-105"
              style={{ background:'linear-gradient(135deg,#06b6d4,#7c3aed)', boxShadow:'0 8px 40px rgba(6,182,212,0.5)' }}>
              Começar grátis por 14 dias <Ico.Arrow />
            </Link>
            <Link href="/superadmin/login"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl text-zinc-400 hover:text-white font-semibold text-base transition-colors"
              style={{ border:'1px solid rgba(255,255,255,0.1)' }}>
              Acesso administrador
            </Link>
          </div>
        </div>
      </section>

      {/* ══ FOOTER ══ */}
      <footer style={{ borderTop:'1px solid rgba(255,255,255,0.06)', background:'#080810' }}>
        <div className="mx-auto px-6 sm:px-10 lg:px-16 xl:px-24 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md flex items-center justify-center text-white font-black text-[10px] shrink-0"
              style={{ background:'linear-gradient(135deg,#06b6d4,#0891b2)' }}>A</div>
            <span className="font-bold text-sm text-white">Acelera CRM</span>
            <span className="text-zinc-600 text-sm">· CRM com Agente de IA</span>
          </div>
          <div className="flex items-center gap-5 text-sm text-zinc-600">
            <Link href="/org/login" className="hover:text-zinc-300 transition-colors">Entrar</Link>
            <Link href="/superadmin/login" className="hover:text-zinc-300 transition-colors">Admin</Link>
            <span>© {new Date().getFullYear()} Acelera CRM</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
