# Fameverse Bugs

This file is the single bug registry for Fameverse. Bugs are never deleted from history. A bug may be closed, locked, or reopened, but its ID and record remain here so recurrence can be measured over time.

## Bug Spray Law

**VERIFY → TRACE → SPRAY → LOCK ’EM UP FOREVER.**

1. **VERIFY** — reproduce the actual failure. Screenshots, recordings, logs, physical-device behavior, and backend evidence outrank guesses.
2. **TRACE** — identify the controlling code/backend path and the root cause. If an older historical bug predates this registry and the root cause was not preserved, mark it `LEGACY_RECHECK`; do not invent one.
3. **SPRAY** — fix the specific cause with the smallest safe scope.
4. **LOCK** — add a regression check where practical, run the Engineering Gate, then obtain physical acceptance whenever device/media/realtime/payment behavior is involved.

A green regression check is not a promise that a bug can never return. If it breaks loose, change the same bug to `REOPENED`, increment its reopen count, record the new trigger/root cause, and strengthen the lock. Do not create a duplicate ID for the same defect family.

## Tracer Watch Law

The dev tracing a verified bug must keep an open eye on the bug's immediate dependency, state, backend, media, and UI path for the **same failure pattern**.

- Confirmed nearby defects receive their own Fameverse Bug ID.
- A suspicious risk that has not been reproduced is documented as a risk, not falsely promoted to a bug.
- The tracer may strengthen a shared regression guard when multiple confirmed bugs have the same root-cause pattern.
- Tracing one bug is not permission to refactor unrelated systems or expand scope.

This law exists to catch bug cousins while the responsible system is already under inspection without creating imaginary repairs.

## Status definitions

- `OPEN` — verified and not yet repaired.
- `FIX_CANDIDATE` — code/backend repair exists; automated and/or physical acceptance is still pending.
- `LOCKED` — repair passed the required acceptance path and has a regression lock where practical.
- `REOPENED` — previously locked bug reproduced again and does not yet have a new fix candidate.
- `LEGACY_RECHECK` — historical verified bug from before this registry; current status/root cause requires a fresh physical reproduction before any new claim.

## Live statistics

- Total tracked: **26**
- Open: **3**
- Fix candidates: **16**
- Locked: **6**
- Reopened right now: **0**
- Legacy recheck: **1**
- Reopens recorded since registry start: **1**

## Registry

| ID | Status | Severity | Area | Bug | First verified | Fix / candidate SHA | Regression lock | Physical acceptance | Reopens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | ---: |
| FVB-001 | LEGACY_RECHECK | Critical | Live media | Camera could shut off while repeatedly flipping cameras. | 2026-08-25 | — | Media/camera checks exist, but legacy root cause was not preserved. | Fresh retest required before declaring current state. | 0 |
| FVB-002 | OPEN | Critical | Startup/PWA distribution | Installed test app could show stale/broken startup behavior and the owner was repeatedly deleting/reinstalling it to receive new preview builds. Current 2026-09-20 reproduction includes installs made from per-deployment Vercel preview origins that change between builds. | 2026-08-25; current reproduction 2026-09-20 | Workflow candidate: stable branch preview alias; no code fix claimed yet. | One-PWA shell guard remains active; installed-update physical acceptance must now use one stable origin across consecutive deployments. | PENDING — install once from the stable branch alias, deploy a newer candidate to the same branch, verify update without deleting the app. | 0 |
| FVB-003 | LOCKED | High | Gifts / iPhone media | 100-coin Welcome gift could play without its original audio on iPhone. | 2026-09-07 | `8c70ba4b2768e70ea8376617fce03ff521857b9c` | Premium media is prepared on the send gesture and reused; gift backend/media laws guard the path. | PASS — original audio physically accepted on iPhone. | 0 |
| FVB-004 | LOCKED | Medium | Gift tray | Welcome gift thumbnail could briefly render Safari's broken-image placeholder before the real static poster appeared. This was a recurrence of the prior thumbnail defect family. | 2026-09-07 | `d0fb59428b5430f67bce773554022d6cc9e60895` | Static poster remains mandatory; poster media preloads early, failed pixels stay hidden until `load`, retries are bounded, and the gift-tray resilience law guards the path. | PASS — repeated iPhone tray test showed no broken icon/flicker. | 1 |
| FVB-005 | LOCKED | High | Gifts / identity | Tapping a sent gift/gifter bubble had no effect. | 2026-09-07 | `812696a77e15643a97a411028e0ba321948b12a5` | Live UX law requires gifter bubble tap → sender in-Live profile and forbids exposing gift type. | PASS — user physically accepted bubble/profile interaction. | 0 |
| FVB-006 | LOCKED | Low | Live profile | Host/self in-Live profile displayed FameTaps even though the host does not want that metric shown by default. | 2026-09-07 | `6ccd93357f915e9e99879d6f75244a66cce67e95` | Live profile law requires self profile to hide FameTaps while preserving Gifts Sent. | PASS — owner approved the final self-profile contract. | 0 |
| FVB-007 | LOCKED | High | Main profile / gifter identity | Main profile was visually dry and did not expose the approved gifter level, tier progression, next unlock requirements, or locked/blurred future badges; privileged Owner/Admin identity also suppressed the progression presentation. | 2026-09-07 | `2aea5c08a9427a12dd6917f429d000ead5ae3925` | Gifter badge law now requires the saved nine-tier ladder, exact coin curve, blurred future artwork, next-level requirement, Gifts Sent, and Followers/Following/Friends order. | PASS — user physically accepted Profile Gifter Progress V1 on iPhone. | 0 |
| FVB-008 | LOCKED | Medium | Gift tray / mobile layout | Selected gift / Custom / Send footer could look cramped and become partially clipped at the bottom of the tray on iPhone browser chrome. | 2026-09-07 | `d0fb59428b5430f67bce773554022d6cc9e60895` | Tray is a shrink-safe flex column, gift grid shrinks/scrolls first, action footer reserves space, and safe-area bottom breathing room is enforced. | PASS — iPhone tray footer remained visible and uncramped. | 0 |
| FVB-009 | FIX_CANDIDATE | Medium | Co-host / mobile layout | Preview-approved Live Layout V1 refinement introduced a 5px rendered gap between the two co-host squares, violating the existing ≤2px side-by-side geometry lock. | 2026-09-07 | pending follow-up SHA | `tests/e2e/cohost-layout.spec.js` requires equal 1:1 panes and ≤2px horizontal separation for host and viewer layouts. | Automated browser recheck pending; physical co-host geometry still required. | 0 |
| FVB-010 | FIX_CANDIDATE | Critical | Co-host / audio | Co-host Live can produce an audible whistle/feedback path during the handoff from the normal host relay to the direct co-host return. | 2026-09-20 | `fcbbc014040e0b14f4258802f8c59bb9cda4bcfd` | `check-cohost-physical-contract.mjs` requires complete direct A/V readiness, mutually-exclusive relay/direct host audio, acoustic echo controls, and muted local self-preview. | PENDING — two-device physical co-host test must confirm no whistle, echo, doubled host audio, scratch/chop, or audio loss through join/leave/rejoin. | 0 |
| FVB-011 | FIX_CANDIDATE | High | Host Live V2 / profile interaction | Tapping a user identity in the Host Live V2 comment/gift feed did nothing even though the activity payload already carried the sender user ID. | 2026-09-20 | `9e105ae13b6cf4543720f22dcf476e67ad477bda` | `check-live-v2-profile.mjs` requires activity user IDs to survive, the V2 chat identity to call `profileSheet.open(item.userId)`, and the tappable control to preserve the approved transparent chat styling. | PENDING — physical iPhone/native test must tap multiple commenter/gifter identities and confirm the correct in-Live profile opens and closes without moving/breaking the Live layout. | 0 |
| FVB-012 | FIX_CANDIDATE | High | Owner Command Center / funding | A backend-reported reserve was labeled “Available reserve” without a verified bank or payment-provider balance, implying funds were available for payout. | 2026-12-02 | `35a86b6cb3fccf8273e885dd84d42794cbe25b36` | `tests/owner-e2e/funding-disclosure.spec.js` checks reported amounts and the unverified-funds notice on Overview and Funding using isolated fixture responses. | PENDING — Owner and COO review of actual provider reconciliation and production display. | 0 |
| FVB-013 | FIX_CANDIDATE | Medium | Web regression gate | Two browser smoke expectations still targeted the old home/coin layout and a new-password form without a recovery session. | 2026-12-02 | `eb2c5feec7f65e29a440221a85e4f72c20a2d520` | `tests/e2e/smoke.spec.js` checks home, sign-in before checkout on `/coins`, unauthenticated recovery request, and a simulated authorized recovery form. GitHub run `46969987815` passed. | PENDING — COO/Owner review and live website acceptance; no purchase or password change tested. | 0 |
| FVB-014 | FIX_CANDIDATE | High | Owner Command Center / privacy lock | A tab hidden before or during the access check could load the owner workspace without locking. | 2026-12-02 | `ee027b2efc84e881b4a2cb3e0393f0d3ba2ff913` | `tests/owner-e2e/visibility-lock.spec.js` uses simulated visibility and owner API responses to cover initial hiding, in-flight hiding, late responses, retries, denial, token refresh, manual lock, and expiry. GitHub run `46970751499` passed. | PENDING — Owner and COO acceptance, including applicable real-browser verification. | 0 |
| FVB-015 | FIX_CANDIDATE | Medium | Owner Command Center / lock lifetime | In an isolated fixture, reloading a locked visible tab starts a new server check and reopens the dashboard without an explicit unlock. The in-memory lock is lost on remount; the server check still runs. | 2026-12-02 | Commit containing this record and regression test | `tests/owner-e2e/lock-persistence.spec.js` covers first mount without an old marker, reload, interrupted or denied retries, and unavailable storage; unlock still requires a fresh server check. | PENDING — Owner and COO review of the initial-unlock behavior and applicable real-browser acceptance. Browser discard/restart behavior has not been verified. | 0 |
| FVB-016 | FIX_CANDIDATE | Medium | Owner Command Center / unattended lock | In an isolated fixture, an automatic token refresh while ready restarts the five-minute lock interval, extending it without owner interaction. | 2026-12-02 | Commit containing this record and regression tests | `tests/owner-e2e/unattended-lock.spec.js`, `lease-races.spec.js` and `auth-visibility-races.spec.js` cover refresh deadlines, clock-race latching, visibility mismatches, stale leases, auth-event dispatch, late responses and the render-to-commit boundary with isolated mocked APIs. | PENDING — Owner and COO decision on expiry semantics and applicable real-browser acceptance, including suspension and throttling. | 0 |
| FVB-017 | FIX_CANDIDATE | Medium | Owner Command Center / identity lifecycle | In an isolated fixture, losing and restoring the owner session or profile could retain an unlocked state and automatically reopen after fresh server verification. | 2026-12-02 | Commit containing this record and regression test | `tests/owner-e2e/lock-persistence.spec.js` covers session loss, profile loss, and owner account switch without automatic access. | PENDING — Owner and COO review and applicable real-browser identity lifecycle acceptance. | 0 |
| FVB-018 | FIX_CANDIDATE | Critical | Owner API / exact identity | Source previously authorized any verified owner-role account on the approved network rather than the one designated owner. | 2026-12-02 | Commit containing this record and regression tests | Both owner endpoints require a valid server-configured UUID, verified Auth identity, owner role and IP; mocked tests include another owner-role identity and missing configuration. | PENDING — COO approval of the exact identity, private configuration, live security review and Owner acceptance. | 0 |
| FVB-019 | OPEN | High | Web Admin route / HTTP status | `/admin` is absent from the web route and server rewrites; the public SPA shell cannot provide an identity-conditional navigation HTTP 404. | 2026-12-02 | — | Isolated session-verification primitives are under test; no bridge or route is enabled. Real status, session-lifecycle and hosting tests remain required. | PENDING — account-switch/late-cookie race resolution, hosted Supabase session and timeout verification, Vercel packaging, physical acceptance and release approval. | 0 |
| FVB-020 | FIX_CANDIDATE | High | Web account menu / Admin visibility | The old owner link depends on a client profile role and can be shown during a stale-profile account switch, without the complete server identity/IP gate. | 2026-12-02 | Commit containing this record and regression tests | Isolated StrictMode fixture checks server authorization, auth/menu transitions, invalid replies and abort-insensitive late responses for the existing `/owner` link. Visibility is a snapshot; every operation still requires server authorization. | PENDING — real account/IP and cross-browser acceptance; `/admin`, true navigation 404 and the requested Admin Panel label remain unimplemented under FVB-019. | 0 |
| FVB-021 | FIX_CANDIDATE | High | Owner actions / preview controls | Some existing action forms perform validation-only previews rather than the administrative operation requested by their labels. | 2026-12-02 | Commit containing this record and regression tests | Unsupported operations are unavailable; the existing three conditional actions require server advertisement, explicit confirmation and strict applied/recorded/audit-ID response checks. | PENDING — COO backend contracts, real execution/reconciliation verification and Owner acceptance. | 0 |
| FVB-022 | FIX_CANDIDATE | Medium | Support case / review eligibility | A review button was offered for linked cases already under review or of a non-support type, although the staged RPC only accepts open or awaiting-member support cases. | 2026-12-02 | Commit containing this record and regression tests | Isolated fixtures cover eligible support cases and ineligible statuses/types; server remains authoritative. | PENDING — COO confirmation of the deployed case contract and Owner acceptance. | 0 |
| FVB-023 | OPEN | Critical | Owner commands / uncertain outcomes | Navigating away or losing a response can abort the browser request and discard its idempotency key even if the server commits the operation. | 2026-12-02 | — | COO must provide durable command status lookup, same-key replay and reconciliation across navigation/reload before real writes are approved. | PENDING — isolated backend concurrency, response-loss and Owner/COO acceptance; no real writes authorized. | 0 |
| FVB-024 | FIX_CANDIDATE | High | Owner actions / auth-event race | An already-open action form could dispatch in the same task after a simulated sign-out or identity-changing auth event, before React committed the lock. | 2026-12-02 | Commit containing this record and regression tests | `lease-races.spec.js` and `auth-visibility-races.spec.js` assert zero stale dispatches after observed events, including batched identity changes and password recovery; requests are mocked and every operation still needs server authorization. | PENDING — actual Supabase event ordering, revocation behavior, browser acceptance and COO/Owner review; no unauthorized server mutation was demonstrated. | 0 |
| FVB-025 | FIX_CANDIDATE | Medium | Owner Command Center / system release state | A mocked system read returned release-state fields but the generic record displayed only “Record” and “Fameverse”, hiding every returned field; early candidates also trimmed text and hid timestamp strings outside the converter's supported range. | 2026-12-02 | Commit containing this record and regression tests | `tests/owner-e2e/system-release-state.spec.js` covers exact text, timestamp fallback and UTC boundaries, unsafe revisions, malformed or unavailable data, overlapping reads, refresh and 403 re-lock; owner API responses are intercepted and external requests blocked. | PENDING — actual backend contract and real-browser Owner/COO acceptance; no live verification claimed. Exact-commit GitHub gate 47039102521 passed for `f536eda8c190448781e7b580cb036d25b03e7100`. | 0 |
| FVB-026 | FIX_CANDIDATE | High | Owner commands / receipt identity | Mocked success receipts with a different operation or target UUID were accepted by both the gateway and browser. | 2026-12-03 | Commit containing this record and regression tests | `tests/unit/ownerCommandReceipt.test.js` and `tests/owner-e2e/command-receipt.spec.js` cover matching, contradictory or missing echoes, UUID case equivalence, uncertainty and in-flight/same-key behavior with mocks only. | PENDING — COO canonical receipt contract and compatibility review, isolated real-backend concurrency/reconciliation, exact-commit CI and Owner/COO acceptance; no writes authorized. | 0 |

## FVB-002 current trace

**VERIFY**  
The owner reported repeatedly deleting and reinstalling the installed test app to receive the newest build. The current test workflow had also been handing out commit-specific Vercel deployment URLs whose hostnames change from deployment to deployment.

**TRACE**  
An installed PWA and its service worker are origin-scoped. A PWA installed from one immutable per-deployment Vercel hostname cannot update itself into a later deployment served from a different hostname. The existing one-PWA updater can refresh a newer shell on the same origin, but it cannot migrate an installed app between unrelated preview origins. This explains the delete/reinstall loop without pretending that native packaging alone repairs the web distribution path.

**SPRAY**  
Stop installing commit-specific deployment URLs. Installed PWA QA must use the stable branch alias so consecutive branch deployments remain on one origin. Keep the existing no-cache shell/update machinery active; do not force the owner to delete the app for routine preview updates.

**LOCK**  
FVB-002 stays `OPEN` until a physical installed-device sequence passes: install once from the stable branch alias, load build A, deploy build B on the same branch, reopen/foreground the installed app, and confirm it reaches build B without deleting or reinstalling.

## FVB-004 recurrence trace

**VERIFY**  
Physical iPhone screenshots showed Safari's broken-image placeholder in the Welcome gift card/selected preview, followed by the correct poster after the tray rendered again.

**TRACE**  
The original static-poster repair removed fragile remote-video seeking, but `LiveGiftTray.jsx` still inserted a raw `<img src={gift.poster}>` only when the tray rendered. There was no early preload, explicit ready state, error masking, or bounded retry. A transient first request could therefore expose Safari's broken-image UI until a later remount retried the resource.

**SPRAY**  
Poster images now prime when the gift tray module loads; poster pixels render only after a successful `load`; broken pixels remain hidden; the same local poster retries at most twice.

**LOCK**  
`check-gift-tray-resilience.mjs` runs in the Engineering Gate. Physical iPhone repetition passed at `d0fb59428b5430f67bce773554022d6cc9e60895`; FVB-004 is locked again with reopen count 1.

## FVB-008 trace

**VERIFY**  
Physical iPhone screenshot showed the Selected gift / Custom / Send area pressed against the lower edge and partially obscured by mobile browser chrome.

**TRACE**  
The tray had `max-height: min(56svh, 560px)` plus `overflow: hidden`, while the gift grid retained its own fixed maximum height and the action/footer rows could not reserve space. On shorter visual viewports, the whole sheet clipped instead of shrinking the scrollable grid first.

**SPRAY**  
The tray now uses a flex column, the gift grid is the shrinkable/scrollable region, the action row owns a minimum height, and the footer reserves explicit safe-area breathing room.

**LOCK**  
The gift-tray resilience law guards footer geometry. Physical iPhone tray QA passed at `d0fb59428b5430f67bce773554022d6cc9e60895`; FVB-008 is locked.

## FVB-009 trace

**VERIFY**  
Engineering Gate run `34169027380` rendered both host and viewer co-host pairs with a 5px horizontal separation. The existing browser contract allows no more than 2px.

**TRACE**  
The visual refinement added `--fv-cohost-gap: 6px` and a 5px mobile override. The underlying equal-square layout remained correct; only the new decorative spacing violated the established geometry lock.

**SPRAY**  
Keep the approved equal-square refinement, but constrain the host/co-host separation to 2px on all mobile widths instead of weakening the regression test.

**LOCK**  
`tests/e2e/cohost-layout.spec.js` remains unchanged and must pass for both host and viewer. Physical dual-device square geometry remains required before FVB-009 can become `LOCKED`.

## FVB-010 trace

**VERIFY**  
The owner reported the recurring whistle/feedback defect during co-host Live. The self-preview tile is already muted and co-host capture already requests echo cancellation, noise suppression, and automatic gain control, so those protections alone were not sufficient evidence of a single playback path.

**TRACE**  
During self co-host, the viewer transitions from the normal relayed host stream to a direct host WebRTC return. The previous runtime selected the direct stream as soon as the stream object existed, without requiring both a live video and live audio track, and did not explicitly make relay/direct host audio mutually exclusive during that transition. That handoff could temporarily expose overlapping audible host returns, a credible feedback/whistle path.

**SPRAY**  
The candidate waits until the direct host return has both a live video track and a live audio track. At the handoff, relay audio is disabled when direct audio becomes active, and direct audio is disabled whenever relay audio is the selected path. Local self-preview remains muted. No second `<audio>` element, analyser, synthetic tone, or new audio layer was introduced.

**LOCK**  
`check-cohost-physical-contract.mjs` now guards complete A/V readiness and mutually-exclusive host audio. FVB-010 remains `FIX_CANDIDATE` until physical two-device QA passes repeated join/leave/rejoin with no whistle, echo, doubled audio, scratch/chop, or missing host audio.

## FVB-011 trace

**VERIFY**  
The owner reported that tapping a user's identity inside Host Live V2 did nothing.

**TRACE**  
`useLiveActivity` already preserved `userId` for comments and gift activity. Host Live V2 then rendered the avatar/name as plain spans with no click handler, while the older shared Live chat path had an identity opener. The V2 replacement therefore visually showed an identity but failed the no-dead-UI rule.

**SPRAY**  
Host Live V2 now wraps the existing avatar/name/message presentation in a transparent button only when a real sender `userId` exists and calls `profileSheet.open(item.userId)`. The existing in-Live profile sheet remains the destination. The button reset preserves the same V2 chat geometry/colors instead of introducing a new design.

**LOCK**  
`check-live-v2-profile.mjs` is part of `check:laws`. Static/lint/unit/build passed at candidate `bad1929c474669428b7f129789c56951e1285495`; the engineering gate remains intentionally red only at the physical acceptance lock. FVB-011 remains `FIX_CANDIDATE` until a real device confirms the correct profile opens from multiple live identities.

## FVB-014 trace

**VERIFY**

With only isolated mocked owner responses, the old gate mounted Overview when the page was initially hidden, and failed to lock when visibility changed during a pending access check. The pre-fix browser run failed those two cases; hiding after the workspace was ready passed.

**TRACE**

The visibility listener was installed only after the access check returned `ready`, so it could not observe an earlier hide event. This is a privacy-lock defect, not evidence that server authorization was bypassed.

**SPRAY**

Observe visibility for the full gate lifetime, including pending checks and account/auth-event mismatches. Abort a hidden pending check, keep the lock across token refresh, and require an explicit retry in a visible tab. An independent re-review reproduced a candidate regression where the listener was absent during a refresh mismatch; the revised candidate adds an isolated StrictMode hidden→visible→matching-session regression and a held, abort-insensitive stale-response test. The server must still recheck account and network access; no server security or database policy changed.

**LOCK**

Automated isolated browser coverage exists; FVB-014 is not `LOCKED` until applicable real-browser verification and Owner/COO acceptance are documented. FVB-015 and FVB-016 are separate fix candidates.

## FVB-015 trace

**VERIFY**

Using the corrected local fixture with simulated owner responses, manual and visibility locks were lost after same-tab reload and the workspace reopened. The prior server check still ran; no server-authorization bypass was demonstrated.

**TRACE**

The lock marker existed only in a React ref, which is reset when the component remounts.

**SPRAY**

Every owner-console mount starts locked, including a first visit and an upgrade from a version that saved no lock state. A visible-tab unlock permits one fresh server account and network check; the lock remains required until it succeeds. A web-only auth-event generation rejects responses overtaken by token refresh, including before React renders the new token; a token change while verification is pending, denial, an error, or a timeout requires another explicit unlock. This does not use storage or add a password, account, or authentication factor, but it intentionally adds an unlock click on first entry.

**LOCK**

The isolated browser regression covers first entry with no previous marker, reload, unavailable storage, interrupted and denied retries, a delayed denial, a same-task refresh and old response, and repeated refreshes before dispatch. This only takes effect when the candidate code is loaded; an already-running old client is not upgraded until it loads new code. FVB-015 remains `FIX_CANDIDATE` pending Owner/COO review of the changed first-entry flow and applicable browser acceptance; discarded or restarted browser sessions are not claimed verified.

## FVB-016 trace

**VERIFY / TRACE**

On the baseline, the isolated token-refresh-at-four-minutes regression failed to lock at the original five-minute deadline. The prior timer was attached to the `ready` state, so a refreshed-token verification restarted it. An independent review of the initial candidate then reproduced two clock-race defects: a rollback between timer reads could lose the timer, and rollback between an expired render and commit could reopen private content without another unlock. The same review reproduced a separate pre-existing same-task sign-out/action dispatch on both the baseline and initial candidate. A further re-review reproduced the new visibility-listener gap during a refresh mismatch and pre-existing same-task dispatch after batched changed-session `SIGNED_IN` events or `PASSWORD_RECOVERY`. These were mocked browser tests, not a demonstration of a server authorization bypass or production behavior.

**SPRAY / LOCK**

The candidate uses a fixed five-minute interval from a successful explicit unlock, not a rolling activity timer. Same-user refresh or session-change verification retains that deadline; hidden, manual, identity, recovery and expiry locks require a new visible unlock and server check. An observed expired timer locks its own lease without a second clock read, and an early timer is rearmed. A committed render latches its observed expiry or hidden state even if a clock or visibility changes before its layout effect; speculative renders do not mutate the lock. A lifetime visibility listener also observes hidden transitions while an event and account are mismatched. Each server-verified lease and pending unlock is bound to its auth generation; revalidation creates a new lease with the original deadline, and stale callbacks cannot lock or authorize a new lease. Event sessions are compared sequentially, so a batched identity A→B→A still locks and a same-user token round trip still revalidates. `SIGNED_OUT` and `PASSWORD_RECOVERY` lock; token refresh, `USER_UPDATED`, and MFA verification invalidate and recheck; a changed session on other observed events invalidates, locking on identity change. Same-session `INITIAL_SESSION` and `SIGNED_IN` notifications do not disrupt a pending check or force a new check. The latest event's user and token must match the account presented for verification; a missing or mismatched event session fails closed until a matching session arrives. Server-side authorization and audited-action checks remain necessary.

The final candidate passed 132 isolated Chromium owner-browser tests and 107 unit tests in the full local engineering gate; seven isolated public-browser tests also passed. Independent re-review checked the clock races, the visibility mismatch and the observed auth-event dispatch races using loopback mocks and external DNS blocked. The expiry-timer rollback test uses a normal browser timeout with a deliberately shifted wall clock; other deadline tests use a simulated clock. These are not physical-device or live-backend acceptance tests.

The render check alone is not atomic with DOM insertion. If the deadline passes during a React commit, private nodes can briefly enter the DOM; layout effects remove the workspace before the next frame in the simulated test, but synchronous DOM observers may still see those nodes. Meaningful observed auth events invalidate dispatch synchronously, but cannot synchronously remove already painted or inserted data before React commits; unchanged session notifications are deliberately not invalidated. A browser that suspends JavaScript cannot clear a previously painted screen until it resumes, and it may display a stale frame on resume; real device, sleep and throttling behavior is not verified. Wall and monotonic clocks reduce but cannot eliminate clock/suspension anomalies. The last client-side check and request dispatch are also not atomic if execution is suspended between them; a strict server-enforced deadline would require a separate server contract. An aborted action may already have committed on the server; FVB-023's unresolved reconciliation risk still applies. Do not release based on this local candidate: FVB-016 remains a `FIX_CANDIDATE`, pending Owner/COO semantics, applicable real-browser acceptance and the existing owner-command release safeguards.

## FVB-017 trace

**VERIFY / TRACE**

An independent isolated owner fixture reproduced automatic reopening after simulated sign-out, profile clearing, and restoration. The mounted gate retained its unlock ref while the authenticated owner identity disappeared; server verification still ran and no authorization bypass was demonstrated.

**SPRAY / LOCK**

Re-lock when the owner identity or session is absent and when the user ID changes, but preserve the same-user token-refresh path. The web-only owner route remounts the gate locked on `SIGNED_OUT`, `PASSWORD_RECOVERY`, or an observed session identity change, retaining intermediate changes even if restoration is batched. Isolated fixture tests cover session loss, profile loss, account switching, and batched simulated auth events; actual Supabase event ordering and real authentication remain unverified. An unobserved profile loss and restoration with no auth event cannot be detected if React never renders the intermediate state; COO must confirm the real account-event contract before acceptance. FVB-017 remains `FIX_CANDIDATE` pending review and applicable real-browser acceptance.

## FVB-020 trace

**VERIFY / TRACE**

The old menu entry used the client profile role alone, so it could expose the owner link to a stale account/profile combination without an access decision from the server. Independent fixture review also reproduced close/reopen and account-lifecycle races in an early candidate; this was not evidence of a server-side authorization bypass.

**SPRAY / LOCK**

The existing `/owner` entry now appears only after the currently open menu receives the exact JSON access approval from the existing server endpoint for the current matching session/profile. Menu, token, profile and observed auth changes invalidate that visibility snapshot; closing and reopening requires a fresh check. Isolated Chromium/StrictMode tests cover denied, malformed, interrupted, timed-out and deliberately abort-insensitive late responses, batched sign-out and observable A→B→A transitions. A change from A to B back to the same A that React never commits and that produces no auth event cannot be observed here; policy changes while a menu stays open likewise are not continuously monitored. The backend remains responsible for authorizing every operation. FVB-020 remains `FIX_CANDIDATE` pending real-auth, approved-IP, cross-browser and Owner/COO acceptance; this does not implement `/admin` or the requested Admin Panel label.

## FVB-024 trace

An independent isolated fixture reproduced a prepared action dispatching after a simulated `SIGNED_OUT` event but before the locked React remount; identity-changing `SIGNED_IN` and `PASSWORD_RECOVERY` events showed the same class of stale-dispatch behavior. The server request was mocked, so no unauthorized real mutation was established. The candidate advances an auth generation synchronously for meaningful observed events and binds the workspace lease to the observed session, blocking stale dispatch before React commits; identity changes and recovery require a fresh unlock. Tests include batched transitions, unchanged notifications, refresh and late responses. An event not yet delivered cannot be detected by the browser; issued-token revocation and authorization remain server concerns. FVB-024 is not `LOCKED` without real-auth and Owner/COO acceptance.

## FVB-025 trace

**VERIFY** — An isolated Chromium fixture with fake owner access and two fake release-state rows displayed `RecordFameverse` instead of their returned channel, backend revision, release label and timestamp; the pre-fix regression failed on the missing channel. A later isolated timestamp regression failed on `infinity` because the early converter displayed it as unavailable. No production service was contacted.

**TRACE** — `/api/owner/console` reads `app_release_state.channel`, `backend_revision`, `release_label` and `updated_at`, but the workspace's generic `Row` does not use any of these fields. The query's ordering and limit do not establish system health or a globally latest release. The repository migration `20260920_add_backend_release_gate.sql` permits public reads of `app_release_state` via a select policy and grants to `anon` and `authenticated`; the owner console access gate does not make that table private.

**SPRAY / LOCK** — A separate read-only record renders the four fields. Channel and release-label strings, including empty and padded values, use JSON quoting with spaces, control/invisible characters and combining marks escaped, rather than trimmed; React renders them as text. The timestamp converter validates its supported explicitly zoned four-digit-year form before displaying a normalized UTC value, preserving up to six fractional digits. PostgreSQL's unconstrained `timestamptz` also permits values outside that conversion domain, including infinity and extended years; even a four-digit source can cross a supported year boundary when offset to UTC. Unconvertible timestamp strings are labeled “Unconverted source”, not UTC or unavailable; this fallback does not assert that malformed input is valid. Missing and nonstring timestamps remain unavailable. Isolated browser fixtures cover those distinctions, boundary crossing, whitespace, XSS, malformed and unavailable data, refresh, a delayed overlapping read and 403 re-lock; they block action and external requests.

**BOUNDED TEXT / PRIVACY LIMIT** — An independent mocked review found that synchronously escaping three 1 MB space-only labels could delay a simulated lock timer by nearly a second. The candidate now escapes at most 1024 UTF-16 code units per channel, label or unconverted timestamp: shorter values and values exactly at the limit remain exact; longer values display an explicitly truncated, reversible JSON prefix and the shown and total code-unit counts. If a surrogate pair would be split at the cutoff, the prefix ends one code unit earlier; lone surrogates remain representable in JSON. Oversized revision strings are rejected before the numeric regex. Isolated browser fixtures use large whitespace and supplementary Unicode, check all three fields, boundary behavior, disclosures and no writes; they do not establish a hard timing guarantee. This is a per-field rendering bound, not a payload or privacy deadline guarantee: actual backend payload size remains unbounded before client parsing; network delivery, JSON parsing, React scheduling/commits, other synchronous work, or browser suspension can still delay a privacy lock or clearing already displayed data. No backend change or production verification is claimed.

**PRECISION LIMIT** — PostgreSQL `bigint` values sent as JSON numbers by PostgREST may already be rounded when JavaScript parses them before this UI sees them. The UI rejects unsafe numeric revisions as `Unavailable`; it can render a valid full-range decimal string only if one is actually supplied, and string fixtures do not establish the real transport contract. Lossless full-range transport requires a backend contract that sends exact values as strings (or an equivalent lossless mechanism); this candidate changes no backend.

The bounded JSON display preserves the represented prefix as text, but distinct Unicode strings can still look alike because of glyph shaping; accessibility and multilingual display require actual browser acceptance.

FVB-025 remains `FIX_CANDIDATE`: the local engineering gate and 143 isolated owner-browser tests passed, as did exact-commit GitHub gate 47039102521 for `f536eda8c190448781e7b580cb036d25b03e7100`. Owner/COO review of the real backend contract and actual browser behavior remain pending; no live verification or release is claimed.

## FVB-026 trace

**VERIFY / TRACE** — On baseline `f536eda8c190448781e7b580cb036d25b03e7100`, mocked gateway tests returned HTTP 200 for a valid audit UUID plus a different operation or target; isolated Chromium fixtures displayed “Applied and recorded” for both mismatches. Both guards checked applied/recorded/audit UUID but did not bind the echoes to the submitted command. `docs/owner-command-execution-review.sql` echoes operation and target for first execution and replay, but it is REVIEW ONLY, not evidence of an approved or deployed contract. No real backend or production write was used.

**SPRAY / LOCK** — The server and UI now require true applied/recorded, a valid audit UUID, an exact operation echo and a syntactically valid target UUID matching the submitted UUID case-insensitively. Missing, malformed or contradictory receipt fields take the existing unconfirmed path, not a rollback claim; the in-flight guard, confirmation, authentication and existing same-key handling are unchanged. Mocked tests cover matching and replay receipts, both mismatches, missing and malformed fields, case-equivalent UUIDs, lost results, coalesced submissions and a deliberate same-key replay. Existing negative and late-response fixtures include correct echoes so the original checks remain effective. These are simulated responses, not evidence of actual execution or transaction atomicity.

**LOCAL CHECKS** — The full local `npm run verify` passed with 124 unit tests plus lint, typecheck, law checks and build. The complete isolated Chromium owner-browser suite passed 160 tests, including the new command receipt cases. The source line/architecture guard and tracked and new-file diff whitespace checks passed. Browser tests used the installed system Chromium with isolated API fixtures; no exact-commit CI or real-backend acceptance is claimed.

**LIMITS / APPROVAL** — The real receipt contract is unknown: fail-closed validation could disable legitimate legacy responses lacking echoes, even if the command committed. COO must approve the canonical first-execution/replay receipt contract and compatibility before any enablement. A matching echo is not independent proof of a durable audit, actor, reason, idempotency key, or backend mutation; the backend still must enforce those guarantees. The client does not automatically retry, but its existing form still permits a deliberate retry and can discard the key on navigation, reload or field changes. FVB-023 remains **OPEN**: durable command-status lookup and reconciliation are not solved, and an unconfirmed or aborted request may already have committed. No SQL, authentication, deployment, checkout or write activation was changed.

## December 11 amendment

FVB-018 remains **FIX_CANDIDATE**. Owner and @admin now share the exact-identity gate. The two server-configured UUIDs must be distinct. Each request requires a remotely verified password-authenticated token, current owner role and the approved IP. Tests exercise both identities and denial of other authentication methods. Real login from the approved IP is pending.

FVB-026 remains **FIX_CANDIDATE**. The command gateway also binds the durable receipt to the submitted idempotency key. First execution and replay in the review SQL return that key. Lost RPC responses have an unconfirmed outcome. FVB-023 remains **OPEN** pending durable reconciliation.

**OPEN, Critical** — The existing production test-coin grant accepts a general profile recipient and generates a fresh credit reference per call. The amendment requires two exact eligible recipients and durable retry protection. Confirmed by read-only inspection of the deployed function and grants. No issuance was performed. Production remediation and end-to-end financial and ranking tests are pending.

## December 12 access candidate

FVB-019 is a FIX_CANDIDATE in this branch. The document handler checks canonical and legacy routes and the password continuation reuses website authentication. Handler tests cover both CEO identities, unrelated roles, mismatched browser sessions, 404 responses, expiry and revocation. Hosted routing, function packaging, real sign-in from the approved IP and COO acceptance are pending.

## Reporting rule

Every future bug report must answer these fields in this file before it is called fixed:

- What failed?
- Where did it fail?
- How was it reproduced?
- What was the root cause?
- What exact SHA/backend migration repaired it?
- What regression lock protects it?
- What physical acceptance was required and who passed it?
- How many times has the same bug been reopened?

## December 13 case and receipt recovery candidate

FVB-023 remains FIX_CANDIDATE for case and badge commands. The browser persists an opaque key under a digest of the actor and submitted fields before dispatch. Reloading and submitting the identical command reuses its key. The Audit Logs lookup reads committed receipts by authenticated actor and key. Missing receipts stay unconfirmed. Isolated PostgreSQL exercised intake creation, review, resolution, badge decisions, replay and rollback on audit failure. Hosted browser, concurrency and COO acceptance remain pending.
