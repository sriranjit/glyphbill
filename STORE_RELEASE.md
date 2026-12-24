# GlyphBill — Store Release Guide (Microsoft Store, Google Play & Ubuntu Snap Store)

Everything in this repository is configured to produce signed, store-compliant packages matching GlyphBook's release pipeline.

---

## 1. One-Time GitHub Setup (Unlocks Automatic Store Builds)

### A. Push the GitHub Actions Workflows (once)
The 3 release workflows are ready in `.github/workflows/`:
- `.github/workflows/release-desktop.yml` → Linux `.deb` + `.AppImage`, Windows `.exe` + **Microsoft Store `.appx`**
- `.github/workflows/build-mobile-apk.yml` → Android Direct `.apk`, Store `.apk` + **Google Play `.aab`**
- `.github/workflows/publish-snap.yml` → Strict-confinement **Ubuntu `.snap`** + automatic Snap Store publish & App Center icon/screenshot sync

Push with a GitHub token that has both `repo` and `workflow` scopes (or upload those 3 files in the GitHub UI):
```bash
git push origin main
```

### B. Add Repository Secrets (`Settings → Secrets and variables → Actions`)
| Secret | Used By | Value |
|---|---|---|
| `VITE_SUPABASE_URL` | Desktop, Mobile, Snap | `https://pejhcvsedzippzorkypj.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Desktop, Mobile, Snap | Your Supabase publishable key |
| `SNAPCRAFT_STORE_CREDENTIALS` | Snap Store | Output of `snapcraft export-login --snaps=glyphbill --acls package_access,package_manage,package_push,package_release,package_update -` |
| `ANDROID_KEYSTORE_BASE64` | Google Play `.aab` | `base64 -w 0 glyphbill-release.jks` |
| `ANDROID_KEYSTORE_PASS` | Google Play `.aab` | Your keystore password |
| `ANDROID_KEY_ALIAS` | Google Play `.aab` | Your key alias (e.g. `glyphbill`) |
| `ANDROID_KEY_PASS` | Google Play `.aab` | Your key password |

*(To create a fresh Android upload keystore once: `keytool -genkey -v -keystore glyphbill-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias glyphbill`)*

---

## 2. Microsoft Store (Partner Center)

- **Identity Name:** `SriRanjitM.GlyphBill`
- **Publisher ID:** `CN=17A946CE-78CC-46F4-B871-93B4D35BB9A3`
- **Publisher Display Name:** `Sri Ranjit M`
- **Package File:** Run workflow **Build GlyphBill Desktop Installers** (or publish GitHub Release `v1.0.0`) → download `GlyphBill-1.0.0.appx`.
- **Store Art & Screenshots Ready in `dist/store-assets/`:**
  - Box Art (1080×1080): `dist/store-assets/box-art-1080x1080.png`
  - Poster Art (720×1080): `dist/store-assets/poster-art-720x1080.png`
  - Desktop Screenshots (1920×1080): `01-active-orders-1920x1080.png`, `02-invoice-detail-1920x1080.png`, `03-new-bill-1920x1080.png`, `04-analytics-1920x1080.png`
  - APPX Tiles (bundled automatically): `desktop/build/appx/`
- **Privacy Policy URL:** `https://github.com/sriranjit/glyphbill/blob/main/PRIVACY.md`
- **Store Compliance:** `process.windowsStore` automatically disables in-app hotpatch/self-updates inside `.appx` builds.

---

## 3. Google Play Store (Play Console)

- **Application ID:** `com.sriranjit.glyphbill`
- **Target / Compile SDK:** API 36 (`minSdkVersion 24`), `versionCode 10001`, `versionName 1.0.0`
- **R8 Minification & Deobfuscation Mapping:** Enabled in `mobile/android/app/build.gradle`
- **Permissions:** `INTERNET` only (zero `REQUEST_INSTALL_PACKAGES` or sensitive permissions)
- **Package File:** Run workflow **Build GlyphBill Mobile Android APK & Google Play AAB** → download `GlyphBill-Play-1.0.0.aab`.
- **Store Listing Copy & Assets Ready in `fastlane/metadata/android/en-US/` and `dist/store-assets/android/`:**
  - App Icon (512×512): `dist/store-assets/android/icon-512x512.png`
  - Feature Graphic (1024×500): `dist/store-assets/android/featureGraphic-1024x500.png`
  - Phone Screenshots (1080×1920): `01-active-orders.png`, `02-invoice-detail.png`, `03-new-bill.png`, `04-analytics.png`
  - Title / Short / Full Description / Changelog: `fastlane/metadata/android/en-US/`
- **Privacy Policy URL:** `https://github.com/sriranjit/glyphbill/blob/main/PRIVACY.md`

---

## 4. Ubuntu Snap Store (Snapcraft)

1. Register the snap name once under your Ubuntu One developer account:
   ```bash
   snapcraft login
   snapcraft register glyphbill
   ```
2. Export a scoped CI token and add it as GitHub Secret `SNAPCRAFT_STORE_CREDENTIALS`:
   ```bash
   snapcraft export-login --snaps=glyphbill --acls package_access,package_manage,package_push,package_release,package_update -
   ```
3. Run workflow **Build & Publish GlyphBill Snap Package** (or publish tag `v1.0.0`) — it builds the strict `core22` `.snap`, releases to `stable`, and automatically uploads `snap/gui/icon.png` + `snap/screenshots/*.png` to Ubuntu App Center via `scripts/sync-snap-screenshots.py`.

---

## 5. Supabase Backend Checklist (One-Time)

1. Run `supabase/migrations/004_public_multi_business_signup.sql` in Supabase SQL Editor.
2. Under **Authentication → Providers → Email**, ensure **Enable Email provider** is ON.
3. Deploy `supabase/functions/manage-staff` so Shop Admins can create and manage Staff logins inside Settings.
