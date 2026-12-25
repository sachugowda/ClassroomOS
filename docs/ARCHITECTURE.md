# Architecture decision record — initial design

## Decision
Start with a local, dependency-free prototype so faculty can test the workflow immediately. Evolve toward a TypeScript modular monolith and PostgreSQL when validating multi-user integration. Use a separate hardened code execution service. No premature microservices.

## Logical modules
- Course / Curriculum: versioned official scope, outcomes and prerequisite relationships. Faculty verifies parsed topics.
- Academic planning: section calendars, cancellations, capacity, estimated duration, reorderable backlog. Deterministic solver/heuristics with optional LLM recommendations. Report infeasible coverage explicitly.
- Session orchestration: editable draft -> approved -> live -> completed, with cancellation, policy revisions and audit. Current prototype supports draft/approved/completed and calendar cancellation only.
- Faculty assistant: document ingestion, lesson drafts, reusable activity selection, assessment drafts, rescheduling recommendations. Human approves.
- Tutor adapter: per-learner LearnHarness instance/context, approved lesson contract, policy checks, authorized provider routes. Verify upstream integration and isolation before real deployment.
- Tool registry: approved tool manifests, validated arguments, activity lifecycle, controlled result events. Use OpenDSA where suitable, Monaco editor and isolated Judge0 service as candidates.
- Evidence: immutable observation events with objective, rubric, source, timestamp, trust/provenance and optional learner identifiers kept out of Git. Separate evidence, instructor-confirmed progress, mastery hypotheses and official grades.

## Data model for future persistence
Course, Module, Topic, Prerequisite, CourseSection, Enrollment, CalendarEvent, Material, SessionDraft, PublishedSessionVersion, ActivityDefinition, ToolPolicy, LearnerSession, Attempt, EvidenceEvent, CoverageRecord, InterventionRequest, ProviderEntitlement. Include tenant/section/user boundaries, audit logs and retention policy; no raw student identities in prompts unless specifically necessary and authorized.

## Security and deployment gates
Role-based access, server-side session permission checks, bounded concurrency, isolation of learner state, protected credentials, quotas and fail-closed assessment mode. Untrusted code must run outside the main app with CPU, memory, time and network restrictions. Use synthetic data until institutional approval and privacy safeguards. Course coverage is not mastery. Network serving is not enabled in the local prototype.

## Current code
- src/curriculum.mjs: paraphrased course map, estimated durations.
- src/planner.mjs: pure calendar, coverage and approval functions.
- src/preparation.mjs: date-only term expansion, strict date-list parsing, deterministic lesson scaffolds and versioned approved-session handoff (no network).
- src/app.mjs: local browser workflow with per-section state and saved drafts.
- scripts/serve.mjs: loopback-only static dev server.

Prototype estimates assume fixed introduction and assessment reserves, not optimal scheduling. A partial topic is provisionally estimated at half its original time. These need faculty calibration, explicit dependencies and scheduling validation.

## Faculty preparation boundary (v0.2)
The faculty selects scope and language; the preparer returns editable text fields only. It cannot change timing, topic scope, approval, policy or grades. A future authorized AI adapter can produce the same fields, with server-side credentials, input validation, spending and tenant controls, and explicit failure reporting. No provider is connected. Dates and holiday exclusions are explicit; generation merges into an editable list rather than overwriting planned dates. Only approved, non-cancelled sessions produce the learner contract. The UI preserves saved edits, commits browser state only after successful localStorage writes, and permits explicit discard of unapproved drafts. Independent assessment declares tutor disabled; no server enforcement exists yet. The versioned contract is an internal boundary, not a verified LearnHarness SDK.

## Course and pedagogy boundary (v0.3)
See [Product vision](PRODUCT-VISION.md) for live orchestration and semester-wide evidence design. The local prototype preserves the v1 DSA browser storage A/B/C records and adds custom course records with isolated A/B/C sections. Scope is passed explicitly into the planner and preparer. Course profiles guide template text; free-text teaching preferences are displayed for faculty review, not interpreted by a model. Course type controls coding versus applied assignment. Syllabus import is strict structured text, reviewed by faculty; no PDF ingestion, syllabus edits/versioning, general section creation, login or real-time session. Configuration edits never silently rewrite saved plans.

## Faculty teaching studio (v0.4)
`src/faculty-studio.mjs` defines the v1 lesson package (distinct approved scope, 1–8 topics, eight bounded plain-text fields per topic, source flag). Local templates and manually pasted model output converge through the same validator. The manual brief includes course title, selected topics, profile, language and duration; faculty explicitly copies it into their own authorized assistant. No provider SDK, login, automatic upload, external calls, cost or execution. The import allowlist discards unknown properties and cannot alter timing, permissions or approval. The deterministic agenda proposes explain/activity pairs plus an independent exit check while retaining editable timings. Imported content is untrusted and requires faculty accuracy review. Curated ADT/array/queue templates are initial examples; other topics are generic scaffolds, not complete lesson plans. The learner contract emits the topic artifacts through a public-field allowlist, never faculty notes or expected evidence. LocalStorage is not a confidentiality boundary; authenticated backend separation is required before using real confidential materials. Text outlines are not PPTX files; automated provider adapters, animation tools and presentation export remain pending.

## First active learning slice (v0.5)
`activities.mjs` is a small fixed practice registry, not an arbitrary code execution tool. Faculty opts in by tool ID and approval validates topic alignment. `teaching-ui.mjs` renders predictions and deterministic feedback with local, transient state; reset on view/course/section/date change. `projector.mjs` converts the approved public package into bounded text slides, practice demos and final independent exit questions. The projector and student preview do not share progress; no live release, backend/session authentication, recorded evidence, grades or PPTX file. The v2 learner contract uses the package as the exclusive content source when present (drops stale fallback fields) and includes course/section context from the UI; identifiers are not authorization. Legacy non-package plans keep fallback fields. DSA tool identifiers are validated against approved topics. Guided/structured/independent preferences affect newly generated faculty teaching notes, not tutor enforcement. No confidential records should be entered in local browser storage.

## Bounded DSA coding and complexity labs (v0.6)
`dsa-labs.mjs` parses a four-line Python-style array accumulator grammar as data and interprets only bounded int initialization, a loop over a bounded array, one permitted addition/subtraction update, and a result observation. No dynamic execution, imports, files, network, runtime provider, or arbitrary loops. The first run requires an integer prediction and exposes four synthetic public examples, edge cases and a trace; prediction consistency and example correctness are separate. This is not general Python, C or C++ execution; full execution requires a separately audited isolation service. The growth lab uses exact count models (unit known-index access, n visits, n² ordered pairs, floor-halving until zero) and asks for predictions before comparing n and 2n. Counts are not wall-clock timings or mastery. Each bar pair uses a per-model relative scale. Both lab IDs are explicit faculty choices with scope validation, available in student preview and the approved public projector. Input, feedback and traces remain transient; edits invalidate displayed results. No real student records, grades, persisted learning evidence or AI calls.
