"use client"

import React from 'react';
import { Sparkles } from 'lucide-react';
import { useGlass } from '@/components/GlassProvider';
import { cn } from '@/lib/utils';

export function GlassToggle() {
    const { isGlass, toggleGlass } = useGlass();

    return (
        <button
            onClick={toggleGlass}
            className={cn(
                "relative p-2 rounded-full transition-all duration-300",
                isGlass
                    ? "bg-brand-gold text-white shadow-lg shadow-brand-gold/20"
                    : "hover:bg-gray-200 dark:hover:bg-gray-800 text-gray-500"
            )}
            title={isGlass ? "Desativar Glassmorphism" : "Ativar Glassmorphism"}
        >
            <Sparkles className={cn("h-5 w-5 transition-transform", isGlass && "scale-110")} />
            <span className="sr-only">Toggle Glass Mode</span>
        </button>
    );
}
