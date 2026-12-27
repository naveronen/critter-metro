# 🚆 Critter Metro (Google TV + Phone Touch Controllers)

A cozy hexagonal transit-building board game designed for **Google TV**.  
The TV displays the living critter city, animations, scores, turns left, and deck tracker—while players scan a **QR code** with their phones (over local Wi-Fi, no phone app install needed) to place tiles by touch, manage their private 3-tile hand, and pursue secret missions!

---

## Project Structure

- `packages/engine` — Pure TypeScript hex game engine (rules, scoring, guaranteed playable tile, bot AI, Vitest unit & 50-game fuzz tests)
- `packages/web` — Vite + TypeScript web apps for both the **TV Display** (`tv.html`) and **Phone Touch Controller** (`phone.html`)
- `packages/server` — Local Node.js HTTP + WebSocket relay for instant PC/Wi-Fi dev testing
- `android-tv` — Kotlin Android TV app with an embedded **Ktor** HTTP/WebSocket server (`:8080`) that bundles `packages/web/dist` into one self-contained `.apk`

---

## Quick Start (Test Locally in Browser + Phones)

```bash
npm install
npm test
npm run dev
```

Open:
- **TV Screen:** `http://localhost:8080/tv.html`
- **Phone Controller:** Scan the QR code on the TV screen from any phone on the same Wi-Fi (or open `http://localhost:8080/phone.html` in another browser tab).

---

## Build & Sideload onto Google TV

1. Build the APK locally (or download `app-debug.apk` from **GitHub Actions → Artifacts**):
   ```bash
   npm run apk:debug
   ```
   Output: `android-tv/app/build/outputs/apk/debug/app-debug.apk`

2. Enable Developer Options on your Google TV:
   - **Settings → System → About → Android TV OS build** (click 7 times)
   - Enable **USB debugging** (and **Wireless/Network debugging** if shown)

3. Install over Wi-Fi with ADB:
   ```bash
   adb connect <YOUR_TV_IP>:5555
   adb install -r android-tv/app/build/outputs/apk/debug/app-debug.apk
   ```

4. Launch **Critter Metro** from your Google TV home screen and scan the QR code with your phones!

---

## CI/CD (GitHub Actions)

Every push to `main` automatically:
1. Runs all engine unit & fuzz tests (`npm test`)
2. Builds the TV + Phone web bundle and copies it into `android-tv/app/src/main/assets/web`
3. Compiles the Android TV `.apk` and uploads it as a downloadable artifact
4. On version tags (`git tag v1.0.0 && git push --tags`), publishes a **GitHub Release** with the APK attached.

To enable **signed release APKs**, add these repository secrets in GitHub:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`
