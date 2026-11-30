# Test report

## Executed

| Check | Result |
|---|---|
| Node.js 24 automated suite | 28 passed, 0 failed, 0 skipped |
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

## Bilateral record review

| Scenario | Result |
| --- | --- |
| Worker privacy and contractor visibility | Separate authenticated accounts shared a dispute while the private note stayed absent from the contractor dashboard and API response. A contractor rejection remained visible. The worker proposed an alternative and the contractor accepted it. |
| Linked adjustments | Domain tests accepted revised hours against the existing agreement and a corrected receipt against the existing payment. Original claims and declarations survived. A changed underlying payment invalidated an older proposal. |
| Attendance from either role | Compound commands from each role produced a pending claim. The other role accepted the hours. Returned hours kept their original values in history. Independent 10h and 8h claims produced the ₹300 discrepancy. |
| Payments from either role | Worker-originated receipts stayed outside the paid balance until contractor confirmation. Contractor declarations awaited worker acknowledgment. The suite covered rejection, corrections, partial amounts and advances. |
| Duplicate prevention | Linking a ₹900 receipt to an acknowledged payment preserved one settlement. Two separate ₹900 transfers with distinct references remained separate. The API rejected stale reviews, self-approval and unrelated relationship access. Retrying the same confirmed request returned one result. |
| Voice and typed input | English, Hindi, Telugu and mixed-language transcript cases passed. Localized compound submissions and counterparty attendance acceptance ran through the domain rules. Negative, ambiguous and differently dated approval instructions prompted record selection. |
| Existing workflows | Agreement version history, correction requests, overtime approval, timestamped breaks, independent wage claims, dispute reconciliation, manual payment acknowledgment, demo isolation and PDF export passed regression checks. |
| Pitch and recording | All ten pages of the updated pitch PDF were rendered and visually inspected. A short local video probe encoded actual Chrome frames and synthesized English narration. |

The public database inspection found one pre-existing ₹900 receipt report with one candidate acknowledged payment matching its relationship, date, amount and type. Those records lacked conclusive transaction identity. No historical record was reassigned. Either participant can explicitly link the existing acknowledgment after identifying the transfer.

The database check hashed all seven application tables before and after the final image replacement on each volume, before the next browser tests wrote QA records. The local digest was `9102a452aac05969fbe656800eef22632c1d795304d2da78119a56fe9051fbcb`. The public digest was `7bd32210708b6fd961d8e7d7b9be72e2f36208180b1841a93ab47c023bb65230`. Both matched their respective pre-rebuild values. The release used the existing relationship state format with optional review history and links. It required no database migration.

## Earlier functional corrections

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
