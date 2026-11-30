# Test report

## Executed

| Check | Result |
|---|---|
| Node.js 24 automated suite | 17 passed, 0 failed |
| Production JavaScript syntax check | Passed for browser and server modules. |
| SQLite HTTP integration | Upgrade from the existing demo schema, worker and contractor registration and login, invitation preview/accept/decline, versioned agreement acceptance, independent claims, ₹300 mismatch, resolution, payment acknowledgment, PDF authorization, logout and restart persistence. Worker and contractor outsiders were denied access. Demo reset preserved real records. |
| Deterministic calculations | Daily and hourly rates, prorating, overtime, breaks, confirmed advances and corrected receipts |
| Validation and replay | Wrong role rejected, invalid rate rejected, explicit confirmation required, duplicate request replay safe, same key with another amount rejected |
| Transcript tests | Selected Indian English, mixed Hindi/English and mixed Telugu/English examples, digit normalization, missing fields, context and group extraction |
| Demo Chrome smoke | Raju discrepancy, role switch, typed payment command and confirmation. |
| MVP Chrome end-to-end | Separate browser profiles completed the full invitation, agreement, 10h/8h discrepancy, bilateral resolution, payment and actual PDF download on localhost:3017 and the public HTTPS tunnel. Both accounts and records survived reload and app container restart. The same browser preserved its demo role, person and language after reload. |
| Mobile layout | Landing page and both account dashboards fit 360px, 390px and 412px emulated phone viewports. The microphone control met the 44px touch target check. |
| Docker Desktop and Compose | Rebuilt the service at host port 3017 and verified healthy status. A pre-rebuild demo record survived on each environment using its original cookie and volume. A new local authenticated session also survived a second Compose rebuild and forced container recreation. Existing named volumes and the tunnel were preserved. |
| PDF review | Rendered the ten-page updated pitch deck and a downloaded wage statement with the Windows PDF renderer. Checked the wage statement's 10h/8h claims, ₹800 acknowledged payment and ₹300 outstanding. |
| Public HTTPS | Verified the upgraded landing page, health endpoint and full account flow through the existing Cloudflare hostname. Tests use synthetic accounts and work records in the target databases. |

## Functional corrections

The corrections suite covers multilingual multi-action extraction, spoken numbers, breaks and yesterday, independent financial statements, partial payments, ambiguous receipts, all-or-nothing rollback, idempotent batch retries and two separate relationships for the same worker. Speech lifecycle tests inject recognition events and a synthesis implementation. These tests verify software behavior only.

| Manual symptom | Implementation finding and correction |
|---|---|
| Four enabled attendance controls | The browser rendered all four buttons unconditionally. The API now returns the allowed steps, timestamps and break duration for the selected worker and worksite day. Both the buttons and voice review use that state. |
| Dashboards appeared inconsistent | Both accounts already read and write one relationship row. A second open dashboard lacked automatic refresh. The contractor view also hid the clock event list. Both dashboards now refresh after writes, on focus and navigation, and periodically while visible. Authenticated accounts have separate request quotas behind the tunnel. |
| Empty worker agreement card | Only agreement rows generated worker-facing content. Empty workspaces now explain who can propose the first agreement and what happens next. |
| Hours or money misinterpreted | The previous parser returned the first matching intent and reused loosely matched amounts. Compound declarations now carry dated, role-attributed actions through a server preview and a single idempotent commit. Independent financial statements are visible separately from contractual wages. |
| Repeated audio | The old handler processed the first recognition result without a final-result check and allowed multiple recognition instances. The revised handler accepts a final result once, waits for recognition to end, and prevents a new recording during playback. The original device-specific audio symptom still needs a physical retest. |

Before the final rebuild, all account, session, invitation, relationship, demo and idempotency table contents were hashed inside each target container. The digests matched after rebuilding and reattaching the existing volumes. Subsequent end-to-end verification uses new, synthetic accounts and records.

## Pending

- Live microphone capture, browser permissions and audible playback for English, Hindi and Telugu. Automated transcript checks supply text directly. The recording guide contains the manual verification steps.
