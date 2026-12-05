use serde::Serialize;

use crate::models::Pengaturan;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BiayaPesanan {
    pub subtotal: i64,
    pub pajak: i64,
    pub service: i64,
    pub total: i64,
    pub pajak_persen: i64,
    pub service_persen: i64,
    pub mode_pajak: String,
}

pub fn hitung(subtotal: i64, pengaturan: &Pengaturan) -> BiayaPesanan {
    let pajak_persen = pengaturan.pajak_persen.max(0);
    let service_persen = pengaturan.service_persen.max(0);

    if pengaturan.pajak_termasuk() {
        let pembagi = 100 + pajak_persen + service_persen;

        return BiayaPesanan {
            subtotal,
            pajak: subtotal.saturating_mul(pajak_persen) / pembagi,
            service: subtotal.saturating_mul(service_persen) / pembagi,
            total: subtotal,
            pajak_persen,
            service_persen,
            mode_pajak: pengaturan.mode_pajak.clone(),
        };
    }

    let pajak = subtotal.saturating_mul(pajak_persen) / 100;
    let service = subtotal.saturating_mul(service_persen) / 100;

    BiayaPesanan {
        subtotal,
        pajak,
        service,
        total: subtotal + pajak + service,
        pajak_persen,
        service_persen,
        mode_pajak: pengaturan.mode_pajak.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pengaturan(pajak: i64, service: i64, mode: &str) -> Pengaturan {
        Pengaturan {
            id: 1,
            nama_toko: "Toko".to_owned(),
            jam_buka: "10.00 - 22.00".to_owned(),
            pajak_persen: pajak,
            service_persen: service,
            mode_pajak: mode.to_owned(),
            ..Pengaturan::defaults()
        }
    }

    #[test]
    fn biaya_ditambahkan_setelah_subtotal() {
        let biaya = hitung(100_000, &pengaturan(10, 5, "ditambah"));

        assert_eq!(biaya.subtotal, 100_000);
        assert_eq!(biaya.pajak, 10_000);
        assert_eq!(biaya.service, 5_000);
        assert_eq!(biaya.total, 115_000);
    }

    #[test]
    fn biaya_termasuk_tidak_menambah_total() {
        let biaya = hitung(115_000, &pengaturan(10, 5, "termasuk"));

        assert_eq!(biaya.subtotal, 115_000);
        assert_eq!(biaya.pajak, 10_000);
        assert_eq!(biaya.service, 5_000);
        assert_eq!(biaya.total, 115_000);
    }
}
