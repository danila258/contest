import {JSON_SCHEMA, load, YAMLException} from 'js-yaml';

export function parseImportYaml(text) {
    try {
        return load(text, {
            schema: JSON_SCHEMA,
            listener(event, state) {
                if (event === 'close' && state.anchor) {
                    throw Error('Запишите данные без YAML-якорей и ссылок на них.');
                }
            },
        });
    } catch (error) {
        if (!(error instanceof YAMLException) || !error.mark) throw error;
        const {buffer, line, column} = error.mark;
        const lines = buffer.split(/\r\n|\r|\n/);
        const first = Math.max(0, line - 3);
        const last = Math.min(lines.length, line + 3);
        const width = String(last).length;
        const excerpt = [];
        for (let index = first; index < last; index++) {
            const prefix = String(index + 1).padStart(width) + ' | ';
            excerpt.push(prefix + lines[index].replace(/\t/g, '→'));
            if (index === line) excerpt.push(' '.repeat(prefix.length + column) + '^');
        }
        throw new YAMLException(error.reason, {...error.mark, snippet: excerpt.join('\n')});
    }
}
