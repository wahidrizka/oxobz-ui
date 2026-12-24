import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { SearchInput, type SearchInputProps } from './SearchInput';

const field = () => screen.getByRole<HTMLInputElement>('searchbox');
const prefix = () => document.querySelector('[data-oxobz-input-prefix]');
const icon = () => prefix()?.querySelector('svg')?.innerHTML;
const show = (props: SearchInputProps = {}) => render(<SearchInput {...props} />);

describe('SearchInput', () => {
    it('is a search field named "Search", unless the page names it', () => {
        const { rerender } = show({ placeholder: 'Enter some text...' });
        expect(field()).toHaveAttribute('aria-label', 'Search');
        expect(field()).toHaveAttribute('placeholder', 'Enter some text...');
        rerender(<SearchInput aria-label="Find a repo" />);
        expect(field()).toHaveAttribute('aria-label', 'Find a repo');
    });

    it.each([true, false])('has the name of its label (clearable=%s)', (clearable) => {
        show({ clearable, label: 'Find a repo' });
        expect(screen.getByRole('searchbox', { name: 'Find a repo' })).toBe(field());
    });

    // ── Prefix ──

    it('starts with a magnifying glass, a smaller one in the small size', () => {
        const { rerender } = show();
        const large = icon();
        expect(large).toBeTruthy();
        expect(field().parentElement?.className).toContain('noPrefixStyle');
        rerender(<SearchInput size="small" />);
        expect(icon()).toBeTruthy();
        expect(icon()).not.toBe(large);
    });

    it('takes another prefix (Custom Prefix docs example)', () => {
        show({ prefix: <span>custom</span> });
        expect(prefix()).toHaveTextContent('custom');
        expect(icon()).toBeUndefined();
    });

    it('leaves the icon out with prefix={null}', () => {
        show({ prefix: null });
        expect(prefix()).toBeNull();
    });

    it('shows a spinner while loading, whatever the prefix is', () => {
        show({ loading: true, prefix: <span>custom</span> });
        const spinner = prefix()?.querySelector('[role="status"]');
        expect(spinner).toBeInTheDocument();
        expect(prefix()).not.toHaveTextContent('custom');
        // As large as the icon through a class, which the page can still override.
        expect(spinner).not.toHaveAttribute('style');
        expect(spinner?.className).toBe('spinner size-md spinner');
    });

    // ── Clearing, from ClearableInput ──

    it('clears with Escape, and with a button while there is text', () => {
        const onClear = vi.fn();
        show({ defaultValue: 'hello', onClear });
        expect(document.querySelector('button')).toHaveTextContent('Esc');
        fireEvent.keyDown(field(), { key: 'Escape' });
        expect(field()).toHaveValue('');
        expect(onClear).toHaveBeenCalledTimes(1);
        expect(document.querySelector('button')).toBeNull();
    });

    it('does neither with clearable={false}', () => {
        show({ clearable: false, defaultValue: 'hello' });
        expect(document.querySelector('button')).toBeNull();
        fireEvent.keyDown(field(), { key: 'Escape' });
        expect(field()).toHaveValue('hello');
    });

    it('shows the ⌘ K hint, which does not listen for the shortcut itself', () => {
        show({ cmdk: true });
        expect(
            document.querySelector('[aria-label="Press Cmd + K to open the Command Menu"]'),
        ).toBeInTheDocument();
        fireEvent.keyDown(window, { key: 'k', metaKey: true });
        expect(field()).not.toHaveFocus();
    });

    // ── Disabled, ref, displayName ──

    it('disables the field', () => {
        show({ disabled: true });
        expect(field()).toBeDisabled();
    });

    it.each([true, false])('forwards ref to the input (clearable=%s)', (clearable) => {
        const ref = createRef<HTMLInputElement>();
        show({ clearable, ref });
        expect(ref.current).toBe(field());
    });

    it('has the correct displayName', () => {
        expect(SearchInput.displayName).toBe('SearchInput');
    });
});
