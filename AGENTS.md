# Development instructions

- Read docs/PRD.md, docs/ARCHITECTURE.md, docs/PEDAGOGY.md and docs/ROADMAP.md before changing product behavior.
- Prioritize physical classroom teaching, low faculty workload, mobile-first student learning, accessible interfaces and honest evidence.
- Faculty controls the curriculum, objectives, policies and academic decisions. Never equate coverage, chat activity or an unverified model opinion with mastery.
- Do not hardcode a fixed lecture count. Maintain section-specific calendars and syllabus backlogs; missed classes never silently delete required topics.
- Reuse upstream projects through explicit, documented interfaces only after license, maintenance, security and suitability checks. LearnHarness is the primary candidate, not a generic-chatbot substitute.
- Keep deterministic scheduling, scoring and permissions outside prompts. Provider calls must use authorized access, per-user/tenant isolation, explicit spending limits and no hidden billing fallback.
- Never commit secrets, student records or non-public research materials. Use synthetic data in tests. No external network access or arbitrary execution for untrusted student code.
- Keep integrations optional until validated; clearly label prototypes. Don't fabricate AI outputs, mastery scores or live activity.
- Run npm test and inspect changed files before proposing changes. Work in branches and draft PRs.
