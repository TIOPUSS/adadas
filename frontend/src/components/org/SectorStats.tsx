"use client"

import { Sector } from "@/types/chat";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { Users, Clock, TrendingUp, AlertTriangle } from "lucide-react";

interface SectorStatsProps {
    sector: Sector;
}

export function SectorStats({ sector }: SectorStatsProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <SpotlightCard className="p-4 flex items-center justify-between bg-blue-50/50 dark:bg-blue-900/10 border-blue-100 dark:border-blue-900/30">
                <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Carga de Trabalho</p>
                    <h4 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{sector.load}%</h4>
                </div>
                <div className="p-2 bg-blue-100 dark:bg-blue-900/40 rounded-lg text-blue-600 dark:text-blue-400">
                    <Users className="w-5 h-5" />
                </div>
            </SpotlightCard>

            <SpotlightCard className="p-4 flex items-center justify-between">
                <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Tempo Médio Espera</p>
                    <h4 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{sector.avgWaitTime}</h4>
                </div>
                <div className="p-2 bg-gray-100 dark:bg-gray-800 rounded-lg text-gray-600 dark:text-gray-400">
                    <Clock className="w-5 h-5" />
                </div>
            </SpotlightCard>

            <SpotlightCard className="p-4 flex items-center justify-between">
                <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Satisfação (CSAT)</p>
                    <h4 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{sector.csat}</h4>
                </div>
                <div className="p-2 bg-blue-100 dark:bg-blue-900/40 rounded-lg text-blue-600 dark:text-blue-400">
                    <TrendingUp className="w-5 h-5" />
                </div>
            </SpotlightCard>

            <SpotlightCard className="p-4 flex items-center justify-between bg-red-50/50 dark:bg-red-900/10 border-red-100 dark:border-red-900/30">
                <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Alertas</p>
                    <h4 className="text-2xl font-bold text-gray-900 dark:text-gray-100">0</h4>
                </div>
                <div className="p-2 bg-red-100 dark:bg-red-900/40 rounded-lg text-red-600 dark:text-red-400">
                    <AlertTriangle className="w-5 h-5" />
                </div>
            </SpotlightCard>
        </div>
    );
}
