# Android PWA Setup

## What was implemented

- Added a web app manifest for **ADK IMS Stockroom**, with standalone display, `/` start URL/scope, and branded theme/background colors.
- Added generated, content-versioned service worker registration with a user-confirmed update prompt. Updated assets are not forced onto an active session; users can refresh when ready.
- Precaches the static app shell, JavaScript, styles, favicon, and app icons. Offline navigation shows a clear reconnect message. Authenticated API responses and private inventory data are not cached; API paths are excluded from navigation fallback.
- Added an **Install App** control. It invokes Chrome's native install prompt when available and otherwise gives manual browser-menu instructions. It hides in standalone mode and after `appinstalled`.
- Updated mobile viewport and safe-area handling. The existing responsive application navigation is retained.
- No push-notification button/backend or push subscription was added. Existing in-app polling and optional browser notifications remain unchanged.

## Files created or modified

- `vite.config.ts` — PWA manifest, Workbox precache and safe update configuration.
- `package.json`, `package-lock.json` — `vite-plugin-pwa` development dependency.
- `index.html` — description, icons, theme and mobile-app metadata.
- `src/main.tsx`, `src/components/PwaControls.tsx`, `src/vite-env.d.ts` — service-worker registration and installation/update UI.
- `src/App.css`, `src/index.css` — install controls, offline notices, narrow viewport and safe-area styles.
- `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png` — Stockroom launcher icons.
- `public/offline.html` — offline navigation fallback, without private application data.

## Build and local verification

Install dependencies from the lockfile and build the production bundle:

```sh
npm ci
npm run build
```

The normal development server does not fully exercise the production service worker. Use the built output with the existing local Wrangler/Cloudflare preview workflow or `npm run preview` where supported, then inspect the browser Application panel for the manifest and active service worker. Localhost is treated as a secure context by browsers; deployed PWA installation requires HTTPS.

## Deploy

Build with `npm run build:production` (or the repository's `npm run build` production build), then deploy only using the existing approved Cloudflare release process documented in `DEPLOYMENT_GUIDE.md`. **No deployment was performed or authorized by this change.** Confirm the final HTTPS origin and Worker asset serving before release. `npm run deploy` and `npm run deploy:production` perform remote deployment and must not be used without separate explicit authorization.

## Install on Android

1. Open the deployed HTTPS application in current Android Chrome and sign in normally.
2. Tap **Install App** when Chrome exposes its install prompt. If it does not, use the page's instructions, or open Chrome's three-dot menu and choose **Install app** / **Add to Home screen** (label varies by Chrome version/device).
3. Confirm the installation. The Stockroom icon should appear in the launcher and the app should open in standalone display mode.

The UI cannot force Chrome to offer installation: browser heuristics, engagement, prior dismissal, device support and site security determine availability. The button remains useful for manual instructions when `beforeinstallprompt` is not exposed.

The Vite plugin emits the service worker and its registration helper only for the production build. The install control is therefore included in the production bundle and should be tested in production preview/staging, not assumed to work through `npm run dev`.

## Updates

The service worker precache uses generated asset revisions. After a new version is deployed, the worker installs the new static assets, then the app offers **Refresh** when the update is ready. The user chooses when to reload; this avoids interrupting active inventory work. Reopening the app allows the browser to check for updates. Users do not need to reinstall it.

## Known limitations

- Inventory, sign-in, and other API-driven features require connectivity. Only static app resources and the offline explanation are available offline; this is not an offline inventory application.
- Browser/device installation affordances and the `beforeinstallprompt` event are not uniformly available. Manual installation remains available through the browser menu.
- The existing application's broader browser notification feature does not equal push delivery. Web Push is not configured: there are no VAPID keys, subscription APIs/storage, delivery worker, permission request flow, or user-specific push management. Add these only as a separately reviewed backend/security feature.
- Production HTTPS, real-device Android Chrome installation, update behavior, and runtime login/logout have not been exercised by this local build task; do those checks on an authorized HTTPS staging deployment before production.
- Chrome/Lighthouse DevTools was not available for this repository-only verification; use it against the staged HTTPS URL for a full browser PWA audit.

## Future push notification configuration

When approved, define a server-only VAPID key lifecycle, authenticated subscription create/delete endpoints, per-user subscription records, endpoint revocation/expiration handling, and a Worker-compatible Web Push delivery implementation. Request notification permission only in response to an explicit user action and after explaining its purpose. Never cache subscription endpoints or notification API responses in the service worker. Establish payload minimization, authorization, rate limits, delivery retries/cleanup, and a separate schema/security review before implementation. No paid provider is required by this proposed browser/Worker architecture, but delivery/runtime compatibility must be validated first.