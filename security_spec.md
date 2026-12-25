# Security Specification — Kerajaan Catur 3D (Firestore)

## 1. Data Invariants
1. **Verified Auth**: Every read/write on `/rooms/{roomId}` requires a signed-in, email-verified Firebase user (`request.auth != null && request.auth.token.email_verified == true`).
2. **Room ID Integrity**: Every `{roomId}` must match `^[A-Z0-9]{6}$` (exactly 6 uppercase alphanumeric characters) and match `data.roomId`.
3. **Host Ownership on Create**: On creation, `hostUid == request.auth.uid`, `guestUid == null`, `guestName == null`, `status == 'waiting'`, `turn == 'w'`, `moveCount == 0`, `winner == null`, `endReason == null`, and `createdAt == request.time && updatedAt == request.time`.
4. **Immutable Fields**: `roomId`, `hostUid`, `hostName`, `isPublicMatch`, and `createdAt` can never be changed after creation. Once `guestUid` is set during join, `guestUid` and `guestName` cannot be reassigned.
5. **Turn Enforcement**: Only `hostUid` (White) may submit a move when `existing().turn == 'w'`, and only `guestUid` (Black) may submit a move when `existing().turn == 'b'`.
6. **Terminal State Locking**: Once `status` becomes `'finished'` or `'abandoned'`, NO subsequent updates or deletes are permitted.
7. **List Isolation**: Private rooms (`isPublicMatch == false`) cannot be listed by third parties; `allow list` only surfaces public `'waiting'` rooms or rooms where the caller is `hostUid` or `guestUid`.
8. **No PII Leakage**: Only display names (`hostName`, `guestName`, max 40 chars) and UIDs are stored; emails and phone numbers are never persisted.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/rooms/ABC123` with `request.auth == null`.
2. **Unverified Email Write**: Create `/rooms/ABC123` with `email_verified == false`.
3. **Identity Spoofing on Create**: Set `hostUid` to another user's UID (`"victim_uid"`).
4. **Ghost / Shadow Field Injection**: Include extra field `isAdmin: true` or `ratingBoost: 999` on create/update.
5. **Path ID Poisoning**: Create `/rooms/invalid_1500_char_id...` or mismatch `roomId` field vs document path.
6. **Pre-filled Winner on Create**: Create a room with `status: 'finished'` and `winner: 'w'`.
7. **Out-of-Turn Move**: `guestUid` submits a move update while `existing().turn == 'w'`.
8. **Third-Party Hijack**: A non-participant user tries to submit a move or resign an active `'playing'` game.
9. **Host Overwrite on Join**: Joining guest modifies `hostUid` or `fen` during the join action.
10. **Post-Terminal Mutation**: Updating `fen` or `winner` after `status == 'finished'`.
11. **Value Poisoning**: Setting `fen` to a 50KB string or `moveCount` to `-5` or a string.
12. **Private Room Scraping**: Calling `list` query on `/rooms` for `isPublicMatch == false` owned by other players.
