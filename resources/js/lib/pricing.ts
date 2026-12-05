export interface StoreSettings {
    id: number;
    namaToko: string;
    jamBuka: string;
    pajakPersen: number;
    servicePersen: number;
    modePajak: 'ditambah' | 'termasuk';
}

export interface BiayaPesanan {
    subtotal: number;
    pajak: number;
    service: number;
    total: number;
    pajakPersen: number;
    servicePersen: number;
    modePajak: 'ditambah' | 'termasuk';
}

export function hitungBiaya(subtotal: number, settings: StoreSettings): BiayaPesanan {
    const pajakPersen = Math.max(0, settings.pajakPersen);
    const servicePersen = Math.max(0, settings.servicePersen);

    if (settings.modePajak === 'termasuk') {
        const pembagi = 100 + pajakPersen + servicePersen;

        return {
            subtotal,
            pajak: pembagi > 0 ? Math.floor((subtotal * pajakPersen) / pembagi) : 0,
            service: pembagi > 0 ? Math.floor((subtotal * servicePersen) / pembagi) : 0,
            total: subtotal,
            pajakPersen,
            servicePersen,
            modePajak: settings.modePajak,
        };
    }

    const pajak = Math.floor((subtotal * pajakPersen) / 100);
    const service = Math.floor((subtotal * servicePersen) / 100);

    return {
        subtotal,
        pajak,
        service,
        total: subtotal + pajak + service,
        pajakPersen,
        servicePersen,
        modePajak: settings.modePajak,
    };
}
