import { createContext } from 'react';

/** True in a Modal: a Drawer that opens from there, for example that of a Menu, has to lie above it. */
export const InModalContext = createContext(false);
InModalContext.displayName = 'InModalContext';
