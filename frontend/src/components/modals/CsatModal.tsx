import { Modal } from '@/components/ui/Modal';
import { Star, MessageSquare, TrendingUp, ThumbsUp } from 'lucide-react';

interface CsatModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function CsatModal({ isOpen, onClose }: CsatModalProps) {
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Histórico de Satisfação (CSAT)" size="lg">
            <div className="space-y-8">
                <div className="flex flex-col md:flex-row gap-6">
                    <div className="flex-1 bg-gradient-to-br from-brand-gold to-blue-600 rounded-2xl p-6 text-white text-center shadow-lg">
                        <div className="text-5xl font-bold mb-1">--</div>
                        <div className="flex justify-center gap-1 mb-2">
                            {[1, 2, 3, 4, 5].map((s) => (
                                <Star key={s} className="w-5 h-5 text-blue-200/50" />
                            ))}
                        </div>
                        <p className="text-blue-100 text-sm opacity-90">Sem avaliações ainda</p>
                    </div>

                    <div className="flex-1 grid grid-cols-2 gap-4">
                        <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4 border border-gray-100 dark:border-gray-800 flex flex-col justify-center items-center text-center">
                            <TrendingUp className="w-8 h-8 text-green-500 mb-2" />
                            <div className="text-xl font-bold text-gray-900 dark:text-gray-100">--</div>
                            <div className="text-xs text-gray-500">Tendência Semanal</div>
                        </div>
                        <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4 border border-gray-100 dark:border-gray-800 flex flex-col justify-center items-center text-center">
                            <ThumbsUp className="w-8 h-8 text-blue-500 mb-2" />
                            <div className="text-xl font-bold text-gray-900 dark:text-gray-100">--</div>
                            <div className="text-xs text-gray-500">Aprovação</div>
                        </div>
                    </div>
                </div>

                <div>
                    <h3 className="text-lg font-semibold mb-4 flex items-center gap-2 text-gray-900 dark:text-gray-100">
                        <MessageSquare className="w-5 h-5 text-gray-400" />
                        Avaliações Recentes
                    </h3>
                    <div className="text-center py-8 text-foreground/40">
                        <MessageSquare className="w-10 h-10 mx-auto mb-2 opacity-20" />
                        <p className="text-sm">Nenhuma avaliação recebida ainda.</p>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
