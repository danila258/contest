import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {parseImportYaml} from '../src/importYaml.js';

export async function importFiles(
    paths,
    {CONTEST_TOKEN, CONTEST_API = 'http://127.0.0.1:8000/api/v1'} = process.env,
    request = fetch,
) {
    if (!paths.length || !CONTEST_TOKEN) throw Error('Укажите CONTEST_TOKEN и файлы YAML.');
    const batch = {};
    for (const path of paths) {
        const data = parseImportYaml(await readFile(path, 'utf8'));
        if (!data || typeof data !== 'object' || Array.isArray(data))
            throw Error(path + ' — ожидается объект.');
        for (const [section, rows] of Object.entries(data)) {
            if (section === '_comment' && typeof rows === 'string') continue;
            if (
                !['subjects', 'tasks', 'activities', 'questions', 'works'].includes(section) ||
                !Array.isArray(rows)
            )
                throw Error(path + ' — неизвестный раздел или неверный список: ' + section);
            (batch[section] ??= []).push(...rows);
        }
    }
    const response = await request(CONTEST_API.replace(/\/$/, '') + '/imports', {
        method: 'POST',
        headers: {Authorization: 'Bearer ' + CONTEST_TOKEN, 'Content-Type': 'application/json'},
        body: JSON.stringify({yaml: JSON.stringify(batch)}),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.detail ?? 'Импорт не выполнен.');
    return data;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
    importFiles(process.argv.slice(2))
        .then((data) => console.log(JSON.stringify(data, null, 2)))
        .catch((error) => {
            console.error(error.message);
            process.exitCode = 1;
        });
