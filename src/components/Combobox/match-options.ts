import { matchSorter } from 'match-sorter';
import type { ReactNode } from 'react';

/** What a Combobox knows about one of its options. A `filter` gets these. */
export interface ComboboxOptionData {
    id: string;
    value: string;
    /** `label` of the option or else its text. The value, when it has none. */
    label: string;
    disabled?: boolean;
    displayValue?: boolean;
    isMenu?: boolean;
    prefix?: ReactNode;
    suffix?: ReactNode;
}

/**
 * The options that match, the best one first: the same text, the start of it, the start of a
 * word, a part, the initials, and last the letters in this order anywhere, the closer together
 * the better. The same library and keys as in production.
 */
export const matchOptions = (options: ComboboxOptionData[], query: string): ComboboxOptionData[] =>
    matchSorter(options, query, { keys: ['value', 'label'] });
