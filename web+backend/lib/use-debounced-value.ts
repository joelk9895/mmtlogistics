import { useEffect, useState } from 'react';

export const DEFAULT_DEBOUNCE_DELAY_MS = 250;

export function normalizeDebounceDelay(delayMs: number): number {
  if (!Number.isFinite(delayMs) || delayMs < 0) {
    return DEFAULT_DEBOUNCE_DELAY_MS;
  }
  return Math.floor(delayMs);
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  return 'name' in error && (error as { name?: unknown }).name === 'AbortError';
}

export function useDebouncedValue<ValueType>(
  value: ValueType,
  delayMs: number = DEFAULT_DEBOUNCE_DELAY_MS
): ValueType {
  const [debouncedValue, setDebouncedValue] = useState<ValueType>(value);
  const resolvedDelay = normalizeDebounceDelay(delayMs);

  useEffect(() => {
    if (resolvedDelay === 0) {
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, resolvedDelay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, resolvedDelay]);

  return resolvedDelay === 0 ? value : debouncedValue;
}
