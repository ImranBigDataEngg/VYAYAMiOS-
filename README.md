# VYAYAM for Android

An offline training journal for single-kettlebell workouts, personal body measurements and camera-assisted movement practice. Start under **Train**. Choose **Create** to build a routine from the catalog or add a custom exercise. The supplied templates are original examples.

## Install or build

Install the provided VYAYAM-debug.apk on an Android 8.0+ phone. Transfer it to the phone and open it with the system package installer, or use `adb install -r VYAYAM-debug.apk`. The application ID is `app.vyayam.training`. A current Android System WebView with WebAssembly, WebGL and camera support is needed for the coach. Camera permission is requested when starting the camera. The workout and measurement screens work offline.

Open this directory in Android Studio, or run the Gradle wrapper with JDK 17 or 21 and Android SDK platform 36 / build tools 35.0.0. The first build needs access to Google's and Maven Central's dependency repositories. The wrapper downloads Gradle 8.13 and verifies its checksum.

```sh
./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

This package is debug-signed. Subsequent in-place updates require the same signing key. Use an owner-managed signing key for distributed releases. Clearing app storage or uninstalling removes the locally stored journal.

## Real coach videos for movement guides

All 41 guides use real-looking coach clips (AI-generated, supplied by the developer on 2026-12-08); The same retimed clip is written as `guides/<id>.webm` (watch guide) and `tv/<id>.mp4` (start exercise, rep timer, yoga demo, TV receiver). Sources and phase keys are in `tools/coach/sources.json` and `tools/coach/keys.txt`. The 3D renderer in `tools/render_guides.py` remains for regenerating any guide without a clip.


The guides ship with the original 3D coach. To replace any of them with real or AI-generated coach footage:

1. `node tools/coach/make_prompts.cjs` writes `tools/coach/prompts.json`, one 6-second text-to-video prompt per exercise for the same original, fictional coach (consistent outfit, studio and camera). Generate each clip with a video model you are licensed to use commercially, and name the file after the exercise id (`goblet.mp4`, `tree.mp4`, ...).
2. `python tools/coach/import_videos.py CLIPS_DIR --keys id=t0,t1,t2,t3 ... --origin "model name, date"` converts them to the player's format (640x440, 30 fps, VP8, exactly 6 s, poster frame) and records each source in `tools/coach/sources.json`. `--keys` gives four source times per clip (set-up, main phase starts, return starts, rep ends) and retimes the clip so they land on the cue times at 0, 0.8, 3.25 and 6 s. The whole frame is kept, fitted on the player background.
3. Watch each clip before shipping. AI video can show wrong joints or form; a form guide must match its written cue.
4. Run `python tests/ui_smoke.py` and commit. Any guide without a clip can fall back to a 3D render.

## CI builds and signing

Every push to `main` runs the Node tests and builds `VYAYAM-<version>-debug.apk` and `VYAYAM-<version>-release.aab` in GitHub Actions (artifact **vyayam-android**, kept 30 days, with `SHA256SUMS.txt`). Release outputs are signed when these repository secrets exist: `VYAYAM_UPLOAD_KEYSTORE_B64`, `VYAYAM_UPLOAD_STORE_PASSWORD`, `VYAYAM_UPLOAD_KEY_PASSWORD`, `VYAYAM_UPLOAD_ALIAS`. Create the key once with `tools/make-upload-key.bat` (Windows) or `tools/make-upload-key.sh` and keep `upload.jks` and its password safe; losing it blocks Play Store updates.

## Exercise benefits and suggested routines in version 1.2

**Benefits & muscles** is available in the Coach library, the movement player, routine details and live workouts. The eight built-in exercises have individual benefit descriptions. Front and back illustrations mark selected working muscle groups in cyan, with text labels. Movements that work the same groups share the corresponding diagram. A custom movement with a linked guide displays the reference exercise's benefits.

Under **Train → Build my plan**, choose your goal, experience, equipment, weekly frequency and available session time. The app previews a suggested week, estimated minutes, sets, reps or seconds per side and rest. Saving adds editable routines to the normal training library and preserves existing routines and active sessions. The profile stays on the device. General bodyweight plans use squats and push-ups.

The app uses general adult strength-training principles for its starter templates. The exercise order, rest periods, estimated durations and schedules are VYAYAM defaults. [CDC adult muscle-strengthening guidance](https://www.cdc.gov/physical-activity-basics/adding-adults/what-counts.html)

The anatomical images adapt the MIT-licensed paths from react-native-body-highlighter 3.2.0 by ELABBASSI Hicham. The assets include the original license. [Artwork source](https://www.npmjs.com/package/react-native-body-highlighter/v/3.2.0) · [Bundled license](app/src/main/assets/muscles/LICENSE.txt)

The page and dialog footers display **Built by ImranI** and the release name and build number. The Android build and the UI both read app/src/main/assets/release.json.

## Slow-motion movement guides in version 1.1

Open **Coach → Movement guides** to browse all eight demonstrations. From a routine, tap **Watch guide** beside the exercise instruction. During a workout, open **Form cues → Watch guide**. Each six-second illustrated clip starts paused, with 0.5× speed selected. Use the large play/pause and one-second skip buttons, drag the timeline, or tap a named movement phase to jump to its cue. Select 0.25×, 0.5× or 1× playback. Loop repeats a movement, and Mirror flips a unilateral demonstration for practice on the other side.

Every video and preview is bundled in the APK. Opening a guide stops live camera practice. Closing the player returns to the same screen. The routine editor also lets you assign a built-in reference guide to a custom movement. Existing workout history and routines keep their original data.

The eight 640 × 440, 30 fps VP8/WebM animations are original VYAYAM illustrations. Their source is in [the renderer](tools/render_guides.py). Rebuilding the Android app uses the committed video assets. To regenerate them, install Python with NumPy, Pillow and ModernGL, an EGL provider, and FFmpeg with libvpx, then run `python tools/render_guides.py`. Pass exercise IDs to render a subset.

## Features

- Create and edit ordered routines. Configure sets, reps or seconds, sides and rest intervals. Each completed session retains its original exercise names and logged values.
- Train with goblet squats, kettlebell deadlifts, supported one-arm rows, floor presses, goblet reverse lunges and suitcase carries in place. Record left and right sides separately. A load of 0 kg supports unloaded practice.
- Resume an active workout after closing the app. A foreground countdown shows the remaining rest time. Finish early to retain completed sets and mark the others as skipped.
- Use **Dimensions** for dated waist, chest, hip, upper arm and thigh entries. The latest reading and change from the previous reading use the selected unit.
- Use **Coach** for a front-view shoulder-tilt cue during a suitcase carry in place. Calibrate without a bell. For side-view range practice, select a lift, set a personal bend target in degrees, and hold the starting posture to calibrate. Squats use the knee, deadlifts the hip, and rows, floor presses and push-ups the elbow. The display shows bend relative to that starting posture and the peak for the practice session. Moving the guide or changing the target starts calibration again. Camera practice does not automatically mark workout sets complete.
- Frames stay in memory. The app bundles the model and runtime, requests no microphone permission and disables Android backup. The internet permission is used only for optional TV sharing on your local Wi-Fi while the app is open; the journal is never uploaded. The estimated angles depend on camera position, landmark visibility and movement in the camera plane.

## Implementation and verification

The Java activity serves only packaged assets at the local HTTPS origin and handles camera permissions and lifecycle. The browser UI implements a versioned single-writer workout journal. See [implementation plan](IMPLEMENTATION_PLAN.md) for Hevy's public evidence, reference gaps, scope and production acceptance gates.

The bundled pose runtime, graph and lite model come from Google's Apache-2.0 npm package [@mediapipe/pose 0.5.1675469404](https://www.npmjs.com/package/@mediapipe/pose/v/0.5.1675469404). The license accompanies the files in app/src/main/assets/pose. The kettlebell artwork was rendered for VYAYAM.

Run the domain and angle tests using Node. The browser smoke test uses Python Playwright and local Chromium. It serves the same packaged assets on localhost, exercises the UI and requests a simulated camera stream. Set CHROMIUM to override the executable and VY_CAMERA_FIXTURE to supply a Y4M test video.

```sh
node tests/core.test.cjs
node tests/range.test.cjs
node tests/programs.test.cjs
python tests/ui_smoke.py
```

### Checks on this build

For version 1.1, the mobile Chromium test decoded and played all eight films, checked playback speed, both skip directions, the scrubber, phase selection, loop and mirror controls, camera teardown, custom guide assignment and workout-state preservation. A missing-file test confirmed that written cues remain available. The signed APK was checked against its source assets and uses the same debug certificate as version 1.0. Playback and motion accuracy still need validation on a physical Android phone.

Version 1.2 was assembled with target SDK 35 and minimum SDK 26. Android build tools verified its APK Signature Scheme v2 signature. The manifest makes camera hardware optional and requests the CAMERA permission. The six domain tests passed. The Chromium UI test used an OpenCV basketball image loop as a simulated camera input and received a result from the bundled model. It also verified that camera tracks ended on navigation and that denying permission returned the user to training.

On a physical phone, outstanding release checks include camera orientation and accuracy with a moving athlete, sustained frame rate and heat, large-font/TalkBack usability and recovery under storage pressure. The developer-supplied thresholds in the plan are proposed release criteria. Measured physical-device accuracy is still pending.

The version 1.0 APK installed successfully on an Android 14 x86_64 software emulator. Its WebView 113 renderer terminated during startup. VYAYAM showed the native recovery message and reopening control. An independent minimal Android app using only a static HTML heading reproduced the same renderer termination on that emulator. Full native-device workout and camera execution remain unverified. The browser workflow checks above used the same UI assets found inside the APK.

Version 1.2 checks cover all 108 profile configurations, time estimates, equipment constraints, repeat saves, profile changes, library adoption and launching a suggested workout. Mobile Chromium loaded all eight exercises’ anatomy panels and verified their image descriptions, benefits and release credits. Physical-device validation remains pending.


## Version 1.3 launch preparation

Tap **Start 10-minute session** on Train to start a short routine immediately. The home card lists its equipment and movements. The starter uses bodyweight when that preference is saved. In a suggested plan, **Start first workout** saves the first template and starts its session in a single write. An existing draft takes precedence.

Build the Play artifact with `./gradlew :app:bundleRelease`. The AAB is written under app/build/outputs/bundle/release/. For an owner-signed upload, supply VYAYAM_UPLOAD_KEYSTORE (absolute path), VYAYAM_UPLOAD_ALIAS, VYAYAM_UPLOAD_STORE_PASSWORD and VYAYAM_UPLOAD_KEY_PASSWORD through a private build environment. With no upload keystore configured the release bundle is unsigned. Keep the upload key and passwords outside the repository.

Before production, validate an update and a full workout on physical Android phones, including a lower-cost device. Check camera permission denial, background/foreground, device rotation, offline video, rest on screen unlock, process death and journal recovery. Publish the privacy policy on a publicly accessible URL and complete the Play Console app-content declarations for the owner's account. See [privacy policy](PRIVACY.md).

## App languages

Use the language selector in the upper-right corner. English is the first-launch default. Hindi, Marathi, Spanish, Arabic, Simplified Chinese and French are bundled with the app and work offline. The selection is saved on the device and can be changed during a workout. Arabic uses a right-to-left layout.


## Ready-made goal plans

Under **Train → Ready-made goal plans**, select six-pack abs, bigger shoulders, thighs and calves, biceps, waist and obliques, or forearms and grip. Each selection opens a weekly plan with exercise instructions, sets, reps or hold times, and rest intervals. Users can start it immediately or save it to their routine library. Previewing a goal preserves their current profile and any active workout.

Plans use the saved equipment, experience, schedule and session length. Without a profile, the preview assumes bodyweight, beginner experience, two days per week and 15 minutes available per session. **Edit training profile** changes those preferences. Eleven additional catalog movements include written form cues in all seven app languages.

## Exercise guides and daily inspiration in 1.6

All 19 catalog exercises include an offline video and a cyan muscle illustration. Tap **Watch guide** from the Coach library, a goal plan exercise, a routine, or a live workout.

Opening the app shows one attributed quote for ten seconds. **Continue** returns immediately. The same quote appears on each opening that local calendar day. The twelve quotes rotate offline. Returning from the background keeps the current screen, and a cold launch restores a saved active workout or opens Train.

## iPhone and iPad (iOS) in 1.22

`ios/` is the iOS app for iPhone and iPad (iOS 15+). It runs the same app screens as Android (`app/src/main/assets` is bundled unchanged) inside a native shell that mirrors `MainActivity`:

- `AppServer.swift` serves the app on `http://127.0.0.1:47821`, a secure origin, so camera practice and TV-code scanning work, and video gets byte ranges. The port is fixed because saved data belongs to that origin.
- `TvReceiver.swift` is a port of `TvReceiver.java`: same pairing, routes, headers, ranges and session behaviour, on port 8642. Wireless display becomes AirPlay screen mirroring from Control Center.
- `WebViewController.swift`: camera permission only for the app's pages, the system photo picker for profile photos, the cast menu, keep-awake while sharing, pause on background, edge swipe for back. Web data is excluded from iCloud and computer backups, matching Android's disabled backup.
- Watch guides use the WebM clips where supported and the identical H.264 clips otherwise.

Build: every push generates the Xcode project with XcodeGen on a macOS runner, runs the unit tests (receiver and app server over HTTP) and a UI test that launches the app in the simulator, and attaches an unsigned `VYAYAM-<version>-ios-unsigned.ipa` plus simulator screenshots to the release.

Install without a Mac: sideload the `.ipa` with your Apple ID using Sideloadly (Windows or Mac) or AltStore. A free Apple ID re-signs every 7 days; a paid Apple Developer account removes that limit and allows TestFlight and the App Store. On a Mac, `brew install xcodegen && cd ios && xcodegen generate`, open `VYAYAM.xcodeproj`, choose your team and run.

## TV, laptop and tablet casting in 1.20

**Cast to TV → TV browser** now works with any device that has a modern web browser: smart TVs (Samsung, LG, Android/Google TV), Fire TV (Silk), laptops and desktops (Chrome, Edge, Firefox, Safari) and tablets including iPad (Safari, Chrome).

- **Same address every time:** the phone serves on port 8642, so the pairing address (for example `http://192.168.1.23:8642/`) stays the same between sessions and can be bookmarked on the TV. If that port is busy, another is used and shown.
- **Wi-Fi or hotspot:** both devices on the same Wi-Fi, or the TV/laptop/tablet connected to the phone's own hotspot. Ethernet works too. The phone answers only on local-network addresses, never on mobile data.
- **Stays connected:** the phone's screen stays on while sharing, because locking it stops sharing. The receiver reconnects by itself after a Wi-Fi blip, and if sharing is restarted it returns to the pairing page with a fresh QR code. Pairing codes renew themselves every two minutes.
- **Plays everywhere:** guides are H.264 Main profile MP4 with a VP8 WebM fallback for browsers without H.264. Pages use plain ES5 JavaScript so older TV browsers run them, keep content inside TV overscan, offer Full screen where the browser allows it, and can be driven with a TV remote.
- **Tested:** `tests/tv_checks.py` runs the real `TvReceiver` outside Android and drives pairing, timer sync, playback, pause, reconnection, WebM fallback and session restart in Chromium, Firefox and WebKit on every build.

Limits: devices must reach each other on the network (guest Wi-Fi and some office networks isolate devices). iPhone Safari has no page full screen. Music and sound stay on the phone; use wireless display for whole-screen mirroring with audio.

## TV mirroring, paced sets and coach artwork in 1.7

Tap **Cast to TV** to open Android's wireless display picker. Put the phone and compatible receiver on the same Wi-Fi network, enable screen mirroring on the TV, and choose the TV on the phone. Receiver discovery, audio routing and disconnection use the phone's system casting controls. The TV mirrors the whole phone screen.

During a workout, **Rep timer** runs the remaining rows for that exercise. Choose seconds per repetition, optional synthesized music, and a ten-second break after each set or repetition. Timed holds use the row's duration. Each side gets its own turn. Pause or close the timer at any point. Set logging remains manual.

All nineteen offline videos use the app's original 3D coach with a cyan headband, tied hair and teal training kit. The coach uses the existing motion renderer and requires no avatar subscription.

## Guided starts and TV browser in 1.8

Start exercise opens the corresponding looping film and starts the rep timer in one tap. Routine and plan previews use their prescriptions. Coach library practice defaults to one set of eight reps or a 20-second hold. Live workouts use remaining set entries. Rest, pause and completion pause the guide.

Cast to TV offers wireless display and a local TV browser receiver. Type the displayed address, including the session path, in a TV browser supporting JavaScript and H.264 video. Start a guided exercise on the phone. The receiver plays its own copy of the exercise film and follows the phone’s work, pause and rest states. Music plays on the phone. Use wireless display for whole-screen mirroring with supported audio routing. Stop sharing from Cast to TV or background the app. Both devices must be able to reach each other on the LAN.

## Kettlebell library in 1.9

The 23-exercise library includes the kettlebell halo, two-hand swing, chest-held good morning and single-arm overhead press. The additions were selected from current beginner programming coverage, including [Men’s Health’s November 2026 guide](https://www.menshealth.com/fitness/a74336030/best-kettlebell-exercises-beginners/). [Cleveland Clinic’s kettlebell workout](https://health.clevelandclinic.org/is-kettlebell-training-right-for-you) also describes the swing. This is an editorial selection, without a usage ranking. Videos, posters and cues follow VYAYAM’s existing local asset pipeline.

### Pair a TV with a QR code

Choose **Cast to TV → TV browser** on your phone. Open the short address shown on the phone in a TV browser on the same Wi-Fi. Tap **Scan TV code** on the phone and scan the code on the TV. The TV opens the workout guide and follows the phone’s timer. Codes expire after two minutes. Refresh the TV page to get a new code. The camera decodes frames locally. Use **Manual address** if camera access is unavailable, or **Wireless display** for system mirroring.

Daily inspiration opens in a full-screen, grayscale gym scene for ten seconds. After the first quote, an optional training avatar pairs an icon with the user's goal and equipment. Change it later from the training floor. The Weight loss goal offers both bodyweight and single-kettlebell plans, with form cues, timed guides and muscle diagrams.
