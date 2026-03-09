"use client"
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { DistributionKanban } from '@/components/layout/DistributionKanban';
import { getUserId, getUserRole, getLoginUrl } from '@/lib/auth';

export default function DistributionPage() {
    const router = useRouter();
    const [userContext, setUserContext] = useState({
        id: '',
        role: '',
        dept: ''
    });

    useEffect(() => {
        const id = getUserId();
        const role = getUserRole();
        const dept = localStorage.getItem('telos-user-dept');

        if (!id || !role) {
            router.push(getLoginUrl());
            return;
        }

        setUserContext({ id, role, dept: dept || '' });
    }, []);

    return (
        <div className="flex-1 overflow-hidden pb-16 md:pb-0 bg-background text-foreground">
            <DistributionKanban />
        </div>
    );
}
