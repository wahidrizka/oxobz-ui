import { forwardRef, isValidElement, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { Stop } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Link } from '../Link';
import styles from './Error.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** Controls font-size/line-height and the icon's vertical offset. */
export type ErrorSize = 'small' | 'medium' | 'large';

/**
 * What went wrong: a text, an element, or a `message` with a `link` to an
 * `action` ("Learn More" without one). `null` is no error. The `error` prop of
 * Input, Select and Textarea takes the same.
 */
export type ErrorContent =
    | string
    | ReactElement
    | { message: ReactNode; action?: ReactNode; link?: string }
    | null;

export interface ErrorProps extends HTMLAttributes<HTMLDivElement> {
    /** Bold text in front of the message; a colon is added (`Email Error:`). */
    label?: ReactNode;

    /** Size of the message text and icon offset. Default `'medium'`. */
    size?: ErrorSize;

    /** The error, when there are no `children`. */
    error?: ErrorContent;

    /** The error message content. */
    children?: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  Error                                                               */
/* ------------------------------------------------------------------ */

/**
 * Display an error message block/callout — an icon paired with a message,
 * used for section- or page-level failures (Geist docs: "Error").
 *
 * Rendered DOM (Geist production / geistcn structure, geist→oxobz rename):
 * ```html
 * <div aria-atomic="true" class="error" data-oxobz-error="" data-version="v1" role="alert">
 *   <div aria-hidden="true" class="icon"><svg>...</svg></div>
 *   <div class="text">
 *     <b class="label">Email Error:</b>   <!-- only when label -->
 *     This email address is already in use.
 *   </div>
 * </div>
 * ```
 */
const Error = forwardRef<HTMLDivElement, ErrorProps>(
    ({ children, className, error, label, size = 'medium', ...rest }, ref) => {
        return (
            <div
                {...rest}
                aria-atomic="true"
                className={cn(
                    styles.error,
                    size === 'small' && styles.small,
                    size === 'large' && styles.large,
                    className,
                )}
                data-oxobz-error=""
                data-version="v1"
                ref={ref}
                role="alert"
            >
                <div aria-hidden="true" className={styles.icon}>
                    <Stop color="red-900" size={16} />
                </div>
                <div className={styles.text}>
                    {label ? <b className={styles.label}>{label}:</b> : null}
                    {children ||
                        (error && typeof error === 'object' && !isValidElement(error) ? (
                            <>
                                {error.message}
                                {error.link && (
                                    <>
                                        {' '}
                                        <span className={styles['action-link']}>
                                            <Link external href={error.link} type="blend">
                                                {error.action ?? 'Learn More'}
                                            </Link>
                                        </span>
                                    </>
                                )}
                            </>
                        ) : (
                            error
                        ))}
                </div>
            </div>
        );
    },
);

Error.displayName = 'Error';

export { Error };
