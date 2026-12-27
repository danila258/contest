# Frontend development guide

Run [the stack](../README.md#docker-compose) before Vite. Ordinary teacher and student sessions use [api.js](../src/api.js). [records.js](../src/records.js) converts server records into form values and removes temporary React keys from writes. Academic data lives in PostgreSQL. Read only the theme from local storage. Browser sessions use a persistent HttpOnly cookie. Restore the profile through `GET /auth/me` and send its non-secret session ID in `X-Contest-Session` so stale tabs cannot write under another account. Never read or migrate legacy browser records.

Refresh catalogues after mutations, navigation and window focus. Keep open forms bound to their starting revision. A stale write must show the conflict and preserve input. Student edits use [draftQueue.js](../src/draftQueue.js) to serialize complete revisions. Flush before changing activities, navigating, running or submitting. The assignment UUID in the URL fragment allows reload to resume an active attempt. Use Moscow time for schedules and server deadlines for timers.

## Gravity UI resources for AI-assisted development

Use the [shared Gravity UI skill](../.agents/skills/gravity-ui/SKILL.md) for each UI task. Its package guide helps identify which library owns a control. For example, when changing the time selector, look up UIKit's `Select` and the date-components package's `DateField`. From the repository root you can inspect the actual installed APIs:

```sh
bash .agents/skills/gravity-ui/scripts/inspect-package.sh uikit Select
bash .agents/skills/gravity-ui/scripts/inspect-package.sh date-components DateField
```

For online examples, use the [Gravity UI documentation index](https://gravity-ui.com/llms.txt) and follow the entry for the relevant package. Prefer the exact version at `/llms/<package>/<version>/llms.txt`, then the installed major version if available. For offline package discovery, use the [catalog snapshot bundled with the pinned skill](../.agents/skills/gravity-ui/references/package-routing.md). Updating the submodule pin also updates the bundled snapshot to the one in that revision. Verify component props against the installed package declarations and existing project components. Continue to verify UI changes in the browser as described below.

The [official skills repository](https://github.com/gravity-ui/skills) is a Git submodule at `vendor/gravity-ui-skills`. A relative symlink exposes its general-purpose skill at `.agents/skills/gravity-ui`. Clone with `--recurse-submodules`, or run `git submodule update --init --recursive` in an existing checkout. Run the same update after pulling a change to the pin.

To propose an upstream update, run the following from the project root on an up-to-date `master`:

```sh
git submodule update --remote vendor/gravity-ui-skills
git diff --submodule=log -- vendor/gravity-ui-skills
```

Review the changed instructions and helper scripts, then run the package lookup examples above. Stage the reviewed revision with `git add vendor/gravity-ui-skills` and commit the pointer in the parent repository. Other contributors receive that exact revision when they update their submodules.

## Russian spelling

Preserve “ё” and “Ё” wherever Russian spelling calls for them in UI labels, messages, examples, test fixtures and documentation. Do not substitute “е” or “Е”. Check the meaning in context, as in “Все зачёты” and “Всё готово”. Reuse shared section names in navigation, headings and error messages.

## Change a workflow

1. Walk through the workflow in the affected role. For visual issues, inspect the screen in a browser and identify the component, prop or style responsible.
2. Find an existing implementation in the component guide below. For a new control, check the Gravity UI ecosystem and verify the API against the installed version. Check new dependencies for compatibility with the project's React and UIKit versions. [Project dependencies](../package.json) · [Gravity UI repositories](https://github.com/orgs/gravity-ui/repositories)
3. Follow the change through the full workflow. For a subject field, check its default, editing, cancellation, saving, reopening and student view. Support older records with missing fields or earlier formats.
4. Exercise the change in the browser and build the application. For layout changes, include 390 px and 1280 px viewports. Report what you verified. Record agreed product rules in the requirements and reusable UI patterns in this guide.

Use Node.js 22.12 or later in the 22.x line and npm. Run `npm ci` to install dependencies and `npm run dev` to start Vite. Run `npm run build` to verify the production bundle and `npm run preview` to open it locally.

Run `npm test` to check YAML imports, bank links, copying, semesters and student attempts. The CLI test checks one authenticated request per batch. Run the PostgreSQL tests with the fixture directory available to verify server validation.

## Interview builds

Run `VITE_INTERVIEW_METER=true npm run dev` for a local interview or `VITE_INTERVIEW_METER=true npm run build` to generate interview assets. The switch is read by Vite at build time. Rebuild with `npm run build` and the flag unset to ship the ordinary interface.

## Import YAML

Set subject access in the editor after import. Each imported subject starts with its importing teacher and empty student and group lists. Each “Скачать YAML-схему” button downloads a standalone JSON Schema Draft 7 definition serialized as YAML for the current import. Create a separate YAML data file with these fields and upload it using the adjacent import button. Open the creation form to download its schema or import one subject, assignment, assessment, programming task or quiz. Review the populated draft and select “Создать” to persist it. Batch import is available through the CLI. The downloads are generated from the [Zod import definitions](../src/importData.js). Give each import field an English JSON Schema `description` in its Zod definition. Explain its purpose in the current form, including units, reference targets or timing rules where relevant. The importer also checks workspace-specific rules such as subject access, dates and bank references.

An assignment file can include its activities in order. [Example data files](../tests/fixtures/imports/)

To import data from the repository root, run:

```sh
# Export CONTEST_TOKEN with a teacher session before running.
npm run import:yaml -- subjects.yaml tasks.yaml works.yaml
```

The CLI combines the files into a single request to `POST /api/v1/imports`. Set `CONTEST_API` to override the base URL including the API version. The server resolves aliases within this batch, returns UUIDs and rolls back the batch on error. Use a teacher session for this CLI. External agents have their own [import endpoints](agent-api.md).

Supply a unique `id` for records that other files reference. An assignment's `subject` field contains the subject ID (for example, `cpp`), which distinguishes subjects with the same title across academic years. In the UI, a selected subject filter supplies the default for an assignment with no `subject`. In the CLI, supply it for each assignment. Bank materials are shared across subjects. Imports ignore the legacy `subject` field on bank materials. Import subjects first, then bank tasks, then assignments referencing them. PostgreSQL generates UUIDs. An explicit ID is a temporary alias unique within that batch. The browser form imports one draft and sends a normal create request after validation. The examples use 2026/2027. Adjust the academic year and local dates for the target subject.

Both roles use the assessment catalogue. Students see assessments for accessible subjects once they open and follow the practical assignment attempt workflow. Authoring and import are teacher actions. The catalogue shares the assignment form, bank and storage. The optional assignment field `assessmentType` accepts `credit` or `exam`. Assessment forms take a start and duration in minutes, derive the deadline, and generate the title from the subject, type and optional retake flag. The API stores the planned start and duration. Opening access sets the actual start once. Derive the end from this instant and duration. Moscow class-time presets follow section 3 of the [RTU MIREA class schedule order](https://stavropol.mirea.ru/images/doki/Prikaz-o-rezhime-zanyatiy.pdf). Older records without the assessment type field are practical assignments.

## Components and interaction patterns

When a Gravity UI `Dialog` includes an “Отмена” button, set `hasCloseButton={false}` to hide the corner close icon. Set `propsButtonCancel={{view: 'normal'}}` on `Dialog.Footer` for the standard neutral background. Otherwise, the footer defaults to a transparent cancel button when a primary action is present. Make sure “Отмена” and Escape both dismiss the dialog without saving.

The teacher roster and submission detail follow the two teacher screens in the [Stitch project](https://stitch.google.com/projects/11103199678251213798). Open an available assignment and select a student row to inspect saved submissions. Enroll actual test accounts. The matrix uses the latest completed submission for credit and tracks historical success separately. In the detail, select an activity and version, inspect its read-only Monaco files and verification stages, or compare quiz answers. A review decision applies to the whole set of current submissions. New submissions require a fresh decision.

| Workflow | Implementation | Code |
| --- | --- | --- |
| Student roster filters | “К проверке” requires at least one pending activity and only credited activities otherwise. Use this same filter for the amber student indicator and the “Ожидают проверки” count. Use amber labels only for “К проверке” cells in matching rows. In other rows, show the same status as plain text. “Зачтено” requires all activities to be credited. “На доработке” and “Не готово” each match any activity with that status. “Нет решений” matches any activity without a submission, including a draft. These filters can overlap. | [WorkStatistics](../src/WorkStatistics.jsx) |
| Navigation | Use `AsideHeader` and `MobileHeader` from Gravity UI Navigation. Render the desktop profile with a regular-size `FooterItem` and a UIKit `Avatar`. Let the navigation component align the row, its hover area and the collapse control. Use `User` in the mobile menu. Only the signed-in user’s profile may display an avatar. Show other people by name with relevant details such as their group. | [WorkspaceNavigation](../src/WorkspaceNavigation.jsx) |
| Subject forms and assignment workspace | Use `WorkspacePage` for forms and pre-start conditions. After confirmation, keep the navigation rail and use the shared review header, breadcrumbs and activity tabs. Replace the activity strip with numbered questions during a quiz. Restore activity navigation after grading and respect sequential locks. Use a searchable selector for more than six activities. | [StudentWorkspace](../src/StudentWorkspace.jsx) |
| Create and edit assignments | The subject page and the assignment list open the same full-screen form with cancel and create actions. Editing an open assignment loads its current values and offers save. The API grants a two-minute lease, renewed every minute. Save with its token and the work revision. Release on cancellation. The API blocks new student starts under an active lock. Keep quizzes and programming tasks in one ordered list. Place the task selector and add button in the left column of `assignmentPair`, and the quiz controls in the right column. Switch to one column at 600 px and below. Filter both selectors by linked work type. Link attached titles to the bank in a new tab. Show linked works in the bank only. Use Markdown for prompts and Monaco for starter code. | [AssignmentForm](../src/AssignmentForm.jsx) |
| Assignment list | Use the shared catalogue table with a subject filter and title search. When a teacher creates an assignment, preselect the subject from the active filter. | [Main screens](../src/main.jsx) |
| Shared activity bank | Show tasks and quizzes together by default. Allow filtering by material type. Search materials and filter by the subjects of linked assignments. Use `CatalogueTable` for both catalogues. Place `Terminal` before programming task titles and `ListCheck` before quiz titles. Keep the title in plain text on the first line. Only assignment rows show a subject caption. Hover and keyboard focus highlight the whole row. Clicking the row or pressing Enter on the title opens the same teacher preview used inside an assignment. The “Связанные работы” column shows linked practical assignments and assessments. Use Gravity UI `useCollapseChildren` to fit plain titles separated by muted vertical dividers on one line and reserve space for a “+N” count of hidden titles. Truncate the first title only if necessary. The material preview lists the linked assignments. From the preview, allow editing and return to the filtered bank. Show save after the first edit to an existing material and create for new materials. Individual theory prompts expand within their rows. | [TaskBank](../src/TaskBank.jsx) |
| Bank persistence | Work activities reference bank UUIDs. Student starts freeze ordered material revisions. Save inline materials together with their work. Subject copies reuse shared bank links. | [Work API](../backend/api/works.py) |
| Theme | Use Gravity UI's `ThemeProvider`. Follow the system theme by default. The appearance item in the profile menu offers system, light and dark modes. System mode tracks device changes. Persist the choice in the browser and pass the active theme to Monaco through `useThemeType`. | [Appearance](../src/Appearance.jsx) |
| Overview and lists | Limit “Главная” to two rows of subjects (up to eight cards), four assessments ordered by start time and four practical assignments ordered by deadline. Apply limits after filtering and sorting. Keep the full catalogues available through the “Все …” links. Use `Card` for subjects, UIKit `Table` for assignments and `Label` for status. Omit the book icon before practical assignment titles on “Главная” and “Практические работы”. On “Главная” and “Зачёты и экзамены”, place `FileCheck` before credit titles and `GraduationCap` before exam titles. Retakes use the same icon as the original assessment. Show deadlines in the “Срок сдачи” column. The subject page header returns to the subject list. | [Main screens](../src/main.jsx) |
| Required fields | Use `FormRow required` from `@gravity-ui/components` to show the required marker. Connect `fieldId` to the input's `id` and pass `controlProps={{ required: true }}` to `TextInput` for browser validation. | [Subject settings](../src/SubjectSettings.jsx) |
| Groups, students and teachers | Use `Select` with `multiple` and `filterable`. Support partial name matches and preserve selections when the query changes. The subject author retains access. | [Access settings](../src/SubjectSettings.jsx) |
| Subject cover | Stack two equal-width picker buttons. Each opens a `Popup` with a `Palette` of ten colors or ten icons. Give options accessible names. Reuse `SubjectCover` in the preview and card. | [SubjectCover](../src/SubjectCover.jsx) |
| Groups on teacher cards | Show group names as plain text in the card footer. Measure the space available before the chevron. On overflow, reserve space for the “ещё N” counter itself. | [SubjectGroups](../src/SubjectGroups.jsx) |
| Teacher results table | Place a 14 px Gravity UI `Icon` before each activity title in the column header. Use `Terminal` for programming tasks and `ListCheck` for quizzes from `@gravity-ui/icons`. | [WorkStatistics](../src/WorkStatistics.jsx) |
| Markdown and math | `MarkdownField` wraps the Gravity UI Markdown editor. Preview and reading views share `MarkdownContent`, markdown-it and KaTeX. Preserve the source Markdown for editing. | [Editor](../src/MarkdownField.jsx) · [Renderer](../src/MarkdownContent.jsx) |
| C++ editing | Load Monaco with C++ support. Restore the draft after a reload and preserve the original contents of a submitted snapshot. | [CodeEditor](../src/CodeEditor.jsx) |
| Semester and academic year | Use `ValidatedTextInput` for the semester number (integers 1–9) and `Select` for the academic year. Allow an existing semester from 10 to 12 to remain unchanged only on that record. Calculate the current period with `@gravity-ui/date-utils`. Reuse the same date and legacy-record helpers in forms, cards and the overview. | [Semester rules](../src/semester.js) |

## Page headers

Use one `h1` for the current screen. Choose what stays visible during scrolling according to the task.

- **Breadcrumbs and back navigation.** Use Gravity UI `Breadcrumbs` with a `ChevronRight` icon between the linked subject and the current work in teacher previews and results. Put the semester and academic year in the subject tooltip. Omit the repeated subject name from assessment titles. When the originating section is outside the path, show a flat back button. Every back button pairs a leading arrow with visible destination text, including “К зачётам и экзаменам” beside breadcrumbs and “К результатам” on a submission. From a subject, the subject link handles return. From Home or a catalogue, the arrow restores the originating view with its search and filters.
- **Subject link.** On hover and keyboard focus, underline the linked subject with a 3 px offset. Use `--g-color-base-brand` in dark mode and mix 54% of that token with black in light mode for contrast on white. Keep the current work and separator unchanged. Verify the link in both themes, including the collapsed breadcrumb menu.
- **Back button spacing.** Use [HeaderBackButton](../src/HeaderBackButton.jsx) before breadcrumbs or a page title. Use `view="flat"` and keep the label visible at all widths. Match the size (`m`) of the adjacent actions so the single-row results header aligns with the sidebar at 58 px. Place a 24 px vertical Gravity UI `Divider` after the whole button, including any visible label, with 12 px on each side. Omit the divider when there is no back button or when the button occupies a row by itself.
- **Catalogues.** Place the section title once above the list. Keep appearance, teacher API keys and sign-out controls in the profile menu at the bottom of the desktop sidebar and mobile navigation menu.
- **Action order.** Place “Редактировать” before “Копировать” in both the DOM and the visual layout, including when editing is disabled. Check this order in button groups and dropdown menus at 390 px and 1280 px.
- **Teacher actions.** Use [WorkHeaderActions](../src/WorkHeaderActions.jsx) on subject pages and in assignment and assessment previews and results. Show outlined “Редактировать” and “Копировать” buttons with the Gravity UI `Pencil` and `Copy` icons. At widths up to 760 px, show the same actions in an ellipsis menu labelled “Действия с предметом” or “Действия с работой”.
- **Teacher editors.** Keep a compact header above the scrolling form. Name a new record by its type, for example “Новая практическая работа”. When editing or copying, include the action and the original record title, for example “Редактирование: Алгоритмы сортировки”. Keep that heading stable while the teacher types a new name. Keep cancel and create/save actions accessible in the bottom action bar. [WorkspacePage](../src/WorkspacePage.jsx)
- **Student attempts.** Let the assignment title scroll away with the introduction. While the student works on an activity, keep its position (“Задание 1 из 3”) visible above the task content. When a timer is configured, place it alongside the position and preserve the student's ability to hide it. [StudentActivity](../src/StudentActivity.jsx)

At viewport widths of 390 px and 1280 px, open a long form and scroll to its last field. Check that a long record title wraps, the editor heading stays readable and the save action remains reachable. Then open a timed student activity and scroll past the introduction. The activity number and visible timer should stay in view while the assignment title scrolls away.

## Reviewing student submissions

Use [SubmissionReview](../src/SubmissionReview.jsx) for the teacher decision and activity navigation. Place “На доработку” before “Зачесть”. Show the student, assignment and selected attempt above two optional text areas. Save both only on confirmation and reject whitespace-only values. Keep the teacher note across submissions, but expose only the current decision and public comment to student views. Browser storage does not provide access control.

In [JudgeResult](../src/JudgeResult.jsx), open the failed verification stage first. Expand failed cases to compare expected and actual output. Show only a status for successful stages. Distinguish missing reports from skipped and disabled checks. Switching versions resets the file and stage selection. Keep the roster and its filters intact on return.

## Task and quiz previews

Use an open assignment in the teacher interface as the reference for a standalone material page. Reuse `WorkspacePage` and `subjectInfo` in the bank. Put the material title and “К банку” in the header. Below it, show linked assignments in a fieldset with its label on the top border. Place the edit action in the bottom action bar.

Use `TeacherActivityPreview` both in the bank and inside assignments. For a programming task, enclose the prompt label and its text in one fieldset and the code checks in another. In the expandable “Тесты” section, give each test case its own fieldset with its number and either its input and expected output or its unit-test code. Use `legend` for fieldset labels. In a quiz, keep each question and its answers in one card. Show the activity title in the header on a standalone page and immediately before the content inside an assignment.

For visual changes, open the same programming task and quiz from the bank and from an assignment scheduled to open in the future. Compare content width, padding, borders, settings backgrounds and question layout on wide and narrow screens in light and dark themes.

### Select width in filters and forms

Keep the closed control the same width when the user changes the selection. Its width can adapt when the viewport changes.

- For a compact set of short labels, reserve space for the widest option on first render, including choices such as “Все виды аттестации”. Use the shared component for semester, status, assessment type and similar selectors. [OptionWidthSelect](../src/OptionWidthSelect.jsx)
- For subject names, bank materials and other user-authored labels, let the layout determine the control width. Use Gravity UI `Select` with `width="max"` in a form column or a responsive width in a toolbar. Cap the subject filter at 32rem on desktop to accommodate a long subject name, a two-digit semester and an academic year. On narrow screens use the available width and wrap the selected label. Keep the full label readable in the open list so users can distinguish subjects by semester and academic year. [Subject filter](../src/SubjectFilter.jsx)
- At 390 px and 1280 px, switch between the shortest and longest labels and back to the “Все…” option where available. At each viewport, verify that adjacent controls stay in place and the selection fits within the page.

## Styling and verification

Apply the [responsive layout rules](../DESIGN.md#layout) to every screen in both roles. Check the layout as the window changes size, including intermediate widths and both sidebar states. For grids and multi-column pages, use 390, 768, 1280 and 1680 px as representative widths. Verify that long labels wrap, actions remain reachable and the page has no horizontal overflow.

- **Trailing icon.** An icon after the text indicates forward navigation, menu expansion or additional behavior. In Gravity UI buttons, put `Button.Icon` after the label in JSX. Use `ChevronRight` for the three “Все …” links on “Главная” and “Следующее задание”, and `ChevronDown` for dropdown triggers.
- Use Gravity UI interaction states. Use `Button view="action"` for the primary action and `Button.Icon` for a leading icon. Place icons that identify actions before the label, including back and previous arrows. Use [CreateButton](../src/CreateButton.jsx) with the Gravity UI `Plus` icon for creation, including “Создать копию” and “Добавить”. For a shared submit button, set `creating` to false when saving edits. Use `iconStart` for leading menu icons. The application theme supplies the primary accent. Teachers choose each subject's cover color.
- Wrap each Markdown field in a rounded `fieldset` with a `legend` on the top border. Space adjacent editors apart and keep the label visible after entry. For an empty field, use a relevant example or question, such as “Что нужно проверить, прежде чем зачесть работу?” for acceptance criteria.
- For access changes, check both roles. The teacher view shows access groups and acceptance criteria. The student overview applies access rules and the current semester to subjects, assignments and deadlines.
- For date changes, test February 4–5 and August 31–September 1. The overview shows odd semesters in autumn and even semesters in spring. Legacy autumn and spring records map to semesters 1 and 2 respectively. February 5 changes the season within the academic year. September 1 starts a new academic year. Offer the current academic year and the next three in the selector. Preserve an older subject's stored year when reopening it.

## Field validation

For every new or changed editable field, define its format, whether it is required, its bounds, and any dependency on another field before wiring it to persistence. Apply these rules on input (including paste), when the field loses focus, and when a dependent value changes. Show a Russian message beside the affected control using Gravity UI validation styling. Keep the entered value available for correction. Keep the create/save action available. On submit (button or Enter), show validation errors at their field or group and direct the user to the first issue. Reserve the action bar for failures of the save operation itself. Prevent persistence if validation fails. Recheck domain rules in the submit handler and cover boundary cases in tests.

Use the project components to apply these rules consistently:

- `ValidatedTextInput` supplies the Russian error text and tracks interaction. Gravity UI's `TextInput` renders its invalid state and inline message. Leave untouched fields neutral until the first submit attempt. Use the `body-1` text size for feedback.
- Use `MarkdownField` for rich text. Pass `required` for prompts and the form's `submitted` flag. For an empty or whitespace-only required value, the component marks the fieldset with `aria-invalid`, uses the theme's `--g-color-line-danger` border and links the message “Заполните это поле.” below it with `aria-describedby`. Moving focus within the editor counts as staying in the field.
- In forms that mix native inputs and custom editors, set `submitted` in both `onInvalidCapture` and `onSubmit`. Native validation can stop submission before the submit handler runs. Keep the flag set while the user corrects the draft so each error clears when its own value becomes valid. Reset it when loading a fresh draft.

To check the first-submit behavior, leave both a title and a required Markdown prompt empty and press “Создать” without touching the editor. Both fields should show feedback immediately. Correct the title and verify that the prompt still shows its error. Enter a nonblank prompt and verify that its border and message return to their normal state.

| Input | Accepted values and checks |
| --- | --- |
| Attempts, passing threshold and active timers | Positive safe integers in decimal digits. The threshold cannot exceed the number of questions. An empty programming timer means unlimited. Use the same integer rule in the field and the activity validator. |
| Names, answer choices and required prompts | At least one non-whitespace character. Each quiz question needs at least one correct answer. Markdown prompts allow multiline text and formulas. |
| Dates and time | Complete Moscow dates within the selected academic year. The closing instant must follow opening. Assessments use a start and positive duration. Check partially edited date/time segments before saving. |
| Formats backed by a list | Use existing selectors for academic year, access, activity type, check modes and severity. Revalidate dependent fields after changing a selection. |
| Code, expected output and Markdown | Preserve whitespace and line breaks. Require nonblank unit-test code. Allow empty standard input/output, optional starter or reference content, and optional descriptions. |
| Search, login and file selection | Search accepts arbitrary text and empty queries. Require both login fields and verify credentials on submit. YAML imports must parse and pass the schema and domain checks before filling a draft. |

When reviewing a form, try typing and pasting invalid input, clearing a required field, changing a related field and correcting the error. Verify that invalid data never reaches storage and that valid data can be saved immediately after correction.
