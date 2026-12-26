# Roadmap — locked product baseline

See [Product vision](PRODUCT-VISION.md) for the agreed product and orchestration architecture. Delivery numbering replaces earlier internal M0–M4 labels.

## Milestone 1 — foundation (merged)
- [x] Public DSA scope, per-section calendars, cancellation-aware planning, explicit approval and coverage.
## Milestone 2 — faculty preparation (merged)
- [x] Recurring teaching dates, date-list import, editable lesson templates, draft storage, reusable resource references.
- [x] Versioned approved-session handoff placeholder; desktop/mobile browser QA and automatic screenshot workflow.
## Milestone 3A — course setup and pedagogy (merged)
- [x] Local custom course creation, faculty-confirmed text syllabus, course switching and independent per-section state.
- [x] Course-specific teaching profile and guidance selection, local pedagogy-aware templates.
- [ ] Faculty verification of real calendar, PDF/doc extraction, syllabus corrections/versioning and flexible section setup.
## Milestone 3B — Faculty Agent and lesson packages (first slice merged)
- [x] First orchestration boundary: validated topic-level artifact package, deterministic explain/activity agenda, local templates, manual authorized AI brief/import, faculty editing and approval, explicit public projection.
- [ ] Automated authorized model provider adapters, bounded server-side skill registry, verified resource ingestion, rich presentation/slide export, audit and revision history.
- [ ] Faculty usability and accuracy review using the first DSA class.
## Milestone 3C — reusable active-learning tools (prototype merged)
- [x] Local projector-ready approved lesson package; text slides, visible controls and keyboard navigation. No PPTX export yet.
- [x] Explicit faculty opt-in for DSA stack ADT and array insertion traces; predict, reveal, explain, reset; mobile and paper alternatives; no saved scores.
- [x] Issue #6 prototype follow-ups: v2 scope-safe handoff, course/section context from UI, guidance-aware teaching notes.
- [x] Bounded Python-style array accumulator coding lab with predictions, syntax errors and public cases; exact operation-count growth comparison with n/2n predictions. Both require faculty opt-in and reset locally.
- [ ] Activity evidence contract, upstream tool audit and isolated general-purpose execution service. Test with faculty before classroom deployment.
## Milestone 3D — first live classroom slice
- [x] Local in-memory, loopback-only room server, approved package snapshot, faculty release/pause/resume/end, temporary anonymous learner tokens, polling/reconnect and explicit progress reports. 30 concurrent synthetic HTTP clients test isolation and release/report lifecycle; not an institutional pilot.
- [ ] Authenticated backend, section membership, server-side release/pause/advance state machine, real-time reconnect and student preview of approved materials.
- Two topics and two activities, faculty controls, safe assessment mode.
## Milestone 4 — LearnHarness tutor
- Pin and audit source, license, SDK/provider compatibility, isolated learner context, approved scope and tool policy, evidence event mapping. No generic chatbot substitution.
## Milestone 5 — continuous learning and assessment
- Homework/labs/projects; evidence-based faculty dashboard and intervention suggestions; question bank, papers, solutions, rubrics and secure exam boundary.
- Isolated coding service, official grading human-controlled.
## Milestone 6 — classroom pilot
- Synthetic load and security testing, institution-approved small pilot, then 90-student section load validation. Measure real learning, faculty time, accessibility and cost. Report negative results honestly.

## v0.8 · Local DSA account pilot
Separate pilot process on loopback port 3100. Node 22.13+ SQLite stores one bootstrap faculty account, synthetic students, A/B/C membership, hashed session identifiers and latest self-reports per room/step/username. Passwords use salted scrypt and sessions expire after eight hours. Sign-in limits are 180 attempts per minute per process and six per username. Faculty creates student credentials. Pilot rooms require both an authenticated user and a matching room token, with section checks and deduplicated rejoining. The anonymous demo on port 3000 stays independent. Lesson approval remains browser-local and rooms remain ephemeral. Real institution identity, roster changes, password recovery, hosted validation, privacy and retention controls and 90-device testing remain pending.
