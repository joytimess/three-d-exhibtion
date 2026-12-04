# AGENTS.md — Web 3D Metaverse Exhibition (Auto-Expand Gallery)

## Mandatory Reading
Before modifying any code or 3D asset in this repository, read:
1. `docs/MASTER_CONTEXT.md` — Locked tech stack, Blender -> Three.js node naming contract, auto-expand room math, `.glb` scale normalization (`0.9m^3` at `y = 1.0m`), and mandatory GPU `dispose()` discipline.
2. `docs/prd_web_3d_metaverse_exhibition.md` — Product Requirements Document.
3. The relevant phase plan in `docs/phase-1-foundation.md` through `docs/phase-5-blender-polish.md`.

## Non-Negotiable Technical Rules
- **Next.js + R3F Boundary:** Every component rendering `<Canvas>` MUST have `'use client'` and be loaded via `next/dynamic(..., { ssr: false })`.
- **Three.js / R3F Best Practices:** Zero allocations (`new THREE.Vector3()`, etc.) and zero React `setState` inside `useFrame`. Clamp frame `delta` to `<= 0.1s`. Use `InstancedMesh` for repeating architectural segments. Consult `three-best-practices` and `r3f-best-practices` skills if installed in the environment.
- **GPU Memory Discipline:** Always dispose geometries, materials, and all texture maps (`disposeObject3D` / `disposeTexture`) when unloading segments (`d >= 3`), closing 3D inspection modals, or expiring 3D Bubble Chat `CanvasTexture`s.
- **Security:** Never expose Supabase `service_role` keys in client code. Enforce RLS on every table and storage bucket.
- **Verification:** Follow TDD (`npx vitest run`), `npm run typecheck`, and `npm run build` before marking any task complete.
