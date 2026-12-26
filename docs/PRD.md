# Product requirements — v0.8

The agreed expanded product baseline is in [PRODUCT-VISION.md](PRODUCT-VISION.md).

## Problem
In a physical classroom with roughly 90 learners, a single educator cannot continuously observe every learner's reasoning. Conventional digital tools can add preparation and administrative burden. ClassroomOS must reduce workload while increasing meaningful student practice.

## Users and context
- Undergraduate DSA faculty: defines scope and approves activities, can adapt the plan immediately before class.
- Students: mixed phones and laptops; Python is a first teaching-language option, not a requirement for every coding task.
- Initial course: CSE-2004, public syllabus at IIIT Bhopal. Sections have independent calendars and coverage. No fixed number of lectures.

## Pilot workflow
1. Faculty imports syllabus, calendar, timetable and authorized materials. Verify extracted requirements.
2. System proposes feasible sequence and next-session draft. Faculty edits/approves; cancellation triggers recalculation, not deletion of topics.
3. Students join the approved live session with the same objectives and access equivalent activities on different devices.
4. LearnHarness tutors within approved scope, launches allowed tools, and delivers minimal hints during practice. Independent assessment disables AI.
5. Faculty checks actual coverage, evidence and intervention suggestions, then approves next plan.

## Scope of the current milestone
Course setup with reviewed text syllabus and teaching profiles; local section calendars, manual and recurrence-based date entry, strict date-list import, reusable resource references, deterministic suggested sessions and lesson templates, topic selection, phases, teaching policy draft, draft saving, approval, coverage confirmation, responsive student preview and an approved-session data contract. Topic-level teaching studio with editable text slide outlines, examples, practice, faculty review notes and manually imported AI packages; explicit faculty approval and deterministic interleaved timing. Approved-package projector view and explicitly selected practice tools for ADT/stack and array insertion, local prediction feedback with no stored learner records or live synchronization. A bounded four-line Python-style accumulator lab and exact operation-count growth comparison support explicit faculty-approved practice; arbitrary code is never executed. First loopback-only multi-client live demo: faculty creates a temporary room from an approved lesson snapshot; controls stage release, pause/resume and end. Anonymous temporary participants submit self-reported progress; faculty sees current-step reports and summary counts. No institutional authentication, durable backend persistence, student login, direct AI calls, grades, broad network access, document upload or general-purpose execution.

## Later acceptance criteria
- Faculty can prepare and alter a real session with substantially less effort than the prior routine.
- Mobile users can complete conceptual activities and access equivalent coding opportunities.
- A cancelled class recalculates remaining capacity without dropping required scope.
- Tutoring and tool permissions are enforced by the backend. Independent assessment does not call the tutoring engine.
- Separate student records, provider credentials, consent and access control; no student data in source repo.
- Record observable evidence, uncertainty, and faculty-confirmed academic decisions separately.
- Validate with synthetic data, a few consenting students, then concurrent-load tests before 90-student sections.

## v0.8 · Local DSA account pilot
Separate pilot process on loopback port 3100. Node 22.13+ SQLite stores one bootstrap faculty account, synthetic students, A/B/C membership, hashed session identifiers and latest self-reports per room/step/username. Passwords use salted scrypt and sessions expire after eight hours. Sign-in limits are 180 attempts per minute per process and six per username. Faculty creates student credentials. Pilot rooms require both an authenticated user and a matching room token, with section checks and deduplicated rejoining. The anonymous demo on port 3000 stays independent. Lesson approval remains browser-local and rooms remain ephemeral. Real institution identity, roster changes, password recovery, hosted validation, privacy and retention controls and 90-device testing remain pending.
