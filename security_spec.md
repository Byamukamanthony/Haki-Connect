# HakiConnect Firestore Security Specification

## Data Invariants
1. A user document at `/users/{userId}` can only be created with `role == 'general_user'` and `uid == request.auth.uid`. Users cannot self-assign `admin`, `lawyer`, or any privileged role on client creation or update.
2. Sensitive family assessments (`/users/{userId}/familyAssessments/{assessmentId}`), saved guidance, saved providers, conversations, notifications, and cases contain PII and can only be read (`get`/`list`) or deleted by `isOwner(userId)` or `isAdmin()`.
3. Legal provider profiles at `/providers/{providerId}` may be created only with `verificationStatus == 'Pending verification'` by the owning authenticated user (`ownerUserId == request.auth.uid`). Only an Admin (`isAdmin()`) may set or transition `verificationStatus` to `'Verified'`, `'Under review'`, `'Rejected'`, or `'Expired or renewal required'`.
4. Private practising certificate files are never stored in public Firestore collections; they are held server-side outside public static directories and gated by owner/admin RBAC.
5. `ErrorReport` documents can only be created with `status == 'Open'` and `userId == request.auth.uid`.

## Dirty Dozen Attack Payloads Blocked by Rules
1. Unauthenticated read on `/users/sarah123` -> DENIED
2. Authenticated non-owner (`attacker`) reading `/users/sarah123/familyAssessments/a1` -> DENIED
3. Client profile creation with self-assigned `role: 'admin'` -> DENIED
4. Client profile update attempting to escalate `role` to `'admin'` -> DENIED
5. Lawyer registration payload setting `verificationStatus: 'Verified'` -> DENIED
6. Non-admin updating `/providers/p1` to set `verificationStatus: 'Verified'` -> DENIED
7. Creating a `CaseRecord` with `userId` spoofed to another user's UID -> DENIED
8. Querying `list` on `/cases` without `where('userId', '==', auth.uid)` -> DENIED
9. Oversized >10KB string injection in `id` path parameter (`isValidId` check) -> DENIED
10. Unverified email spoofing admin email (`email_verified == false`) -> DENIED
11. Modifying immutable `createdAt` or `userId` on existing referral/case -> DENIED
12. Ghost/shadow field injection on `UserProfile` (`hasOnly` check) -> DENIED
