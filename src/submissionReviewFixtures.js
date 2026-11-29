// Read-only sample work, reused by every teacher roster in demo mode.
const cases = ['hello', 'C++', '42', 'abc', 'hello, world', 'two words'].map((input, i) => ({
    id: `case-${i}`,
    input,
    output: input,
}));
const item = {id: 'demo-program', kind: 'program', title: 'Повторить введённую строку', cases};
const quiz = {
    id: 'demo-quiz',
    kind: 'quiz',
    title: 'Строки в C++',
    questions: [
        {
            id: 'read',
            prompt: 'Как прочитать строку целиком, включая пробелы?',
            answers: [
                {id: 'line', text: 'std::getline', correct: true},
                {id: 'word', text: 'std::cin >> s'},
            ],
        },
        {
            id: 'length',
            prompt: 'Что возвращает s.size() для строки из пяти ASCII-символов?',
            answers: [
                {id: '5', text: '5', correct: true},
                {id: '6', text: '6'},
            ],
        },
    ],
};
const source =
    '#include <iostream>\n#include <string>\nint main() {\n    std::string s;\n    std::cin >> s;\n    std::cout << s << "\\n";\n}';
function attempt(started, minutes, code, builds, readsLine) {
    const compiled = builds.at(-1);
    const output = (input) => (readsLine ? input : input.split(' ')[0]);
    const results = compiled ? Object.fromEntries(cases.map((c) => [c.id, output(c.input)])) : {};
    const passed = cases.filter((c) => results[c.id] === c.output).length;
    return {
        draft: {started: Date.parse(started), sources: {'main.cpp': code}},
        time: Date.parse(started) + minutes * 60000,
        status: passed === cases.length ? 'Зачтено' : 'На доработке',
        commands: builds.flatMap((ok) => [
            {
                command: 'g++ main.cpp -o solution',
                result: ok ? '' : "main.cpp:6:18: error: 'line' was not declared in this scope",
            },
            ...(ok
                ? [
                      {
                          command: 'echo "hello, world"',
                          result: 'hello, world',
                      },
                      {
                          command: 'echo "hello, world" | ./solution',
                          result: output('hello, world'),
                      },
                  ]
                : []),
        ]),
        builds,
        compiled,
        results,
    };
}
const histories = new Map([
    [
        'student-ivan',
        [
            attempt(
                '2026-11-28T09:00:00+03:00',
                7,
                source.replace('<< s <<', '<< line <<'),
                [false],
                false,
            ),
            attempt('2026-11-28T09:10:00+03:00', 12, source, [false, true, true], false),
        ],
    ],
    [
        'student-elena',
        [
            attempt(
                '2026-11-28T10:00:00+03:00',
                9,
                source.replace('std::cin >> s', 'std::getline(std::cin, s)'),
                [true],
                true,
            ),
        ],
    ],
]);

export function fixtureActivities(studentId) {
    const history = histories.get(studentId) ?? histories.get('student-ivan');
    const complete = studentId === 'student-elena';
    const started = history.at(-1).time + 60000;
    return [
        {item, history},
        {
            item: quiz,
            history: [
                {
                    draft: {started, answers: {read: [complete ? 'line' : 'word'], length: ['5']}},
                    time: started + 180000,
                    status: complete ? 'Зачтено' : 'На доработке',
                    score: complete ? 2 : 1,
                },
            ],
        },
    ];
}
