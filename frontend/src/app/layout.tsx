import React from 'react';
import { Inter } from 'next/font/google';
import AuthFetchProvider from '@/components/AuthFetchProvider';
import './globals.css';

const inter = Inter({
    subsets: ['latin', 'vietnamese'],
    display: 'swap',
    variable: '--font-inter',
});

export const metadata = {
    title: 'LotusCare — Trung tâm Chăm sóc Khách hàng',
    description: 'Cổng Chăm sóc Khách hàng, tra cứu đơn hàng, bảo hành và hỗ trợ trực tuyến LotusCare',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="vi" className={inter.variable}>
            <body className={`${inter.className} antialiased font-sans`}>
                <AuthFetchProvider />
                {children}
            </body>
        </html>
    );
}