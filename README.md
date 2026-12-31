# ClassroomOS

Human-controlled, agent-powered active learning for physical classrooms.

**Mission:** reduce faculty preparation and administration, increase meaningful student activity, preserve educator authority.

## Faculty workspace

With a pilot account, save a calendar or lesson in one browser and open the same account on another device. Each successful save advances the workspace version. Refresh an open tab to get changes from another device. If a save conflicts, copy unsaved edits before reloading. A workspace has a 4 MiB request limit. The anonymous demo still saves only in the current browser.

**Moving existing plans:** Open the original browser first, before saving anything on the new account workspace. When the account has no saved workspace, choose **Import browser plans** to copy the local plans, including private notes. This is optional and leaves the old browser copy intact. There is no automatic merge of divergent browser copies.

**Teaching another section:** Add a date on the destination section’s calendar. Open that unplanned date in Session studio, expand **Reuse a saved lesson**, select the source, and choose **Copy into draft**. Review resources, activities and timing, then save or approve. Completed coverage is never copied. For a Stacks class, build a hands-on lesson package and select the Stack ADT trace for guided practice. The built-in template uses a text editor’s Undo action.

Today shows the next eligible session, saved lesson sequence, later dates and coverage for the active course and section. Open classroom uses the approved snapshot and retains the existing active-room rule. Preview slides opens the lesson deck. The live Projector button shows just the public text of the released step in a full-window dialog. Exit the dialog before advancing. Help requests and the faculty practice tools stay in the teaching console. Use a separate display for private controls.
 
The workspace uses CSS and a checked-in subset of Tailwind utilities. Run `npm run build:css` to regenerate them after changing utility classes (requires npm registry access). The browser workflow builds the utilities before exercising the UI. No frontend framework or network dependency at runtime.

## Faculty Teaching Studio · 4B

In Session Studio, select one or two topics and choose mixed devices, paper or Python. **Build lesson package** works without a provider. Some topics have worked examples and others provide scaffolds to complete. Edit each example, activity, assignment and exit ticket. Use **Review draft slides** before approval. Check every public field for answers or private content. The duplicate check catches complete normalized guide entries of at least 16 characters and can miss excerpts or paraphrases.

After approval, download the public slides as a standalone HTML file for offline use. Interactive demos appear as labels in the file. Use the app projector for interactive practice.

### Optional OpenAI drafting for the authenticated CSE-2004 pilot

Keep disabled for free rehearsals. Before enabling on PostgreSQL, apply [the quota migration](supabase/migrations/20261226000300_faculty_ai_quota.sql). SQLite creates its table on startup. Configure both `CLASSROOM_OPENAI_KEY` and `CLASSROOM_AI_MAX_CALLS` (integer 1–100) only on the server and restart. Never put keys in lesson content, the browser or Git.

Faculty must confirm each request. The server sends selected syllabus topic IDs and titles, duration, pedagogy, autonomy and format instructions. It excludes free-text notes, course files and student records. Each confirmed valid attempt reserves one persistent slot per faculty account, including failures and timeouts. There is no automatic reset, retry or fallback. The limit counts requests, with up to 3,400 output tokens each. Set spending controls separately before using a paid provider. Review model drafts for correctness and privacy before approval.

## Guided setup and timetable

On first sign-in, choose the DSA template or create a course. For a custom course, choose a syllabus file, import a public URL or enter topics manually. Continue and Back save checkpoints to your account. Save for later stores the current step, including partially completed fields.

Set a semester and sections. Enter the academic date range and holidays once (YYYY-MM-DD, one per line or single-column CSV). Pick weekdays and an optional usual start time for each section. Check the preview counts before continuing. To defer scheduling, leave the date range, holidays and weekdays blank. Set your teaching preferences and finish. Choosing an assistant records a preference. Authorize it separately for a lesson.

On **Academic calendar**, choose the section first. Add a new date or select a class to move with its materials. One class per date per section is supported. Cancel class keeps the lesson available to restore. Completed lessons stay fixed. Weekly generation adds dates to the review list. Review before saving, especially when changing a recurring timetable. Holidays affect generation, and previously saved dates remain until explicitly changed.

## Importing a custom syllabus

Choose **Create my own course** during onboarding or **Create another course** in Course setup. Use a searchable PDF (up to 60 pages), a Word .docx file, or plain text. The size limit is 8 MB. Convert legacy .doc files first and run OCR on scanned documents. Text can also use the existing Module | Topic | minutes format.

Authenticated faculty can choose **Import URL** for a public HTTPS page or document. The server fetches it without browser cookies. Do not enter private or signed links. Only public IPv4 destinations on the standard HTTPS port are supported. Links behind logins or pages that need JavaScript may require downloading a file first.

File contents are parsed in the browser using PDF.js (Apache-2.0) and fflate (MIT). No AI provider is called. Only the edited syllabus text, reference URL and course settings are stored with setup progress. Extraction uses headings and lists to suggest an outline. Durations default to 45 minutes when no supported timing is recognized. Check headings, topic boundaries and estimates before continuing. The built-in DSA template retains its own course code and live-class integrations.

## Editing the syllabus

Choose the DSA template and open **Preview and edit DSA syllabus** during setup. After setup use **Syllabus coverage → Edit syllabus** for DSA or custom courses. Reorder modules or topics, rename unused topics and set estimates in minutes. Module time totals update automatically. New topics start as optional. Clear Optional before freezing to make a topic required.

Freezing is optional and permanent for the required part of that course. You can still add optional topics or whole supplementary modules. Saved plans and coverage in any section protect referenced topics from removal or renaming. Optional topics are available in Session studio but excluded from automatic lesson suggestions, required coverage and remaining workload.

The faculty live control opens a separate DSA syllabus editor. Save additions there without changing the running lesson. Select them manually in a later lesson. Section planning shares the edited DSA topic list, including optional topics, with the authorized assistant. Keep personal information out of titles and refresh any old planning grant after changes.

## Faculty trial with one DSA class

1. Use the DSA template during guided setup. Returning faculty can edit preferences in **Course setup**. Enter the semester, number of sections, optional labels and expected size. Add a teaching date to the selected section. Save the semester. Use the calendar for additional dates. Each section retains its own coverage. Sections beyond A–C are for faculty preparation and presentation only.
2. On **Today**, use **Prepare lesson** to work manually. For conversational planning on the authenticated pilot, expand **Plan with Claude or ChatGPT**. Select an empty upcoming date and classroom format. Leave personal notes unchecked unless you want to share your teaching preferences. Never include student information.
3. Choose **Share section plan** and authorize the displayed MCP endpoint in the same browser profile. Reconnect and refresh tools when switching modes. The assistant can read the section letter, up to 12 upcoming and four completed class dates and their topic IDs, the target date, DSA syllabus, recorded coverage and teaching settings. It cannot read existing lesson text or rosters.
4. Try “Call get_next_class. What should we teach next? Discuss two topics with me, then use get_lesson_brief for slides, examples, hands-on activities and exit questions. Wait for my approval before using save_lesson_draft.” Ask it to save when ready. The grant permits one private draft on the selected date. Any intervening workspace save requires sharing again.
5. Choose **Check and open draft** on Today. Review, edit and approve separately. Saved drafts persist through sign-out and the 30-minute connection expiry. Reopen them from **All classes**. Drafts contain structured slide content, not uploaded binary slide decks.

## Single-lesson assistant connector · 4D pilot

The authenticated DSA pilot exposes a remote MCP endpoint at `/mcp`. Use a single server replica and a public HTTPS origin for hosted assistants. The local demo has no connector. No provider key is required for this workflow. Assistant plan availability, tool permissions and usage limits still apply.

1. In Session Studio select one or two topics, choose classroom resources and open **Connect an AI assistant (MCP)**. Select **Share lesson brief**. Confirm to save your current work as a private draft before sharing. If the lesson is already approved, sharing leaves the approved lesson unchanged and does not save edits. Sharing replaces any previous exchange in this sign-in.
2. In a compatible assistant, add the displayed URL as a Streamable HTTP MCP server with OAuth. Use the same browser profile to review the provider and lesson. Only approve a connection you initiated. Never paste passwords or tokens into chat.
3. Ask the assistant to “Call get_lesson_brief, design a hands-on activity for each topic, then submit the complete package with propose_lesson.” If a tool is unavailable, use the manual brief and JSON import in the same studio.
4. Return to the same section, date and settings and select **Check for draft**. Confirm to save the proposal as a private draft for an unpublished lesson. For an already approved lesson the proposal stays in the editor until you approve the changes. Inspect all public and private fields. Select **Approve session** and wait for **Saved · approved** to verify publication. Authorizing a connection alone never saves a proposal or publishes a lesson. **Stop sharing** removes the pending copy without changing editor content.

In single-lesson mode the assistant receives the selected CSE-2004 topic IDs and titles, including faculty additions, course, duration, language, classroom format, pedagogy and guidance. It receives no section, date, calendar, notes, free-text preferences, student data or existing lessons. Responses are untrusted. Only one matching proposal is accepted per connection. Replacing a brief, signing out, stopping sharing, restarting the server or reaching 30 minutes ends access. No refresh token is issued. Reauthorize for the next brief. Revocation cannot erase content already sent to another service.

This pilot accepts public clients with authorization code and S256 PKCE. Registration maps a single allowlisted callback to a fixed public client ID. Supported pairs are `classroomos-claude` with `https://claude.ai/api/mcp/auth_callback` and `classroomos-chatgpt` with `https://chatgpt.com/connector_platform_oauth_redirect`. Alternate callbacks and secret-based clients are unsupported. The endpoint implements JSON responses over HTTP POST only. Local SDK and browser simulations do not establish compatibility with every hosted plan. Test with synthetic lessons before institutional use.

## Editable PowerPoint and visual walkthroughs · 4C

Run `npm ci` before starting the server. After approval choose **Download PowerPoint** in Session Studio. The browser uses the locally served PptxGenJS 4.0.1 bundle with JSZip under their MIT licenses. No slide content is sent to a conversion service. Only the last approved public lesson is exported. Long decks over 200 slides require shortening or HTML export. Check line wrapping and fonts before presenting. Guided demos are labels in both downloads.

Hands-on ADT and Stacks templates add a visual walkthrough to draft review, the projector and both downloads. Editing a topic’s built-in concept notes removes that diagram. ADT pairs trace a stack contract and Stacks pairs simulate an editor with Undo. The local 90-client rehearsal exercises both practice rounds and independent checks with synthetic self-reports. It does not assess correctness.

## PostgreSQL and hosted rehearsal
See [cloud pilot setup](docs/CLOUD-PILOT.md) for the opt-in Railway and Supabase configuration. Run `npm run cohort -- 52157` for a local 90-client rehearsal. Use synthetic accounts only.

## v0.8 · Local DSA account pilot

Use Node 22.13+ or 24 for built-in SQLite. From the project root, run:

```sh
npm run bootstrap
npm run pilot
```

Run bootstrap only once per database. Save the generated teacher login privately. Open http://localhost:3100, sign in, and choose **Roster**. Create a made-up username in A, B or C and save its generated password before dismissing it. Open the same address in a **separate browser profile** for the learner. Cookies are shared between tabs. Use synthetic data only.

In the faculty profile, approve a DSA lesson package in Session Studio, launch the live room and share its code. Only the matching section can join. Release practice and submit a learner report. Open Roster to review the latest report per step. Restarting the server clears rooms but keeps accounts, section assignments and reports. The roster shows the 100 most recently updated entries. This pilot supports one faculty account and one DSA section per student. Planning is stored per faculty account in the pilot database. Custom courses remain available for planning only.

The default database is `data/private/pilot.sqlite` (ignored by Git). To start a separate test database, use a different CLASSROOM_DB path outside public source folders for both commands. No password recovery, institutional identity, real-student deployment, campus network access, or retention automation yet. AI drafting is off by default. The faculty can see initial synthetic credentials. Do not reuse these passwords.

## Anonymous demo (v0.7 workflow)

A responsive browser prototype for CSE-2004 (Data Structures and Algorithms). Try recurring teaching dates with holiday exclusions, date-list import, reusable resource references, cancellation-aware capacity, syllabus-backed lesson templates, saved drafts, faculty approval, actual coverage, and a student preview.

```sh
npm test
npm start
```

Open http://localhost:3000 on the development computer. Node.js 22.13+ is required for the full test suite and account pilot. The development server binds to loopback only.

### Try the workflow

1. Open Academic calendar; choose term dates, teaching weekdays and excluded holidays, generate dates for review, or import a single-column CSV/text file with YYYY-MM-DD dates. Add reusable resource references and save. Generation/import merges with existing dates, while the final date list remains editable.
2. Cancel an upcoming class and review the remaining capacity.
3. Open Session Studio, select a date and topics (try ADT and arrays), and choose Build lesson package. Review per-topic slide outlines, examples, activities, practice, exit questions and faculty-only review notes. Adjust the proposed explain/activity sequence and confirm before approval. Optional: expand Use your own AI assistant, prepare and review the brief, copy it into an authorized assistant, then paste the returned JSON. No account connection is established. Existing session-wide templates work without a package. Save a private draft or explicitly approve for student preview.
4. Select optional stack ADT, array insertion, array coding lab (arrays topic), and complexity growth lab (analysis topic) in Session Studio for matching topics before approval. The coding lab is a constrained four-line Python-style teaching interpreter; it accepts only its documented operations, not arbitrary Python. Predict, edit, run public examples and compare output. The complexity lab compares model operation counts at n and 2n; predict before revealing the bars/counts. Present approved lesson opens the local projector view; use Previous/Next or arrow keys and Exit/Esc. Student preview includes the approved activities only. Predict, reveal, explain and reset without an account or saved grade. An approved queue lesson still has the earlier sample exercise.
5. In Session Studio, choose Open live classroom demo on a saved approved package. Copy the room code to the student join page in a separate browser context on the same computer. Start, release each explain/practice step, pause/resume, and end the room. Students can use the approved practice tools, explicitly report working/help/finished and independently attempt exit questions. The temporary faculty dashboard highlights help requests; reports are not grades or verified attendance. Return to an existing room from the same faculty tab; end it before launching another.
6. Return to Session Studio and record actual coverage. Verify the pending syllabus changes.
7. Switch sections to see independent state.

This prototype uses browser-local storage and deterministic rules. Lesson templates are not AI-generated. The learner contract is an internal, versioned boundary for a future LearnHarness adapter, not a working integration. The anonymous demo needs no account or external provider. PDF/calendar-file extraction, automated model-powered preparation, provider configuration, broader interactive simulations and isolated general-purpose execution remain pending. The manual AI import is untrusted text reviewed by faculty; no data is transmitted automatically. Faculty-only fields are excluded from the student view but the browser storage is not a security boundary. The new loopback-only server supports temporary multi-client demonstration rooms, not real classroom deployment. Room creation is unauthenticated; random role tokens restrict room actions, not institutional identity. No LAN access, durable persistence, enrollment, AI tutor, secure assessment platform or general-purpose code runner. Room expiry (4 hours) or server restart clears all temporary reports; learners may rejoin with a new anonymous label after leaving. The limited teaching interpreter is deliberately not a Python/C/C++ runtime. Do not enter real student identifiers, private course files, secrets, or research data. The repository is public; keep private material outside it.

## Architecture and roadmap

- [Agreed product vision](docs/PRODUCT-VISION.md)
- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Milestones](docs/ROADMAP.md)
- [Integration evaluation](docs/INTEGRATIONS.md)
- [Teaching principles](docs/PEDAGOGY.md)
- [Course scope](src/curriculum.mjs), mapped from the [public CSE-2004 syllabus](https://iiitbhopal.ac.in/Document/ss/CSE-2004.html)

Third-party projects are candidates, not bundled dependencies. Review applicable source, content, and provider terms before reuse or deployment. A project-wide license decision is pending that audit.

### Browser QA (optional development tooling)

Install runtime dependencies with `npm ci`. For desktop (1440×900) and mobile (390×844) browser smoke tests, install Playwright only in your development environment:

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
node scripts/browser-qa.cjs
```

The test launches a local server, uses synthetic course data, checks the calendar/draft/approval/quiz/cancellation, faculty-studio import, prediction labs and projector workflow and horizontal overflow, and saves PNG screenshots and a JSON report in ignored `qa-artifacts/`. The GitHub Actions Browser QA workflow also uploads these artifacts. Actual visual review of the screenshots is separate from automated checks. No real student records, provider credentials or external AI calls are required. The Node test suite includes 30 concurrent synthetic HTTP clients testing release, reporting, pause, reconnection and end. Browser QA uses independent faculty/student browser contexts, not real students.

### Class recap for DSA faculty

Open **Class recap** from Today for your section or from Roster. Choose a section and room, then select a reported step. The newest room by report time appears first. The first step with a help request opens by default. Select a status to filter usernames and select it again to show all. Refresh to pick up new reports.

The pilot stores only the latest self-report per student per room step. Recap reads the full selected room independently of the 100-entry roster feed. Rooms and steps with no reports are omitted. No report is relative to the current roster, which may have changed since class. Self-reports cannot verify attendance, correctness or mastery. The single-faculty pilot uses synthetic accounts only.
