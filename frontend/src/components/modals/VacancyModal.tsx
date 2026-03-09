import { useState } from 'react';
import { JobVacancy, Candidate } from '@/types/chat';
import { Modal } from '@/components/ui/Modal';
import { Bot, User, Clock, FileText, CheckCircle2 } from 'lucide-react';
import { ResumeModal } from '@/components/modals/ResumeModal';

interface VacancyModalProps {
    isOpen: boolean;
    onClose: () => void;
    vacancy: JobVacancy | null;
}

export function VacancyModal({ isOpen, onClose, vacancy }: VacancyModalProps) {
    const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);

    if (!vacancy) return null;
 
    return (
        <>
            <Modal isOpen={isOpen} onClose={onClose} title={`Detalhes da Vaga: ${vacancy.title}`} size="lg">
                <div className="space-y-8">
                    {/* Header Information */}
                    {/* ... (keep existing header code) ... */}
                    <div className="flex flex-wrap gap-4 text-sm text-gray-500 dark:text-gray-400">
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 rounded-full">
                            <div className={`w-2 h-2 rounded-full ${vacancy.status === 'Open' ? 'bg-green-500' : 'bg-gray-400'}`}></div>
                            {vacancy.status === 'Open' ? 'Aberta' : 'Fechada'}
                        </div>
                        {vacancy.salaryRange && (
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 rounded-full border border-green-100 dark:border-green-900/30">
                                💵 {vacancy.salaryRange}
                            </div>
                        )}
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 rounded-full border border-blue-100 dark:border-blue-900/30">
                            <User className="w-3 h-3" /> {vacancy.candidates.length} Candidatos
                        </div>
                    </div>

                    {/* Description & Requirements */}
                    <div className="grid md:grid-cols-3 gap-6">
                        <div className="md:col-span-2 space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">Descrição</h3>
                            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
                                {vacancy.description || "Nenhuma descrição informada."}
                            </p>
                        </div>
                        <div className="space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-400">Requisitos</h3>
                            <ul className="space-y-2">
                                {vacancy.requirements?.map((req, i) => (
                                    <li key={i} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                                        <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                                        {req}
                                    </li>
                                )) || <span className="text-gray-400 text-sm italic">Não especificado</span>}
                            </ul>
                        </div>
                    </div>

                    <hr className="border-gray-100 dark:border-gray-800" />

                    {/* Candidates List */}
                    <div>
                        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                            <User className="w-5 h-5 text-brand-gold" />
                            Candidatos Selecionados
                            <span className="ml-auto text-xs font-normal text-brand-gold bg-blue-50 px-2 py-1 rounded-full dark:bg-blue-900/30 dark:text-blue-400">
                                Match via IA
                            </span>
                        </h3>

                        <div className="grid gap-4">
                            {vacancy.candidates.length > 0 ? (
                                vacancy.candidates.map(candidate => (
                                    <div key={candidate.id} className="flex items-center justify-between p-4 rounded-xl border border-gray-100 dark:border-gray-800 hover:border-brand-gold/30 dark:hover:border-brand-gold/50 bg-white dark:bg-gray-900/50 transition-colors group">
                                        <div className="flex items-center gap-4">
                                            <div className="relative">
                                                <img src={candidate.avatar} alt={candidate.name} className="w-12 h-12 rounded-full object-cover" />
                                                <div className="absolute -bottom-1 -right-1 bg-white dark:bg-gray-900 rounded-full p-0.5">
                                                    <div className="w-4 h-4 rounded-full bg-green-500 border-2 border-white dark:border-gray-900"></div>
                                                </div>
                                            </div>
                                            <div>
                                                <h4 className="font-semibold text-gray-900 dark:text-gray-100">{candidate.name}</h4>
                                                <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                                                    <span className="flex items-center gap-1">
                                                        <Clock className="w-3 h-3" /> {candidate.appliedDate}
                                                    </span>
                                                    <span className={`px-2 py-0.5 rounded-full ${candidate.status === 'Interview' ? 'bg-blue-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-blue-400' :
                                                        candidate.status === 'Offer' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                                                            'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400'
                                                        }`}>
                                                        {candidate.status}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4">
                                            <div className="text-right hidden sm:block">
                                                <div className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Match Score</div>
                                                <div className="text-lg font-bold text-brand-gold dark:text-blue-400">{candidate.score}%</div>
                                            </div>
                                            <button
                                                onClick={() => setSelectedCandidate(candidate)}
                                                className="p-2 text-gray-400 hover:text-brand-gold dark:hover:text-blue-400 bg-gray-50 dark:bg-gray-800 rounded-lg transition-colors"
                                            >
                                                <FileText className="w-5 h-5" />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="text-center py-10 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 text-gray-400">
                                    <User className="w-10 h-10 mx-auto mb-3 opacity-20" />
                                    <p>Nenhum candidato aplicado ainda.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </Modal>

            <ResumeModal
                isOpen={!!selectedCandidate}
                onClose={() => setSelectedCandidate(null)}
                candidate={selectedCandidate}
            />
        </>
    );
}
