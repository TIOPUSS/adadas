"use client"

import React, { createContext, useContext, useState, useEffect } from 'react';

interface GlassContextValue {
    isGlass: boolean;
    toggleGlass: () => void;
}

const GlassContext = createContext<GlassContextValue>({
    isGlass: false,
    toggleGlass: () => {},
});

export function GlassProvider({ children }: { children: React.ReactNode }) {
    const [isGlass, setIsGlass] = useState(false);

    useEffect(() => {
        const saved = localStorage.getItem('acelera-glass-mode');
        if (saved === 'true') setIsGlass(true);
    }, []);

    const toggleGlass = () => {
        setIsGlass(prev => {
            const next = !prev;
            localStorage.setItem('acelera-glass-mode', String(next));
            return next;
        });
    };

    return (
        <GlassContext.Provider value={{ isGlass, toggleGlass }}>
            {children}
        </GlassContext.Provider>
    );
}

export function useGlass() {
    return useContext(GlassContext);
}
