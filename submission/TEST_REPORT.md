# Test report

## Executed

| Check | Result |
|---|---|
| Node.js 24 automated suite | 5 passed, 0 failed |
| Production JavaScript syntax check | Passed. The frontend is served directly from its browser modules. |
| SQLite HTTP integration | Agreement proposal and versioning, worker acceptance, independent claims, ₹300 mismatch, resolution approval, partial payment, acknowledgment, balances, audit history, browser session isolation and persistence after server restart |
| Deterministic calculations | Daily and hourly rates, prorating, overtime, breaks, confirmed advances and corrected receipts |
| Validation and replay | Wrong role rejected, invalid rate rejected, explicit confirmation required, duplicate request replay safe, same key with another amount rejected |
| Transcript tests | Selected Indian English, mixed Hindi/English and mixed Telugu/English examples, digit normalization, missing fields, context and group extraction |
| Headless Chrome | Dashboard, seeded dispute, role switch, typed payment command, modal review and confirmed submission |
| Docker Desktop and Compose | Image built, container reported healthy, dashboard and API responded, and a saved record survived container restart with the same session cookie. Startup used no .env file or application API keys. Host port 3017 mapped to container port 3000 because another container already owned host port 3000. |
| Pitch deck | Ten PDF pages rendered with the Windows PDF renderer and reviewed for layout. |
| Public HTTPS deployment | Home page, health endpoint, session cookie with Secure attribute, seeded ₹300 discrepancy, and a two-role payment acknowledgment verified through the public URL. |

## Pending

- Live microphone capture and speech playback across the target languages. Transcript tests supply text directly.
- Real browser microphone permissions and speech recognition on the public HTTPS deployment.
