# Record and submit the demo

1. Start the application and open http://localhost:3000 in a browser with Web Speech recognition. Allow microphone access.
2. Test recognition with “How much money is pending?” Confirm that a transcript appears and an amount is spoken. In Agreements, test **Listen** separately with Hindi and Telugu selected. For each language note whether recognition returns the expected command and playback uses a matching voice.
3. Use OBS or another available screen recorder. Capture the browser window, microphone and browser playback. Use 1920×1080 when practical. Record a short clip and verify both audio sources are audible.
4. In a separate browser session, rehearse the script. Reset that fictional session after rehearsal. If the browser speech service fails, show the typed command fallback plainly.
5. Record the actual workflow following [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Export H.264/AAC MP4 to `submission/ShramVaani_Demo.mp4` and check playback and duration. Keep the runtime under three minutes.
6. In YouTube Studio choose **Create → Upload videos**, choose the MP4, set visibility to **Unlisted** or **Public**, then save. Open the resulting link in a private browser and paste it into [SUBMISSION_LINKS.md](SUBMISSION_LINKS.md).

## Live audio verification

Open the HTTPS link or localhost:3017 in a browser with speech recognition. Use a physical microphone and speakers. In **Explore interactive demo**, choose Raju and select each matching voice locale. Ask for the outstanding balance using the phrases below. Verify the transcript, compare the displayed result with the current balance, and listen for intelligible playback in the chosen language. Check **Listen** on Raju's active agreement in each language.

| Locale | Balance | Attendance | Receipt |
| --- | --- | --- | --- |
| English (India) | How much money is pending? | I worked eight hours | I received 300 rupees |
| Hindi | कितना बकाया है? | मैंने आठ घंटे काम किया | मुझे 300 रुपये मिले |
| Telugu | బాకీ ఎంత? | నేను ఎనిమిది గంటలు పని చేశాను | నాకు 300 రూపాయలు అందాయి |

Rehearse attendance and receipt in a fresh test relationship that has an accepted agreement and a pending receipt. Confirm that declining the review leaves the record unchanged. Try spoken confirmation when your browser supports it, then verify the resulting record. Record the browser, OS, locale, transcript and playback outcome for each attempt. Use the typed fallback if a speech provider or matching voice is unavailable.
