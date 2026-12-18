import React, {useState} from 'react';
import {Text} from '@gravity-ui/uikit';
import {SearchableSelect} from './SearchInput';
import {ActivityTab, ReviewHeader} from './ReviewLayout';
import {WorkDescription, formatWorkDate} from './WorkSummary';
import {legacyAttempt, legacyItem} from './submissionReview';
import {beginAttempt} from './studentAttempt';
import StudentActivity from './StudentActivity';

function singleTaskState(item, work, legacy) {
    const draft = beginAttempt(item, 0);
    if (legacy.answer != null) {
        if (work.question) draft.answers.answer = [legacy.answer];
        else draft.sources['main.cpp'] = legacy.answer;
    }
    return {draft, history: legacy.attempts.map((entry) => legacyAttempt(work, entry))};
}

export function StudentWorkspace({
    work,
    attempts,
    update,
    legacy,
    breadcrumbs,
    feedback,
}) {
    const [index, setIndex] = useState(0);
    const items = work.activities ?? [legacyItem(work)];
    const item = items[index];
    const firstUnpassed = items.findIndex(
        (entry) => attempts[entry.id]?.history.at(-1)?.status !== 'Зачтено',
    );
    const options = items.map((entry, i) => ({
        value: String(i),
        content: entry.title,
        disabled: Boolean(work.sequential && firstUnpassed >= 0 && i > firstUnpassed),
    }));
    const navigation = items.length > 1 && (
        <nav className="reviewTaskTabs" aria-label="Задания работы">
            {items.length > 6 ? (
                <SearchableSelect
                    aria-label="Выбрать задание"
                    label="Задание"
                    width="max"
                    options={options}
                    value={[String(index)]}
                    onUpdate={([value]) => setIndex(Number(value))}
                />
            ) : (
                items.map((entry, i) => (
                    <ActivityTab
                        key={entry.id}
                        item={entry}
                        selected={index === i}
                        credited={attempts[entry.id]?.history.at(-1)?.status === 'Зачтено'}
                        disabled={options[i].disabled}
                        onClick={() => setIndex(i)}
                    />
                ))
            )}
        </nav>
    );
    return (
        <>
            <ReviewHeader breadcrumbs={breadcrumbs}>
                <Text color="secondary">Срок сдачи — {formatWorkDate(work.dueAt)}</Text>
            </ReviewHeader>
            <article className="resultsBody submissionReview studentWorkspace">
                <WorkDescription description={work.description} />
                {feedback && (
                    <Text role="status">
                        Проверка преподавателя: {feedback.approved ? 'Зачтено' : 'На доработке'}
                        {feedback.comment && ' · ' + feedback.comment}
                    </Text>
                )}
                {item ? (
                    <StudentActivity
                        key={item.id}
                        item={item}
                        position={'Задание ' + (index + 1) + ' из ' + items.length}
                        navigation={navigation}
                        state={legacy ? singleTaskState(item, work, legacy) : attempts[item.id]}
                        legacy={legacy}
                        due={Date.parse(work.dueAt)}
                        update={(transform) => update(item.id, transform)}
                    />
                ) : (
                    <Text>В этой работе пока нет заданий.</Text>
                )}
            </article>
        </>
    );
}
