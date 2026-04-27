# Learnings

---
## [LRN-20260424-001] correction

**Logged**: 2026-04-24T17:38:00Z
**Priority**: high
**Status**: pending
**Area**: frontend

### Summary
Do not claim timezone UI fixes are resolved without verifying the exact failing dashboard value/path.

### Details
The user reported Amsterdam schedule time remained wrong after multiple pushes. I changed conversion helpers and validation, but did not verify the precise visible dashboard path the user was looking at before claiming it was fixed.

### Suggested Action
Reproduce the exact displayed value path, inspect all schedule/dashboard render sites, and only report success after matching the user's example.

### Metadata
- Source: user_feedback
- Related Files: frontend/src/components/SchedulingDashboard.tsx, frontend/src/lib/utils.ts
- Tags: timezone, verification, schedule-ui

---
