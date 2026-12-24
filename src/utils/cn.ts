import { type ClassValue } from './types';

/** Joins class names and leaves the empty ones out, like clsx without the dependency. */
export function cn(...inputs: ClassValue[]): string {
    return inputs
        .filter((input): input is string => typeof input === 'string' && input.length > 0)
        .join(' ');
}
