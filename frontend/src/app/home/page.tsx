"use client"

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isAuthenticated, getLoginUrl } from '@/lib/auth';

export default function HomePage() {
    const router = useRouter();
    useEffect(() => {
        if (isAuthenticated()) {
            router.replace('/dashboard');
        } else {
            router.replace(getLoginUrl());
        }
    }, [router]);
    return null;
}
