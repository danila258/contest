import React, {useEffect, useState} from 'react';
import {Text} from '@gravity-ui/uikit';
import {api} from './api';
import {workRecord} from './records';
import {SubmissionReview} from './SubmissionReview.jsx';
import {WorkStatistics} from './WorkStatistics';

function studentRow(student, work) {
    const snapshot = student.snapshot ? workRecord({data: student.snapshot}) : work;
    const activities = snapshot.activities.map((item, pos) => ({
        item,
        started: student.attempts?.some((a) => a.pos === pos),
        history: (student.history ?? [])
            .filter((s) => s.pos === pos)
            .map((s) => ({
                ...s,
                time: s.created,
                status: s.passed == null ? 'Проверяется' : s.passed ? 'Зачтено' : 'Не зачтено',
            })),
        passed: student.latest?.[pos]?.passed ?? false,
        successful: student.successful?.includes(pos) ?? false,
    }));
    const state = student.state ?? 'new';
    return {
        ...student,
        attemptRecords: student.attempts,
        snapshot,
        activities,
        state,
        group: student.groups.join(', '),
        attempts: student.history?.length ?? 0,
        teacherNote: student.reviews?.find((r) => r.note)?.note,
        decision: {
            approved: state === 'approved' ? true : state === 'revise' ? false : undefined,
            comment: student.reviews?.find((r) => r.comment)?.comment,
        },
    };
}

export function Results(props) {
    const [rows, setRows] = useState([]),
        [student, select] = useState(null),
        [events, setEvents] = useState([]),
        [error, setError] = useState('');
    const current = rows.find((r) => r.id === student);
    const sequence = React.useRef(0);
    async function load() {
        const n = ++sequence.current;
        try {
            const list = await api('/reviews?work=' + props.work.id);
            const sid = list.find((r) => r.id === student)?.start;
            const records = sid ? await api('/events?sid=' + sid) : [];
            if (sequence.current === n) {
                setRows(list.map((s) => studentRow(s, props.work)));
                setEvents(records);
                setError('');
            }
        } catch (e) {
            if (n === sequence.current) {
                setError(e.message);
                if (e.status === 403) setRows([]);
            }
        }
    }
    useEffect(() => {
        load();
        window.addEventListener('focus', load);
        const timer = setInterval(load, 5000);
        return () => {
            sequence.current++;
            clearInterval(timer);
            window.removeEventListener('focus', load);
        };
    }, [student, props.work.revision]);
    async function decide({approved, comment, teacherNote, commentOnly, generation}) {
        await api('/reviews/' + current.start, 'POST', {
            generation: generation ?? current.generation,
            decision: commentOnly ? 'comment' : approved ? 'approve' : 'revise',
            comment,
            note: teacherNote,
        });
        await load();
    }
    return (
        <>
            {error && (
                <Text role="alert" color="danger">
                    {error}
                </Text>
            )}
            <div hidden={!!current}>
                <WorkStatistics {...props} rows={rows} onSelect={select} />
            </div>
            {current && (
                <SubmissionReview
                    key={current.id}
                    row={current}
                    work={current.snapshot}
                    onBack={() => select(null)}
                    onDecision={decide}
                    events={events}
                    reload={load}
                />
            )}
        </>
    );
}
