import {SearchInput} from './SearchInput';
import {CreateButton} from './CreateButton';
import {OptionWidthSelect} from './OptionWidthSelect';
import {newId} from './newId.js';
import React, {useState} from 'react';
import {settings as dateSettings} from '@gravity-ui/date-utils';
import {createRoot} from 'react-dom/client';
import {
    Button,
    Card,
    Text,
    Icon,
    Select,
    Toaster,
    ToasterProvider,
    ToasterComponent,
} from '@gravity-ui/uikit';
import {
    ArrowLeft,
    BookOpen,
    ChevronRight,
    Code,
    FileCheck,
    GraduationCap,
    ListUl,
    Medal,
    PencilToSquare,
} from '@gravity-ui/icons';
import '@gravity-ui/uikit/styles/fonts.css';
import '@gravity-ui/uikit/styles/styles.css';
import './style.css';
import {subjects as demoSubjects, works as demoWorks, deadline, starter} from './data';

import {SubjectCover, coverSettings} from './SubjectCover';
import {
    academicYearOf,
    currentSemester,
    inCurrentSemester,
    semesterLabel,
    semesterNumberOf,
} from './semester';
import {readWorkDraft} from './importData';
import {SubjectFilter} from './SubjectFilter';
import {SubjectGroups} from './SubjectGroups';
import {AssignmentForm} from './AssignmentForm';
import {ActivityWorks} from './ActivityWorks';
import {
    collectTasks,
    withDemoQuizzes,
    newActivity,
    registerWorkMaterials,
    worksUsingActivity,
} from './activityData';
import imported from './imported-data.json';
import {CatalogueTable} from './CatalogueTable';
import {TaskBank} from './TaskBank';
import {editInProgress, withWorkAccess, useWorkBusy} from './workAccess';
import {WorkSubject} from './WorkSummary';
import {WorkStart} from './WorkStart';
import {AssignmentDetails} from './AssignmentDetails';
import {AppearanceProvider} from './Appearance';
import {assessmentPage, numberRetakes, openAssessment} from './assessment';
import {WorkBreadcrumbs} from './WorkBreadcrumbs';
import {WorkHeaderActions} from './WorkHeaderActions';
import {WorkspacePage} from './WorkspacePage';
import {demoGroup, demoStudent, demoTeacher, studentHasAccess} from './subjectOptions';
import {
    bankIdOf,
    copySubjectLibrary,
    copyWorkLibrary,
    referenceWorkTasks,
    resolveWorkTasks,
} from './subjectCopy';
import {SubjectSettings} from './SubjectSettings';

import {LoginPage} from './LoginPage';
import {WorkspaceNavigation} from './WorkspaceNavigation';

import MarkdownContent from './MarkdownContent';
import {WorkStatistics} from './WorkStatistics';
import {StatusLabel} from './StatusLabel';
import {reviewRows, reviewVersion, studentFeedback} from './submissionReview';
import {SubmissionReview} from './SubmissionReview.jsx';

const subjects = [...demoSubjects, ...imported.subjects];

function withImportedData(local) {
    const merged = {...local};
    for (const key of ['tasks', 'questions', 'works']) {
        const ids = new Set(local[key].map((row) => row.id));
        merged[key] = [...imported[key].filter((row) => !ids.has(row.id)), ...local[key]];
    }
    merged.works = numberRetakes(merged.works);
    return withDemoQuizzes(merged);
}

const overviewSubjectLimit = 8;
const overviewWorkLimit = 4;
const CodeEditor = React.lazy(() => import('./CodeEditor'));

const deadlineOf = (work) => Date.parse(work.dueAt);
const workDate = (work) =>
    work.awaitingOpening
        ? 'После открытия доступа'
        : new Date(work.dueAt).toLocaleString('ru-RU', {dateStyle: 'short', timeStyle: 'short'});
const ico = (data, size = 18) => <Icon data={data} size={size} />;
const opts = (labels) => labels.map((value) => ({value, content: value}));
function workIcon(work, showBook = true) {
    if (work.assessmentType === 'credit') return FileCheck;
    if (work.assessmentType === 'exam') return GraduationCap;
    if (work.activities) return showBook ? BookOpen : null;
    return work.question ? ListUl : Code;
}

function useLocal(key, initial) {
    const [value, set] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem(key)) ?? initial;
        } catch {
            return initial;
        }
    });
    React.useEffect(() => {
        if (
            ![
                'practice.activityAttempts',
                'practice.starts',
                'practice.reviewDecisions',
                'practice.library',
                'practice.attempts',
                'practice.drafts',
            ].includes(key)
        )
            return;
        function sync(event) {
            if (event.key === key && event.newValue !== null) set(JSON.parse(event.newValue));
        }
        window.addEventListener('storage', sync);
        return () => window.removeEventListener('storage', sync);
    }, [key]);
    return [
        value,
        (next) => {
            localStorage.setItem(key, JSON.stringify(next));
            set(next);
        },
    ];
}
function App() {
    const sessionKey = 'practice.demoSession';
    const [signedIn, setSignedIn] = useState(() => sessionStorage.getItem(sessionKey) === 'active');
    if (!signedIn)
        return (
            <LoginPage
                onLogin={() => {
                    sessionStorage.setItem(sessionKey, 'active');
                    setSignedIn(true);
                }}
            />
        );
    return (
        <Workspace
            onLogout={() => {
                sessionStorage.removeItem(sessionKey);
                setSignedIn(false);
            }}
        />
    );
}

function EmptyOverview({icon, children}) {
    return (
        <Card view="outlined" className="emptyOverview">
            <Icon data={icon} size={32} />
            {children}
        </Card>
    );
}

function Workspace({onLogout}) {
    const [compactNavigation, setCompactNavigation] = useState(false);
    const [page, pageSet] = useState('Главная'),
        [selected, select] = useState(null),
        [filter, filterSet] = useState('Все статусы');
    const [role, roleSet] = useLocal('practice.role', 'Студент'),
        [extra, saveExtra] = useLocal('practice.subjects', []);
    const [activityAttempts, saveActivityAttempts] = useLocal('practice.activityAttempts', {});
    function updateActivity(workId, itemId, transform) {
        const stored = JSON.parse(localStorage.getItem('practice.activityAttempts')) ?? {};
        const work = stored[workId] ?? {};
        const previous = work[itemId] ?? {draft: null, history: []};
        const result = transform(previous);
        if (result !== previous)
            saveActivityAttempts({...stored, [workId]: {...work, [itemId]: result}});
    }
    const [starts, saveStarts] = useLocal('practice.starts', {});
    const [drafts, saveDrafts] = useLocal('practice.drafts', {}),
        [attempts, saveAttempts] = useLocal('practice.attempts', {});
    const [active, open] = useState(null),
        [settingsOpen, showSettings] = useState(false);
    const [legacyWorks] = useLocal('practice.works', []);
    const [library, saveLibrary] = useLocal('practice.library', null);
    const initialLibrary = React.useMemo(
        () => ({
            works: legacyWorks.map((work) => ({
                ...work,
                activities: work.activities?.map((item) =>
                    item.kind === 'program' ? {...item, taskId: item.taskId ?? item.id} : item,
                ),
            })),
            tasks: collectTasks(legacyWorks),
            questions: [],
        }),
        [legacyWorks],
    );
    const bank = React.useMemo(
        () => withImportedData(library ?? initialLibrary),
        [library, initialLibrary],
    );
    function updateLibrary(change) {
        const stored = localStorage.getItem('practice.library');
        saveLibrary(
            registerWorkMaterials(change(stored ? withImportedData(JSON.parse(stored)) : bank)),
        );
    }
    const [datedDemoWorks] = useState(() =>
        demoWorks.map((work) => {
            const due = deadline(work.day);
            due.setHours(23, 59, 0, 0);
            return {...work, dueAt: due.toISOString()};
        }),
    );

    const [editableDemos] = useState(() =>
        datedDemoWorks.map((work) => {
            const opens = new Date(work.dueAt);
            opens.setDate(opens.getDate() - 14);
            const activity = work.question
                ? bank.questions.find(
                      (q) => q.sourceWorkId === work.id && q.sourceActivityId === work.id,
                  )
                : (bank.tasks.find((item) => item.id === work.id) ?? {
                      ...newActivity('program'),
                      id: work.id,
                      title: work.title,
                      prompt: work.task,
                  });
            const item = work.question
                ? {...activity, id: work.id, quizId: activity.id}
                : {...activity, taskId: activity.id};
            return {...work, opensAt: opens.toISOString(), activities: [item]};
        }),
    );
    const teacher = role === 'Преподаватель';
    const [reviewStudent, setReviewStudent] = useState(null);
    const [decisions, saveDecisions] = useLocal('practice.reviewDecisions', {});
    function decisionKey(workId, studentId) {
        // Keep the storage key used for decisions on saved submissions.
        return JSON.stringify([workId, studentId, false]);
    }
    function studentDecision(work) {
        const decision = decisions[decisionKey(work.id, demoStudent.id)];
        if (!decision) return null;
        const activities = work.activities?.map((item) => ({
            item,
            history: activityAttempts[work.id]?.[item.id]?.history ?? [],
        })) ?? [{item: work, history: attempts[work.id] ?? []}];
        return studentFeedback(decision, reviewVersion(activities));
    }
    React.useEffect(() => setReviewStudent(null), [active?.id, role]);
    const publishedWorks = React.useMemo(
        () => [
            ...(teacher ? editableDemos : datedDemoWorks).filter(
                (w) => !bank.works.some((saved) => saved.id === w.id),
            ),
            ...bank.works.map((w) => resolveWorkTasks(w, bank.tasks, null, bank.questions)),
        ],
        [teacher, editableDemos, datedDemoWorks, bank],
    );
    const works = React.useMemo(
        () =>
            teacher
                ? publishedWorks
                : publishedWorks.map(
                      (w) =>
                          starts[w.id]?.work ??
                          resolveWorkTasks(w, bank.tasks, starts[w.id], bank.questions),
                  ),
        [publishedWorks, teacher, starts, bank],
    );

    const bankTasks = bank.tasks;
    const [creatingWork, setCreatingWork] = useState(false);
    const releaseEditor = React.useRef(null);
    const busy = useWorkBusy(active?.id);
    const [editFailure, setEditFailure] = useState(null);
    function closeForm() {
        releaseEditor.current?.();
        releaseEditor.current = null;
        setCreatingWork(false);
    }
    React.useEffect(() => {
        window.addEventListener('pagehide', closeForm);
        return () => {
            window.removeEventListener('pagehide', closeForm);
            releaseEditor.current?.();
        };
    }, []);
    React.useEffect(() => {
        if (!creatingWork && active) {
            const latest = works.find((work) => work.id === active.id);
            if (latest && latest !== active) open(latest);
        }
    }, [active, works, creatingWork]);
    async function editWork() {
        try {
            setEditFailure(null);
            await withWorkAccess(active.id, () => {
                return new Promise((resolve) => {
                    releaseEditor.current = resolve;
                    setCreatingWork(true);
                });
            });
        } catch (error) {
            setEditFailure({id: active.id, message: error.message});
        }
    }
    const [workSubject, setWorkSubject] = useState('');
    const [subjectQuery, setSubjectQuery] = useState('');
    const [selectedSubjectYear, setSubjectYear] = useState(null);
    const [subjectSemester, setSubjectSemester] = useState('');
    const [workQuery, setWorkQuery] = useState('');
    const [assessmentTypeFilter, setAssessmentTypeFilter] = useState('');
    const assessments = page === assessmentPage;
    const catalogue = assessments || page === 'Практические работы';
    const [now, setNow] = useState(Date.now);
    // Old demo records were visible to both profiles before access settings existed.
    const savedIds = new Set(extra.map((s) => s.id));
    const baseSubjects = [...subjects, ...(bank.copiedSubjects ?? [])];
    const all = [...baseSubjects.filter((s) => !savedIds.has(s.id)), ...extra].filter((s) =>
        teacher
            ? s.teacher === demoTeacher || !s.teachers || s.teachers.includes(demoTeacher)
            : studentHasAccess(s, demoStudent),
    );
    const subjectsById = new Map(all.map((s) => [s.id, s]));
    const availableForLinks = works.filter(
        (w) =>
            subjectsById.has(w.subject) &&
            (teacher || (!w.awaitingOpening && (!w.opensAt || Date.parse(w.opensAt) <= now))),
    );
    function linkedWorks(item, ownerId) {
        return worksUsingActivity(availableForLinks, item, ownerId, bank.questions);
    }
    function renderActivityWorks(item, ownerId) {
        return <ActivityWorks works={linkedWorks(item, ownerId)} subjects={subjectsById} />;
    }
    const current = currentSemester();
    const listedSubjects =
        page === 'Главная' ? all.filter((s) => inCurrentSemester(s, current)) : all;
    const subject = (id) => listedSubjects.find((s) => s.id === id);
    function state(work) {
        const decision = work.review && studentDecision(work);
        if (decision) return decision.approved ? 'Зачтено' : 'На доработке';
        const availability = deadlineOf(work) <= now ? 'Срок истёк' : 'Доступна';

        if (
            work.activities?.length &&
            work.activities.every(
                (item) =>
                    activityAttempts[work.id]?.[item.id]?.history.at(-1)?.status === 'Зачтено',
            )
        ) {
            return work.review ? 'Ожидает проверки' : 'Зачтено';
        }
        const result = attempts[work.id]?.at(-1)?.status;
        if (result) return result;
        if (availability === 'Срок истёк' && work.state !== 'Зачтено') return availability;
        if (Object.hasOwn(starts, work.id) || Object.hasOwn(drafts, work.id)) return 'В работе';
        return work.state === 'Доступна' ? availability : (work.state ?? availability);
    }
    const overview = page === 'Главная';
    const visibleWorks = works.filter((w) => {
        if (Boolean(w.assessmentType) !== assessments || !subject(w.subject)) return false;
        const opened = !w.awaitingOpening && (!w.opensAt || Date.parse(w.opensAt) <= now);
        if (teacher && !overview) return true;
        return opened && ((!teacher && !overview) || deadlineOf(w) > now);
    });
    if (overview) visibleWorks.sort((a, b) => deadlineOf(a) - deadlineOf(b));
    const upcomingAssessments = overview
        ? works
              .filter(
                  (work) => work.assessmentType && subject(work.subject) && deadlineOf(work) > now,
              )
              .sort((a, b) => Date.parse(a.opensAt) - Date.parse(b.opensAt))
        : [];
    const nextRefresh = upcomingAssessments.reduce(
        (next, work) => Math.min(next, deadlineOf(work)),
        now + 30_000,
    );
    React.useEffect(() => {
        const timer = setTimeout(() => setNow(Date.now()), Math.max(0, nextRefresh - Date.now()));
        return () => clearTimeout(timer);
    }, [nextRefresh]);
    const displayWorks = visibleWorks.filter(
        (w) =>
            (!assessments || !assessmentTypeFilter || w.assessmentType === assessmentTypeFilter) &&
            (!selected || w.subject === selected.id) &&
            (!catalogue ||
                ((!workSubject || w.subject === workSubject) &&
                    w.title.toLowerCase().includes(workQuery.trim().toLowerCase()))) &&
            (overview || filter === 'Все статусы' || filter === state(w)),
    );
    function go(next, s = null) {
        open(null);
        setReviewStudent(null);
        if (next !== 'Предметы') {
            setSubjectQuery('');
            setSubjectYear(null);
            setSubjectSemester('');
        }
        setWorkSubject('');
        setAssessmentTypeFilter('');
        setWorkQuery('');
        pageSet(next);
        select(s);
        filterSet('Все статусы');
    }
    const returnAction = {
        label: selected
            ? 'К предмету'
            : overview
              ? 'На главную'
              : assessments
                ? 'К зачётам и экзаменам'
                : 'К работам',
        onClick: () => open(null),
    };
    const workBreadcrumbs = teacher && active && (
        <WorkBreadcrumbs
            work={active}
            subject={subjectsById.get(active.subject)}
            back={selected ? undefined : returnAction}
            onOpenSubject={
                selected
                    ? returnAction.onClick
                    : () => go('Предметы', subjectsById.get(active.subject))
            }
        />
    );
    function submit() {
        const submittedAt = Date.now();
        if (submittedAt >= deadlineOf(active)) {
            setNow(submittedAt);
            return;
        }
        const answer = drafts[active.id] ?? (active.question ? '' : starter);
        const status = active.question
            ? answer === active.correct
                ? 'Зачтено'
                : 'На доработке'
            : 'Отправлено';
        saveAttempts({
            ...attempts,
            [active.id]: [
                ...(attempts[active.id] || []),
                {answer, status, time: new Date(submittedAt).toISOString()},
            ],
        });
    }
    function saveSubject(settings) {
        if (settingsOpen === 'copy') {
            const copy = {
                ...settings,
                id: newId(),
                teacher: demoTeacher,
                bankId: bankIdOf(selected),
            };
            updateLibrary((current) =>
                copySubjectLibrary(
                    current,
                    selected,
                    copy,
                    editableDemos.filter((w) => !current.works.some((saved) => saved.id === w.id)),
                ),
            );
            showSettings(false);
            go('Предметы', copy);
            return;
        }
        const base = selected ?? {
            id: newId(),
            teacher: demoTeacher,
        };
        const stored = JSON.parse(localStorage.getItem('practice.subjects')) ?? extra;
        if (!selected && settings.id) {
            if ([...baseSubjects, ...stored].some((s) => s.id === settings.id))
                throw Error('Предмет с таким идентификатором уже существует.');
        }
        const saved = {...base, ...settings};
        delete saved.season;
        delete saved.year;
        saveExtra([...stored.filter((s) => s.id !== saved.id), saved]);
        showSettings(false);
        go('Предметы', saved.teachers.includes(demoTeacher) ? saved : null);
    }
    function renderWorkspace(content) {
        return (
            <WorkspaceNavigation
                page={page}
                go={go}
                teacher={teacher}
                onSwitchRole={() => {
                    roleSet(teacher ? 'Студент' : 'Преподаватель');
                    go('Главная');
                }}
                onLogout={onLogout}
                compact={compactNavigation}
                onChangeCompact={setCompactNavigation}
            >
                <main className="workspace">
                    {selected && !active && (
                        <header className="workspaceHeader">
                            <Button view="flat" onClick={() => go('Предметы')}>
                                {ico(ArrowLeft)} Все предметы
                            </Button>
                        </header>
                    )}
                    {content}
                </main>
            </WorkspaceNavigation>
        );
    }
    if (creatingWork && teacher) {
        return (
            <AssignmentForm
                assessments={active ? Boolean(active.assessmentType) : assessments}
                renderActivityWorks={renderActivityWorks}
                copying={creatingWork === 'copy'}
                initialWork={active}
                subject={active ? subject(active.subject) : selected}
                subjects={all}
                initialSubjectId={workSubject}
                bankTasks={bankTasks}
                bankQuizzes={bank.questions}
                onImport={(data, fallback) =>
                    readWorkDraft(
                        data,
                        selected ? [selected] : all,
                        fallback,
                        bank,
                        demoWorks,
                        active ? Boolean(active.assessmentType) : assessments,
                    )
                }
                onClose={closeForm}
                onSave={(work) => {
                    const workBankId = bankIdOf(all.find((s) => s.id === work.subject));
                    if (creatingWork === 'copy') {
                        let copy;
                        updateLibrary((current) => {
                            const original = current.works.find((row) => row.id === active.id);
                            const latest = original
                                ? resolveWorkTasks(original, current.tasks, null, current.questions)
                                : active;
                            if (JSON.stringify(latest) !== JSON.stringify(active))
                                throw Error(
                                    'Исходная работа изменилась. Откройте форму копирования заново.',
                                );
                            const next = copyWorkLibrary(current, latest, work);
                            copy = resolveWorkTasks(
                                next.works.at(-1),
                                next.tasks,
                                null,
                                next.questions,
                            );
                            return next;
                        });
                        closeForm();
                        open(copy);
                        return;
                    }
                    const saved = {...active, ...work};
                    if (
                        !work.retake ||
                        work.assessmentType !== active?.assessmentType ||
                        work.subject !== active?.subject
                    )
                        delete saved.retakeNumber;
                    let registeredWork;
                    updateLibrary((current) => {
                        const existing = current.works.find((w) => w.id === work.id);
                        if (
                            active &&
                            JSON.stringify(
                                existing
                                    ? resolveWorkTasks(
                                          existing,
                                          current.tasks,
                                          null,
                                          current.questions,
                                      )
                                    : editableDemos.find((w) => w.id === work.id),
                            ) !== JSON.stringify(active)
                        ) {
                            throw Error(
                                'Работа изменилась в другой вкладке. Обновите страницу и снова откройте работу для редактирования.',
                            );
                        }
                        if (!active && existing)
                            throw Error(`Работа с ID «${work.id}» уже существует.`);
                        if (
                            active &&
                            !starts[work.id]?.work &&
                            (starts[work.id] ||
                                Object.hasOwn(drafts, work.id) ||
                                attempts[work.id]?.length ||
                                active.state === 'Зачтено')
                        ) {
                            const previous = existing
                                ? resolveWorkTasks(
                                      existing,
                                      current.tasks,
                                      starts[work.id],
                                      current.questions,
                                  )
                                : datedDemoWorks.find((w) => w.id === work.id);
                            const storedStarts =
                                JSON.parse(localStorage.getItem('practice.starts')) ?? {};
                            saveStarts({
                                ...storedStarts,
                                [work.id]: {
                                    startedAt: starts[work.id]?.startedAt ?? starts[work.id],
                                    work: previous,
                                },
                            });
                        }
                        const additions = registerWorkMaterials({
                            ...current,
                            works: numberRetakes([saved], current.works),
                        });
                        [registeredWork] = additions.works;
                        const record =
                            workBankId !== work.subject || saved.usesBankReferences
                                ? referenceWorkTasks(registeredWork)
                                : registeredWork;
                        return {
                            ...additions,
                            works: existing
                                ? current.works.map((w) => (w.id === work.id ? record : w))
                                : [...current.works, record],
                        };
                    });
                    if (active) open(registeredWork);
                    if (!active && catalogue) {
                        if (workSubject) setWorkSubject(work.subject);
                        if (assessments && assessmentTypeFilter)
                            setAssessmentTypeFilter(work.assessmentType);
                        setWorkQuery('');
                    }
                    setNow(Date.now());
                    closeForm();
                    filterSet('Все статусы');
                }}
            />
        );
    }
    if (
        active &&
        !teacher &&
        !Object.hasOwn(starts, active.id) &&
        !Object.hasOwn(drafts, active.id) &&
        !attempts[active.id]?.length &&
        active.state !== 'Зачтено'
    ) {
        return (
            <WorkStart
                work={active}
                subject={subject(active.subject)}
                now={now}
                returnAction={returnAction}
                busy={busy}
                onStart={() =>
                    withWorkAccess(active.id, () =>
                        navigator.locks.request('practice.starts', () => {
                            const time = Date.now();
                            setNow(time);
                            const storedLibrary = JSON.parse(
                                localStorage.getItem('practice.library'),
                            );
                            const storedBank = storedLibrary && withImportedData(storedLibrary);
                            const latest = storedBank?.works.find((w) => w.id === active.id);
                            if (
                                latest &&
                                JSON.stringify(
                                    resolveWorkTasks(
                                        latest,
                                        storedBank.tasks,
                                        null,
                                        storedBank.questions,
                                    ),
                                ) !== JSON.stringify(active)
                            )
                                throw new Error(
                                    'Условия работы изменились. Ознакомьтесь с ними перед началом.',
                                );
                            if (
                                active.awaitingOpening ||
                                latest?.awaitingOpening ||
                                time < Date.parse(active.opensAt)
                            )
                                throw new Error('Время открытия работы ещё не наступило.');
                            if (time >= deadlineOf(active) || active.activities?.length === 0)
                                return;
                            const saved =
                                JSON.parse(localStorage.getItem('practice.starts')) ?? starts;
                            const startedAt = new Date(time).toISOString();
                            const start = {startedAt, work: active};
                            saveStarts({...saved, [active.id]: saved[active.id] ?? start});
                        }),
                    )
                }
            />
        );
    }
    if (active?.activities) {
        const start = starts[active.id];
        const demo =
            editableDemos.includes(active) && datedDemoWorks.find((work) => work.id === active.id);
        const studentWork =
            start?.work ?? (demo || resolveWorkTasks(active, bankTasks, start, bank.questions));
        const status = state(studentWork);
        const showStatistics =
            teacher &&
            !active.awaitingOpening &&
            (!active.opensAt || Date.parse(active.opensAt) <= now);
        const rows = showStatistics
            ? reviewRows({
                  subject: subjectsById.get(active.subject),
                  currentWork: active,
                  studentWork,
                  status: status === 'Доступна' ? 'Не приступал' : status,
                  activityAttempts: activityAttempts[active.id] ?? {},
                  submissions: attempts[active.id] ?? [],
                  legacyStarted: Boolean(start) || Object.hasOwn(drafts, active.id),
              })
            : [];
        if (showStatistics) {
            const roster = rows.map((row) => {
                const decision = decisions[decisionKey(active.id, row.id)];
                return {
                    ...row,
                    teacherNote: decision?.teacherNote,
                    decision: decision?.version === reviewVersion(row.activities) ? decision : null,
                };
            });
            const reviewing = roster.find((row) => row.id === reviewStudent);
            return renderWorkspace(
                <>
                    <div hidden={Boolean(reviewing)}>
                        <WorkStatistics
                            key={active.id}
                            breadcrumbs={workBreadcrumbs}
                            work={active}
                            rows={roster}
                            onSelect={setReviewStudent}
                            onEdit={editWork}
                            onCopy={() => setCreatingWork('copy')}
                            editBlocked={busy}
                            editError={editFailure?.id === active.id && editFailure.message}
                        />
                    </div>
                    {reviewing && (
                        <SubmissionReview
                            key={reviewing.id}
                            work={active}
                            row={reviewing}
                            onBack={() => setReviewStudent(null)}
                            onDecision={(value) => {
                                const latest =
                                    JSON.parse(localStorage.getItem('practice.reviewDecisions')) ??
                                    {};
                                saveDecisions({
                                    ...latest,
                                    [decisionKey(active.id, reviewing.id)]: {
                                        ...value,
                                        version: reviewVersion(reviewing.activities),
                                    },
                                });
                            }}
                        />
                    )}
                </>,
            );
        }
        return (
            <AssignmentDetails
                breadcrumbs={workBreadcrumbs}
                renderActivityWorks={renderActivityWorks}
                work={active}
                subject={subject(active.subject)}
                teacher={teacher}
                onEdit={editWork}
                onCopy={() => setCreatingWork('copy')}
                activityAttempts={activityAttempts[active.id] ?? {}}
                onActivityUpdate={(id, transform) => updateActivity(active.id, id, transform)}
                reviewDecision={!teacher && studentDecision(active)}
                onOpenAccess={async () => {
                    try {
                        setEditFailure(null);
                        await withWorkAccess(active.id, () => {
                            const opened = new Date();
                            updateLibrary((current) => ({
                                ...current,
                                works: current.works.map((w) =>
                                    w.id === active.id ? openAssessment(w, opened) : w,
                                ),
                            }));
                            setNow(opened.getTime());
                        });
                    } catch (error) {
                        setEditFailure({id: active.id, message: error.message});
                    }
                }}
                editBlocked={teacher && busy ? editInProgress : ''}
                editError={editFailure?.id === active.id ? editFailure.message : ''}
                returnAction={returnAction}
            />
        );
    }
    if (settingsOpen && teacher) {
        return (
            <SubjectSettings
                existingSubjects={[...baseSubjects, ...extra]}
                subject={selected}
                copying={settingsOpen === 'copy'}
                onSave={saveSubject}
                onClose={() => showSettings(false)}
            />
        );
    }
    if (active) {
        const latestAttempt = attempts[active.id]?.at(-1);
        const showTasks =
            !active.question || (latestAttempt && latestAttempt.answer === drafts[active.id]);
        return (
            <WorkspacePage
                wide
                scrollHeader={!teacher}
                title={active.title}
                returnAction={returnAction}
            >
                <div className="assignmentLayout studentAssignment">
                    {active.question && (
                        <aside className="quizProgress">
                            <Card className="quizProgressCard">
                                <Text variant="subheader-2">Вопрос 1 из 1</Text>
                            </Card>
                        </aside>
                    )}
                    {showTasks && (
                        <aside className="singleAssignmentTask">
                            <Card className="quizProgressCard">
                                <Text variant="subheader-2">Задания</Text>
                                <Text>1. {active.title}</Text>
                            </Card>
                        </aside>
                    )}
                    <div className="activity studentActivityPanel">
                        {!teacher && <div className="attemptContext">Задание 1 из 1</div>}
                        <WorkSubject subject={subject(active.subject)} />
                        {renderActivityWorks(
                            {kind: active.question ? 'quiz' : 'program', id: active.id},
                            active.id,
                        )}
                        <small>Срок сдачи — {workDate(active)}</small>
                        {studentDecision(active)?.comment && (
                            <p>Комментарий преподавателя: {studentDecision(active).comment}</p>
                        )}
                        <MarkdownContent source={active.question || active.task} />
                        {active.question ? (
                            <Select
                                width="max"
                                aria-label="Ответ"
                                placeholder="Выберите ответ"
                                value={drafts[active.id] ? [drafts[active.id]] : []}
                                options={opts(active.answers)}
                                onUpdate={(v) => saveDrafts({...drafts, [active.id]: v[0]})}
                            />
                        ) : (
                            <div>
                                <div>main.cpp</div>
                                <React.Suspense fallback={<p role="status">Загрузка редактора…</p>}>
                                    <CodeEditor
                                        key={active.id}
                                        initialValue={drafts[active.id] ?? starter}
                                        onChange={(value) =>
                                            saveDrafts({...drafts, [active.id]: value})
                                        }
                                    />
                                </React.Suspense>
                            </div>
                        )}
                        <p className="note">
                            Демо · ответы сохраняются в этом браузере.
                            {!active.question && ' Проверка C++ недоступна.'}
                        </p>
                        {attempts[active.id]?.length > 0 && (
                            <p role="status">Последняя попытка: {state(active)}</p>
                        )}
                        {now >= deadlineOf(active) ? (
                            <p role="status">Срок сдачи истёк.</p>
                        ) : (
                            <Button
                                view="action"
                                disabled={active.question && !drafts[active.id]}
                                onClick={submit}
                            >
                                {active.question ? 'Проверить ответ' : 'Сохранить демо-отправку'}
                            </Button>
                        )}
                    </div>
                </div>
            </WorkspacePage>
        );
    }
    const renderCards = (items) => (
        <div className="cards">
            {items.map((s) => (
                <Card type="action" className="card" onClick={() => go('Предметы', s)} key={s.id}>
                    <SubjectCover {...coverSettings(s)} size={20} />
                    <div className="cardText">
                        <h3>{s.title}</h3>
                        <span>{semesterLabel(s)}</span>
                    </div>
                    <div className="cardFoot">
                        {teacher ? (
                            <SubjectGroups groups={s.groups ?? [demoGroup]} />
                        ) : (
                            <span>{s.teacher}</span>
                        )}
                        {ico(ChevronRight, 16)}
                    </div>
                </Card>
            ))}
        </div>
    );
    const table = (
        <CatalogueTable
            label={assessments ? assessmentPage : 'Практические работы'}
            rows={overview ? displayWorks.slice(0, overviewWorkLimit) : displayWorks}
            onOpen={open}
            icon={(work) => workIcon(work, Boolean(selected))}
            subjectLabel={(w) => subject(w.subject).title}
            emptyMessage={
                catalogue &&
                (workQuery.trim() ||
                    workSubject ||
                    assessmentTypeFilter ||
                    filter !== 'Все статусы')
                    ? 'По выбранным условиям работ нет.'
                    : 'Работ пока нет.'
            }
            columns={[
                ...(assessments
                    ? [
                          {
                              id: 'start',
                              name: 'Начало',
                              template: (w) =>
                                  new Date(w.opensAt).toLocaleString('ru-RU', {
                                      dateStyle: 'short',
                                      timeStyle: 'short',
                                  }),
                          },
                      ]
                    : []),
                {id: 'deadline', name: 'Срок сдачи', template: workDate},
                ...(teacher
                    ? []
                    : [
                          {
                              id: 'status',
                              name: 'Статус',
                              template: (w) => <StatusLabel status={state(w)} />,
                          },
                      ]),
            ]}
        />
    );
    const filters = (
        <OptionWidthSelect
            aria-label="Статус работы"
            value={[filter]}
            options={opts([
                'Все статусы',
                'Срок истёк',
                'Доступна',
                'В работе',
                'Зачтено',
                'Отправлено',
                'Ожидает проверки',
                'На доработке',
            ])}
            onUpdate={(v) => filterSet(v[0])}
        />
    );
    if (teacher && page === 'Банк задач и тестов') {
        return (
            <TaskBank
                subjects={all}
                linkedWorks={linkedWorks}
                renderActivityWorks={renderActivityWorks}
                tasks={bankTasks}
                bank={bank}
                save={updateLibrary}
                renderWorkspace={renderWorkspace}
            />
        );
    }
    if (catalogue) {
        return renderWorkspace(
            <article className="bankPage">
                <h1>{page}</h1>
                <div className="assignmentControls">
                    <SubjectFilter subjects={all} value={workSubject} onChange={setWorkSubject} />
                    {assessments && (
                        <OptionWidthSelect
                            aria-label="Вид аттестации"
                            value={[assessmentTypeFilter]}
                            options={[
                                {value: '', content: 'Все виды аттестации'},
                                {value: 'credit', content: 'Зачёты'},
                                {value: 'exam', content: 'Экзамены'},
                            ]}
                            onUpdate={([type]) => setAssessmentTypeFilter(type)}
                        />
                    )}
                    {!teacher && filters}
                    {teacher && (
                        <CreateButton
                            view="action"
                            disabled={!all.length}
                            onClick={() => setCreatingWork(true)}
                        >
                            {assessments
                                ? 'Создать зачёт или экзамен'
                                : 'Создать практическую работу'}
                        </CreateButton>
                    )}
                </div>
                <SearchInput
                    controlProps={{
                        'aria-label': assessments
                            ? 'Поиск по зачётам и экзаменам'
                            : 'Поиск по практическим работам',
                    }}
                    placeholder="Найти по названию работы"
                    value={workQuery}
                    onUpdate={setWorkQuery}
                    hasClear
                />
                {table}
            </article>,
        );
    }
    if (page === 'Предметы' && !selected) {
        const subjectYear = selectedSubjectYear ?? current.academicYear;
        const years = [
            ...new Set([current.academicYear, ...all.map(academicYearOf).filter(Boolean)]),
        ]
            .sort()
            .reverse();
        const semesters = [...new Set(all.map(semesterNumberOf).filter(Boolean))].sort(
            (a, b) => a - b,
        );
        const query = subjectQuery.trim().toLowerCase();
        const matches = all.filter(
            (s) =>
                (!subjectYear || academicYearOf(s) === subjectYear) &&
                (!subjectSemester || semesterNumberOf(s) === Number(subjectSemester)) &&
                s.title.toLowerCase().includes(query),
        );
        return renderWorkspace(
            <article className="bankPage">
                <h1>Предметы</h1>
                <div className="assignmentControls">
                    <OptionWidthSelect
                        aria-label="Учебный год"
                        filterable
                        value={[subjectYear]}
                        options={[{value: '', content: 'Все учебные годы'}, ...opts(years)]}
                        onUpdate={([year]) => setSubjectYear(year)}
                    />
                    <OptionWidthSelect
                        aria-label="Семестр"
                        filterable
                        value={[subjectSemester]}
                        options={[
                            {value: '', content: 'Все семестры'},
                            ...semesters.map((number) => ({
                                value: String(number),
                                content: `Семестр ${number}`,
                            })),
                        ]}
                        onUpdate={([semester]) => setSubjectSemester(semester)}
                    />
                    {teacher && (
                        <CreateButton view="action" onClick={() => showSettings(true)}>
                            Создать предмет
                        </CreateButton>
                    )}
                </div>
                <SearchInput
                    controlProps={{'aria-label': 'Поиск по предметам'}}
                    placeholder="Найти по названию предмета"
                    value={subjectQuery}
                    onUpdate={setSubjectQuery}
                    hasClear
                />
                {matches.length ? (
                    renderCards(matches)
                ) : (
                    <p role="status">
                        {query || subjectYear || subjectSemester
                            ? 'По выбранным условиям предметов нет.'
                            : 'Предметов пока нет.'}
                    </p>
                )}
            </article>,
        );
    }
    return renderWorkspace(
        <article>
            {selected ? (
                <div className="title">
                    <div>
                        <h1>{selected.title}</h1>
                        <p>
                            {selected.teacher} · {semesterLabel(selected)}
                        </p>
                    </div>
                    {teacher && (
                        <WorkHeaderActions
                            menuLabel="Действия с предметом"
                            onEdit={() => showSettings(true)}
                            onCopy={() => showSettings('copy')}
                        />
                    )}
                </div>
            ) : (
                <h1 className="visuallyHidden">{page}</h1>
            )}
            {!selected && (
                <section className={overview ? 'overviewSubjects' : undefined}>
                    {overview && (
                        <div className="sectionTitle">
                            <h2>Предметы</h2>
                            <Button view="flat" onClick={() => go('Предметы')}>
                                Все предметы
                                <Button.Icon>
                                    <Icon data={ChevronRight} />
                                </Button.Icon>
                            </Button>
                        </div>
                    )}
                    {listedSubjects.length ? (
                        renderCards(
                            overview
                                ? listedSubjects.slice(0, overviewSubjectLimit)
                                : listedSubjects,
                        )
                    ) : (
                        <p>Предметов пока нет.</p>
                    )}
                </section>
            )}
            {(overview || selected) && (
                <div className={overview ? 'overviewWorks' : undefined}>
                    {overview && (
                        <section>
                            <div className="sectionTitle">
                                <h2>{assessmentPage}</h2>
                                <Button view="flat" onClick={() => go(assessmentPage)}>
                                    Все зачёты и экзамены
                                    <Button.Icon>
                                        <Icon data={ChevronRight} />
                                    </Button.Icon>
                                </Button>
                            </div>
                            {upcomingAssessments.length ? (
                                <Card className="workList">
                                    <CatalogueTable
                                        label={assessmentPage}
                                        rows={upcomingAssessments.slice(0, overviewWorkLimit)}
                                        icon={workIcon}
                                        onOpen={open}
                                        canOpen={(work) =>
                                            teacher ||
                                            (!work.awaitingOpening &&
                                                Date.parse(work.opensAt) <= now)
                                        }
                                        columns={[
                                            {
                                                id: 'start',
                                                name: 'Начало',
                                                template: (work) =>
                                                    new Date(work.opensAt).toLocaleString('ru-RU', {
                                                        dateStyle: 'short',
                                                        timeStyle: 'short',
                                                    }),
                                            },
                                        ]}
                                    />
                                </Card>
                            ) : (
                                <EmptyOverview icon={Medal}>
                                    Нет предстоящих зачётов и экзаменов
                                </EmptyOverview>
                            )}
                        </section>
                    )}
                    <section>
                        <div className="sectionTitle">
                            <h2>Практические работы</h2>
                            <div className="assignmentControls">
                                {!teacher && !overview && filters}
                                {overview && (
                                    <Button view="flat" onClick={() => go('Практические работы')}>
                                        Все практические работы
                                        <Button.Icon>
                                            <Icon data={ChevronRight} />
                                        </Button.Icon>
                                    </Button>
                                )}
                                {teacher && selected && (
                                    <CreateButton
                                        view="action"
                                        onClick={() => setCreatingWork(true)}
                                    >
                                        Создать практическую работу
                                    </CreateButton>
                                )}
                            </div>
                        </div>
                        {overview && !displayWorks.length ? (
                            <EmptyOverview icon={PencilToSquare}>
                                Нет текущих практических работ
                            </EmptyOverview>
                        ) : (
                            <Card className="workList">{table}</Card>
                        )}
                    </section>
                </div>
            )}
            {selected && (
                <div className="subjectInfo">
                    {[
                        ['Описание и критерии оценивания', selected.description],
                        ['Частые вопросы и ответы', selected.faq],
                        ['Критерии приёма работ для преподавателей', teacher && selected.review],
                    ].map(
                        ([label, body]) =>
                            body && (
                                <Card key={label}>
                                    <h2>{label}</h2>
                                    <MarkdownContent source={body} />
                                </Card>
                            ),
                    )}
                </div>
            )}
        </article>,
    );
}
async function renderApp() {
    const InterviewMeter =
        import.meta.env.VITE_INTERVIEW_METER === 'true'
            ? (await import('./InterviewMeter')).default
            : null;
    await dateSettings.loadLocale('ru');
    dateSettings.setLocale('ru');
    createRoot(document.querySelector('#root')).render(
        <AppearanceProvider>
            <ToasterProvider toaster={new Toaster()}>
                <App />
                {InterviewMeter && <InterviewMeter />}
                <ToasterComponent />
            </ToasterProvider>
        </AppearanceProvider>,
    );
}

renderApp();
