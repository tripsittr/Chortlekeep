# Kingdom Tycoon — Desktop & PWA

This project packages the existing browser-based game for desktop (macOS/Windows/Linux) using Electron and adds a minimal PWA layer for installability/offline support.

## Desktop (Electron)

### Prerequisites
- Node.js 18+ and npm installed

### Dev Run
```bash
npm install
npm run start
```

### Build Installers (mac/win/linux)
```bash
npm run build
# or one target
npm run pack:mac
npm run pack:win
npm run pack:linux
```
Outputs will be in the `dist/` folder.

## PWA
The app includes `manifest.json` and `sw.js`. When served over HTTP(S), most modern browsers allow installing the app.

### Quick local preview
```bash
# Python 3 builtin server
python3 -m http.server 5173
# then open http://localhost:5173/KingdomTycoon/
```

## Notes
- The Electron window loads `index.html` directly from packaged files; no Node APIs are used in the renderer for security.
- Service worker caches the app shell for simple offline behavior.
- If you prefer smaller desktop binaries, consider migrating to Tauri later (requires Rust toolchain).
