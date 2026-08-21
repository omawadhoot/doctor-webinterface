# Doctor Web Dashboard

A lightweight React + Three.js web interface for visualizing an abdominal 3D model and managing patient interaction tickets pinned to anatomical segments. Designed for local development with a localStorage mock of Firestore and optional real Firebase integration for production.

## Key features

- Interactive Three.js viewport with a GLB model (public/AbdominalRoot.glb), orbit controls, and smooth camera focus.
- Visual "pins" for patient tickets (pending/answered) placed on model segments; click pins or segments to inspect.
- Ticket list and detail panel with doctor reply support.
- LocalStorage-based mock database (no Firebase credentials required) with easy switch to Firestore & Cloud Storage via Vite env vars.
- Tailwind CSS + Vite development stack for fast iteration.

## Tech stack

- **Language(s):** JavaScript (+ CSS, HTML)
- **Framework / runtime:** React 18, Vite
- **Notable libraries:** three (3D rendering), firebase (optional backend), tailwindcss, lucide-react (icons)

## Repository layout (top-level)

```
index.html                — Vite entry page
package.json              — scripts & dependencies
vite.config.js            — Vite config
tailwind.config.js        — Tailwind setup
postcss.config.js         — PostCSS config
public/
  AbdominalRoot.glb       — main 3D model used by the viewport (large file)
src/
  main.jsx                — React entry
  index.css               — global styles + Tailwind imports
  App.jsx                 — top-level app wiring and subscriptions
  firebase.js             — Firebase wrapper with localStorage mock fallback
  components/
    Header.jsx            — top header UI
    TicketList.jsx        — left-hand ticket list
    DetailPanel.jsx       — right-hand ticket inspection & reply form
    ThreeCanvas.jsx       — Three.js viewport: model loader, pins, interactions
    SimulationPanel.jsx   — bottom-right Quest3 emulator / simulated input
```

## How it fits together

- On startup, `App.jsx` subscribes to annotations using `subscribeToAnnotations` from `src/firebase.js`.
- `ThreeCanvas` loads the GLB model (`public/AbdominalRoot.glb`), registers meshes as interactive "segments", and renders pins that correspond to tickets.
- Clicking a pin calls back to App to open the `DetailPanel`; selecting a mesh will focus the camera and show component details.
- `firebase.js` exposes a mock local storage implementation when no Firebase env vars are provided so the app runs out-of-the-box.

## Quick start (developer)

1. Clone and install
   ```bash
   git clone https://github.com/omawadhoot/doctor-webinterface.git
   cd doctor-webinterface
   npm install
   ```
2. Run the dev server
   ```bash
   npm run dev
   ```
   Vite will start (default port 5173). Open the URL printed by Vite in your browser.

3. Build for production
   ```bash
   npm run build
   npm run preview
   ```

## Configuration (optional Firebase)

The app runs with a localStorage mock by default. To enable real Firebase Firestore + Storage, provide the following Vite environment variables (prefix with `VITE_` in a `.env` file at the repo root):

```
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_auth_domain
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

When those vars are present and valid, `src/firebase.js` initializes Firebase and switches from the mock to Firestore/Storage.

## Local mock details & debugging

- Mock storage key: `mr_teleconsult_annotations` (stored in browser localStorage). To reset demo tickets, clear that item from the browser devtools Application > Local Storage or run:
  ```js
  localStorage.removeItem('mr_teleconsult_annotations');
  ```
- The mock includes three example tickets with fields like `interaction_id`, `componentId`, `coordinates`, `noteText`, `status`, `timestamp` and `audioUrl` (base64 placeholder). The UI expects `componentId` values that match mesh names inside the GLB model — naming consistency between the model and tickets is important.

## Important implementation notes & tips

- `ThreeCanvas` expects the GLB in `public/AbdominalRoot.glb` and attempts to auto-center and auto-scale the imported scene to a comfortable viewport size.
- Meshes that include "envelope" or "body" in their name are treated as non-interactable outer skins and made partially transparent.
- Pins are positioned using `ticket.coordinates` (`x`, `y`, `z`) and the world position of the target mesh — when authoring tickets, ensure coordinate space and `componentId` match the model.
- The app uses `OrbitControls`; clicking + dragging vs small click movement is detected in `ThreeCanvas` to differentiate camera interaction from click events.

## Commands summary

- `npm run dev` — start dev server
- `npm run build` — production bundle
- `npm run preview` — preview production build locally

## Recommended next steps for production

- Host the built app on static hosting (Netlify, Vercel, S3 + CloudFront).
- If using Firebase, enable Firestore rules and Storage with appropriate security for medical data; consider HIPAA/security requirements before storing PHI.
- Consider moving large GLB files to a CDN or object storage and referencing them with a public URL (update loader path in `ThreeCanvas` if not served from `/public`).

## Contributing

- The repo currently has no `CONTRIBUTING.md` or `LICENSE` file. If you plan to open-source it, add a LICENSE and a short contributor guide.
- Code layout: focus on `src/components/*` and `ThreeCanvas.jsx` for UI/3D changes; `firebase.js` is where backend integration lives.

## License

- No license file included in the repository; add a `LICENSE` to clarify reuse and attribution.

## Troubleshooting

- If the 3D model doesn't load: verify `public/AbdominalRoot.glb` exists (large file) and the browser can fetch it from the dev server. Check console logs emitted by `ThreeCanvas` for loader errors.
- If tickets do not appear: confirm localStorage key is present (mock) or that your Firebase project has an `annotations` collection and credentials are correct.

## Appendix — Example .env.local

```env
# Example file to enable Firebase (optional)
VITE_FIREBASE_API_KEY=YOUR_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=your-app.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-bucket.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456
```

---

## What I inspected to create this README
I checked the repository root and read `package.json` to list scripts and dependencies, examined `src/App.jsx` to understand app wiring and ticket subscription, reviewed `src/firebase.js` to document mock behavior and required env vars, and inspected `src/components/ThreeCanvas.jsx` to summarize model loading, pin placement, interaction behavior, and required GLB placement (`public/AbdominalRoot.glb`). Based on those files I built the configuration, run, and troubleshooting instructions above.
