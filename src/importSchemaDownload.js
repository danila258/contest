import {dump} from 'js-yaml';
import {z} from 'zod';
import {importFileSchemas} from './importData.js';

export function importSchemaDownload(name) {
    const schema = z.toJSONSchema(importFileSchemas[name], {io: 'input', target: 'draft-7'});
    schema.title = 'Contest YAML import — ' + name;
    schema.description =
        'Create a separate UTF-8 YAML data file matching this schema. The importer also checks dates, unique identifiers and references against the current workspace.';
    return {
        filename: name + '.schema.yaml',
        href:
            'data:application/yaml;charset=utf-8,' +
            encodeURIComponent(
                '# For AI: generate a separate, human-readable YAML data file with two-space indentation, block lists, literal blocks (|) for multiline text and code, and comments for non-obvious settings. Omit optional IDs unless explicitly supplied; never invent database references or placeholders.\n' +
                    dump(schema, {noRefs: true, lineWidth: 96}),
            ),
    };
}
