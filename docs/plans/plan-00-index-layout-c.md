# Indeks Rencana Implementasi — Layout C Interior & Multiplayer Avatar

**Spec:** `docs/product_requirements_document_web_3d_exhibition_layout_c_multiplayer.md` (PRD v1.0, 2026-12-05)
**Handoff aset:** `../tugas-assets-3d-web-exhibition/docs/HANDOFF_3D_ASSETS_PIPELINE.md`
**Folder aset sumber:** `C:\Users\itsba\OneDrive\Documents\Data Perkuliahan\Animasi 3d Pipeline\tugas-assets-3d-web-exhibition\export\`
**Baseline (2026-12-05):** `npx tsc --noEmit` → 0 error · `npx vitest run` → 438 PASS / 0 FAIL

## Urutan Eksekusi

Plan dikerjakan berurutan. Setiap plan menghasilkan build yang hijau (`tsc --noEmit` + `vitest run`) dan bisa diuji sendiri.

| # | File | Scope | Bergantung pada |
|---|------|-------|-----------------|
| 1 | [plan-01-scene-architecture-lighting.md](plan-01-scene-architecture-lighting.md) | Salin aset baru, kontrak node GLB (81 node), registry `LayoutCRegistry`, hybrid lighting (ACES + RoomEnvironment + Hemisphere + 1 Directional), skybox siang cerah prosedural, `SceneDiagnostics` (`?diag=1`) | — |
| 2 | [plan-02-fp-navigation-and-sitting.md](plan-02-fp-navigation-and-sitting.md) | Mesin state locomotion, resolver pointer-intent tunggal, WASD + bypass chat, joystick mobile, Click-to-Move + `footprint_marker.glb`, kolisi `Collider_Wall`, tween kamera 0.35 s, alur duduk Opsi A (port kursi offline) | 1 |
| 3 | [plan-03-multiplayer-avatars-and-seats.md](plan-03-multiplayer-avatars-and-seats.md) | Cap 20/room + tick 16.7 Hz, kunci kursi atomik di Postgres (RPC Supabase + lease), `SupabaseSeatPort`, crossfade `crossFadeFrom` 0.25 s, avatar duduk di node kursi, anchor nametag 1.92/1.48 m | 1, 2 |
| 4 | [plan-04-booths-api-and-kiosk.md](plan-04-booths-api-and-kiosk.md) | `GET /api/booths` (status `published` = "Tayang"), `mapBoothsToSlots`, fit volume aman 0.65×0.85×0.65 m, poster ke mesh `Slot_Poster_*`, inspeksi karya & Hero, kedip kiosk 700 ms | 1, 2 |
| 5 | [plan-05-vr-gaze-and-qa-audit.md](plan-05-vr-gaze-and-qa-audit.md) | Gaze kursi/berdiri/Hero lewat seat flow yang sama, notice world-space VR, bot swarm 19 avatar (`?bots=19`), skrip audit aset, checklist QA rilis | 1–4 |

## Keputusan Lintas-Plan (mengikat semua plan)

Keputusan ini mengisi celah atau menyelesaikan konflik antara PRD dan codebase. Implementer tidak boleh mengubahnya diam-diam.

1. **Path aset tetap mengikuti codebase, bukan PRD.** `museum_layout_c.glb` & avatar sudah ada di `public/models/architecture/` dan `public/models/avatars/` (md5 identik dengan `export/`). Aset baru: `public/models/props/footprint_marker.glb`, `public/textures/kiosk/kiosk_map_frame_a.png`, `…_frame_b.png`, `…_emissive.png`. Semua URL lewat konstanta di `src/lib/constants/exhibition.ts`.
2. **Nama field wire protocol yang ada dipertahankan.** PRD §4 memetakan ke `PlayerPosePayload` yang sudah ada: `playerId→id`, `displayName→nickname`, `avatarId→avatarPreset` (`avatar_01_terracotta→'terracotta'`, `avatar_02_sage→'sage'`, `avatar_03_charcoal→'charcoal'`), `animState→state` (`Idle→'idle'`, `Walk→'walking'`, `Sitting→'sitting'`), `rotationY→yaw`. Hanya `seatId` dipersempit ke `SeatNodeId | null`. Alasan: mengganti nama memutus kompatibilitas Presence & 438 test yang ada.
3. **"Server multiplayer" untuk kunci kursi = Postgres Supabase.** Realtime yang ada (Broadcast + Presence) tidak punya otoritas server. Kunci kursi atomik dibuat sebagai tabel `seat_locks` (PK `(room_id, seat_id)`) + fungsi RPC `SECURITY DEFINER` (`INSERT … ON CONFLICT`), dengan lease 15 s dan heartbeat 5 s untuk melepas kursi saat disconnect. Status duduk tetap disiarkan lewat Presence.
4. **"Tayang" = `BoothStatus 'published'`.** Tidak ada status baru.
5. **Arah hadap kursi.** Yaw kamera saat duduk = yaw node kursi + koreksi per kursi. Data GLB tidak konsisten: `Seat_Lounge_01..03` (yaw −90°) menghadap meja dengan konvensi "−Z lokal = depan", sedangkan `Seat_Lounge_04` (yaw 0°) butuh koreksi `Math.PI`. Tabel koreksi `SEAT_FACING_CORRECTION_RAD` (Plan 2) diverifikasi visual di browser.
6. **Satu pipeline pointer.** Hanya `NonVrControls` yang mendengarkan `pointerdown/up` dan melakukan raycast; hasilnya diklasifikasi `resolvePointerIntent()`. `SofaInteraction` tidak lagi memasang listener DOM. Handler `onClick` R3F pada booth dihapus (Plan 4) agar tidak ada klik ganda.
7. **Klik `Nav_Floor` saat duduk = berdiri saja** (kamera ke titik aman di depan kursi). Pengunjung tap lagi untuk berjalan. WASD/joystick saat duduk = berdiri lalu langsung bergerak di frame berikutnya.
8. **Hero tidak di-mount terpisah di scene museum.** `hero_joseph_plateau.glb` hanya boleh dipakai di dalam modal `Inspect3DCanvas` (canvas terpisah).

## Konvensi untuk Semua Plan

- Test baru diletakkan di `tests/layout-c/p<N>/…`; helper bersama di `tests/layout-c/helpers/`.
- Pola test komponen R3F mengikuti `tests/phase5/modular-architecture.test.tsx`: mock `@react-three/drei` (`useGLTF` + `.clear/.preload`) dan `@react-three/fiber` (`useThree`, `useFrame` menangkap callback), render via `@testing-library/react`.
- Setiap task diakhiri: `npx tsc --noEmit` (0 error) **dan** test task tersebut hijau, lalu commit. Akhir setiap plan: `npx vitest run` penuh hijau.
- Setelah mengubah kode jalankan `graphify update .` bila `graphify-out/` ada (saat ini belum ada; lewati jika perintah tidak tersedia).
- Bahasa UI: Indonesia. Teks toast dikunci di plan masing-masing.
