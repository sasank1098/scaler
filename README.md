# ShramVaani

**Every hour counts. Every rupee matters.**

ShramVaani is a voice-first, bilingual-confirmation wage record demo for informal construction work. It gives workers and contractors a shared record of agreed rates, separate records of work performed, and a way to acknowledge payments without giving up a disagreement.

## Run locally

```sh
docker compose up --build
```

Open http://localhost:3000. The Compose volume `records` holds the SQLite database across container restarts. No .env file, application credentials or models are needed. For development outside Docker, use Node.js 24 or later and run `npm start`. The server binds to 0.0.0.0 and serves the frontend and API on the same port. Click the demo role selector to switch roles. Raju starts with a fictional two-hour discrepancy worth ₹300.

If port 3000 is already in use, set `SHRAMVAANI_HOST_PORT` before starting Compose. For example, run `$env:SHRAMVAANI_HOST_PORT='3017'` in PowerShell and open http://localhost:3017.

```mermaid
flowchart LR
    A[Microphone or typed command] --> B[Browser recognition and intent parser]
    B --> C[Review and confirm]
    C --> D[Node HTTP API and wage rules]
    D --> E[(SQLite)]
    D --> F[Dashboard and browser speech playback]
```

## Demo workflows

- Propose a new agreement version as the contractor, then listen to the terms and respond as the worker. Earlier accepted terms and daily claim snapshots are retained.
- Log attendance events or submit hours independently in each role. Elapsed time and breaks are recorded separately. Work claims show each side's totals and the disputed and undisputed amounts.
- Add statements and propose a resolution. The other role must explicitly accept it. A declined resolution leaves the original claims in place.
- Record wage payments or advances via cash or UPI. The worker reports the amount received. A mismatch remains visible. The app records payment claims and does not transfer money.
- Export the selected worker's work and wage statement as JSON. Private concerns are visible only in the demo worker view.

Daily rates are prorated over contractual regular minutes. Hourly rates and overtime are prorated over 60 minutes. Net working time excludes reported breaks. Each component is rounded to the nearest paise before totaling. Acknowledged receipts reduce the outstanding balance, including advances. Earnings use the lower of the two contractual calculations until both parties confirm a resolution. Single-sided claims stay provisional. These calculations describe the recorded terms. Statutory entitlements require a separate assessment.

## Voice

The browser's Web Speech API handles microphone input and speech playback. English (India), Hindi and Telugu can be selected. Automated tests cover selected English, mixed Hindi/English and mixed Telugu/English transcripts. Real microphone accuracy, provider support and Hindi/Telugu voice availability still need device testing. Audio may be processed by your browser vendor. The application does not save recordings. Speech may need internet access. Typed commands and readable forms work when recognition or playback is unavailable.

Example commands:

- Contractor · “Daily wage eight hundred for eight hours, overtime one hundred fifty, pay every Saturday.”
- Worker · “Haan, main sahmat hoon.”
- Worker · “I worked eight regular hours and two overtime hours.”
- Contractor · “Raju worked eight hours today.”
- Contractor · “I paid Raju 300 rupees through UPI for wages today.”
- Worker · “I received 300 rupees.”
- Worker · “How much money is pending?”

Browser speech was selected to avoid native build dependencies and model downloads. Multilingual Whisper and faster-whisper offer local inference but add model artifacts, CPU and memory demands. whisper.cpp reduces the runtime footprint but still requires packaging and warming a model. A local TTS engine would add voice assets and platform dependencies. Browser playback uses whatever matching voices are available on the device. See the [Web Speech API documentation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) and [whisper.cpp project's model comparison](https://github.com/ggml-org/whisper.cpp#memory-usage).

## Tests and deployment

Run `npm test` and `npm run build`. The latter validates the prebuilt native browser modules. The HTTP integration test exercises the backend with a real temporary SQLite file and tests persistence after restarting the server. Run `node test/browser-smoke.mjs <path-to-chrome>` for a headless dashboard and payment confirmation check.

To check a fresh Docker installation without touching existing records, run `docker compose -p shramvaani-clean config` and bring up that project when port 3000 is free. Check `docker compose -p shramvaani-clean ps`, logs, and `/api/health`. Change one demo record, run `docker compose -p shramvaani-clean restart`, and reload the same browser session to verify persistence.

For HTTPS hosting, build the Dockerfile, set `SECURE_COOKIE=1`, mount a writable persistent directory as `DATA_DIR`, and route HTTPS traffic to `PORT` (default 3000). Run one instance per SQLite database. See the [deployment report](submission/DEPLOYMENT_REPORT.md).

## Scope and privacy

This is a fictional demo. A browser receives a random HttpOnly, SameSite cookie. A fresh browser session gets an isolated data set. Role checks gate actions, but the role and person switches are deliberately available inside each demo session. Deploying for real workers requires account authentication, membership authorization, record retention controls and an independent privacy review. The private concern view is role-filtered within the demo and does not provide a confidential channel against someone with access to the same browser session.

The browser interface uses standard DOM and Web Speech APIs. Node.js supplies HTTP and SQLite with no npm runtime dependencies. Node.js is MIT licensed with bundled components under their respective licenses. SQLite is public domain. No speech model is distributed. See the [Node.js license](https://github.com/nodejs/node/blob/main/LICENSE) and [SQLite copyright page](https://sqlite.org/copyright.html).

The original application components are the HTTP/session layer, the wage and record state machine, the browser transcript parser, and the interactive dashboard. The code was created with AI assistance. Current coverage gaps are listed in the [submission checklist](submission/SUBMISSION_CHECKLIST.md).
