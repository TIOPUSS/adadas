'use client';

import { usePathname } from 'next/navigation';
import SuperAdminSidebar from './SuperAdminHeader';

export default function SuperAdminShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isLogin = pathname === '/superadmin/login';

    if (isLogin) {
        return <>{children}</>;
    }

    return (
        <div className="flex h-screen bg-background overflow-hidden">
            <SuperAdminSidebar />
            <main className="flex-1 overflow-y-auto pb-20 md:pb-0">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                    {children}
                </div>
            </main>
        </div>
    );
}
