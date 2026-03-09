"use client"

import { Sector } from "@/types/chat";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface SectorTabsProps {
    sectors: Sector[];
    activeSector: string;
    onSelect: (id: string) => void;
}

export function SectorTabs({ sectors, activeSector, onSelect }: SectorTabsProps) {
    return (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
            <button
                onClick={() => onSelect('all')}
                className={cn(
                    "relative px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap",
                    activeSector === 'all' ? "text-white" : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                )}
            >
                {activeSector === 'all' && (
                    <motion.div
                        layoutId="activeSector"
                        className="absolute inset-0 bg-brand-gold rounded-full"
                        transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                    />
                )}
                <span className="relative z-10">Visão Geral</span>
            </button>

            {sectors.map(sector => (
                <button
                    key={sector.id}
                    onClick={() => onSelect(sector.id)}
                    className={cn(
                        "relative px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap",
                        activeSector === sector.id ? "text-white" : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                    )}
                >
                    {activeSector === sector.id && (
                        <motion.div
                            layoutId="activeSector"
                            className="absolute inset-0 bg-gray-900 dark:bg-white rounded-full"
                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                        />
                    )}
                    <span className={cn(
                        "relative z-10",
                        activeSector === sector.id && "text-white dark:text-black"
                    )}>{sector.name}</span>
                </button>
            ))}
        </div>
    );
}
