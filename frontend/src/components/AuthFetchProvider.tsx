'use client';

import { useEffect } from 'react';
import { installAuthFetchInterceptor } from '@/utils/api';

if (typeof window !== 'undefined') {
    installAuthFetchInterceptor();
}

export default function AuthFetchProvider() {
    useEffect(() => {
        installAuthFetchInterceptor();
    }, []);
    return null;
}
