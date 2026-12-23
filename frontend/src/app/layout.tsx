import React from 'react';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
    subsets: ['latin', 'vietnamese'],
    display: 'swap',
    variable: '--font-inter',
});

export const metadata = {
    title: 'LotusCare — Trung tâm CSKH',
    description: 'Hệ thống Quản lý Chăm sóc Khách hàng & Contact Center LotusCare',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="vi" className={inter.variable}>
            <body className={`${inter.className} antialiased font-sans`}>
                {children}
            </body>
        </html>
    );
}