# Project memory

## Product intent & audience

- Lucky-spin prize wheel app: user spins a wheel, lands on a prize, sees a prize reveal.
- Prize selection is determined by a secure backend (not client-side), so the spin result must be honored exactly by the UI animation.
- Primary usage is mobile; must be installable as a PWA on Android and iPhone (Add to Home Screen).

## Brand personality & voice

- Fun, celebratory, polished game-show feel; friendly and inviting tone in prize reveals.

## Visual design & UX direction

- Wheel includes a clear arrow pointer aligned with the wheel's stopping point (arrow matches where the wheel lands).
- After the spin animation completes, the winning prize shows in a focused image popup with real product imagery and a confirmation button to dismiss.
- Popup/modal pattern for prize reveal; polished transitions, mobile-safe spacing and standalone layout when installed.
- Tailwind + lucide-react icons per `.bolt/prompt` instructions (no extra UI/icon packages).

## Decisions, constraints & rationale

- PWA installability: manifest metadata, app icon, offline app shell, standalone display mode — required for Android/iPhone home-screen install.
- Spin outcome comes from the backend; frontend wheel animation must land on the server-selected prize (prevents client-side result tampering).
- Framework: vite-react with `@/` path alias to `src/`.

## Open questions & assumptions

- Assume one spin result per reveal; no multi-spin queue defined yet.
- Prize catalog/images and any spin limits or auth flow are not yet specified.
- Exact icon/branding assets and app name for the PWA manifest not yet confirmed.