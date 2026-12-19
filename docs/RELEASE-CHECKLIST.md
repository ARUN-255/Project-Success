# Android Release Checklist

Release checklist for **My Bus Tracker** (driver app, `com.bronzeralabs.mybustracker`) and **My College Bus** (student app, `com.bronzeralabs.mycollegebus`).

> **Security rule:** Never commit `.jks`/`.keystore` files, `keystore.properties`, passwords, `.env.production`, or API keys. Back up both keystores and their passwords in a secure location outside this repository.

## 1. Generate release keystores (one-time)

Run once per app on your local machine:

```bash
cd "My Bus Tracker"
./scripts/create-keystore.sh ~/keystores/my-bus-tracker-release.jks my-bus-tracker
./scripts/print-sha1.sh ~/keystores/my-bus-tracker-release.jks my-bus-tracker

cd "../My College Bus"
./scripts/create-keystore.sh ~/keystores/my-college-bus-release.jks my-college-bus
./scripts/print-sha1.sh ~/keystores/my-college-bus-release.jks my-college-bus
```

Save both `SHA1:` values for Step 2.

## 2. Google Cloud Console OAuth setup (manual)

Open [Google Cloud Console -> APIs & Services -> Credentials](https://console.cloud.google.com/apis/credentials) for the project used by MyBus.

### Driver app (`com.bronzeralabs.mybustracker`) — create a new Android OAuth client

1. Click **+ Create credentials** -> **OAuth client ID**.
2. Fill in these exact fields:
   - **Application type**: `Android`
   - **Name**: `My Bus Tracker (Android Release)`
   - **Package name**: `com.bronzeralabs.mybustracker`
   - **SHA-1 certificate fingerprint**: paste the `SHA1:` printed for `my-bus-tracker-release.jks`
3. Click **Create**.

### Student app (`com.bronzeralabs.mycollegebus`) — add release SHA-1

1. Open the existing Android OAuth client for `com.bronzeralabs.mycollegebus` (or create one if missing with **Package name**: `com.bronzeralabs.mycollegebus`).
2. Update / add **SHA-1 certificate fingerprint**: paste the `SHA1:` printed for `my-college-bus-release.jks`.
3. Click **Save**.

Verify the **Web application** OAuth client ID is copied into both apps' `.env.production` as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.

## 3. Configure `.env.production` and signing credentials

In `My Bus Tracker/`:
```bash
cp .env.production.example .env.production
# Fill in EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
```

In `My College Bus/`:
```bash
cp .env.production.example .env.production
# Fill in EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and EXPO_PUBLIC_MAP_KEY
# Keep EXPO_PUBLIC_ADS_PLACEHOLDER=false
```

Provide signing credentials in each app directory via a gitignored `keystore.properties`:
```properties
storeFile=/absolute/path/to/<app>-release.jks
storePassword=<store-password>
keyAlias=<key-alias>
keyPassword=<key-password>
```
(Or export `RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, and `RELEASE_KEY_PASSWORD` in your shell.)


## 3b. Firebase push config (`google-services.json`) — Student app

Remote push notifications (`expo-notifications` + native FCM) require a **development build or release build**. They do **not** work in Expo Go on Android (since SDK 53).

`My College Bus/app.config.js` reads `GOOGLE_SERVICES_JSON` (defaulting to `./google-services.json`) and sets `android.googleServicesFile` **only when the file exists**, so CI builds succeed without secrets. `google-services.json` is gitignored — never commit it.

- **Local debug / release builds:** Place the downloaded `google-services.json` at `My College Bus/google-services.json` (or export `GOOGLE_SERVICES_JSON=/absolute/path/to/google-services.json`).
- **EAS Build:** Upload it as a file environment variable/secret named `GOOGLE_SERVICES_JSON` in the EAS dashboard (`eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment production --visibility secret`).

Exact local Android build commands (run inside `My College Bus/`):

```bash
# Development / debug build (installs directly on a connected phone)
npx expo run:android

# Signed release APK
npx tsc --noEmit
./scripts/build-release.sh
# Output: My College Bus/android/app/build/outputs/apk/release/app-release.apk
```

## 4. Build signed release APKs

```bash
cd "My Bus Tracker"
npx tsc --noEmit
./scripts/build-release.sh
# Output: My Bus Tracker/android/app/build/outputs/apk/release/app-release.apk

cd "../My College Bus"
npx tsc --noEmit
./scripts/build-release.sh
# Output: My College Bus/android/app/build/outputs/apk/release/app-release.apk
```

## 5. Install on test devices via ADB

Connect an Android phone with USB debugging enabled and run:

```bash
adb install -r "My Bus Tracker/android/app/build/outputs/apk/release/app-release.apk"
adb install -r "My College Bus/android/app/build/outputs/apk/release/app-release.apk"
```

## 6. On-device test checklist

### Driver app (`My Bus Tracker`)
- [ ] Google Sign-In succeeds with the release build (confirms Android OAuth client + SHA-1).
- [ ] Grant location + notification permissions when prompted.
- [ ] Start a trip and verify active foreground notification appears.
- [ ] Lock the phone screen for at least 1 minute and confirm location pings continue reaching the backend / live dashboard.
- [ ] Unlock and end the trip cleanly; verify the trip closes on the backend.

### Student app (`My College Bus`)
- [ ] Sign in successfully.
- [ ] Select/view the assigned route.
- [ ] Open the live map and confirm MapTiler tiles load and the live bus marker updates.
- [ ] Confirm **no ad placeholder banners** appear anywhere in the release build.
- [ ] Confirm all requests use HTTPS (`https://api.16.4.153.101.sslip.io`) with no cleartext HTTP failures.
