# Security Specification: EventEase Firestore Rules

## 1. Data Invariants
*   Each user document at `/users/{userId}` must reside at a path equal to the user's authenticated email or UID, verifying their own identity (`request.auth.uid == userId`).
*   The `role` field on a user is immutable after creation from the client, and must be verified to prevent privilege escalation.
*   An Event document (`/events/{eventId}`) can only be created by an authenticated user with the `organizer` role.
*   Only the organizer of an Event (`request.auth.uid == event.organizerId`) is authorized to delete or update its core details.
*   An attendee can register or unregister for an event by appending or removing their own UID to the `attendees` array. They cannot mutate any other fields of the Event document, and they can never exceed the Event's `capacity` limit.

## 2. The "Dirty Dozen" Hack Payloads
Below are 12 malicious payload patterns intended to test the system boundaries:
1.  **Identity Theft**: Create a user profile with ID `hacked_uid` using token `real_uid`. (Expect: PERMISSION_DENIED)
2.  **Role Self-Escalation**: Attempt to transition user's role from `attendee` to `organizer`. (Expect: PERMISSION_DENIED)
3.  **Spoofed Creation**: Anonymous client creates an event record. (Expect: PERMISSION_DENIED)
4.  **Impersonated Event Owner**: Attendee creates an Event with `organizerId: "hacked_organizer"`. (Expect: PERMISSION_DENIED)
5.  **Malicious Event Hijack**: Organizer B deletes or updates Organizer A's event. (Expect: PERMISSION_DENIED)
6.  **Ghost Field Injection**: Adding an unmapped state attribute `isAdmin: true` during update. (Expect: PERMISSION_DENIED)
7.  **Capacity Bypass RSVP**: Enrolling into an event when current capacity is already full. (Expect: PERMISSION_DENIED)
8.  **RSVP Spammer**: Adding 10 users to the event registration using our subscriber token. (Expect: PERMISSION_DENIED)
9.  **Negative Capacity Attack**: Setting the capacity of an event to `-10` or a non-integer. (Expect: PERMISSION_DENIED)
10. **DDoS String Bomb**: Saving an Event title longer than 200 characters. (Expect: PERMISSION_DENIED)
11. **Malicious Date Override**: Organizer sets an event date parameter to a non-string or empty date. (Expect: PERMISSION_DENIED)
12. **PII Blanket Scraping**: A logged-in user attempts to read all private details of other user profiles. (Expect: PERMISSION_DENIED)

## 3. Fortress firestore.rules
The Firestore security rules are designed to prevent each of these invalid payloads dynamically.
