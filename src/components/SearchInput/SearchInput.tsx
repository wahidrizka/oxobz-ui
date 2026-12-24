'use client';

import { forwardRef } from 'react';
import { MagnifyingGlass, MagnifyingGlassSmall } from '@oxobz/icons';
import { ClearableInput, type ClearableInputProps } from '../ClearableInput';
import { Input } from '../Input';
import { Spinner } from '../Spinner';

export interface SearchInputProps extends Omit<ClearableInputProps, 'prefixStyling' | 'type'> {
    /** Clears the field with Escape and with an "Esc" button (default: true). */
    clearable?: boolean;

    /** Shows a spinner in place of the search icon or of `prefix`. */
    loading?: boolean;
}

/** ClearableInput with a search icon in front. */
const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
    ({ clearable = true, loading = false, prefix, ...rest }, ref) => {
        const Field = clearable ? ClearableInput : Input;
        const icon =
            rest.size === 'small' ? <MagnifyingGlassSmall size={16} /> : <MagnifyingGlass size={16} />;

        return (
            <Field
                // Before the rest, so that the page can name it better; on Geist it can not.
                aria-label={rest.label ? undefined : 'Search'}
                {...rest}
                prefix={
                    loading ? (
                        <Spinner
                            size="md"
                            style={{
                                width: 'var(--ds-control-decoration-size)',
                                height: 'var(--ds-control-decoration-size)',
                            }}
                        />
                    ) : prefix === undefined ? (
                        icon
                    ) : (
                        prefix
                    )
                }
                prefixStyling={false}
                ref={ref}
                type="search"
            />
        );
    },
);

SearchInput.displayName = 'SearchInput';

export { SearchInput };
