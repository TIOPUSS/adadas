import { useState } from 'react';
import { CompanyProfileDetails, JobVacancy } from '@/types/chat';
import { Mail, Phone, Building2, Calendar, FileText, X, Briefcase, BarChart, Sparkles, DollarSign, Users } from 'lucide-react';
import { VacancyModal } from '@/components/modals/VacancyModal';
import { NewJobModal } from '@/components/modals/NewJobModal';

interface CompanyProfileProps {
    details: CompanyProfileDetails;
    onClose: () => void;
}

export function CompanyProfile({ details, onClose }: CompanyProfileProps) {
    const [selectedVacancy, setSelectedVacancy] = useState<JobVacancy | null>(null);
    const [isNewJobOpen, setIsNewJobOpen] = useState(false);

    return (
        <div className="h-full flex flex-col bg-white dark:bg-gray-950 overflow-y-auto relative">
            {/* Header */}
            <div className="p-6 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center sticky top-0 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md z-10">
                <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-purple-600" />
                    Perfil Corporativo
                </h2>
                <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
                    <X className="w-5 h-5 text-gray-500" />
                </button>
            </div>

            <div className="p-6 space-y-8">
                {/* Company Card */}
                <div className="text-center">
                    <div className="w-24 h-24 rounded-2xl mx-auto mb-4 bg-white dark:bg-gray-900 border-4 border-white dark:border-gray-800 shadow-lg flex items-center justify-center overflow-hidden">
                        {details.avatar ? (
                            <img src={details.avatar} alt={details.internalName} className="w-full h-full object-contain p-2" suppressHydrationWarning />
                        ) : (
                            <Building2 className="w-12 h-12 text-gray-400" />
                        )}
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100">{details.internalName}</h3>
                    <p className="text-gray-500 dark:text-gray-400 text-sm mb-2">{details.area}</p>

                    {/* Contract Value Badge */}
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-xs font-bold border border-green-200 dark:border-green-800 mb-4">
                        <DollarSign className="w-3 h-3" />
                        {details.contractValue}
                    </div>

                    {/* Stats Grid */}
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

                {/* Vacancies Section (The key feature) */}
                <div>
                    <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 flex items-center gap-2">
                        <Users className="w-4 h-4 text-purple-600" />
                        Vagas em Aberto
                    </h4>
                    <div className="space-y-2">
                        {details.vacancies.map((vaga, i) => (
                            <div
                                key={i}
                                onClick={() => setSelectedVacancy(vaga)}
                                className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-100 dark:border-gray-800 cursor-pointer hover:border-purple-300 dark:hover:border-purple-800/50 transition-colors group"
                            >
                                <div>
                                    <p className="font-medium text-sm text-gray-900 dark:text-gray-200 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">{vaga.title}</p>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className={`w-2 h-2 rounded-full ${vaga.status === 'Open' ? 'bg-green-500' : 'bg-red-500'}`}></span>
                                        <span className="text-xs text-gray-500">{vaga.status === 'Open' ? 'Aberta' : 'Fechada'}</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="block text-lg font-bold text-gray-900 dark:text-gray-100">{vaga.candidates.length}</span>
                                    <span className="text-[10px] text-gray-500 uppercase">Candidatos</span>
                                </div>
                            </div>
                        ))}
                    </div>
                    <button
                        onClick={() => setIsNewJobOpen(true)}
                        className="w-full mt-3 py-2 text-sm text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800 border-dashed transition-colors flex items-center justify-center gap-2"
                    >
                        + Nova Vaga
                    </button>
                </div>

                {/* AI Analysis Section */}
                <div className={`p-4 rounded-xl border relative shadow-sm
                    ${details.analysisStatus === 'positive' ? 'bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800' :
                        details.analysisStatus === 'improvement' ? 'bg-blue-50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800' :
                            'bg-blue-50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800'}`}>

                    <div className="absolute -top-2 left-4 bg-white dark:bg-gray-950 px-2 py-0.5 rounded-full border shadow-sm">
                        <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-blue-500 fill-blue-500" /> Análise de Conta
                        </span>
                    </div>

                    <p className="text-sm leading-relaxed text-gray-800 dark:text-gray-200 mt-2">
                        {details.aiAnalysis}
                    </p>
                </div>

                {/* Contact Info */}
                <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <div className="flex items-center gap-3">
                        <Mail className="w-4 h-4 text-gray-400" />
                        <span className="text-sm text-gray-600 dark:text-gray-300">{details.email}</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <Phone className="w-4 h-4 text-gray-400" />
                        <span className="text-sm text-gray-600 dark:text-gray-300">{details.phone}</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <Calendar className="w-4 h-4 text-gray-400" />
                        <span className="text-sm text-gray-600 dark:text-gray-300">Cliente desde {details.since}</span>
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
            </div>

            {/* Modals */}
            <VacancyModal
                isOpen={!!selectedVacancy}
                onClose={() => setSelectedVacancy(null)}
                vacancy={selectedVacancy}
            />
            <NewJobModal
                isOpen={isNewJobOpen}
                onClose={() => setIsNewJobOpen(false)}
            />
        </div>
    );
}
