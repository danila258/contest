import React from 'react';
import {Button, Text} from '@gravity-ui/uikit';
import {WorkHeaderActions} from './WorkHeaderActions';
import {WorkspacePage} from './WorkspacePage';
import TeacherActivityPreview from './TeacherActivityPreview';

import {formatWorkDate, WorkDescription, WorkSubject, WorkSummary} from './WorkSummary';

export function AssignmentDetails({
    renderActivityWorks,
    work,
    subject,
    onOpenAccess,
    editBlocked,
    editError,
    onEdit,
    onCopy,
    returnAction,
    breadcrumbs,
}) {
    const conditions = [
        work.sequential && 'Задания открываются по порядку после успешной проверки.',
        work.review && 'Для зачёта требуется подтверждение преподавателя.',
    ].filter(Boolean);
    return (
        <WorkspacePage
            title={work.title}
            returnAction={returnAction}
            breadcrumbs={breadcrumbs}
            headerActions={
                <WorkHeaderActions onEdit={onEdit} onCopy={onCopy} editBlocked={editBlocked} />
            }
            actions={
                work.awaitingOpening || editBlocked || editError ? (
                    <>
                        {(editBlocked || editError) && (
                            <Text role="status">{editBlocked || editError}</Text>
                        )}
                        {onOpenAccess && work.awaitingOpening && (
                            <Button
                                view="action"
                                size="l"
                                disabled={Boolean(editBlocked)}
                                onClick={onOpenAccess}
                            >
                                Открыть доступ
                            </Button>
                        )}
                    </>
                ) : null
            }
        >
            <div className="subjectInfo">
                {!breadcrumbs && <WorkSubject subject={subject} />}
                {(work.awaitingOpening || work.plannedStart) && (
                    <p>
                        Плановое начало — {formatWorkDate(work.plannedStart ?? work.opensAt)}.
                        Длительность — {(Date.parse(work.dueAt) - Date.parse(work.opensAt)) / 60000}{' '}
                        мин.
                    </p>
                )}
                {work.awaitingOpening ? (
                    <p>Доступ закрыт. Отсчёт начнётся при открытии преподавателем.</p>
                ) : (
                    <WorkSummary
                        opensAt={work.opensAt}
                        dueAt={work.dueAt}
                        conditions={conditions}
                    />
                )}
                <WorkDescription description={work.description} />
                {!work.activities.length && <p>В этой работе пока нет заданий.</p>}
                <section className="assignmentLayout">
                    {work.activities.map((item, index) => (
                        <section key={item.id}>
                            <header className="activitySummaryHeading">
                                <Text color="secondary">
                                    {index + 1}.{' '}
                                    {item.kind === 'quiz' ? 'Тест' : 'Задача на программирование'}
                                </Text>
                                <h2>{item.title}</h2>
                            </header>
                            {renderActivityWorks(item, work.id)}
                            <TeacherActivityPreview item={item} />
                        </section>
                    ))}
                </section>
            </div>
        </WorkspacePage>
    );
}
