# Security Specification: 여수고등학교 성적예측시스템

## 1. Data Invariants
- A student record must have a unique ID that matches its document path.
- Updated scores must be numbers.
- Timestamps for creation/update must match the server time (if implemented).
- Only authenticated users with verified emails or specific admin users can modify sensitive configuration data.
- User data (students, historical GPA) can only be modified by the user themselves or an admin. *Note: In this specific app, it seems to be a shared dashboard, but we should restrict modifications.*

## 2. The "Dirty Dozen" Payloads (Anti-Patterns)
1. **Identity Spoofing**: Attempt to create a student record with `ownerId` set to someone else.
2. **Resource Poisoning**: Attempt to inject a 1MB string into the `name` field of a student.
3. **State Shortcutting**: Attempt to update `id` of a student (immutable field).
4. **Invalid Type**: Update `scores` with a string instead of a number.
5. **Unauthorized Config Change**: Anonymous user trying to write to `config/subjects`.
6. **Ghost Field Mutation**: Update a student record with an extra field `isAdmin: true`.
7. **Bypassing Verification**: Attempt to write as a user with `email_verified: false` to admin-only paths.
8. **Negative Scores**: Attempt to set a score to a negative number.
9. **Orphaned Record**: Create a history record for a non-existent student ID.
10. **Admin Escalation**: Self-assigning `admin` role in a user profile.
11. **Bulk List Scrape**: Performing a list query without any filters as an unauthorized user.
12. **PII Leak**: Accessing another student's detailed historical data without permission.

## 3. The Test Runner: firestore.rules.test.ts
(This is a specification of tests to be validated against the rules)

```typescript
// Mock tests for Firestore Rules
describe("Firestore Security Rules", () => {
  it("should deny unauthenticated read/write to all collections", () => { /* ... */ });
  it("should deny student creation with oversized name", () => { /* ... */ });
  it("should deny updating immutable student ID", () => { /* ... */ });
  it("should deny non-admin from modifying subject config", () => { /* ... */ });
  it("should verify ownerId matches auth.uid on creation", () => { /* ... */ });
});
```
