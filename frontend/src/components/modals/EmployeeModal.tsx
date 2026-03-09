import { Employee } from '@/types/chat';
import { Modal } from '@/components/ui/Modal';
import { BarChart3, CheckCircle2, Clock, Crown, MessageSquare, Star, TrendingUp } from 'lucide-react';

interface EmployeeModalProps {
    isOpen: boolean;
    onClose: () => void;
    employee: Employee | null;
}

export function EmployeeModal({ isOpen, onClose, employee }: EmployeeModalProps) {
    if (!employee) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Perfil do Colaborador`} size="md">
            <div className="space-y-6">
                {/* Header Profile */}
                <div className="flex items-center gap-4 pb-6 border-b border-gray-100 dark:border-gray-800">
                    <div className="relative">
                        <img src={employee.avatar} alt={employee.name} className="w-16 h-16 rounded-full object-cover border-4 border-white dark:border-gray-800 shadow-sm" />
                        <span className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-white dark:border-gray-900 
                            ${employee.status === 'Online' ? 'bg-green-500' : employee.status === 'Busy' ? 'bg-red-500' : 'bg-gray-400'}`}>
                        </span>
                    </div>
                    <div>
                        <h3 className="text-xl font-bold text-gray-900 dark:text-gray-100">{employee.name}</h3>
                        <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mt-1">
                            <span className="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded-md font-medium text-xs">
                                {employee.role}
                            </span>
                            <span>•</span>
                            <span>ID: #{employee.id}</span>
                        </div>
                    </div>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 gap-4">
                    <MetricCard
                        icon={<TrendingUp className="w-5 h-5 text-purple-500" />}
                        label="Eficiência"
                        value={`${employee.efficiency}%`}
                        subval="Top 10%"
                        bg="bg-purple-50 dark:bg-purple-900/20"
                    />
                    <MetricCard
                        icon={<Star className="w-5 h-5 text-blue-500" />}
                        label="CSAT (Satisfação)"
                        value={employee.csat.toString()}
                        subval="/ 5.0"
                        bg="bg-blue-50 dark:bg-blue-900/20"
                    />
                    <MetricCard
                        icon={<Clock className="w-5 h-5 text-blue-500" />}
                        label="Tempo de Resposta"
                        value={employee.avgResponseTime}
                        subval="Médio"
                        bg="bg-blue-50 dark:bg-blue-900/20"
                    />
                    <MetricCard
                        icon={<CheckCircle2 className="w-5 h-5 text-green-500" />}
                        label="Tickets Fechados"
                        value={employee.ticketsClosed.toString()}
                        subval="Total"
                        bg="bg-green-50 dark:bg-green-900/20"
                    />
                </div>

                {/* Current Status */}
                <div className="p-4 rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50">
                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                        <MessageSquare className="w-4 h-4" /> Atividade Atual
                    </h4>
                    <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-600 dark:text-gray-400">Chats Ativos Agora</span>
                        <span className="text-2xl font-bold text-gray-900 dark:text-gray-100">{employee.activeChats}</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 h-1.5 rounded-full mt-3 overflow-hidden">
                        <div
                            className="bg-blue-500 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min((employee.activeChats / 10) * 100, 100)}%` }}
                        ></div>
                    </div>
                    <p className="text-xs text-gray-400 mt-2 text-right">Capacidade de atendimento: {Math.round((employee.activeChats / 10) * 100)}%</p>
                </div>
            </div>
        </Modal>
    );
}

function MetricCard({ icon, label, value, subval, bg }: any) {
    return (
        <div className="p-4 rounded-xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900/30">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${bg}`}>
                {icon}
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-0.5">{value}</div>
            <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</span>
                <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded-full">{subval}</span>
            </div>
        </div>
    )
}
