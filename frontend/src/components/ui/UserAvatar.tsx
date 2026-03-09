"use client"

import { useState, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface UserAvatarProps {
    src?: string;
    name: string;
    className?: string;
    onClick?: (e: React.MouseEvent) => void;
    maxRetries?: number;
}

export function UserAvatar({ src, name, className, onClick, maxRetries = 3 }: UserAvatarProps) {
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(true);
    const [retryCount, setRetryCount] = useState(0);
    const [currentSrc, setCurrentSrc] = useState(src);
    const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
        setError(false);
        setLoading(true);
        setRetryCount(0);
        setCurrentSrc(src);
        return () => {
            if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
        };
    }, [src]);

    const handleError = () => {
        if (retryCount < maxRetries && src) {
            retryTimeoutRef.current = setTimeout(() => {
                setRetryCount(prev => prev + 1);
                setCurrentSrc(`${src}${src.includes('?') ? '&' : '?'}retry=${retryCount + 1}&t=${Date.now()}`);
            }, 1500 * (retryCount + 1));
        } else {
            setError(true);
        }
    };

    const getInitials = (n: string) => {
        if (!n) return '?';
        return n
            .split(' ')
            .map(part => part[0])
            .slice(0, 2)
            .join('')
            .toUpperCase();
    };

    const safeName = name || '';
    const initials = getInitials(safeName);

    const colors = [
        'bg-gray-700', 'bg-slate-700', 'bg-slate-800',
        'bg-zinc-700', 'bg-stone-700', 'bg-neutral-700'
    ];
    const colorIndex = safeName.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
    const bgColor = colors[colorIndex];

    return (
        <div
            className={cn(
                "relative flex-shrink-0 rounded-md overflow-hidden flex items-center justify-center text-white font-medium transition-all border border-white/5",
                !currentSrc || error ? bgColor : "bg-gray-200 dark:bg-gray-800",
                className
            )}
            onClick={onClick}
        >
            {currentSrc && !error ? (
                <img
                    src={currentSrc}
                    alt={name}
                    className={cn(
                        "w-full h-full object-cover transition-opacity duration-300",
                        loading ? "opacity-0" : "opacity-100"
                    )}
                    onLoad={() => setLoading(false)}
                    onError={handleError}
                    suppressHydrationWarning
                />
            ) : (
                <span className="text-sm uppercase select-none">{initials}</span>
            )}

            {loading && currentSrc && !error && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-100 dark:bg-gray-800 animate-pulse">
                    <span className="text-[10px] text-gray-400">...</span>
                </div>
            )}
        </div>
    );
}
