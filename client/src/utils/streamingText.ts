import { useSyncExternalStore } from 'react';

/**
 * Holds the text of the response currently being streamed, outside React state.
 * Updates are coalesced to one per animation frame and only components that call
 * useStreamingText() re-render — the rest of the Builder doesn't re-render per token.
 */
export function createStreamingTextStore() {
    let text = '';
    let pending = '';
    let frame = 0;
    const listeners = new Set<() => void>();
    const notify = () => listeners.forEach((listener) => listener());

    return {
        set(next: string) {
            pending = next;
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                text = pending;
                notify();
            });
        },
        clear() {
            cancelAnimationFrame(frame);
            frame = 0;
            pending = '';
            text = '';
            notify();
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        getSnapshot: () => text,
    };
}

export type StreamingTextStore = ReturnType<typeof createStreamingTextStore>;

export function useStreamingText(store: StreamingTextStore) {
    return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
