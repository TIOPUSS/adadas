import { Modal } from "@/components/ui/Modal";
import { Sparkles, BrainCircuit, Zap } from "lucide-react";

interface AiSummaryModalProps {
    isOpen: boolean;
    onClose: () => void;
    summary: string[];
}

export function AiSummaryModal({ isOpen, onClose, summary }: AiSummaryModalProps) {
    /**
     * AI COST OPTIMIZATION NOTE:
     * In production, this feature should be powered by cost-efficient models like:
     * - Gemini Flash
     * - GPT-3.5 Turbo
     * - Claude Haiku
     * 
     * These models cost fractions of a cent per 1000 messages summarized.
     * Always trigger manually (on button click) to avoid unnecessary API costs.
     */

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                    <Sparkles className="w-5 h-5 fill-current" />
                    <span>Resumo da Conversa (IA)</span>
                </div>
            }
        >
            <div className="space-y-6">
                <div className="p-4 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-900/30 rounded-xl">
                    <div className="flex items-start gap-3">
                        <div className="mt-1 p-1.5 bg-white dark:bg-gray-800 rounded-lg border border-indigo-100 dark:border-indigo-900/50">
                            <BrainCircuit className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div className="space-y-3">
                            {summary.length > 0 ? (
                                <ul className="space-y-3">
                                    {summary.map((point, i) => (
                                        <li key={i} className="flex gap-2 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                                            <span className="shrink-0 text-indigo-500 font-bold">•</span>
                                            {point}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-sm text-gray-500 dark:text-gray-400 italic">
                                    Não há mensagens suficientes para gerar um resumo preciso.
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2 text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                        <Zap className="w-3 h-3" />
                        Modelo Econômico Ativo
                    </div>
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors"
                    >
                        Entendido
                    </button>
                </div>
            </div>
        </Modal>
    );
}
