import { Modal } from "@/components/ui/Modal";
import { Clock, Calendar, Sun, Moon, ArrowRight } from "lucide-react";
import { useState } from "react";

interface SnoozeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (date: Date) => void;
}

export function SnoozeModal({ isOpen, onClose, onSave }: SnoozeModalProps) {
    const [selectedDate, setSelectedDate] = useState<string>('');
    const [selectedTime, setSelectedTime] = useState<string>('');

    const handlePreset = (hoursToAdd: number) => {
        const date = new Date();
        date.setHours(date.getHours() + hoursToAdd);
        onSave(date);
        onClose();
    };

    const handleTomorrow = () => {
        const date = new Date();
        date.setDate(date.getDate() + 1);
        date.setHours(9, 0, 0, 0);
        onSave(date);
        onClose();
    };

    const handleNextWeek = () => {
        const date = new Date();
        date.setDate(date.getDate() + 7);
        date.setHours(9, 0, 0, 0);
        onSave(date);
        onClose();
    };

    const handleCustomSave = () => {
        if (!selectedDate || !selectedTime) return;
        const date = new Date(`${selectedDate}T${selectedTime}`);
        onSave(date);
        onClose();
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Adiar Conversa">
            <div className="space-y-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                    Escolha quando você quer ser lembrado desta conversa. Ela voltará ao topo da lista no horário escolhido.
                </p>

                <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => handlePreset(2)} className="flex flex-col items-center justify-center p-3 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors gap-2">
                        <Clock className="w-5 h-5 text-blue-500" />
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Em 2 horas</span>
                    </button>
                    <button onClick={handleTomorrow} className="flex flex-col items-center justify-center p-3 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors gap-2">
                        <Sun className="w-5 h-5 text-orange-500" />
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Amanhã 09:00</span>
                    </button>
                    <button onClick={handleNextWeek} className="flex flex-col items-center justify-center p-3 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors gap-2">
                        <Calendar className="w-5 h-5 text-purple-500" />
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Próxima Semana</span>
                    </button>
                    <button onClick={() => handlePreset(4)} className="flex flex-col items-center justify-center p-3 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors gap-2">
                        <Moon className="w-5 h-5 text-indigo-500" />
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">Hoje à noite</span>
                    </button>
                </div>

                <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">Data e Hora Personalizada</label>
                    <div className="flex gap-2 mb-3">
                        <input
                            type="date"
                            className="flex-1 p-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            onChange={(e) => setSelectedDate(e.target.value)}
                        />
                        <input
                            type="time"
                            className="w-32 p-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            onChange={(e) => setSelectedTime(e.target.value)}
                        />
                    </div>
                    <button
                        onClick={handleCustomSave}
                        disabled={!selectedDate || !selectedTime}
                        className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        Definir Lembrete
                        <ArrowRight className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </Modal>
    );
}
