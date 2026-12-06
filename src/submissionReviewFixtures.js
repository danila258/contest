// Submitted snapshots for the built-in string-length exercise.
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

function submission(time, readLine, expression, outputs, diagnostic = '') {
    const source = `#include <iostream>
#include <string>

int main(int argc, char* argv[]) {
    std::string line;
    ${readLine}
    std::cout << ${expression} << '\\n';
    return 0;
}`;
    const compiled = !diagnostic;
    const passed = compiled && cases.every((c, i) => outputs[i] === c.output);
    return {
        time: Date.parse(time),
        draft: {sources: {'main.cpp': source}},
        compiled,
        builds: [compiled],
        status: passed ? 'Зачтено' : 'На доработке',
        results: compiled ? Object.fromEntries(cases.map((c, i) => [c.id, outputs[i]])) : {},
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

export function exampleActivities(work, studentId) {
    const attempt = work.id === 'arrays' && work.subject === 'cpp' && submissions[studentId];
    return attempt ? [{item, history: [attempt]}] : null;
}
