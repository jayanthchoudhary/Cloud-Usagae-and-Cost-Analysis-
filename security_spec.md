# Security Specification — Cloud Usage and Cost Analyzer Using SQL

## 1. Data Invariants
1. **Owner Isolation (PII & Billing Data)**: Every document in `users`, `cloudResources`, and `cloudBilling` belongs strictly to one authenticated, email-verified user (`request.auth.uid`). Cross-user reads, lists, updates, and deletes are unconditionally denied.
2. **Referential Integrity**: A `cloudBilling` document cannot be created unless its referenced `resourceId` exists in `cloudResources` and belongs to the same `request.auth.uid`.
3. **Immutable Provenance**: `ownerId`, `uid`, `resourceId` (on billing), and `createdAt` can never be altered after document creation.
4. **Server Temporal Integrity**: `createdAt` (on create) and `updatedAt` (on create and update) MUST equal `request.time`.
5. **Terminal State Locking**: Once a `cloudResources` document reaches `status == 'Archived'`, no further updates are permitted.
6. **Strict Schema & Bounds**: Every string has explicit `.size()` limits; numeric metrics (`usageHours`, `utilizationPct`, `monthlyCost`, `costAmount`) enforce strict domain ranges; no unknown/shadow fields are permitted.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Resource Create**: `{ "ownerId": "victim_uid", "resourceCode": "vm-01", ... }` by `attacker_uid`.
2. **Shadow Field Injection**: Valid `cloudResources` create payload plus `"isAdmin": true` or `"discountOverride": 99`.
3. **Unverified Email Write**: Authenticated token with `email_verified: false` attempting `create` on `cloudResources`.
4. **Orphaned Billing Record**: `cloudBilling` create pointing to `resourceId: "nonexistent_res"` or another user's resource.
5. **Client Timestamp Forgery**: `cloudResources` create with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
6. **Owner Reassignment Update**: `cloudResources` update attempting to change `ownerId` from `userA` to `userB`.
7. **Immutable CreatedAt Tampering**: `cloudResources` update modifying `createdAt`.
8. **Terminal State Mutation**: Updating `monthlyCost` or `status` on a `cloudResources` doc whose existing `status == 'Archived'`.
9. **ID Poisoning**: Creating a document with a 200-char or invalid-character ID (`../admin$`).
10. **Value Poisoning / Out-of-Range Utilization**: Updating `utilizationPct` to `150` or `"high"` or `monthlyCost` to `-500`.
11. **Cross-User PII Read**: `userB` calling `get` on `/users/userA`.
12. **Blanket List Scraping**: Calling `list` on `/cloudResources` or `/cloudBilling` without filtering `where('ownerId', '==', request.auth.uid)`.
