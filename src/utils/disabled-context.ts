import { createContext, useContext } from 'react';

/** Set by Fieldset, its content and its footer; read by every form control inside. */
export const DisabledContext = createContext(false);
DisabledContext.displayName = 'DisabledContext';

/** The given value or, when there is none, what the surrounding fieldset says. */
export function useDisabled(disabled?: boolean): boolean {
    const inherited = useContext(DisabledContext);
    return disabled ?? inherited;
}
