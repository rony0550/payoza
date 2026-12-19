# PayNova Security Specification (Phase 0 TDD)

## 1. Core Financial & Identity Data Invariants

1. **One Customer, One Wallet**: A user document `/users/{userId}` maps 1:1 to `/wallets/{userId}`. Wallets can only be initialized by their verified owner with `availableBalanceMinor == 0`, `totalAddedMinor == 0`, `totalSpentMinor == 0`, and `status == 'active'`.
2. **No Self-Credit / No Negative Balance**: Customers cannot increase their own wallet `availableBalanceMinor` or `totalAddedMinor`. Only verified admins (`isAdmin()`) may credit a wallet (via approved Add Money requests, refunds, or audited adjustments). Any debit must keep `availableBalanceMinor >= 0`.
3. **Immutable Append-Only Financial Ledger**: Documents in `/walletLedger/{ledgerId}` and `/auditLogs/{logId}` can never be updated or deleted by any client.
4. **PII Isolation**: Email addresses, phone numbers, and login metadata live in `/users/{userId}/private/{docId}` and are readable/writable strictly by the owning user (`isOwner(userId)`) or verified admins (`isAdmin()`).
5. **No Privilege Escalation**: Users creating `/users/{userId}` must set `role == 'customer'` and `adminTier == 'none'`. Admin roles in `/admins/{adminUid}` cannot be self-assigned by non-admin users.
6. **Manual Add Money Gate**: Top-up requests (`/topUpRequests/{requestId}`) created by customers must start in `status == 'pending'`. Only admins can transition requests to `under_review`, `approved`, or `rejected`.
7. **Server-Side Website Credentials Isolation**: `/websiteCredentials/{credId}` and `/webhookEvents/{eventId}` are accessible exclusively to verified admins and never exposed to customers.
8. **No Forbidden Operations**: P2P transfers, user-to-user sends, cash withdrawals, external merchant self-onboarding, and crypto/FX wallets are absent from both schema and rules.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Credit Attack**: Customer writes `{ availableBalanceMinor: 500000 }` to `/wallets/{ownUid}` -> **REJECTED** (customer update requires `availableBalanceMinor < existing().availableBalanceMinor`).
2. **Negative Balance Attack**: Customer writes `{ availableBalanceMinor: -100 }` -> **REJECTED** (`>= 0` invariant).
3. **Role Escalation on Registration**: Customer creates `/users/{ownUid}` with `{ role: 'admin', adminTier: 'super_admin' }` -> **REJECTED** (`role == 'customer'` and `adminTier == 'none'` enforced on create).
4. **Shadow Field Injection**: Customer writes `{ fullName: 'Test', isVerifiedAdmin: true }` -> **REJECTED** (`hasOnly` strict field allowlist).
5. **Cross-User Wallet Read**: Authenticated User A reads `/wallets/{userB}` -> **REJECTED** (`isOwner(walletId) || isAdmin()`).
6. **PII Blanket Read / List**: Authenticated User A lists `/users` or reads `/users/{userB}/private/info` -> **REJECTED**.
7. **Ledger Tampering**: Any user attempts `update` or `delete` on `/walletLedger/{ledgerId}` -> **REJECTED** (`allow update, delete: if false;`).
8. **Top-Up Self-Approval**: Customer creates `/topUpRequests/{id}` with `{ status: 'approved' }` or updates `status` from `'pending'` to `'approved'` -> **REJECTED**.
9. **Spoofed Admin Email Without Verification**: Attacker signs in with unverified `email_verified: false` matching admin email -> **REJECTED** (`request.auth.token.email_verified == true` required).
10. **ID Poisoning / Oversized Payload**: Client writes a 2KB document ID or 50KB description string -> **REJECTED** (`isValidId()` <= 128 chars regex + `.size()` limits on all strings).
11. **Timestamp Forgery**: Client creates a ledger entry or top-up with backdated `createdAt` (`2020-01-01`) -> **REJECTED** (`createdAt == request.time`).
12. **Orphaned / Cross-Owner Payment**: User A creates `/payments/{id}` with `{ userId: userB }` -> **REJECTED** (`incoming().userId == request.auth.uid`).
