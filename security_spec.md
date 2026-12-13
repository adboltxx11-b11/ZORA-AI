# ZORA Firestore Security Specification (Phase 0)

## Data Invariants
1. Every document in `/users/{userId}` and `/settings/{userId}` may only be read, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `email_verified == true`.
2. Every document in `/conversations/{conversationId}`, `/projects/{projectId}`, `/files/{fileId}`, and `/memories/{memoryId}` must contain `userId == request.auth.uid` on creation, `userId` is immutable on update, and `list` queries enforce `resource.data.userId == request.auth.uid`.
3. Every subcollection message under `/conversations/{conversationId}/messages/{messageId}` uses the Master Gate `get(/databases/$(database)/documents/conversations/$(conversationId)).data.userId == request.auth.uid` and verifies `incoming().conversationId == conversationId` and `incoming().userId == request.auth.uid`.
4. All document IDs match `^[a-zA-Z0-9_\\-]+$` and are bounded `<= 128` characters. All strings have explicit `.size()` upper bounds matching `firebase-blueprint.json`.
5. All `createdAt` and `updatedAt` fields are verified against `request.time` and `createdAt` is immutable on updates.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/users/uid_1` -> DENIED.
2. Unverified email (`email_verified == false`) write on `/settings/uid_1` -> DENIED.
3. Cross-user read on `/conversations/conv_other` owned by `uid_2` as `uid_1` -> DENIED.
4. Blanket list on `/conversations` without matching `userId == request.auth.uid` -> DENIED.
5. Shadow field injection (`{ ..., isAdmin: true }`) on `/users/uid_1` -> DENIED by `keys().hasOnly(...)`.
6. Owner spoofing (`userId: 'uid_2'`) when `uid_1` creates `/projects/proj_1` -> DENIED.
7. Owner hijack (`affectedKeys()` includes `userId`) on `/conversations/conv_1` update -> DENIED.
8. Orphaned message creation under `/conversations/nonexistent/messages/msg_1` -> DENIED by parent `get()`.
9. Oversized ID (`id` > 128 chars or invalid chars `$bad`) -> DENIED by `isValidId()`.
10. Oversized `content` string (> 60000 chars) in `ChatMessage` -> DENIED by `.size() <= 60000`.
11. Spoofed timestamp (`createdAt` != `request.time`) on creation -> DENIED.
12. Invalid enum value (`theme: 'neon'`) in `/settings/uid_1` -> DENIED.
