import {CreateButton} from './CreateButton';
import {ValidatedTextInput} from './ValidatedTextInput';
import {OptionWidthSelect} from './OptionWidthSelect';
import React, {lazy, Suspense, useId, useState} from 'react';
import {Button, Checkbox, Select, Text, TextArea} from '@gravity-ui/uikit';
import {FormRow} from '@gravity-ui/components';
import {checkModes, files, programModes, answer, testCase, question} from './activityData';

const MarkdownField = lazy(() => import('./MarkdownField'));
const CodeEditor = lazy(() => import('./CodeEditor'));
const checks = {
    format: 'Форматирование',
    static: 'Статический анализ',
    dynamic: 'Динамический анализ',
};

export {newActivity} from './activityData';

export function Input({
    label,
    value,
    onUpdate,
    required = true,
    type = 'text',
    placeholder,
    ...limits
}) {
    const fieldId = useId();
    return (
        <FormRow direction="column" label={label} fieldId={fieldId} required={required}>
            <ValidatedTextInput
                id={fieldId}
                size="l"
                type={type}
                value={value}
                onUpdate={onUpdate}
                controlProps={{required, ...limits}}
                placeholder={placeholder}
            />
        </FormRow>
    );
}
function Choice({label, value, options, onUpdate, direction = 'column'}) {
    const fieldId = useId();
    const Control = direction === 'row' ? Select : OptionWidthSelect;
    return (
        <FormRow direction={direction} label={label} fieldId={fieldId}>
            <Control
                id={fieldId}
                aria-label={label}
                size="l"
                width={direction === 'row' ? 'max' : undefined}
                value={[value]}
                options={options.map(([value, content]) => ({value, content}))}
                onUpdate={(v) => onUpdate(v[0])}
            />
        </FormRow>
    );
}
function Toggle({label, checked, onUpdate}) {
    return (
        <Checkbox checked={checked} onUpdate={onUpdate}>
            {label}
        </Checkbox>
    );
}

function replace(items, itemId, patch) {
    return items.map((item) => (item.id === itemId ? {...item, ...patch} : item));
}

function Quiz({item, update, submitted}) {
    function change(q, patch) {
        update({questions: replace(item.questions, q.id, patch)});
    }
    return (
        <>
            <div className="assignmentPair">
                <Input
                    label="Количество попыток"
                    type="number"
                    min="1"
                    value={item.attempts}
                    onUpdate={(attempts) => update({attempts})}
                />
                <Input
                    label="Правильных ответов для зачёта"
                    type="number"
                    min="1"
                    max={item.questions.length}
                    value={item.threshold}
                    onUpdate={(threshold) => update({threshold})}
                />
            </div>
            <Toggle
                label="Перемешивать варианты ответа"
                checked={item.shuffle}
                onUpdate={(shuffle) => update({shuffle})}
            />
            <Toggle
                label="Разрешить возвращаться к предыдущим вопросам"
                checked={item.back}
                onUpdate={(back) => update({back, timer: back ? 'whole' : item.timer})}
            />
            <fieldset className="assignmentBlock">
                <legend>Таймер</legend>
                <div
                    className={!item.back && item.timer === 'whole' ? 'assignmentPair' : undefined}
                >
                    {!item.back && (
                        <Choice
                            label="Режим"
                            value={item.timer}
                            options={[
                                ['whole', 'На весь тест'],
                                ['question', 'На каждый вопрос'],
                            ]}
                            onUpdate={(timer) => update({timer})}
                        />
                    )}
                    {item.timer === 'whole' && (
                        <Input
                            label="Время на тест, мин"
                            type="number"
                            min="1"
                            value={item.minutes}
                            onUpdate={(minutes) => update({minutes})}
                        />
                    )}
                </div>
            </fieldset>
            {item.questions.map((q, i) => (
                <fieldset className="assignmentBlock" key={q.id}>
                    <legend>Вопрос {i + 1}</legend>
                    <MarkdownField
                        required
                        submitted={submitted}
                        label="Условие вопроса"
                        placeholder="Какой результат вернёт эта функция?"
                        value={q.prompt}
                        onChange={(prompt) => change(q, {prompt})}
                    />
                    {item.timer === 'question' && (
                        <Input
                            label="Время на вопрос, мин"
                            type="number"
                            min="1"
                            value={q.minutes}
                            onUpdate={(minutes) => change(q, {minutes})}
                        />
                    )}
                    {q.answers.map((a, j) => (
                        <div
                            className="quizAnswer"
                            key={a.id}
                            role="group"
                            aria-label={`Вариант ${j + 1}`}
                        >
                            <Input
                                label={`Вариант ${j + 1}`}
                                value={a.text}
                                onUpdate={(text) =>
                                    change(q, {answers: replace(q.answers, a.id, {text})})
                                }
                            />
                            <div className="quizAnswerActions">
                                <Toggle
                                    label="Правильный ответ"
                                    checked={a.correct}
                                    onUpdate={(correct) =>
                                        change(q, {answers: replace(q.answers, a.id, {correct})})
                                    }
                                />
                                <Button
                                    view="flat-secondary"
                                    aria-label={`Удалить вариант ${j + 1}`}
                                    disabled={q.answers.length === 1}
                                    onClick={() =>
                                        change(q, {answers: q.answers.filter((v) => v.id !== a.id)})
                                    }
                                >
                                    Удалить
                                </Button>
                            </div>
                        </div>
                    ))}
                    {(submitted || q.answers.some((a) => a.text.trim())) &&
                        !q.answers.some((a) => a.correct) && (
                            <Text color="danger" variant="body-1" role="alert">
                                Отметьте хотя бы один правильный ответ.
                            </Text>
                        )}
                    <div className="assignmentControls">
                        <CreateButton
                            onClick={() => change(q, {answers: [...q.answers, answer()]})}
                        >
                            Добавить вариант
                        </CreateButton>
                        <Button
                            disabled={item.questions.length === 1}
                            onClick={() =>
                                update({questions: item.questions.filter((v) => v.id !== q.id)})
                            }
                        >
                            Удалить вопрос
                        </Button>
                    </div>
                </fieldset>
            ))}
            <CreateButton onClick={() => update({questions: [...item.questions, question()]})}>
                Добавить вопрос
            </CreateButton>
        </>
    );
}

function Program({item, update, submitted}) {
    const [file, setFile] = useState(files[0]);
    const [referenceRevision, setReferenceRevision] = useState(0);
    return (
        <>
            <Input
                label="Лимит времени на решение, мин"
                type="number"
                required={false}
                min="1"
                placeholder="Без ограничения"
                value={item.minutes}
                onUpdate={(minutes) => update({minutes})}
            />
            <MarkdownField
                required
                submitted={submitted}
                label="Условие задачи"
                placeholder="Опишите задачу, формат входных данных и ожидаемый результат"
                value={item.prompt}
                onChange={(prompt) => update({prompt})}
            />
            <fieldset className="assignmentBlock">
                <legend>Начальный код</legend>
                {item.mode === 'unit' ? (
                    <Choice
                        label="Файл"
                        value={file}
                        options={files.map((f) => [f, f])}
                        onUpdate={setFile}
                    />
                ) : (
                    <span>main.cpp</span>
                )}
                <CodeEditor
                    key={file}
                    filename={file}
                    initialValue={item.sources[file] ?? ''}
                    onChange={(code) => update({sources: {...item.sources, [file]: code}})}
                />
            </fieldset>
            <div className="programSettings">
                <fieldset className="assignmentBlock">
                    <legend>Способ проверки</legend>
                    <OptionWidthSelect
                        aria-label="Способ проверки"
                        size="l"
                        value={[item.mode]}
                        options={Object.entries(programModes).map(([value, content]) => ({
                            value,
                            content,
                        }))}
                        onUpdate={([mode]) => {
                            setFile(files[0]);
                            update({
                                mode,
                                cases:
                                    mode !== 'none' && !item.cases.length
                                        ? [testCase()]
                                        : item.cases,
                            });
                        }}
                    />
                    {item.mode !== 'none' && (
                        <Toggle
                            label="Показывать студенту логи тестов"
                            checked={item.logs}
                            onUpdate={(logs) => update({logs})}
                        />
                    )}
                </fieldset>
                {item.mode !== 'none' && (
                    <div className="programTests">
                        {item.cases.map((c, i) => (
                            <fieldset className="assignmentBlock" key={c.id}>
                                <legend>Тест {i + 1}</legend>
                                {item.mode === 'unit' ? (
                                    <CodeEditor
                                        filename="Тест"
                                        initialValue={c.code}
                                        onChange={(code) =>
                                            update({cases: replace(item.cases, c.id, {code})})
                                        }
                                    />
                                ) : (
                                    <div className="assignmentPair">
                                        {['input', 'output'].map((key) => (
                                            <label className="programTestField" key={key}>
                                                {key === 'input'
                                                    ? 'Входные данные'
                                                    : 'Ожидаемый вывод'}
                                                <TextArea
                                                    value={c[key]}
                                                    onUpdate={(value) =>
                                                        update({
                                                            cases: replace(item.cases, c.id, {
                                                                [key]: value,
                                                            }),
                                                        })
                                                    }
                                                />
                                            </label>
                                        ))}
                                    </div>
                                )}
                                {submitted && item.mode === 'unit' && !c.code.trim() && (
                                    <Text variant="body-1" color="danger" role="alert">
                                        Заполните код unit-теста.
                                    </Text>
                                )}
                                <Button
                                    disabled={item.cases.length === 1}
                                    onClick={() =>
                                        update({cases: item.cases.filter((v) => v.id !== c.id)})
                                    }
                                >
                                    Удалить тест
                                </Button>
                            </fieldset>
                        ))}
                        <div className="assignmentControls">
                            <CreateButton
                                onClick={() => update({cases: [...item.cases, testCase()]})}
                            >
                                Добавить тест
                            </CreateButton>
                        </div>
                    </div>
                )}
                <fieldset className="assignmentBlock">
                    <legend>Эталонное решение</legend>
                    <CodeEditor
                        key={referenceRevision}
                        filename="Эталонное решение"
                        initialValue={item.reference ?? ''}
                        onChange={(reference) => update({reference})}
                    />
                    <input
                        aria-label="Эталонное решение"
                        type="file"
                        accept=".cpp,.cc,.cxx"
                        onChange={async (e) => {
                            const file = e.target.files[0];
                            if (file) {
                                update({reference: await file.text()});
                                setReferenceRevision((revision) => revision + 1);
                            }
                        }}
                    />
                </fieldset>
                <fieldset className="assignmentBlock programChecks">
                    <legend>Проверки кода</legend>
                    <Text color="secondary">
                        Чтобы задача была зачтена, нужно пройти все обязательные проверки. Замечания
                        на зачёт не влияют.
                    </Text>
                    {Object.entries(checks).map(([key, label]) => (
                        <Choice
                            key={key}
                            direction="row"
                            label={label}
                            value={item.checks[key]}
                            options={Object.entries(checkModes)}
                            onUpdate={(value) => update({checks: {...item.checks, [key]: value}})}
                        />
                    ))}
                </fieldset>
            </div>
        </>
    );
}

export function ActivityFields({item, update, submitted}) {
    return (
        <Suspense fallback={<p role="status">Загрузка редактора…</p>}>
            <Input
                label={item.kind === 'quiz' ? 'Название теста' : 'Название задачи'}
                value={item.title}
                onUpdate={(title) => update({title})}
            />
            {item.kind === 'quiz' ? (
                <Quiz item={item} update={update} submitted={submitted} />
            ) : (
                <Program item={item} update={update} submitted={submitted} />
            )}
        </Suspense>
    );
}
