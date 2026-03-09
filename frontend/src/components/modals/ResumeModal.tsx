import { Candidate } from '@/types/chat';
import { Modal } from '@/components/ui/Modal';
import { Download, Share2, Bot, Sparkles, Printer, Upload, FileX } from 'lucide-react';

interface ResumeModalProps {
    isOpen: boolean;
    onClose: () => void;
    candidate: Candidate | null;
}

export function ResumeModal({ isOpen, onClose, candidate }: ResumeModalProps) {
    const analysis = candidate?.aiAnalysis || null;

    const hasResume = !!(candidate?.resumeUrl || candidate?.resumeText);

    if (!isOpen) return null;
    if (!candidate) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Currículo: ${candidate.name}`} size="xl">
            <div className="flex flex-col h-[70vh]">
                <div className="flex items-center justify-between mb-4 pb-4 border-b border-gray-100 dark:border-gray-800">
                    <div className="flex items-center gap-3">
                        <img src={candidate.avatar} alt={candidate.name} className="w-10 h-10 rounded-full" />
                        <div>
                            <h3 className="font-bold text-gray-900 dark:text-gray-100">{candidate.name}</h3>
                            <p className="text-xs text-gray-500">
                                {candidate.appliedDate ? `Desde ${candidate.appliedDate}` : 'Sem data de registro'}
                            </p>
                        </div>
                    </div>
                    {hasResume && (
                        <div className="flex gap-2">
                            <button className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-500 transition-colors" title="Download PDF">
                                <Download className="w-5 h-5" />
                            </button>
                            <button className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-500 transition-colors" title="Compartilhar">
                                <Share2 className="w-5 h-5" />
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto grid md:grid-cols-3 gap-6">
                    <div className="md:col-span-2 bg-gray-50 dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-8 shadow-inner overflow-y-auto">
                        {hasResume ? (
                            <div className="bg-white dark:bg-gray-950 shadow-sm p-8 min-h-[400px] w-full mx-auto max-w-2xl">
                                <div className="border-b-2 border-gray-800 pb-4 mb-6">
                                    <h1 className="text-3xl font-bold uppercase tracking-widest text-gray-900 dark:text-gray-200">{candidate.name}</h1>
                                </div>
                                <div className="text-gray-800 dark:text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
                                    {candidate.resumeText || 'Currículo disponível para download.'}
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
                                <div className="w-20 h-20 bg-gray-100 dark:bg-gray-800 rounded-2xl flex items-center justify-center mb-6">
                                    <FileX className="w-10 h-10 text-gray-400" />
                                </div>
                                <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-2">
                                    Nenhum currículo cadastrado
                                </h3>
                                <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm mb-6">
                                    Este contato ainda não possui currículo anexado ao seu perfil. Faça o upload para habilitar a análise de match.
                                </p>
                                <button className="flex items-center gap-2 px-4 py-2.5 bg-brand-gold hover:bg-blue-600 text-white rounded-xl font-medium transition-colors">
                                    <Upload className="w-4 h-4" />
                                    Fazer Upload do Currículo
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="space-y-6">
                        <div className="bg-blue-50 dark:bg-blue-900/10 rounded-xl p-5 border border-blue-100 dark:border-blue-800/30">
                            <h4 className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2 mb-3">
                                <Bot className="w-5 h-5 text-brand-gold" />
                                Análise de Match
                            </h4>

                            <div className="mb-4">
                                <div className="flex justify-between items-end mb-1">
                                    <span className="text-sm font-medium text-gray-600 dark:text-gray-300">Score Calculado</span>
                                    <span className="text-2xl font-bold text-brand-gold dark:text-blue-400">{candidate.score ?? 0}%</span>
                                </div>
                                <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                                    <div className="bg-brand-gold h-full rounded-full" style={{ width: `${candidate.score ?? 0}%` }}></div>
                                </div>
                            </div>

                            {analysis ? (
                                <div className="animate-in fade-in slide-in-from-bottom-2">
                                    <div className="bg-white dark:bg-gray-900 rounded-lg p-3 text-sm text-gray-700 dark:text-gray-300 border border-blue-100 dark:border-blue-800/50 leading-relaxed shadow-sm">
                                        {analysis}
                                    </div>
                                </div>
                            ) : (
                                <div className="w-full py-3 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 rounded-xl font-medium text-center text-sm">
                                    <div className="flex items-center justify-center gap-2">
                                        <Sparkles className="w-4 h-4" />
                                        Análise IA disponível na V2
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-100 dark:border-gray-800">
                            <h4 className="font-semibold text-gray-900 dark:text-gray-100 mb-3 text-sm">Ações</h4>
                            <div className="space-y-2">
                                <button className="w-full py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-sm font-medium transition-colors">
                                    Agendar Entrevista
                                </button>
                                {hasResume && (
                                    <button
                                        onClick={() => window.print()}
                                        className="w-full py-2 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-400 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
                                    >
                                        <Printer className="w-4 h-4" />
                                        Imprimir Currículo
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
