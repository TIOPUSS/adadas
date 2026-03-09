import Link from 'next/link';

export default function NotFound() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
            <div className="text-center max-w-md">
                <div className="flex justify-center mb-6">
                    <div className="w-20 h-20 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                        <svg className="w-10 h-10 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                </div>
                <h1 className="text-6xl font-bold text-gray-900 dark:text-white mb-2">404</h1>
                <h2 className="text-xl font-semibold text-gray-700 dark:text-gray-200 mb-3">Página não encontrada</h2>
                <p className="text-gray-500 dark:text-gray-400 mb-8">
                    A página que você está procurando não existe ou foi movida.
                </p>
                <Link
                    href="/dashboard"
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                >
                    Ir para o Dashboard
                </Link>
            </div>
        </div>
    );
}
