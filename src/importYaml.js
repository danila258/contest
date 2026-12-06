import {JSON_SCHEMA, load} from 'js-yaml';

export function parseImportYaml(text) {
    return load(text, {
        schema: JSON_SCHEMA,
        listener(event, state) {
            if (event === 'close' && state.anchor) {
                throw Error('Запишите данные без YAML-якорей и ссылок на них.');
            }
        },
    });
}
