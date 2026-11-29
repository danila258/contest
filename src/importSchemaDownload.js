import {z} from 'zod';
import {importFileSchemas} from './importData.js';

export function importSchemaDownload(name) {
    const schema = z.toJSONSchema(importFileSchemas[name], {io: 'input', target: 'draft-7'});
    schema.title = 'Contest JSON import — ' + name;
    schema.description =
        'Create a separate UTF-8 JSON data file matching this schema. The importer also checks dates, unique identifiers and references against the current workspace.';
    return {
        filename: name + '.schema.json',
        href:
            'data:application/schema+json;charset=utf-8,' +
            encodeURIComponent(JSON.stringify(schema, null, 2)),
    };
}
