"use client"

import React, { useState, useEffect } from 'react';

interface AvatarWithFallbackProps {
    src?: string | null;
    name: string;
    size?: number;
    className?: string;
}

export function AvatarWithFallback({ src, name, size = 40, className = '' }: AvatarWithFallbackProps) {
    const [imgSrc, setImgSrc] = useState<string | null>(null);
    const [hasError, setHasError] = useState(false);
    const [retryCount, setRetryCount] = useState(0);

    const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'U')}&background=1a1a1a&color=fff&bold=true&size=${size * 2}`;

    useEffect(() => {
        if (src && src.startsWith('http') && !src.includes('ui-avatars')) {
            setImgSrc(src);
            setHasError(false);
            setRetryCount(0);
        } else {
            setImgSrc(fallbackUrl);
        }
    }, [src, name]);

    useEffect(() => {
        if (hasError && retryCount < 3 && src && src.startsWith('http')) {
            const timer = setTimeout(() => {
                setImgSrc(src + '?retry=' + retryCount);
                setHasError(false);
                setRetryCount(prev => prev + 1);
            }, 2000 * (retryCount + 1));
            return () => clearTimeout(timer);
        }
    }, [hasError, retryCount, src]);

    const handleError = () => {
        if (retryCount >= 3 || !src) {
            setImgSrc(fallbackUrl);
        } else {
            setHasError(true);
        }
    };

    return (
        <img
            src={imgSrc || fallbackUrl}
            alt={name}
            width={size}
            height={size}
            className={`rounded-full object-cover ${className}`}
            onError={handleError}
            loading="lazy"
        />
    );
}
