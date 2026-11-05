// Undo/redo for the sheet document. Continuous gestures (slider drags, crop
// panning, wheel zoom) dispatch `transient` updates and a single `commit` when
// the gesture ends, so one drag is one undo step. The reducer stays pure, which
// keeps React StrictMode's double invocation harmless.

export const HISTORY_LIMIT = 80;

export const createHistory = (present) => ({ past: [], present, future: [], base: null });

const pushPast = (past, entry) => [...past, entry].slice(-HISTORY_LIMIT);

const settle = (state) => {
  if (!state.base) {
    return state;
  }

  if (state.base === state.present) {
    return { ...state, base: null };
  }

  return { past: pushPast(state.past, state.base), present: state.present, future: [], base: null };
};

export const historyReducer = (state, action) => {
  switch (action.type) {
    case 'apply': {
      const next = action.updater(state.present);

      if (next === state.present) {
        return state;
      }

      if (action.transient) {
        return { ...state, present: next, base: state.base ?? state.present };
      }

      return { past: pushPast(state.past, state.base ?? state.present), present: next, future: [], base: null };
    }
    case 'commit':
      return settle(state);
    case 'undo': {
      const settled = settle(state);

      if (settled.past.length === 0) {
        return settled;
      }

      return {
        past: settled.past.slice(0, -1),
        present: settled.past[settled.past.length - 1],
        future: [settled.present, ...settled.future],
        base: null,
      };
    }
    case 'redo': {
      const settled = settle(state);

      if (settled.future.length === 0) {
        return settled;
      }

      return {
        past: pushPast(settled.past, settled.present),
        present: settled.future[0],
        future: settled.future.slice(1),
        base: null,
      };
    }
    case 'reset':
      return createHistory(action.present);
    default:
      return state;
  }
};
