// Küçük paylaşılan depo: localStorage'da tutulan bir değer + React aboneliği (ekranlar arası anlık güncelleme).
import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get(): T;
  set(next: T | ((cur: T) => T)): void;
  subscribe(fn: () => void): () => void;
}

export function createStore<T>(load: () => T, save: (v: T) => void): Store<T> {
  let value: T | undefined;
  const subs = new Set<() => void>();
  const get = (): T => (value ??= load());
  return {
    get,
    set(next) {
      const v = typeof next === 'function' ? (next as (c: T) => T)(get()) : next;
      if (v === value) return;
      value = v;
      save(v);
      subs.forEach((f) => f());
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function useStore<T>(s: Store<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}
