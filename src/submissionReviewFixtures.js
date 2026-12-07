// Submitted snapshots for the built-in arrays and strings results table.
const cases = [
    {id: 'word', input: 'hello', output: '5'},
    {id: 'spaces', input: 'two words', output: '9'},
    {id: 'empty', input: '', output: '0'},
];
const item = {
    id: 'arrays',
    kind: 'program',
    title: 'Массивы и строки',
    prompt: 'Считайте строку и выведите её длину.',
    mode: 'stdout',
    cases,
};

function submission(time, readLine, expression, outputs, diagnostic = '', checks = cases) {
    const source = `#include <iostream>
#include <string>

int main(int argc, char* argv[]) {
    std::string line;
    ${readLine}
    std::cout << ${expression} << '\\n';
    return 0;
}`;
    const compiled = !diagnostic;
    const passed = compiled && checks.every((c, i) => outputs[i] === c.output);
    return {
        time: Date.parse(time),
        draft: {sources: {'main.cpp': source}},
        compiled,
        builds: [compiled],
        status: passed ? 'Зачтено' : 'На доработке',
        results: compiled ? Object.fromEntries(checks.map((c, i) => [c.id, outputs[i]])) : {},
        commands: [{command: 'g++ main.cpp -o solution', result: diagnostic}],
    };
}

const readLine = 'std::getline(std::cin, line);';
const submissions = {
    'student-elena': submission('2026-12-01T10:12:00+03:00', readLine, 'line.size()', [
        '5',
        '9',
        '0',
    ]),
    'student-maxim': submission('2026-12-01T10:19:00+03:00', readLine, 'line.length()', [
        '5',
        '9',
        '0',
    ]),
    'student-ivan': submission('2026-12-01T10:22:00+03:00', 'std::cin >> line;', 'line.size()', [
        '5',
        '3',
        '0',
    ]),
    'student-olga': submission(
        '2026-12-01T10:25:00+03:00',
        readLine,
        'text.size()',
        [],
        "main.cpp:7:18: error: 'text' was not declared in this scope",
    ),
};

const quiz = {
    id: 'arrays-index-quiz',
    kind: 'quiz',
    title: 'Индексы массива',
    questions: [
        {
            id: 'last',
            prompt: 'У массива из пяти элементов какой индекс имеет последний элемент в C++?',
            answers: [
                {id: 'four', text: '4', correct: true},
                {id: 'five', text: '5', correct: false},
            ],
        },
    ],
    threshold: '1',
};

const lastChar = {
    id: 'arrays-last-char',
    kind: 'program',
    title: 'Последний символ строки',
    prompt: 'Считайте строку и выведите её последний символ. Для пустой строки выведите дефис.',
    mode: 'stdout',
    cases: [
        {id: 'word', input: 'hello', output: 'o'},
        {id: 'spaces', input: 'two words', output: 's'},
        {id: 'empty', input: '', output: '-'},
    ],
};

export function exampleActivities(work, studentId) {
    const attempt = work.id === 'arrays' && work.subject === 'cpp' && submissions[studentId];
    if (!attempt) return null;
    const correct = studentId !== 'student-ivan';
    const quizAttempt = {
        time: attempt.time + 60000,
        draft: {answers: {last: [correct ? 'four' : 'five']}},
        score: Number(correct),
        status: correct ? 'Зачтено' : 'На доработке',
    };
    const programHistory = attempt.compiled
        ? [
              submission(
                  new Date(attempt.time + 300000).toISOString(),
                  correct ? readLine : 'std::cin >> line;',
                  "(line.empty() ? '-' : line.back())",
                  ['o', correct ? 's' : 'o', '-'],
                  '',
                  lastChar.cases,
              ),
          ]
        : [];
    return [
        {item, history: [attempt]},
        {item: quiz, history: [quizAttempt]},
        {item: lastChar, history: programHistory},
    ];
}
