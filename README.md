# Unify

**Your student life navigator in Finland.**

Unify brings finding work and navigating everyday student life into one place. It is built around two existing interfaces: **UnifyJobs**, for discovering work, and **UnifyAI**, for asking practical questions about life in Finland. A wider set of community services is presented as previews for future development.

This repository preserves the browser interfaces and public workflow documentation during a planned server relocation. Live API implementations, credentials, database exports, logs, and host configuration are deliberately kept outside GitHub.

## Start here

- [UnifyJobs](https://unifyjobs.ghanti.org/): the existing hosted jobs address.
- [UnifyAI](https://unify.ghanti.org/): the existing hosted assistant address.

These are the addresses configured in the exported interfaces. Availability has not been independently checked during this repository import and may change during the server move.

## Services at a glance

| Service | What it helps with | Status in the current interface |
| --- | --- | --- |
| UnifyJobs | Discovering English-friendly work in Finland | Implemented interface; requires its live service |
| UnifyAI | Questions about student life and practical next steps | Implemented interface; requires its live service |
| Housing Help | Student accommodation and settling in | Planned service preview; AI guidance topic available |
| Student Forums | Questions, experiences, and student connections | Planned service preview; AI guidance topic available |
| Buy & Sell | Second-hand student essentials | Planned service preview; AI guidance topic available |
| Clubs & Activities | Sports, hobbies, and extracurricular groups | Planned service preview; AI guidance topic available |
| Freecycle | Giving away and finding useful free items | Planned service preview; AI guidance topic available |
| Student Rentals | Borrowing or renting occasional-use equipment | Planned service preview; AI guidance topic available |
| Student Health | Finding an appropriate healthcare service | Planned service preview; AI guidance topic available |
| Travel & Transport | Student discounts and affordable travel | AI guidance topic |
| Everyday integration | Practical questions about settling into Finland | AI guidance topic |

A guidance topic lets someone ask the assistant about a subject. It does not mean Unify already operates a housing marketplace, forum, booking system, or healthcare service.

## UnifyJobs: find your next opportunity

UnifyJobs helps students explore work with English listed as a working language. The interface accommodates practical and service work, gigs, temporary and seasonal work, internships, and graduate opportunities when those listings are available.

### What you can do

- Search titles, employers, and job descriptions by keyword.
- Filter opportunities by location and work interests.
- Sort by newest discovered or earliest deadline.
- Switch to recent opportunities discovered within the last seven days.
- Read job details and check when a listing was last checked.
- Browse results across pages, with ten opportunities per page.
- Save jobs with the heart button and revisit them in the saved view.
- Open the original Työmarkkinatori advert to check requirements and apply.
- Open UnifyAI from the jobs interface for guidance.

### Understand the results

Listings distinguish English-listed roles from roles that also mention other language requirements. Read the original advert before applying: a language label is a discovery aid, not a guarantee of eligibility or suitability. Available opportunities depend on the latest successful collection.

Saved jobs are stored in the current browser. They do not automatically sync between devices or browsers, and clearing browser storage can remove them. A saved opportunity may remain visible after it leaves the current results.

### A typical visit

1. Search for a role or choose a location.
2. Narrow the results by work interests.
3. Open a listing and check its requirements and deadline.
4. Save useful opportunities for later.
5. Follow the original advert to apply through the source site.

UnifyJobs helps with discovery; applications take place through the original advert.

## UnifyAI: ask about student life

UnifyAI provides a conversational starting point for navigating studying and living in Finland. Its interface includes suggested topic buttons, conversation history within the interaction, and browser speech features where supported.

You can ask about:

- **Jobs and gigs:** ways to look for English-friendly work and prepare your next steps.
- **Housing:** student accommodation, deposits, rental agreements, and settling in.
- **Student communities:** finding forums, meeting people, and sharing experiences.
- **Buying, selling, and sharing:** finding second-hand essentials, free items, and equipment.
- **Clubs and activities:** finding people for sports, hobbies, and group activities.
- **Healthcare navigation:** finding the appropriate student or public service.
- **Travel and transport:** affordable travel and student discount options.
- **Everyday integration:** questions about practical tasks such as tax cards and settling into Finland.

For example, try “How can I find English-friendly part-time work in Finland?” or “What should I check before signing a student rental agreement?”

The assistant is available through its own page and from the UnifyJobs assistant panel. Responses depend on the separately managed live service. Check current requirements with the relevant official service before making important decisions; assistant output can be incomplete or out of date.

## Community services being developed

The jobs page includes previews of the following services. Selecting a preview explains the idea; listings, groups, messages, and bookings for these services are not implemented in the exported interface.

### Housing Help

Housing guidance, settling-in checklists, and help understanding student accommodation. The intended focus is helping students find their footing and understand the rental process.

### Student Forums

A place for student questions, local tips, and conversations with others navigating similar experiences.

### Buy & Sell

A proposed student marketplace for second-hand essentials, including books, furniture, and everyday items.

### Clubs & Activities

A way to find or form groups for football, badminton, gym sessions, hobbies, and other extracurricular activities.

### Freecycle

A space for passing on useful items for free and finding things other students no longer need.

### Student Rentals

A proposed way to rent or borrow equipment needed occasionally, such as tools, sports gear, and moving equipment.

### Student Health

Guidance for understanding where to start when looking for student healthcare and appropriate support in Finland. No appointments or clinical services are provided by the current interface.

## What this repository includes

| Location | Contents |
| --- | --- |
| `unifyjobs.ghanti.org/unifyjobs.ghanti.org/` | Jobs HTML, JavaScript, styles, and browser hosting flag |
| `unify.ghanti.org/unify.ghanti.org/index.html` | Assistant interface and its browser interaction code |
| `docs/workflows.md` | General overview of the two service flows |
| `docs/migration.md` | General checklist for moving to a replacement server |
| `docs/development.md` | Local editing, checking, committing, and publishing process |
| `.gitignore` | Rules limiting publication to reviewed frontend assets and documentation |

The original export directory structure is preserved to make the source files easy to match with the local copies.

## Running and development scope

The interfaces use HTML, CSS, and browser JavaScript. They depend on separately managed backend services for live jobs and AI responses. Opening the HTML files alone is not a complete working installation, and this repository does not include a one-command backend setup.

Jobs collection and scheduling must be recovered and verified separately during migration. The interface's collection message does not establish that a scheduler is active. No automated deployment or collection workflow is enabled here.

For development, make focused local changes, review the exact files being staged, run relevant checks, and use separate meaningful commits. API code and sensitive configuration remain local until a later explicitly reviewed iteration.

## Documentation

- [Application workflows](docs/workflows.md)
- [Server migration plan](docs/migration.md)
- [Development and publishing](docs/development.md)

## Verification of this import

The jobs JavaScript, hosting flag, and assistant inline script passed JavaScript syntax checks. The selected frontend assets were checked for common credential patterns, and ignore rules were checked against private API/configuration files, logs, and the database backup.

Live API calls, database restoration, scheduled collection, and end-to-end deployment were not tested as part of this frontend import.