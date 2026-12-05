# M6.4 Visual verification — status (honest)

Captured 2026-12-05 with headless Chrome (`--screenshot`) against `next start` (production build, port 3100).
No browser-automation library is installed, so only **non-interactive first-paint** screenshots were possible.

| Item | Result |
|---|---|
| `/` first visit — onboarding Stage 00 (3D curtain, pleated `#18171F`, `#DAED39` trim, `Lewati`) 1440×900 | captured — PASS (`desktop-01-home-first-visit.png`) |
| `/login`, `/exhibition` entry (compact card, readiness pill `Sistem Siap`, 3 avatar chips, no pre-selected mode), `/dashboard` anon redirect, deep-link entry | captured (`*-02/03/04/05`) |
| 375×812 captures | **unreliable**: headless Chrome enforces a ~500 px minimum window, so the 375 shots are cropped on the right; they do NOT prove overflow either way. Needs a manual DevTools device-mode pass. |
| Onboarding stages 01 / 02-locked / 03, Esc skip, replay | NOT captured (needs scrolling/interaction) — behaviour covered by `tests/v2/m5/curtain-onboarding.test.tsx` + `home.test.tsx` |
| Pre-tour loader (progress + error), gallery HUD, menu sheet, chat expanded, deep-link banner in gallery | NOT captured (needs WebGL session + interaction) — covered by `tests/v2/m4/*`, `tests/v2/m5/exhibition-entry.test.tsx` |
| `/dashboard`, `/dashboard/upload` authenticated states, 409 case | NOT captured — needs admin credentials + applied migrations |
| `document.documentElement.scrollWidth === 375`, tap targets ≥ 44 px, palette audit, font-swap flash | NOT measured |
| Lighthouse mobile (`/`, `/login`) Accessibility ≥ 90 | NOT run |

Remaining manual pass for the release gate: the NOT-captured rows above.
