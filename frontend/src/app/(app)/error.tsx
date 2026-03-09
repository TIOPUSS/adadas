"use client"

import { useEffect } from 'react';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    useEffect(() => {
        console.error('[AppError]', error);
        if (error.name === 'ChunkLoadError' || error.message?.includes('Loading chunk')) {
            window.location.reload();
        }
    }, [error]);

    return (
        <div className="flex-1 flex items-center justify-center p-8">
            <div className="text-center max-w-md">
                <div className="flex justify-center mb-5">
                    <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                        <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                        </svg>
                    </div>
                </div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">Erro ao carregar página</h2>
                <p className="text-gray-500 dark:text-gray-400 mb-6 text-sm">
                    Ocorreu um erro inesperado nesta seção. Tente novamente ou volte ao dashboard.
                </p>
                <div className="flex gap-3 justify-center">
                    <button
                        onClick={reset}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
                    >
                        Tentar novamente
                    </button>
                    <a
                        href="/dashboard"
                        className="px-4 py-2 bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-lg text-sm font-medium hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                    >
                        Voltar ao Dashboard
                    </a>
                </div>
                {error.digest && (
                    <p className="mt-4 text-xs text-gray-400">Ref: {error.digest}</p>
                )}
            </div>
        </div>
    );
}
