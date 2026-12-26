# Community pilot: recovery, portable backup and usage gates

Development only. Both the personal Songbook and invited live tester stay on their existing deployments. Do not merge into the deploying branch during testing.

## Owner recovery

Apply registry-only migration 003 after 002 on a backed-up disposable registry first. It introduces a separate recovery hash, retired recovery-code hashes, and bounded admission counters. No recovery code is stored in plaintext. Newly registered owners save an independent generated owner key and offline recovery code. Existing invited owners can enroll once using their current key. An enrolled code cannot be replaced using the owner key alone. A reset consumes the old code in an atomic conditional update, rotates both keys and invalidates old owner browser sessions; it does not invalidate listener access for the same claim.

Both registration and recovery are independently fail-closed. For controlled hosted testing, set RECOVERY_OPEN=true and an encrypted random RECOVERY_RATE_SECRET (at least 32 characters) on the registry only. Keep REGISTRATION_OPEN=false unless explicit release approval and actual hosted Turnstile test. Registry requests use distinct Turnstile actions for registration/enrollment/reset, same-origin POST, bounded forms, hashed client identifiers, and a shared cap of 96 verified admission attempts/UTC day and six per client/hour. Invalid challenges cause no admission writes. The rate limiter is not a Cloudflare WAF or guarantee against deliberate DDoS; all incoming Worker invocations still count.

If both keys are lost, no automatic account takeover; verify ownership through an agreed manual support process. If owner compromise is suspected, revoke/replace the separate MidiBard pairing key and review changes. Recovery currently does not rotate it automatically. Never reassign a populated band DB. No new paid resources or hosting limits changed.

## Portable backup on Free

Owner Maintenance > Backups > Download current backup uses the existing checksummed snapshot and no R2. The owner alone can export, no scheduled create-only secret can download. Local restore verifies integrity, preserves records and refuses to overwrite an existing database. Stored backups remain optional; no paid R2 binding is needed. A downloaded snapshot contains private records; save securely, do not share. Test a real D1 restore to a separate disposable database before claiming hosted recovery works. Legacy listener cookie transition and companion-key rotation on recovery remain release gates.

## Capacity review

Cloudflare documents Free account-wide quotas of 100,000 Worker requests/day, 10 ms CPU/request, 5 million D1 rows read/day, 100,000 rows written/day, 5 GB total D1 storage and ten DBs. See https://developers.cloudflare.com/workers/platform/limits/ and https://developers.cloudflare.com/d1/platform/pricing/. Actual API polling, database rows scanned, CPU, background connections, retry volume, and catalog size affect capacity. A single 5-second poll is 720 calls/hour (1,440 across two hours); ten listeners at that rate are 14,400 calls over a two-hour show before other endpoints. This is an illustration, not a measured traffic forecast. Five pre-provisioned slots is an upper design cap, not an approved capacity promise.

Before inviting more bands measure Cloudflare dashboards during actual tester sessions (no synthetic live stress to preserve Free allowance), use a 50% usage warning and 75% pause-admissions operating target, test outage and backoff behavior on disposable local fixtures. Keep registrations closed until live quota/CPU/rows evidence and restore checks. The new local admission tests do not prove actual Turnstile, Cloudflare CPU limits, or large backup exports within free CPU/row quotas.
