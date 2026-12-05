# Checklist rilis Layout C (PRD §7)

**Status pengisian:** kolom *Bukti otomatis* sudah diverifikasi dengan `vitest` (lulus). Kolom *Hasil* untuk prosedur manual dan pengukuran performa **belum diisi** karena perlu browser dan perangkat fisik; jangan anggap lulus sebelum tanggal dan perangkat tercatat.

Semua path test relatif ke root repo.

| Item PRD §7 | Bukti otomatis (file test) | Prosedur manual | Hasil | Tanggal/Perangkat |
|---|---|---|---|---|
| Node kontrak | `tests/layout-c/p1/glb-contract.test.ts`, `tests/layout-c/p1/layout-registry.test.ts` | Buka `/exhibition?diag=1`; `contractMissing` harus `[]` | Otomatis: lulus. Manual: belum diukur | Otomatis: 2026-12-05 (Windows 11, vitest). Manual: — |
| Lighting & skybox | `tests/layout-c/p1/hybrid-lighting.test.tsx`, `tests/layout-c/p1/no-realtime-lights.test.ts`, `tests/layout-c/p1/clear-day-sky.test.ts` | Cek Courtyard (oculus), Lounge, Hall Utama; lantai tidak silau | Otomatis: lulus. Manual: belum diukur | Otomatis: 2026-12-05. Manual: — |
| Navigasi hybrid | `tests/layout-c/p2/locomotion.test.ts`, `tests/layout-c/p2/non-vr-controls.test.tsx`, `tests/layout-c/p2/virtual-joystick.test.tsx`, `tests/layout-c/p2/footprint-marker.test.tsx` | WASD; joystick (perangkat sentuh); tap-to-move tertahan dinding, pedestal, pot; marker tanpa z-fighting di lantai kayu dan karpet | Otomatis: lulus. Manual: belum diukur | Otomatis: 2026-12-05. Manual: — |
| Duduk Opsi A & race | `tests/layout-c/p2/sofa-interaction.test.tsx`, `tests/layout-c/p3/seat-locks-sql.test.ts`, `tests/layout-c/p3/seat-lock-client.test.ts` | Dua klien memperebutkan satu kursi: prosedur Plan 3 Task 4 Step 5 | Otomatis: lulus. Manual: belum diukur | Otomatis: 2026-12-05. Manual: — |
| Sosial & chat | `tests/layout-c/p2/non-vr-controls.test.tsx` (`keys typed into a text field do not move the visitor`), `tests/layout-c/p3/remote-avatar-placement.test.ts` | Ketik "wasd" di chat: visitor tidak bergerak; nametag dan bubble turun saat duduk | Otomatis: lulus. Manual: belum diukur | Otomatis: 2026-12-05. Manual: — |
| Booth & kiosk | `tests/layout-c/p4/slot-mapping.test.ts`, `booths-get-route.test.ts`, `fit-slot-volume.test.ts`, `booth-slot.test.tsx`, `poster-material.test.ts`, `inspect-intents.test.ts`, `kiosk-blink.test.tsx` | Karya rapi di pedestal `y = 1.00`; kedip kiosk 700 ms; jumlah `textures` stabil 30 s | Otomatis: lulus. Manual: belum diukur | Otomatis: 2026-12-05. Manual: — |
| VR | `tests/layout-c/p5/vr-seat-flow.test.tsx`, `tests/layout-c/p5/vr-notice-panel.test.tsx` | Plan 5 Task 1 Step 5: Android Chrome, tatap kursi, Berdiri, patung Joseph Plateau | Otomatis: lulus. Manual: belum diukur | Otomatis: 2026-12-05. Manual: — |
| Performa 20 avatar | `tests/layout-c/p5/bot-swarm.test.ts` | Prosedur pengukuran di bawah (langkah 1–5) | Otomatis: lulus. Pengukuran FPS: belum diukur | Otomatis: 2026-12-05. Pengukuran: — |
| Budget aset ≤ 6.5 MiB | `tests/layout-c/p5/asset-budget.test.ts` | — | Lulus: 5.918.332 B (5,64 MiB), sisa ±0,86 MiB | 2026-12-05 (otomatis) |

## Prosedur pengukuran performa (Plan 5 Task 4 Step 4)

1. **Produksi, desktop.** `npm run build && npm run start`, buka `/exhibition?diag=1`, jelajahi 60 s; catat `fps` min dan rata-rata (target ≥ 60). Bot swarm harus nonaktif.
2. **Dev, desktop.** `npm run dev`, buka `/exhibition?diag=1&bots=19`, 60 s di Hall Utama dan Courtyard; catat `fps` (≥ 60), `remoteAvatars === 19`, `drawCalls`.
3. **Dev, ponsel Android mid-range.** Ulangi langkah 2 lewat `chrome://inspect`; `__EXHIBITION_DIAG__.fps` harus ≥ 30.
4. **Kebocoran.** Diam 60 s di depan kiosk: `textures` dan `geometries` tidak naik. Pindah ke `/` lalu kembali ke `/exhibition` tiga kali: `textures` kembali ke baseline ±3.
5. **Z-fighting.** Kamera rendah di Lobby: marker jejak dan lantai tidak berkedip saat bergerak.

| Langkah | Perangkat | Tanggal | fps min / rata-rata | Catatan |
|---|---|---|---|---|
| 1 | — | — | belum diukur | |
| 2 | — | — | belum diukur | |
| 3 | — | — | belum diukur | |
| 4 | — | — | belum diukur | |
| 5 | — | — | belum diukur | |
