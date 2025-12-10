import { useState, useCallback } from 'react';

export default function useHistory<T>(initialState: T) {
  const [history, setHistory] = useState<T[]>([initialState]);
  const [index, setIndex] = useState(0);

  const state = history[index];

  const pushState = useCallback((newState: T) => {
    // Only push if state is actually different to avoid duplicates
    if (JSON.stringify(newState) === JSON.stringify(history[index])) {
        return;
    }
    setHistory((prev) => {
      const active = prev.slice(0, index + 1);
      return [...active, newState];
    });
    setIndex((prev) => prev + 1);
  }, [index, history]);

  const undo = useCallback(() => {
    setIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const redo = useCallback(() => {
    setIndex((prev) => Math.min(prev + 1, history.length - 1));
  }, [history.length]);

  return {
    state,
    pushState,
    undo,
    redo,
    canUndo: index > 0,
    canRedo: index < history.length - 1,
    history // exposed for debugging or counting
  };
}
