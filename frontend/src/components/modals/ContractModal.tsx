import { Modal } from '@/components/ui/Modal';
import { FileText, Download, Printer, CheckCircle2, User, Building, Calendar, DollarSign, AlertCircle } from 'lucide-react';

interface ContractData {
    id?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    value?: string;
    serviceType?: string;
    clauses?: string[];
}

interface ContractModalProps {
    isOpen: boolean;
    onClose: () => void;
    clientName: string;
    contract?: ContractData;
}

export function ContractModal({ isOpen, onClose, clientName, contract }: ContractModalProps) {
    const hasContract = contract && contract.id;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Detalhes do Contrato" size="lg">
            {hasContract ? (
                <div className="space-y-6">
                    <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                                <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-900 dark:text-gray-100">Contrato #{contract.id}</h3>
                                <p className="text-sm text-gray-500">{contract.serviceType || 'Consultoria'}</p>
                            </div>
                        </div>
                        <span className={`px-3 py-1 text-sm font-medium rounded-full flex items-center gap-1
                            ${contract.status === 'Ativo' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                              contract.status === 'Expirado' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' :
                              'bg-blue-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-blue-400'}`}>
                            <CheckCircle2 className="w-4 h-4" />
                            {contract.status || 'Pendente'}
                        </span>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="p-3 bg-white dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-800">
                            <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                                <User className="w-3 h-3" /> Cliente
                            </div>
                            <p className="font-semibold text-sm truncate" title={clientName}>{clientName}</p>
                        </div>
                        <div className="p-3 bg-white dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-800">
                            <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                                <Calendar className="w-3 h-3" /> Início
                            </div>
                            <p className="font-semibold text-sm">{contract.startDate || '-'}</p>
                        </div>
                        <div className="p-3 bg-white dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-800">
                            <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                                <Calendar className="w-3 h-3" /> Fim
                            </div>
                            <p className="font-semibold text-sm">{contract.endDate || '-'}</p>
                        </div>
                        <div className="p-3 bg-white dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-800">
                            <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                                <DollarSign className="w-3 h-3" /> Valor
                            </div>
                            <p className="font-semibold text-sm text-green-600 dark:text-green-400">{contract.value || '-'}</p>
                        </div>
                    </div>

                    {contract.clauses && contract.clauses.length > 0 && (
                        <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-100 dark:border-gray-800">
                            <h4 className="font-semibold text-sm text-gray-700 dark:text-gray-300 mb-3 uppercase tracking-wider">Resumo das Cláusulas</h4>
                            <ul className="space-y-2">
                                {contract.clauses.map((clause, index) => (
                                    <li key={index} className="text-sm text-gray-600 dark:text-gray-400 flex items-start gap-2">
                                        <span className="mt-1.5 w-1.5 h-1.5 bg-gray-400 rounded-full shrink-0"></span>
                                        {clause}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="flex gap-3 pt-2">
                        <button className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 shadow-sm">
                            <Download className="w-4 h-4" /> Baixar PDF
                        </button>
                        <button className="flex-1 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg font-medium transition-colors flex items-center justify-center gap-2">
                            <Printer className="w-4 h-4" /> Imprimir
                        </button>
                    </div>
                </div>
            ) : (
                <div className="text-center py-12">
                    <AlertCircle className="w-12 h-12 mx-auto mb-4 text-gray-300 dark:text-gray-600" />
                    <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-2">Nenhum contrato vinculado</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
                        Este cliente ainda não possui um contrato cadastrado no sistema. Crie um novo contrato para gerenciar os termos de serviço.
                    </p>
                    <button
                        onClick={onClose}
                        className="mt-6 px-6 py-2 bg-brand-gold text-white rounded-lg font-medium hover:bg-brand-gold/90 transition-colors"
                    >
                        Fechar
                    </button>
                </div>
            )}
        </Modal>
    );
}
