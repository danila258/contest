export const idleMeter = {phase: 'idle', clicks: 0, elapsed: 0, startedAt: null};

export function elapsedTime(state, now) {
    return state.elapsed + (state.phase === 'running' ? now - state.startedAt : 0);
}

export function updateMeter(state, {type, now}) {
    switch (type) {
        case 'run':
            return state.phase === 'running' ? state : {...state, phase: 'running', startedAt: now};
        case 'click':
            return state.phase === 'running' ? {...state, clicks: state.clicks + 1} : state;
        case 'pause':
            return state.phase === 'running'
                ? {...state, phase: 'paused', elapsed: elapsedTime(state, now), startedAt: null}
                : state;
        case 'reset':
            return state.phase === 'paused' ? idleMeter : state;
        default:
            return state;
    }
}
