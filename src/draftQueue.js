// Keep the most recent complete draft while an earlier revision is in flight.
export function draftQueue(revision, save) {
    let pending = null,
        running = null;
    async function drain() {
        while (pending) {
            const value = pending;
            const result = await save({...value, revision});
            revision = result.revision;
            if (value === pending) pending = null;
        }
    }
    function flush() {
        if (!running && pending)
            running = drain().finally(() => {
                running = null;
            });
        return running ?? Promise.resolve();
    }
    return {
        update(value) {
            pending = value;
            return flush();
        },
        flush,
        revision: () => revision,
        dirty: () => Boolean(pending),
    };
}
