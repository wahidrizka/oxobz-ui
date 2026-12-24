import { useEffect, useLayoutEffect as useReactLayoutEffect } from 'react';

/** React 18 prints an error for every useLayoutEffect it meets on the server. React 19 no longer does. */
export const useLayoutEffect = typeof document === 'undefined' ? useEffect : useReactLayoutEffect;
