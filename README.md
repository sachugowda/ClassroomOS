# ClassroomOS

Human-controlled, agent-powered active learning for physical classrooms.

**Mission:** reduce faculty preparation and administration, increase meaningful student activity, preserve educator authority.

## First milestone: local faculty workflow (v0.1)

A dependency-free, responsive browser prototype for CSE-2004 (Data Structures and Algorithms). Try separate section calendars, cancellation-aware capacity, syllabus-backed session suggestions, editable activities, faculty approval, actual coverage, and a student preview.

```sh
npm test
npm start
```

Open http://localhost:3000 on the development computer. Node.js 20+ is required. The development server binds to loopback only.

### Try the workflow

1. Open Academic calendar, enter actual class dates or fill example dates, and save.
2. Cancel an upcoming class and review the remaining capacity.
3. Open Session Studio, select a date, review and edit the draft, and approve it.
4. Open Student preview to see the approved objectives and sample interactive exercise.
5. Return to Session Studio and record actual coverage. Verify the pending syllabus changes.
6. Switch sections to see independent state.

This prototype uses browser-local storage and deterministic rules. It is **not** a live multi-user classroom, an AI tutor, a secure assessment platform, or an actual code runner. Do not enter real student identifiers, private course files, secrets, or research data. The repository is public; keep private material outside it.

## Architecture and roadmap

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Milestones](docs/ROADMAP.md)
- [Integration evaluation](docs/INTEGRATIONS.md)
- [Teaching principles](docs/PEDAGOGY.md)
- [Course scope](src/curriculum.mjs), mapped from the [public CSE-2004 syllabus](https://iiitbhopal.ac.in/Document/ss/CSE-2004.html)

Third-party projects are candidates, not bundled dependencies. Review applicable source, content, and provider terms before reuse or deployment. A project-wide license decision is pending that audit.
