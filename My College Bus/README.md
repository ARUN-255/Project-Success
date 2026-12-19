# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Release Build (Android)

> **Warning:** Store your release keystore (`.jks`) and its passwords **outside this repository** and keep an encrypted backup. Losing the keystore prevents signing future updates for `com.bronzeralabs.mycollegebus`.

1. Generate a release keystore (once):
   ```bash
   ./scripts/create-keystore.sh ~/keystores/my-college-bus-release.jks my-college-bus
   ```
2. Print the SHA-1 fingerprint for Google Sign-In OAuth setup:
   ```bash
   ./scripts/print-sha1.sh ~/keystores/my-college-bus-release.jks my-college-bus
   ```
3. Copy `.env.production.example` to `.env.production` and fill in `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_MAP_KEY` (keep `EXPO_PUBLIC_ADS_PLACEHOLDER=false`).
4. Create a gitignored `keystore.properties` (or export `RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`) and build the signed APK:
   ```bash
   ./scripts/build-release.sh
   ```
See `../docs/RELEASE-CHECKLIST.md` for full installation, testing, and Google Cloud Console steps.

## Testing push

Remote push notifications require a **development build or release build** (not Expo Go). Place your Firebase `google-services.json` in `My College Bus/` (it is gitignored) before building.

1. Install the debug build on a phone:
   ```bash
   cd "My College Bus"
   npx expo run:android
   ```
2. Log in and pick a route and stop on Home. Accept the notification permission prompt when it appears.
3. Start a trip with `tools/simulator/simulate.py` for that route.
4. Expect: **"Bus started"**, then **"Bus near your stop"** once, with each prefs toggle in **Profile -> Notifications** verified.
5. Check the server log / Actuator metric for the `mybus.push.sent` counter. **Do not log tokens.**
