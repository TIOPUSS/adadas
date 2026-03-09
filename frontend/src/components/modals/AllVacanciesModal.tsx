import { useState, useMemo } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Search, Filter, Briefcase, Building2 } from 'lucide-react';

interface JobVacancy {
    id: string;
    title: string;
    status: 'Open' | 'Closed' | 'Draft';
    candidates: any[];
    description?: string;
    requirements?: string[];
    salaryRange?: string;
}

interface AllVacanciesModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function AllVacanciesModal({ isOpen, onClose }: AllVacanciesModalProps) {
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Gestão de Vagas" size="xl">
            <div className="space-y-6">
                <div className="text-center py-12 text-foreground/40">
                    <Briefcase className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p>Nenhuma vaga cadastrada ainda.</p>
                    <p className="text-sm mt-1">As vagas aparecerão aqui quando forem criadas.</p>
                </div>
            </div>
        </Modal>
    );
}
