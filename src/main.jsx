import {SearchInput} from './SearchInput';
import {CreateButton} from './CreateButton';
import {OptionWidthSelect} from './OptionWidthSelect';
import {api, session, login, clearSession} from './api';
import {catalogue as loadCatalogue, workPath, workBody, subjectBody, materialBody} from './records';
import {ApiKeys} from './ApiKeys';
import {Results} from './Results';
import React, {useState} from 'react';
import {settings as dateSettings} from '@gravity-ui/date-utils';
import {createRoot} from 'react-dom/client';
import {
    Button,
    Card,
    Text,
    Icon,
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
import {worksUsingActivity} from './activityData';
import {CatalogueTable} from './CatalogueTable';
import {TaskBank} from './TaskBank';
import {editInProgress} from './workAccess';
import {WorkStart} from './WorkStart';
import {AssignmentDetails} from './AssignmentDetails';
import {AppearanceProvider} from './Appearance';
import {assessmentPage} from './assessment';
import {WorkBreadcrumbs} from './WorkBreadcrumbs';
import {WorkHeaderActions} from './WorkHeaderActions';
import {StudentWorkspace} from './StudentWorkspace';
import {SubjectSettings} from './SubjectSettings';

import {LoginPage} from './LoginPage';
import {WorkspaceNavigation} from './WorkspaceNavigation';

import MarkdownContent from './MarkdownContent';
import {StatusLabel} from './StatusLabel';
const overviewSubjectLimit = 8;
const overviewWorkLimit = 4;

const deadlineOf = (work) => Date.parse(work.dueAt);
const workDate = (work) =>
    work.awaitingOpening
        ? 'После открытия доступа'
        : new Date(work.dueAt).toLocaleString('ru-RU', {
              timeZone: 'Europe/Moscow',
              dateStyle: 'short',
              timeStyle: 'short',
          });
const ico = (data, size = 18) => <Icon data={data} size={size} />;
const opts = (labels) => labels.map((value) => ({value, content: value}));
function workIcon(work, showBook = true) {
    if (work.assessmentType === 'credit') return FileCheck;
    if (work.assessmentType === 'exam') return GraduationCap;
    if (work.activities) return showBook ? BookOpen : null;
    return work.question ? ListUl : Code;
}

function App() {
    const [user, setUser] = useState(null),
        [message, setMessage] = useState(''),
        [loading, setLoading] = useState(Boolean(session()));
    function enter(profile) {
        if (profile.role === 'admin') {
            api('/auth/logout', 'POST').catch(() => {});
            clearSession();
            throw Error('Для управления аккаунтами используйте API администратора.');
        }
        setMessage('');
        setUser(profile);
    }
    React.useEffect(() => {
        function expired() {
            setUser(null);
            setMessage('Сеанс истёк. Войдите снова.');
        }
        window.addEventListener('session-ended', expired);
        if (session())
            api('/auth/me')
                .then(enter)
                .catch((e) => setMessage(e.message))
                .finally(() => setLoading(false));
        return () => window.removeEventListener('session-ended', expired);
    }, []);
    async function logout() {
        try {
            history.replaceState(null, '', location.pathname);
            await api('/auth/logout', 'POST');
            clearSession();
            setMessage('');
        } catch (e) {
            clearSession();
            setMessage(e.message + ' Локальный сеанс закрыт.');
        }
    }
    if (loading) return <p>Восстановление сеанса…</p>;
    return user ? (
        <Workspace user={user} onLogout={logout} />
    ) : (
        <LoginPage
            message={message}
            onLogin={async (name, password) => enter(await login(name, password))}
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

function Workspace({user, onLogout}) {
    const teacher = user.role === 'teacher';
    const [compactNavigation, setCompactNavigation] = useState(false);
    const materialId = teacher && new URLSearchParams(location.search).get('material');
    const [page, pageSet] = useState(materialId ? 'Банк задач и тестов' : 'Главная'),
        [subjectId, select] = useState(null),
        [filter, filterSet] = useState('Все статусы');
    const [workId, setWorkId] = useState(() => location.hash.slice(1));
    const [bank, setBank] = useState({
        subjects: [],
        works: [],
        tasks: [],
        questions: [],
        theory: [],
        users: [],
        groups: [],
        offset: 0,
    });
    const [failure, setFailure] = useState(''),
        [creatingWork, setCreatingWork] = useState(false),
        [settingsOpen, showSettings] = useState(false);
    const [editFailure, setEditFailure] = useState(null);
    const flush = React.useRef(null),
        request = React.useRef(0),
        lock = React.useRef(null);
    const refresh = React.useCallback(async () => {
        if (settingsOpen || creatingWork) return;
        const n = ++request.current;
        try {
            const data = await loadCatalogue(teacher);
            if (request.current === n) {
                setBank(data);
                setFailure('');
            }
        } catch (e) {
            if (request.current === n) setFailure(e.message);
        }
    }, [teacher, settingsOpen, creatingWork]);
    React.useEffect(() => {
        refresh();
        window.addEventListener('focus', refresh);
        const timer = setInterval(refresh, workId ? 6000 : 30000);
        return () => {
            request.current++;
            clearInterval(timer);
            window.removeEventListener('focus', refresh);
        };
    }, [refresh, workId, page, subjectId]);
    const {subjects: all, works, tasks: bankTasks} = bank;
    const editable = all.filter((s) => s.rights?.includes('edit'));
    const selected = all.find((s) => s.id === subjectId);
    const active = works.find((w) => w.id === workId);
    const busy = active?.locked;
    const canEdit = editable.some((s) => s.id === active?.subject);
    async function navigate(action) {
        try {
            await flush.current?.();
            action();
        } catch (e) {
            setFailure(e.message);
        }
    }
    function open(work) {
        navigate(() => {
            history.replaceState(null, '', location.pathname + (work ? '#' + work.id : ''));
            setWorkId(work?.id);
        });
    }
    function release() {
        const lease = lock.current;
        if (!lease) return;
        clearInterval(lease.timer);
        lock.current = null;
        api(lease.path + '?token=' + lease.token, 'DELETE', undefined, {keepalive: true}).catch(
            () => {},
        );
    }
    function closeForm() {
        release();
        setCreatingWork(false);
        refresh();
    }
    React.useEffect(() => {
        window.addEventListener('pagehide', release);
        return () => {
            release();
            window.removeEventListener('pagehide', release);
        };
    }, []);
    async function editWork() {
        const path = workPath(active) + '/' + active.id + '/lock';
        try {
            setEditFailure(null);
            const lease = await api(path, 'POST');
            lease.path = path;
            lease.timer = setInterval(async () => {
                if (lease.renewing) return;
                lease.renewing = true;
                try {
                    const renewed = await api(path + '?token=' + lease.token, 'POST');
                    if (lock.current !== lease) {
                        await api(path + '?token=' + renewed.token, 'DELETE');
                        return;
                    }
                    lease.token = renewed.token;
                    setFailure('');
                } catch (e) {
                    if (lock.current === lease) setFailure(e.message);
                } finally {
                    lease.renewing = false;
                }
            }, 60000);
            lock.current = lease;
            setCreatingWork('edit');
        } catch (e) {
            setEditFailure({id: active.id, message: e.message});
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
    const [clock, setNow] = useState(Date.now);
    const now = clock + bank.offset;
    const subjectsById = new Map(all.map((s) => [s.id, s]));
    const availableForLinks = works.filter(
        (w) =>
            subjectsById.has(w.subject) &&
            (teacher || (!w.awaitingOpening && (!w.opensAt || Date.parse(w.opensAt) <= now))),
    );
    function linkedWorks(item) {
        if (item.kind === 'theory')
            return availableForLinks.filter((work) =>
                work.activities.some((a) => item.taskIds.includes(a.taskId)),
            );
        return worksUsingActivity(availableForLinks, item, undefined, bank.questions);
    }
    function renderActivityWorks(item) {
        return <ActivityWorks works={linkedWorks(item)} subjects={subjectsById} />;
    }
    const current = currentSemester();
    const listedSubjects =
        page === 'Главная' ? all.filter((s) => inCurrentSemester(s, current)) : all;
    const subject = (id) => subjectsById.get(id);
    function state(work) {
        const label = {
            approved: 'Зачтено',
            checking: 'Отправлено',
            waiting: 'Ожидает проверки',
            revise: 'На доработке',
        }[work.progress?.state];
        if (label) return label;
        if (deadlineOf(work) <= now && !work.progress?.availability.some((a) => a.canBegin))
            return 'Срок истёк';
        return work.start ? 'В работе' : 'Доступна';
    }
    const overview = page === 'Главная';
    const visibleWorks = works.filter((w) => {
        if (
            Boolean(w.assessmentType) !== assessments ||
            !listedSubjects.some((s) => s.id === w.subject)
        )
            return false;
        const opened = !w.awaitingOpening && (!w.opensAt || Date.parse(w.opensAt) <= now);
        if (teacher && !overview) return true;
        return opened && ((!teacher && !overview) || deadlineOf(w) > now);
    });
    if (overview) visibleWorks.sort((a, b) => deadlineOf(a) - deadlineOf(b));
    const upcomingAssessments = overview
        ? works
              .filter(
                  (work) =>
                      work.assessmentType &&
                      listedSubjects.some((s) => s.id === work.subject) &&
                      deadlineOf(work) > now,
              )
              .sort((a, b) => Date.parse(a.opensAt) - Date.parse(b.opensAt))
        : [];
    React.useEffect(() => {
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), 10000);
        return () => clearInterval(timer);
    }, [bank]);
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
        navigate(() => {
            history.replaceState(null, '', location.pathname);
            setWorkId(null);
            if (next !== 'Предметы') {
                setSubjectQuery('');
                setSubjectYear(null);
                setSubjectSemester('');
            }
            setWorkSubject('');
            setAssessmentTypeFilter('');
            setWorkQuery('');
            pageSet(next);
            select(s?.id);
            filterSet('Все статусы');
            refresh();
        });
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
    const workBreadcrumbs = active && (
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
    async function saveSubject(form) {
        const edit = selected && settingsOpen !== 'copy';
        const saved = await api(
            '/workspace/subjects' + (edit ? '/' + selected.id : ''),
            edit ? 'PUT' : 'POST',
            subjectBody(form, selected, settingsOpen === 'copy'),
        );
        showSettings(false);
        go('Предметы', saved);
    }
    async function saveMaterial(item) {
        const path = {quiz: '/quizzes', program: '/tasks', theory: '/questions'}[item.kind];
        await api(
            path + (item.existing ? '/' + item.id + '?revision=' + item.revision : ''),
            item.existing ? 'PUT' : 'POST',
            materialBody(item),
        );
        await refresh();
    }
    async function saveWork(work) {
        const edit = creatingWork === 'edit';
        const path =
            workPath(work) +
            (edit
                ? '/' + active.id + '?revision=' + active.revision + '&token=' + lock.current.token
                : creatingWork === 'copy'
                  ? '/' + active.id + '/copy?revision=' + active.revision
                  : '');
        const body = workBody(work);
        if (edit && active.plannedStart) body.opensAt = active.plannedStart;
        const saved = await api(path, edit ? 'PUT' : 'POST', body);
        if (edit) {
            clearInterval(lock.current.timer);
            lock.current = null;
        }
        closeForm();
        open(saved);
    }
    function renderWorkspace(content) {
        return (
            <WorkspaceNavigation
                page={page}
                go={go}
                teacher={teacher}
                user={user}
                onLogout={() => navigate(onLogout)}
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
                    {failure && (
                        <Text role="alert" color="danger">
                            {failure} <Button onClick={refresh}>Повторить</Button>
                        </Text>
                    )}
                    {content}
                </main>
            </WorkspaceNavigation>
        );
    }
    if (page === 'Ключи API' && teacher) return renderWorkspace(<ApiKeys />);
    if (creatingWork && teacher)
        return (
            <AssignmentForm
                lockError={failure}
                assessments={active ? Boolean(active.assessmentType) : assessments}
                linkedWorks={linkedWorks}
                copying={creatingWork === 'copy'}
                initialWork={active}
                subject={active ? subject(active.subject) : selected}
                subjects={editable}
                initialSubjectId={editable.some((s) => s.id === workSubject) ? workSubject : ''}
                bankTasks={bankTasks}
                bankQuizzes={bank.questions}
                onImport={(data, fallback) =>
                    readWorkDraft(
                        data,
                        selected ? [selected] : editable,
                        fallback,
                        bank,
                        [],
                        assessments,
                    )
                }
                onClose={closeForm}
                onSave={saveWork}
            />
        );
    if (active && !teacher && !active.start)
        return (
            <WorkStart
                loadError={failure}
                work={active}
                subject={subject(active.subject)}
                now={now}
                returnAction={returnAction}
                busy={busy}
                onStart={async () => {
                    await api(
                        '/attempts/start/' + active.id + '?revision=' + active.revision,
                        'POST',
                    );
                    await refresh();
                }}
            />
        );
    if (active && !teacher)
        return renderWorkspace(
            <StudentWorkspace
                key={active.id}
                work={active}
                breadcrumbs={workBreadcrumbs}
                flush={flush}
                refresh={refresh}
                status={state(active)}
            />,
        );
    if (active) {
        const props = {
            work: active,
            breadcrumbs: workBreadcrumbs,
            onEdit: canEdit ? editWork : null,
            onCopy: canEdit ? () => setCreatingWork('copy') : null,
            editError: editFailure?.id === active.id && editFailure.message,
        };
        if (
            subject(active.subject)?.rights.includes('review') &&
            !active.awaitingOpening &&
            Date.parse(active.opensAt) <= now
        )
            return renderWorkspace(<Results key={active.id} {...props} editBlocked={busy} />);
        return (
            <AssignmentDetails
                {...props}
                subject={subject(active.subject)}
                onOpenAccess={
                    canEdit
                        ? async () => {
                              try {
                                  await api('/assessments/' + active.id + '/open', 'POST');
                                  await refresh();
                              } catch (e) {
                                  setEditFailure({id: active.id, message: e.message});
                              }
                          }
                        : null
                }
                editBlocked={busy ? editInProgress : ''}
                returnAction={returnAction}
            />
        );
    }
    if (settingsOpen && teacher)
        return (
            <SubjectSettings
                existingSubjects={all}
                user={user}
                users={bank.users}
                groups={bank.groups}
                subject={selected}
                copying={settingsOpen === 'copy'}
                onSave={saveSubject}
                onClose={() => showSettings(false)}
            />
        );
    const deadlines = new Map();
    for (const w of works) {
        if (
            !w.awaitingOpening &&
            deadlineOf(w) > now &&
            Date.parse(w.opensAt) <= now &&
            (!deadlines.has(w.subject) || deadlineOf(deadlines.get(w.subject)) > deadlineOf(w))
        )
            deadlines.set(w.subject, w);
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
                            <SubjectGroups groups={s.groupNames} />
                        ) : (
                            <span>
                                {deadlines.has(s.id)
                                    ? 'Ближайший срок · ' + workDate(deadlines.get(s.id))
                                    : s.teacher}
                            </span>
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
                                      timeZone: 'Europe/Moscow',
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
                initialPreviewId={materialId}
                subjects={all}
                linkedWorks={linkedWorks}
                renderActivityWorks={renderActivityWorks}
                tasks={bankTasks}
                bank={bank}
                save={saveMaterial}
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
                    {teacher && editable.length > 0 && (
                        <CreateButton view="action" onClick={() => setCreatingWork(true)}>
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
                            onEdit={
                                selected.rights.some((r) => ['edit', 'manage_access'].includes(r))
                                    ? () => showSettings(true)
                                    : null
                            }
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
                                                        timeZone: 'Europe/Moscow',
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
                                {teacher && selected?.rights.includes('edit') && (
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
