import { createRef } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MenuItem } from '../Menu';
import { DotsMenu } from './DotsMenu';

describe('DotsMenu', () => {
    it('opens its items from a button that has a name', async () => {
        const onClick = vi.fn();
        const ref = createRef<HTMLUListElement>();
        render(
            <DotsMenu ref={ref} className="list" menuButtonClassName="dots">
                <MenuItem onClick={onClick}>View Build Logs</MenuItem>
            </DotsMenu>,
        );
        const button = screen.getByRole('button', { name: 'Menu' });
        expect(button).toHaveClass('dots');
        fireEvent.click(button);
        expect(ref.current).toHaveClass('list');
        expect(ref.current).toHaveStyle({ minWidth: '200px' });
        fireEvent.click(screen.getByRole('menuitem', { name: 'View Build Logs' }));
        expect(onClick).toHaveBeenCalledOnce();
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    });

    it('takes another name, another size and dots above each other', () => {
        const { container, rerender } = render(<DotsMenu menuButtonProps={{ 'aria-label': 'Project actions' }} />);
        expect(screen.getByRole('button', { name: 'Project actions' })).toBeInTheDocument();
        const lying = container.querySelector('path')?.getAttribute('d');
        expect(container.querySelector('svg')).toHaveAttribute('width', '18');
        rerender(<DotsMenu horizontal={false} iconSize={12} />);
        expect(container.querySelector('svg')).toHaveAttribute('width', '12');
        expect(container.querySelector('path')?.getAttribute('d')).not.toBe(lying);
    });

    it('does not open while it is disabled', () => {
        render(
            <DotsMenu disabled>
                <MenuItem>One</MenuItem>
            </DotsMenu>,
        );
        expect(screen.getByRole('button')).toBeDisabled();
        fireEvent.click(screen.getByRole('button'));
        expect(screen.queryByRole('menu')).toBeNull();
    });
});
