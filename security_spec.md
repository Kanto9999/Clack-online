# VeloFrame Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}`, `/userSettings/{userId}`, `/processingJobs/{jobId}`, and `/presets/{presetId}` is readable, queryable, and writable strictly by its authenticated owner (`request.auth.uid == ownerId` or `userId`).
2. **Verified Email Writes**: All mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Identity & Timestamps**: `ownerId` / `uid` and `createdAt` cannot change after creation. Server time (`request.time`) is strictly enforced on `createdAt` and `updatedAt`.
4. **No Raw Media / Size Exhaustion**: All strings, IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and numeric parameter ranges are strictly bounded. `thumbnailUrl` is capped at 45,000 chars.
5. **No Shadow Fields**: `hasAll` + `hasOnly` enforced on `create`; named Action branches with `affectedKeys().hasOnly(...)` enforced on `update`.
6. **Terminal Outcome Protection**: On `processingJobs`, once `status == 'completed'`, technical output metrics and parameter snapshots cannot be altered; only user-editable metadata (`isFavorite`, `title`, `notes`, `updatedAt`) may be updated.

## 2. Dirty Dozen Malicious Payloads
1. Cross-user profile read (`GET /users/victimUid` as attacker) -> DENIED.
2. Unverified email spoof write (`email_verified: false` creating `/presets/p1`) -> DENIED.
3. Identity spoofing on job create (`ownerId: 'victimUid'` when `auth.uid == 'attacker'`) -> DENIED.
4. Shadow field injection (`{ ...validPreset, isAdmin: true }`) -> DENIED.
5. Client timestamp forgery (`createdAt: 2020-01-01T00:00:00Z` != `request.time`) -> DENIED.
6. Oversized document ID poisoning (`jobId: 'a'.repeat(500)`) -> DENIED.
7. Blank/unscoped collection list (`LIST /processingJobs` without `where('ownerId', '==', uid)`) -> DENIED.
8. Value poisoning on update (`params.motionBlurStrength: 9999` or string) -> DENIED.
9. Immutable field hijack (`UPDATE /processingJobs/j1` changing `ownerId`) -> DENIED.
10. Completed job metric tamper (`UPDATE /processingJobs/j1` changing `renderTimeMs` when `status == 'completed'`) -> DENIED.
11. Unbounded thumbnail blob (`thumbnailUrl: 'data:image/jpeg;base64,' + 'A'.repeat(100000)`) -> DENIED.
12. Cross-user preset deletion (`DELETE /presets/victimPreset` as attacker) -> DENIED.
