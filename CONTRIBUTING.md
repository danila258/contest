# Contributing

## Before starting a task

Run the project using the [README](README.md). Describe the user role, the screen, the steps to take and the expected outcome. For a bug, include what actually happened and how to reproduce it. For example, if a bank selector looks wrong, record whether you opened the assignment form from a subject or from the assignment list, and at what viewport width you saw the issue.

Link the relevant section of the [requirements](docs/requirements.md). If the change depends on an open question under “Последующие доработки” (follow-up items), cite its number. Once the team agrees on a rule, update the requirement and its acceptance scenario together. For a visual change, find a comparable screen in the [frontend guide](docs/development.md).

## Trunk-based development

The team uses a single branch, `master`, for all work, including AI-assisted changes. Start from a clean checkout with `git switch master` and `git pull --ff-only origin master`. Run `git submodule update --init --recursive` after pulling a new skill revision. Use a separate clone on `master` for each parallel session.

Keep each commit small enough to review and verify independently. Run the checks below, commit on `master`, and push with `git push origin master`. If another contributor has pushed first, run `git pull --rebase origin master`, resolve any conflicts, repeat the affected checks, and push normally. Preserve the published history.

## Commit messages

Give every commit a short English subject line in the imperative mood. Leave a blank line, then add one or two sentences explaining why the change was needed and what it achieves. Include a detail that someone reading the history would otherwise have to infer from the diff.

```text
Stabilize subject filter width

Long subject names hid the semester and academic year in the toolbar.
Cap the field at 32rem and wrap the label on narrow screens so both remain visible.
```

## Find the relevant code

| Workflow | Entry point | Related code |
| --- | --- | --- |
| Navigation, roles and browser storage | [main.jsx](src/main.jsx) | [Sign-in](src/LoginPage.jsx), [navigation](src/WorkspaceNavigation.jsx) |
| Create an assignment and select activities | [AssignmentForm.jsx](src/AssignmentForm.jsx) | [Activity fields](src/AssignmentActivities.jsx), [shared bank](src/TaskBank.jsx), [activity data](src/activityData.js) |
| Manage subjects, semesters and copies | [SubjectSettings.jsx](src/SubjectSettings.jsx) | [Semester rules](src/semester.js), [copy logic](backend/api/works.py) |
| Complete an assignment | [StudentActivity.jsx](src/StudentActivity.jsx) | [Student attempts](backend/api/attempts.py), [statistics](src/WorkStatistics.jsx) |
| Import data | [YAML validation](src/importData.js) | [Schema downloads](src/importSchemaDownload.js), [CLI](scripts/import-yaml.js), [tests](tests/import-data.test.js) |

## Working with AI

Point the assistant to the repository root and [AGENTS.md](AGENTS.md) if your tool does not load it automatically. Give it a user scenario and an observable acceptance condition. For example:

> In the teacher's assignment form, place the bank task and quiz selectors side by side. Use the existing responsive layout. Open the form from both the subject page and the assignment list. At 390 px, both controls should fit the screen. Verify that each can attach a material. Report the checks you ran and the files you changed.

Link decisions recorded in the repository so another contributor can resume the task without access to the chat. Use fictional data to reproduce issues. Keep infrastructure passwords, SSH keys and real student submissions out of prompts, commits and screenshots.

## Update dependencies

Pin direct dependencies to exact versions. For a manual upgrade, run `npm install <package>@<version>` (add `-D` for a development dependency) and review the manifest and lockfile together. Check peer compatibility, then run `npm ci`, `npm test` and `npm run build`. Exercise the affected workflows in the browser before publishing the upgrade.

## Prepare a change for review

Inspect `git diff` and `git status`. For application changes, run `npm test` and `npm run build`. To check one workflow during development, run its test file directly, for example `node --test tests/subject-copy.test.js`. Exercise UI changes in the affected role. For layout changes, check viewport widths of 390 and 1280 px. For persistence changes, verify edits after reload and service restart. Confirm legacy browser data stays untouched.

Include the following in the review handoff:

- **Outcome.** Describe the affected workflow and how the reviewer can tell the change works.
- **Verification.** List the commands and browser steps you ran, their results and anything still unverified. Include a screenshot for a visual change.
- **Data and decisions.** Explain compatibility if a stored record or import format changed. Link the updated rule or guide.

The author reviews the entire diff, including AI-generated code and documentation. The reviewer should be able to repeat the scenario in their own checkout. Agree on the exact commit separately when requesting a VPS deployment.

## Check formatting and CSS

Run `npm run format:check` for JavaScript, JSX, CSS and JSON, then `npm run lint:css` for the application styles. Use `npm run format` to apply the shared Gravity UI formatting rules. Review the diff before committing, especially when formatting existing files. Keep generated files and upstream skills outside the formatting scope.
