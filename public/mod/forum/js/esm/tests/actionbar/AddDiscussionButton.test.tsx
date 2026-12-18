// This file is part of Moodle - http://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

/**
 * Jest tests for the forum action bar Add discussion topic button.
 *
 * @module     mod_forum/tests/actionbar/AddDiscussionButton
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import type {ReactNode} from 'react';
import {render, screen} from '@testing-library/react';
import AddDiscussionButton from '../../src/actionbar/AddDiscussionButton';

// @moodlehq/design-system is ESM only, so Jest cannot resolve it. Stand Button in with markup
// that exposes the props this component passes, so the tests check its own wiring.
jest.mock('@moodlehq/design-system', () => ({
    Button: ({label, variant, size, startIcon, ...rest}: {
        label: string; variant?: string; size?: string; startIcon?: ReactNode;
        [key: string]: unknown;
    }) => (
        <button type='button' data-variant={variant} data-size={size} {...rest}>{startIcon}{label}</button>
    ),
}), {virtual: true});

const PROPS = {
    label: 'Add discussion topic',
    icon: '<span class="icon fa fa-plus"></span>',
    targetId: 'collapseAddForm',
};

describe('AddDiscussionButton', () => {
    it('renders a large primary design system button with the label', () => {
        render(<AddDiscussionButton {...PROPS} />);

        const button = screen.getByRole('button', {name: 'Add discussion topic'});
        expect(button).toHaveAttribute('data-variant', 'primary');
        expect(button).toHaveAttribute('data-size', 'lg');
    });

    it('toggles the inline form with Bootstrap collapse', () => {
        render(<AddDiscussionButton {...PROPS} />);

        const button = screen.getByRole('button', {name: 'Add discussion topic'});
        expect(button).toHaveAttribute('data-bs-toggle', 'collapse');
        expect(button).toHaveAttribute('data-bs-target', '#collapseAddForm');
        expect(button).toHaveAttribute('aria-controls', 'collapseAddForm');
        expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it('renders the icon HTML inside a hidden start icon', () => {
        render(<AddDiscussionButton {...PROPS} />);

        const icon = screen.getByRole('button', {name: 'Add discussion topic'}).querySelector('i');
        expect(icon).toHaveAttribute('aria-hidden', 'true');
        expect(icon?.innerHTML).toBe(PROPS.icon);
    });
});
