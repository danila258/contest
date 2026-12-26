import React, {useState} from 'react';
import {Text} from '@gravity-ui/uikit';
import {SearchableSelect} from './SearchInput';
import {ActivityTab, ReviewHeader} from './ReviewLayout';
import {WorkDescription, formatWorkDate} from './WorkSummary';
import StudentActivity from './StudentActivity';
export function StudentWorkspace({work, breadcrumbs, flush, refresh, status}) {
    const {availability, latest, reviews} = work.progress;
    const [chosen, setChosen] = useState(() =>
        Math.max(
            0,
            availability.findIndex((a) => a.active && !a.blocked),
        ),
    );
    const [error, setError] = useState('');
    const index = availability[chosen]?.blocked ? 0 : chosen;
    async function setIndex(i) {
        try {
            await flush.current?.();
            setError('');
            setChosen(i);
        } catch (e) {
            setError(e.message);
        }
    }
    const items = work.activities,
        item = items[index];
    const options = items.map((entry, i) => ({
        value: String(i),
        content: entry.title,
        disabled: availability[i].blocked,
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
                        credited={latest[i]?.passed}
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
                <Text role="status">{status}</Text>
                {error && <Text role="alert">{error}</Text>}
                {reviews.map((r, i) => (
                    <Text key={i}>Комментарий преподавателя · {r.comment}</Text>
                ))}
                {item ? (
                    <StudentActivity
                        key={item.id}
                        item={item}
                        position={'Задание ' + (index + 1) + ' из ' + items.length}
                        navigation={navigation}
                        work={work}
                        index={index}
                        flush={flush}
                        refresh={refresh}
                    />
                ) : (
                    <Text>В этой работе пока нет заданий.</Text>
                )}
            </article>
        </>
    );
}
