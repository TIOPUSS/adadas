import { Contact, ClientDetails } from '@/types/chat';
import { Mail, Phone, Building2, Calendar, FileText, X, Briefcase, BarChart, Sparkles, FileText as FileIcon, Linkedin, DollarSign, Tag, ExternalLink, Pencil, Save, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { ResumeModal } from '@/components/modals/ResumeModal';
import { ContractModal } from '@/components/modals/ContractModal';
import { AvatarModal } from '@/components/modals/AvatarModal';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { getAuthHeaders } from '@/lib/auth';

interface ClientProfileProps {
    contact: Contact;
    details: ClientDetails;
    onClose: () => void;
    tenantType?: 'farmacia' | 'rh' | 'geral';
}

export function ClientProfile({ contact, details, onClose, tenantType = 'geral' }: ClientProfileProps) {
    const [isResumeOpen, setIsResumeOpen] = useState(false);
    const [isContractOpen, setIsContractOpen] = useState(false);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [profileForm, setProfileForm] = useState({
        linkedinUrl: (details as any).linkedinUrl || '',
        expectedSalary: (details as any).expectedSalary ? String((details as any).expectedSalary) : '',
        skills: (details as any).skills || '',
        resumeUrl: (details as any).resumeUrl || '',
        employmentStatus: (details as any).employmentStatus || '',
    });

    const handleSaveProfile = async () => {
        setSavingProfile(true);
        setSaveMsg(null);
        try {
            const body: any = {};
            if (profileForm.linkedinUrl !== undefined) body.linkedinUrl = profileForm.linkedinUrl || null;
            if (profileForm.expectedSalary) body.expectedSalary = parseFloat(profileForm.expectedSalary);
            if (profileForm.skills !== undefined) body.skills = profileForm.skills || null;
            if (profileForm.resumeUrl !== undefined) body.resumeUrl = profileForm.resumeUrl || null;
            if (profileForm.employmentStatus) body.employmentStatus = profileForm.employmentStatus || null;

            const res = await fetch(`/api/contacts/${details.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Erro ao salvar');
            }
            setSaveMsg({ type: 'success', text: 'Perfil atualizado com sucesso' });
            setEditingProfile(false);
            setTimeout(() => setSaveMsg(null), 3000);
        } catch (err: any) {
            setSaveMsg({ type: 'error', text: err.message });
        } finally {
            setSavingProfile(false);
        }
    };

    const candidateData: any = {
        id: details.id,
        name: details.internalName || contact.name,
        avatar: contact.avatar,
        score: details.score,
        status: details.employmentStatus === 'Employed' ? 'Hired' :
                details.employmentStatus === 'Seeking' ? 'Screening' : 'Applied',
        appliedDate: details.since,
        aiAnalysis: details.aiAnalysis,
        resumeUrl: details.resumeUrl,
        resumeText: details.resumeText,
    };

    return (
        <>
            <div className="h-full flex flex-col bg-white dark:bg-gray-950 overflow-y-auto relative">
                {/* Header */}
                <div className="p-6 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center sticky top-0 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md z-10">
                    <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                        <Briefcase className="w-5 h-5 text-purple-600" />
                        Perfil Profissional
                    </h2>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>

                <div className="p-6 space-y-8">
                    {/* ... existing profile card ... */}
                    <div className="text-center">
                        <UserAvatar
                            src={contact.avatar}
                            name={contact.name}
                            className="w-24 h-24 mx-auto mb-4 border-4 border-gray-100 dark:border-gray-800 shadow-lg cursor-pointer hover:opacity-90"
                            onClick={() => setIsPreviewOpen(true)}
                        />
                        <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100">{details.internalName || contact.name}</h3>
                        <p className="text-gray-500 dark:text-gray-400 text-sm mb-2">{details.company}</p>

                        <div className="flex flex-col items-center gap-2 mb-4">
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-medium border border-gray-200 dark:border-gray-700">
                                <Building2 className="w-3 h-3" />
                                {details.area}
                            </div>

                            {/* Employment Status Badge */}
                            {details.employmentStatus && (
                                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border
                                    ${details.employmentStatus === 'Employed'
                                        ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-900/30'
                                        : details.employmentStatus === 'New'
                                            ? 'bg-cyan-50 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-400 border-cyan-100 dark:border-cyan-900/30'
                                            : 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-400 border-indigo-100 dark:border-indigo-900/30'
                                    }`}>
                                    <span className="relative flex h-2 w-2">
                                        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${details.employmentStatus === 'Employed' ? 'bg-emerald-400' :
                                            details.employmentStatus === 'New' ? 'bg-cyan-400' : 'bg-indigo-400'
                                            }`}></span>
                                        <span className={`relative inline-flex rounded-full h-2 w-2 ${details.employmentStatus === 'Employed' ? 'bg-emerald-500' :
                                            details.employmentStatus === 'New' ? 'bg-cyan-500' : 'bg-indigo-500'
                                            }`}></span>
                                    </span>
                                    {details.employmentStatus === 'Employed' ? 'Empregada' :
                                        details.employmentStatus === 'New' ? 'Novo' : 'Procurando'}
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3 mt-2">
                            <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800">
                                <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Score</div>
                                <div className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center justify-center gap-1">
                                    <BarChart className="w-4 h-4 text-blue-500" />
                                    {details.score}/100
                                </div>
                            </div>
                            <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800">
                                <div className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Status</div>
                                <span className={`inline-block px-2 py-0.5 rounded text-sm font-bold 
                                    ${details.status === 'Ativo' ? 'text-green-600' :
                                        details.status === 'Pendente' ? 'text-blue-600' :
                                            'text-gray-600'}`}>
                                    {details.status}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Contact & Documents */}
                    <div className="space-y-4">
                        <h4 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Contato & Docs</h4>

                        <div className="space-y-3">
                            <div className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors group">
                                <div className="p-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-lg group-hover:scale-110 transition-transform">
                                    <Mail className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{details.email}</p>
                                    <p className="text-xs text-gray-500">Email Corporativo</p>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors group">
                                <div className="p-2 bg-green-50 dark:bg-green-900/20 text-green-600 rounded-lg group-hover:scale-110 transition-transform">
                                    <Phone className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{details.phone}</p>
                                    <p className="text-xs text-gray-500">Telefone Comercial</p>
                                </div>
                            </div>

                            {/* Resume Modal Trigger */}
                            <button
                                onClick={() => setIsResumeOpen(true)}
                                className="w-full flex items-center gap-3 p-3 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 hover:border-purple-500 hover:bg-purple-50 dark:hover:bg-purple-900/10 cursor-pointer transition-all group text-left"
                            >
                                <div className="p-2 bg-gray-100 dark:bg-gray-800 text-gray-600 rounded-lg group-hover:bg-purple-100 dark:group-hover:bg-purple-900/50 group-hover:text-purple-600 transition-colors">
                                    <FileIcon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">Visualizar Currículo</p>
                                    <p className="text-xs text-gray-500">Clique para análise IA</p>
                                </div>
                                <Sparkles className="w-3 h-3 text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </button>

                            {/* Contract Modal Trigger - Conditionally Rendered */}
                            {details.employmentStatus === 'Employed' && (
                                <button
                                    onClick={() => setIsContractOpen(true)}
                                    className="w-full flex items-center gap-3 p-3 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/10 cursor-pointer transition-all group text-left"
                                >
                                    <div className="p-2 bg-gray-100 dark:bg-gray-800 text-gray-600 rounded-lg group-hover:bg-blue-100 dark:group-hover:bg-blue-900/50 group-hover:text-blue-600 transition-colors">
                                        <FileText className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">Visualizar Contrato</p>
                                        <p className="text-xs text-gray-500">Termos e Vigência</p>
                                    </div>
                                </button>
                            )}
                        </div>

                    </div>

                    {/* Additional Info */}
                    <div className="pt-4 border-t border-gray-100 dark:border-gray-800">
                        <div className="flex items-center gap-2 text-gray-500 text-sm mb-2">
                            <Calendar className="w-4 h-4" />
                            <span>Cliente desde {details.since}</span>
                        </div>
                        <div className="flex items-start gap-2 text-gray-500 text-sm">
                            <FileText className="w-4 h-4 mt-0.5" />
                            <p className="line-clamp-3">{details.notes}</p>
                        </div>
                    </div>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-2 pt-2">
                        {details.tags.map((tag, i) => (
                            <span key={i} className="px-3 py-1 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded-full text-xs font-medium">
                                #{tag}
                            </span>
                        ))}
                    </div>

                    {/* Perfil Profissional - apenas para RH */}
                    {tenantType === 'rh' && (
                        <div className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-3">
                            <div className="flex items-center justify-between">
                                <h4 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-2">
                                    <Briefcase className="w-4 h-4" />
                                    Perfil Profissional
                                </h4>
                                <button
                                    onClick={() => setEditingProfile(prev => !prev)}
                                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 transition-colors"
                                >
                                    <Pencil className="w-3 h-3" />
                                    {editingProfile ? 'Cancelar' : 'Editar'}
                                </button>
                            </div>

                            {saveMsg && (
                                <div className={`text-xs px-3 py-2 rounded-lg ${saveMsg.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400'}`}>
                                    {saveMsg.text}
                                </div>
                            )}

                            {editingProfile ? (
                                <div className="space-y-3">
                                    <div>
                                        <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1 font-medium">LinkedIn URL</label>
                                        <input
                                            type="url"
                                            value={profileForm.linkedinUrl}
                                            onChange={e => setProfileForm(f => ({ ...f, linkedinUrl: e.target.value }))}
                                            placeholder="https://linkedin.com/in/..."
                                            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1 font-medium">Pretensão Salarial (R$)</label>
                                        <input
                                            type="number"
                                            value={profileForm.expectedSalary}
                                            onChange={e => setProfileForm(f => ({ ...f, expectedSalary: e.target.value }))}
                                            placeholder="Ex: 5000"
                                            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1 font-medium">Habilidades (separadas por vírgula)</label>
                                        <input
                                            type="text"
                                            value={profileForm.skills}
                                            onChange={e => setProfileForm(f => ({ ...f, skills: e.target.value }))}
                                            placeholder="Ex: JavaScript, React, Node.js"
                                            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1 font-medium">URL do Currículo</label>
                                        <input
                                            type="url"
                                            value={profileForm.resumeUrl}
                                            onChange={e => setProfileForm(f => ({ ...f, resumeUrl: e.target.value }))}
                                            placeholder="https://..."
                                            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1 font-medium">Status de Emprego</label>
                                        <select
                                            value={profileForm.employmentStatus}
                                            onChange={e => setProfileForm(f => ({ ...f, employmentStatus: e.target.value }))}
                                            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                        >
                                            <option value="">Não informado</option>
                                            <option value="buscando">Buscando Oportunidade</option>
                                            <option value="empregado">Empregado</option>
                                            <option value="freelancer">Freelancer</option>
                                        </select>
                                    </div>
                                    <button
                                        onClick={handleSaveProfile}
                                        disabled={savingProfile}
                                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                                    >
                                        {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                        Salvar Perfil
                                    </button>
                                </div>
                            ) : (
                                <>
                                    {(details as any).expectedSalary && (
                                        <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/10">
                                            <DollarSign className="w-4 h-4 text-emerald-600 shrink-0" />
                                            <div>
                                                <p className="text-xs text-gray-500">Pretensão Salarial</p>
                                                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                    R$ {(details as any).expectedSalary.toLocaleString('pt-BR')}
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {(details as any).linkedinUrl && (
                                        <a href={(details as any).linkedinUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/10 transition-colors group">
                                            <Linkedin className="w-4 h-4 text-blue-600 shrink-0" />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-medium text-blue-600 truncate">LinkedIn</p>
                                            </div>
                                            <ExternalLink className="w-3 h-3 text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </a>
                                    )}

                                    {(details as any).skills && (
                                        <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900">
                                            <div className="flex items-center gap-1.5 mb-2">
                                                <Tag className="w-3.5 h-3.5 text-gray-500" />
                                                <p className="text-xs text-gray-500 font-medium">Habilidades</p>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {((details as any).skills as string).split(',').map((s: string, i: number) => (
                                                    <span key={i} className="px-2.5 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-xs font-medium">
                                                        {s.trim()}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {(details as any).resumeUrl && (
                                        <a href={(details as any).resumeUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 hover:border-violet-500 hover:bg-violet-50 dark:hover:bg-violet-900/10 transition-all group text-left">
                                            <FileIcon className="w-4 h-4 text-gray-500 group-hover:text-violet-600 transition-colors" />
                                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300 group-hover:text-violet-600 transition-colors">Ver Currículo</span>
                                            <ExternalLink className="w-3 h-3 ml-auto text-violet-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </a>
                                    )}

                                    {(details as any).employmentStatus && (
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs text-gray-500">Status:</span>
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                                                (details as any).employmentStatus === 'buscando'
                                                    ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                                                    : (details as any).employmentStatus === 'empregado'
                                                    ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                                                    : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                                            }`}>
                                                {({ buscando: 'Buscando Oportunidade', empregado: 'Empregado', freelancer: 'Freelancer' } as Record<string, string>)[(details as any).employmentStatus] || (details as any).employmentStatus}
                                            </span>
                                        </div>
                                    )}

                                    {!(details as any).linkedinUrl && !(details as any).skills && !(details as any).expectedSalary && !(details as any).resumeUrl && (
                                        <p className="text-xs text-gray-400 dark:text-gray-600 italic">Nenhuma informação profissional cadastrada. Clique em Editar para adicionar.</p>
                                    )}
                                </>
                            )}
                        </div>
                    )}

                    {/* Timeline de Atendimento */}
                    {details.timeline && details.timeline.length > 0 && (
                        <div className="pt-6 border-t border-gray-100 dark:border-gray-800">
                            <h4 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                                <Calendar className="w-4 h-4" />
                                Histórico de Atendimento
                            </h4>
                            <div className="relative pl-6">
                                {/* Vertical Line */}
                                <div className="absolute left-2 top-0 bottom-0 w-0.5 bg-gray-200 dark:bg-gray-700"></div>

                                <div className="space-y-4">
                                    {details.timeline.map((event, idx) => (
                                        <div
                                            key={idx}
                                            className="relative animate-in fade-in slide-in-from-left-2"
                                            style={{ animationDelay: `${idx * 100}ms` }}
                                        >
                                            {/* Event Dot */}
                                            <div className={`absolute -left-4 w-4 h-4 rounded-full border-2 border-white dark:border-gray-950 shadow-sm
                                                ${event.type === 'contact' ? 'bg-blue-500' :
                                                    event.type === 'transfer' ? 'bg-blue-500' :
                                                        event.type === 'sale' ? 'bg-emerald-500' :
                                                            'bg-red-500'}`}
                                            ></div>

                                            <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-3 ml-2 border border-gray-100 dark:border-gray-800">
                                                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                                    {event.event}
                                                </p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                    {event.date}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <ResumeModal
                candidate={candidateData}
                isOpen={isResumeOpen}
                onClose={() => setIsResumeOpen(false)}
            />

            <ContractModal
                clientName={details.company || details.internalName}
                isOpen={isContractOpen}
                onClose={() => setIsContractOpen(false)}
            />

            <AvatarModal
                isOpen={isPreviewOpen}
                onClose={() => setIsPreviewOpen(false)}
                imageUrl={contact.avatar}
                name={contact.name}
            />
        </>
    );
}
