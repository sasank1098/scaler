# ShramVaani

**Every hour counts. Every rupee matters.**

ShramVaani is a voice-first wage record MVP for informal construction work. Workers and contractors create independent accounts, connect with a worksite invitation, record their own hours, and acknowledge payments. The fictional, registration-free Raju demo is available separately.

## Run locally

```powershell
$env:SHRAMVAANI_HOST_PORT='3017'
docker compose up -d --build app
```

Open http://localhost:3017. The Compose volume `records` holds the SQLite database across container restarts. No .env file, application credentials or models are needed. For development outside Docker, use Node.js 24 or later and run `npm start`. The server binds to 0.0.0.0 and serves the frontend and API on the same port. Click the demo role selector to switch roles. Raju starts with a fictional two-hour discrepancy worth ₹300.

The container listens on port 3000. The command above keeps this installation’s host port and named volume.

```mermaid
flowchart LR
    A[Microphone or typed command] --> B[Browser recognition and intent parser]
    B --> C[Review and confirm]
    C --> D[Node HTTP API and wage rules]
    D --> E[(SQLite)]
    D --> F[Counterparty review on the shared dashboard]
    F --> D
```

## Accounts and demo

1. Register as Contractor and create a worksite invitation. Share the single-use code with the worker. It expires in seven days.
2. In a separate browser profile, register as Worker. Enter the code, review the contractor and site, then accept or decline.
3. Refresh the contractor's work relationships to open the newly connected site. Each party signs in with their own account. A worker with multiple worksites can select an authorized relationship.
4. Choose **Explore interactive demo** to view Raju's two-hour, ₹300 discrepancy. The browser remembers the fictional role, person and language. Reset demo applies to that browser's demo session.

## Workflows

- Propose a new agreement version as the contractor, then listen to the terms and respond as the worker. Earlier accepted terms and daily claim snapshots are retained.
- Log attendance events or submit hours independently in each role. Elapsed time and breaks are recorded separately. Work claims show each side's totals and the disputed and undisputed amounts.
- Add statements and propose a resolution. The other role must explicitly accept it. A declined resolution leaves the original claims in place.
- Record wage payments or advances via cash or UPI. The worker reports the amount received. A mismatch remains visible. The app records payment claims and does not transfer money.
- Download a PDF wage statement or export JSON. The PDF includes dates, original claims, wage rates, overtime, payments, outstanding and disputed wages. Private concerns are visible only to the worker within the relationship.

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

The same parser handles speech and typed commands. For example, “Yesterday I worked ten hours with a thirty-minute break” proposes an independent daily claim. “I worked eight hours and received two thousand rupees” previews both the attendance claim and receipt. Confirming a combined proposal saves every item in a single database transaction. Cancel or choose **Edit command** to revise it.

After the submitter checks the transcript, the other party reviews the hours in **Work hours**. They can accept, reject with a reason, ask for a correction or submit independent hours. Differences go through the wage comparison. A revised claim keeps the prior duration in its history. Check-ins and breaks remain timestamped events.

A worker can report a receipt before the contractor declares the payment. In **Payments and advances**, the contractor can confirm a separate payment, select an existing transaction, reject the report or request corrected details. A worker can acknowledge a contractor declaration in full or enter the amount actually received. **Link existing acknowledgment** connects a report to a settled payment and preserves both entries in the audit history. The balance counts that payment once. For ambiguous matches, select the transaction or explicitly report a separate receipt. Amounts promised, owed or claimed remain attributed statements. Contractual earnings use the accepted agreement.

In **Disputes**, **Raise dispute** shares the reason and optional linked record with the contractor. **Private concern** stays worker-only. Both parties can read a rejection and propose revised terms. For a financial adjustment, select the attendance or payment record and propose the hours or receipt amount. Acceptance updates that record and the balance. Discussion-only resolutions leave the figures as recorded. Agreement changes still require a new version.

Supported review commands include “Accept the worker’s attendance for today” and “Confirm that I received 900 rupees.” Both open a confirmation dialog. For ambiguous matches, older claims and detailed adjustments, use the dated record controls.

The work-hours card shows today's check-in, accumulated break minutes, and check-out in the worksite timezone. Its enabled buttons come from the same attendance rules used by the server. Open account dashboards refresh on focus, navigation and a 3.5-second polling interval. Background refresh defers rendering while a work form has focus or a proposal is being reviewed.

## Tests and deployment

Run `npm test` and `npm run build`. HTTP tests cover the existing wage workflows, upgrade from the demo schema, account authorization, and persistence after restart. Run `node test/browser-smoke.mjs <path-to-chrome>` for the demo or `node test/browser-mvp.mjs <path-to-chrome>` for the two-profile workflow and layout checks at 360, 390 and 412 pixels.

To check a fresh Docker installation without touching existing records, run `docker compose -p shramvaani-clean config` and bring up that project when port 3000 is free. Check `docker compose -p shramvaani-clean ps`, logs, and `/api/health`. Change one demo record, run `docker compose -p shramvaani-clean restart`, and reload the same browser session to verify persistence.

For HTTPS hosting, build the Dockerfile, set `SECURE_COOKIE=1`, mount a writable persistent directory as `DATA_DIR`, and route HTTPS traffic to `PORT` (default 3000). Run one instance per SQLite database. See the [deployment report](submission/DEPLOYMENT_REPORT.md).

## Scope and privacy

Real accounts use salted scrypt password hashes and token digests stored in SQLite. Authenticated sessions use HttpOnly and SameSite Strict cookies. The public instance also sets Secure. The server assigns account roles and checks relationship membership on each read, export and mutation. Invitation codes are single-use and stored as digests. Demo cookies and data tables are separate, and the additive upgrade preserves existing demo records.

The MVP uses one Node instance per SQLite volume. Email verification, password recovery, account administration and retention workflows are deferred. PDF content uses English labels and ISO dates. The worker reference is always shown, and names outside printable ASCII are retained in the PDF title metadata.

The browser interface uses standard DOM and Web Speech APIs. Node.js supplies HTTP and SQLite with no npm runtime dependencies. Node.js is MIT licensed with bundled components under their respective licenses. SQLite is public domain. No speech model is distributed. See the [Node.js license](https://github.com/nodejs/node/blob/main/LICENSE) and [SQLite copyright page](https://sqlite.org/copyright.html).

The original application components are the HTTP/session layer, the wage and record state machine, the browser transcript parser, and the interactive dashboard. The code was created with AI assistance. Current coverage gaps are listed in the [submission checklist](submission/SUBMISSION_CHECKLIST.md).
