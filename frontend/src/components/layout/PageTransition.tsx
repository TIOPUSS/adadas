'use client';

import React from 'react';

export function PageTransition({ children }: { children: React.ReactNode }) {
    return (
        <div
            style={{
                display: 'contents',
            }}
        >
            <div
                style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: 0,
                    height: '100%',
                }}
            >
                {children}
            </div>
        </div>
    );
}
