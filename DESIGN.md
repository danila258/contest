---
version: alpha
name: Contest Workspace
description: A Russian-language workspace for teaching and completing programming assignments.
colors:
  primary: "#FFBE5C"
  on-primary-light: "#261D0E"
  on-primary-dark: "#1A1309"
  surface-light: "#FFFFFF"
  surface-dark: "#221D22"
typography:
  body:
    fontFamily: Inter
    fontSize: 13px
    lineHeight: 18px
    fontWeight: 400
  section-heading:
    fontFamily: Inter
    fontSize: 21px
    lineHeight: 1.25
rounded:
  field: 8px
spacing:
  card-gap: 16px
  catalogue-top: 32px
components:
  primary-action:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary-light}"
  primary-action-dark:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary-dark}"
  card-light:
    backgroundColor: "{colors.surface-light}"
  card-dark:
    backgroundColor: "{colors.surface-dark}"
---

# Contest Workspace

## Overview

Teachers build courses and review submissions. Students need to see what is open, when it is due and which activity comes next. Use a short Russian heading, familiar Gravity UI controls and enough room for long academic titles. Subject covers help users recognize a course across screens.

## Colors

Primary actions use amber with dark text in both themes. The foreground tokens give the visible label color on the resting button, including Gravity UI’s black overlay (85% opacity in light mode, 90% in dark mode). In React, use the action button view to inherit `--g-color-base-brand`, `--g-color-text-brand-contrast` and their interaction states. Cards use the base background against a slightly tinted workspace. Use primary text for titles, secondary text for captions and the generic line token for dividers. Reserve colored status labels for meaningful states and include their names in text. A teacher’s choice of cover color applies to that subject.

Follow the system appearance on first visit. The profile menu offers system, light and dark modes. Apply the selected mode to the whole workspace, including Monaco.

## Typography

Use “ё” and “Ё” consistently in Russian text, including “Зачёты и экзамены”, “Ещё” and “Критерии приёма”. Never replace them with “е” or “Е”.

Use the Gravity UI sans-serif stack, beginning with Inter and falling back to Helvetica Neue, Helvetica and Arial. The catalogue heading scales from 29 to 42 px with a 1.2 line height. Keep a single screen heading. In tables, give the title ordinary text styling and use secondary text for captions. Use the editor’s monospace face for C++.

## Layout

Every screen must adapt to the available space on phones, tablets, laptops and wide monitors in portrait and landscape. Reflow cards, filters and actions as the viewport or sidebar changes width. Keep text readable and controls reachable without page-level horizontal scrolling. Confine horizontal scrolling to wide tables and code editors.

On “Главная”, show at most two rows of subject cards, up to eight subjects. Show up to four assessments and four practical assignments. Stack the two lists when they no longer fit side by side and keep the links to the full catalogues visible.

Centre catalogue content within 1500 px. Side padding scales from 16 to 48 px. Use a card grid for subjects and shared table rows for practical work, assessments and bank materials. On desktop, place catalogue navigation in the collapsible Gravity UI `AsideHeader`. On phones, use `MobileHeader` with a menu button. Open appearance, demo role switching and sign-out from the profile at the bottom of the navigation menu. Reserve avatars exclusively for the signed-in user’s profile in desktop and mobile navigation. In the compact sidebar, the avatar opens the same menu.

Teacher editors open in a full-screen workspace with a compact persistent heading and bottom actions. During a student attempt, keep the activity position and visible timer in reach.

## Components

- **Dialogs.** Give “Отмена” the standard neutral button background, not a transparent style. Omit the corner close icon when “Отмена” is present.
- **Filters.** Size a short selector to its longest option, including «Все…». Cap the desktop subject filter at 32rem. At narrow widths, wrap long selections. A change of semester should leave the adjacent create button in place.
- **Subject cards.** On “Главная” and “Предметы”, place a 20 px subject icon in a 44 px rounded square beside the title, semester and academic year. Let long titles wrap. In the footer, show access groups for teachers or the teacher’s name for students. Keep the chevron at the right edge and omit assignment counts.
- **Catalogue rows.** Place an icon beside the title. Highlight the entire row on hover or keyboard focus. In practical work and assessment rows, show the subject below the title. In the bank, keep task and quiz titles on one title row and list linked assignments in the «Связанные работы» column. Display linked titles as plain text on one line with muted vertical dividers between titles. Keep the first title visible and use a static “+N” for additional titles that do not fit. A theory prompt can expand below its title.
- **Breadcrumbs.** Separate levels with the Gravity UI `ChevronRight` icon. On hover or keyboard focus, underline the subject link and use brand amber in dark mode or a deeper amber on light surfaces. Keep the current work bold and unlinked. Show a back button only when the return destination is outside the breadcrumb path. Use a borderless Gravity UI `flat` back button. Always show the destination text to the right of the back arrow, including beside breadcrumbs and on mobile. Separate the entire back button from adjacent breadcrumbs or a page title with a vertical divider.
- **Teacher results.** Keep the navigation rail and a contextual header on the roster and submission pages. Above the filter bar, show the work period followed by three neutral counts. Show dates only for multi-day practical assignments. Add the time range on a separate line for practical assignments that start and end on the same calendar day and for all credits and exams. Show “Зачтено” as the number of students matching the credit filter out of the full roster, for example “2 из 6”. Use the same “2 из 6” format for “Прошли автотесты”, counting each student who has passed every activity at least once. Later failed attempts or teacher decisions do not remove that student from this count. Use a brand amber label only for “К проверке” in rows matching the “К проверке” filter. In other rows, display “К проверке” as plain text. Render all other activity statuses as plain text. Use “—” for untouched activities, “Не готово” for drafts without a submission or unsuccessful attempts, “На доработке” for returned work and “Зачтено” for credit. Mark only students matching the “К проверке” filter with a rounded 3 × 32 px amber bar 8 px before the student’s name and group. Align names across rows and count each marked student once in “Ожидают проверки”. Keep other results neutral. Show only the student and activity columns in the roster. Sort students alphabetically by surname, then given name and patronymic, including in filtered results. In each activity column header, place the Gravity UI icon to the left of the title. Use `Terminal` for programming tasks and `ListCheck` for quizzes. Let wide matrices scroll within their card on narrow screens.
- **Student workspace.** Above the full-width workspace, show the subject and assignment path, deadline, activity position and optional timer. Use the same selected outlines as teacher review. Stack the collapsible statement, editable Monaco files and console or submission history. For quizzes, put numbered questions above the answer card, and navigation in its footer. Omit quiz history, storage notices and linked works from student attempts.
- **Submission review.** Keep “К результатам” and the abbreviated student name in the header. Place the submission selector before a single neutral “На доработку” button with the Comment icon, followed by “Зачесть”. Use matching amber outlines for the selected activity, file and verification stage. Stack the collapsible statement, full-width read-only Monaco viewer and verification panel. Place sample input and output beside the statement when space permits. Align stage labels and statuses in four equal columns and reflow them in pairs on smaller screens. For quizzes, show the overall score beside the title and compare answers within each question.
- **Forms.** Pair task and quiz selectors side by side, stacking them at 600 px and below. Group each Markdown editor with its label in a rounded fieldset. In a programming preview, give the statement, code checks and individual test cases distinct groups. Keep each quiz question with its answers.
- **Trailing icon.** Place an icon after the label to indicate forward navigation, menu expansion or additional behavior. Use `ChevronRight` after “Все предметы”, “Все зачёты и экзамены”, “Все практические работы” and “Следующее задание”.
- **Actions.** Give the primary create or save action a short text label. Use Gravity UI buttons, icons and focus indicators. Show creation actions in the teacher role. Place icons that identify an action before its label, including the left arrow for back navigation. Use the Gravity UI `Plus` icon for create and add actions, including creating a copy. Whenever both actions are available, place «Редактировать» before «Копировать» in button groups and menus on all screen sizes.

Use this file as design context for Stitch prompts. For component mappings and browser checks at 390 px and 1280 px, see the [frontend development guide](docs/development.md). The machine-readable tokens follow the [Google DESIGN.md specification](https://github.com/google-labs-code/design.md).
