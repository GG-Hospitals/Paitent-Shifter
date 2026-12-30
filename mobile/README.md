# Patient Shifter mobile (Android)

An Android app that opens the Patient Shifter web app. `PatientShifter.apk` here is a ready debug build; copy it to a phone and install it (allow "install unknown apps").

The app loads the server named in `capacitor.config.json` (`server.url`, now `http://172.16.4.61:5000`). The phone must be able to reach that address (same Wi-Fi or VPN), and the server must be running with the built web app:

    npm run build        # in the project root, builds client/dist
    npm start            # serves the API and the web app on port 5000

Windows Firewall must allow inbound TCP 5000 on the server PC.

## Change the server address or rebuild
1. Edit `server.url` in `capacitor.config.json` (use `https://` when the site has HTTPS and set `"cleartext": false`).
2. `npm install`, then `npm run apk`. Needs JDK 17 and the Android SDK (`android/local.properties` points to it).
3. The APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.

The web UI is the same code as `client/`, so UI changes appear in the app after `npm run build` with no APK rebuild.
