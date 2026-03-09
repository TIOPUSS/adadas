import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Bot, Sparkles, Loader2, DollarSign, Briefcase } from 'lucide-react';

interface NewJobModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function NewJobModal({ isOpen, onClose }: NewJobModalProps) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [salary, setSalary] = useState('');
    const [isEnriching, setIsEnriching] = useState(false);

    const handleEnrich = () => {
        setIsEnriching(true);
        // Simulate AI API call
        setTimeout(() => {
            setDescription(prev =>
                `**Responsabilidades:**\n\n` +
                `• Liderar o desenvolvimento de soluções escaláveis utilizando ${prev || 'tecnologias modernas'}.\n` +
                `• Colaborar com equipes multidisciplinares para definir, projetar e enviar novos recursos.\n` +
                `• Garantir a melhor qualidade de código, organização e automatização.\n\n` +
                `**Requisitos:**\n\n` +
                `• Experiência comprovada em desenvolvimento de software.\n` +
                `• Conhecimento sólido em arquitetura de sistemas e boas práticas (Clean Code).\n` +
                `• Habilidade de comunicação e trabalho em equipe.\n\n` +
                `*Descrição gerada automaticamente pelo IA com base no título da vaga.*`
            );
            setIsEnriching(false);
        }, 1500);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Nova Vaga" size="lg">
            <div className="space-y-6">
                <div className="grid md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Título da Vaga</label>
                        <div className="relative">
                            <Briefcase className="absolute left-3 top-2.5 w-5 h-5 text-gray-400" />
                            <input
                                type="text"
                                value={title}
                                onChange={e => setTitle(e.target.value)}
                                placeholder="Ex: Senior Frontend Developer"
                                className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 focus:ring-2 focus:ring-purple-500 outline-none transition-all dark:text-white"
                            />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Faixa Salarial</label>
                        <div className="relative">
                            <DollarSign className="absolute left-3 top-2.5 w-5 h-5 text-gray-400" />
                            <input
                                type="text"
                                value={salary}
                                onChange={e => setSalary(e.target.value)}
                                placeholder="Ex: R$ 15k - 20k"
                                className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 focus:ring-2 focus:ring-green-500 outline-none transition-all dark:text-white"
                            />
                        </div>
                        <p className="text-xs text-orange-500 flex items-center gap-1 mt-1">
                            <Bot className="w-3 h-3" />
                            A IA nunca sugerirá valores. Defina manualmente.
                        </p>
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="flex justify-between items-center">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Descrição do Trabalho</label>
                        <button
                            onClick={handleEnrich}
                            disabled={isEnriching}
                            className={`text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all
                                ${isEnriching
                                    ? 'bg-gray-100 text-gray-400 border-transparent cursor-not-allowed'
                                    : 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 dark:bg-purple-900/20 dark:text-purple-300 dark:border-purple-800'
                                }`}
                        >
                            {isEnriching ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                            {isEnriching ? 'Enriquecendo...' : 'Enriquecer com IA'}
                        </button>
                    </div>
                    <textarea
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        placeholder="Descreva as responsabilidades e requisitos..."
                        rows={8}
                        className="w-full p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 focus:ring-2 focus:ring-purple-500 outline-none transition-all resize-none dark:text-white font-mono text-sm"
                    />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                    <button onClick={onClose} className="px-6 py-2.5 rounded-xl text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                        Cancelar
                    </button>
                    <button onClick={onClose} className="px-6 py-2.5 rounded-xl text-sm font-medium bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 transition-opacity shadow-lg shadow-purple-500/20">
                        Publicar Vaga
                    </button>
                </div>
            </div>
        </Modal>
    );
}
