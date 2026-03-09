'use client';

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return (
        <html lang="pt-BR">
            <body style={{ fontFamily: 'system-ui, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', margin: 0, background: '#f5f5f5' }}>
                <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#333' }}>Algo deu errado</h2>
                    <p style={{ color: '#666', marginBottom: '1.5rem' }}>{error?.message || 'Erro inesperado'}</p>
                    <button
                        onClick={() => reset()}
                        style={{ padding: '0.75rem 1.5rem', background: '#2563EB', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '1rem' }}
                    >
                        Tentar novamente
                    </button>
                </div>
            </body>
        </html>
    );
}
