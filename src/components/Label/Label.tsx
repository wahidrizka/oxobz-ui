import { forwardRef, type LabelHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './Label.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
    /** The text of the label. */
    value?: ReactNode;

    /** The control that the label wraps, rendered below the text. */
    children?: ReactNode;

    /** The id of the control, rendered as `for`. `htmlFor` does the same and wins. */
    id?: string;

    /** Shows the text cursor over the text (default: true). */
    withInput?: boolean;

    /** Shows `value` as written instead of capitalizing every word (default: false). */
    bypassCasing?: boolean;

    /** Class for the <label> itself; `className` goes to the text. */
    wrapperClassName?: string;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * An accessible text label for form controls.
 *
 * @example
 * <Label id="email" value="Email address" />
 * <Label value="Region"><Combobox … /></Label>
 */
const Label = forwardRef<HTMLLabelElement, LabelProps>(
    (
        {
            bypassCasing = false,
            children,
            className,
            htmlFor,
            id,
            value,
            withInput = true,
            wrapperClassName,
            ...rest
        },
        ref,
    ) => (
        <label
            {...rest}
            className={wrapperClassName}
            data-version="v1"
            htmlFor={htmlFor ?? id}
            ref={ref}
        >
            <div
                className={cn(
                    styles.label,
                    withInput && styles.input,
                    !bypassCasing && styles.capitalize,
                    className,
                )}
            >
                {value}
            </div>
            {children}
        </label>
    ),
);

Label.displayName = 'Label';

export { Label };
