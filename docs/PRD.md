# Product requirements — v0.6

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
Course setup with reviewed text syllabus and teaching profiles; local section calendars, manual and recurrence-based date entry, strict date-list import, reusable resource references, deterministic suggested sessions and lesson templates, topic selection, phases, teaching policy draft, draft saving, approval, coverage confirmation, responsive student preview and an approved-session data contract. Topic-level teaching studio with editable text slide outlines, examples, practice, faculty review notes and manually imported AI packages; explicit faculty approval and deterministic interleaved timing. Approved-package projector view and explicitly selected practice tools for ADT/stack and array insertion, local prediction feedback with no stored learner records or live synchronization. A bounded four-line Python-style accumulator lab and exact operation-count growth comparison support explicit faculty-approved practice; arbitrary code is never executed. No student login, direct AI model calls, gradebook, real-time coordination, document upload, general-purpose coding runtime or backend persistence.

## Later acceptance criteria
- Faculty can prepare and alter a real session with substantially less effort than the prior routine.
- Mobile users can complete conceptual activities and access equivalent coding opportunities.
- A cancelled class recalculates remaining capacity without dropping required scope.
- Tutoring and tool permissions are enforced by the backend. Independent assessment does not call the tutoring engine.
- Separate student records, provider credentials, consent and access control; no student data in source repo.
- Record observable evidence, uncertainty, and faculty-confirmed academic decisions separately.
- Validate with synthetic data, a few consenting students, then concurrent-load tests before 90-student sections.
