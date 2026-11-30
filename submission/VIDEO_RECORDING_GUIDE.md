# Record and submit the demo

1. Open http://localhost:3017 in a browser with Web Speech recognition. Use two test profiles for the worker and contractor. Allow microphone access when testing real speech.
2. Test recognition with “How much money is pending?” Confirm that a transcript appears and an amount is spoken. In Agreements, test **Listen** separately with Hindi and Telugu selected. For each language note whether recognition returns the expected command and playback uses a matching voice.
3. Use OBS or another available screen recorder. Capture the browser window, microphone and browser playback. Use 1920×1080 when practical. Record a short clip and verify both audio sources are audible.
4. Rehearse in a fresh test relationship. Keep the contractor and worker dashboards visible. Show the confirmation dialog and the receiving party’s review. Use the typed fallback on camera if recognition is unavailable.
5. Record the actual workflow following [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Export H.264/AAC MP4 to `submission/ShramVaani_Demo.mp4` and check playback and duration. Keep the runtime under three minutes.
6. Keep the reviewed recording locally for submission approval.

## Local recording capability

A feasibility run captured four frames of the real ShramVaani landing page and registration dialog using the Chrome DevTools screencast API. Windows Speech synthesized 5.05 seconds of English narration with Microsoft Zira Desktop. Chrome encoded the captured frames and narration into a 456,748-byte WebM with VP8 video and Opus audio. The probe covered capture, track creation and encoding. The full narrated walkthrough and a listening review remain pending.

Clipchamp is installed for local editing. FFmpeg and OBS were unavailable on the command path during verification. The probe used the browser encoder directly. For a final recording, run the two-profile script with synthetic records, retain the timing of the live actions, label synthesized narration if used, and review legibility and audio before export.

## Live audio verification

Open the HTTPS link or localhost:3017 in a browser with speech recognition. Use a physical microphone and speakers. In **Explore interactive demo**, choose Raju and select each matching voice locale. Ask for the outstanding balance using the phrases below. Verify the transcript, compare the displayed result with the current balance, and listen for intelligible playback in the chosen language. Check **Listen** on Raju's active agreement in each language.

| Locale | Balance | Attendance | Receipt |
| --- | --- | --- | --- |
| English (India) | How much money is pending? | I worked eight hours | I received 300 rupees |
| Hindi | कितना बकाया है? | मैंने आठ घंटे काम किया | मुझे 300 रुपये मिले |
| Telugu | బాకీ ఎంత? | నేను ఎనిమిది గంటలు పని చేశాను | నాకు 300 రూపాయలు అందాయి |

Rehearse attendance and receipt in a fresh test relationship that has an accepted agreement and a pending receipt. Confirm that declining the review leaves the record unchanged. Try spoken confirmation when your browser supports it, then verify the resulting record. Record the browser, OS, locale, transcript and playback outcome for each attempt. Use the typed fallback if a speech provider or matching voice is unavailable.
