import { useEffect, type RefObject } from 'react';

/**
 * A form that is reset puts every checkbox and radio back to its `checked` attribute, which React
 * writes only once. React 19 resets a form after each action, so that a controlled one would send
 * its first state from then on. The attribute follows `checked` here.
 */
export function useResetValue(ref: RefObject<HTMLInputElement | null>, checked: boolean | undefined) {
    useEffect(() => {
        if (ref.current && checked !== undefined) ref.current.defaultChecked = checked;
    }, [ref, checked]);
}
