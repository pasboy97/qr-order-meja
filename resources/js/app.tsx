import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';

import CustomerLayout from './layouts/CustomerLayout';
import MenuLayout from './layouts/MenuLayout';
import StaffLayout from './layouts/StaffLayout';

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#2563EB',
    },
    layout: (name) => {
        if (
            name === 'Dapur' ||
            name === 'Kasir' ||
            name === 'Antar' ||
            (name.startsWith('Admin/') && name !== 'Admin/MejaQr')
        ) {
            return StaffLayout;
        }

        if (name === 'Menu/Show') {
            return MenuLayout;
        }

        if (name === 'Pesanan/Show') {
            return CustomerLayout;
        }
    },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
