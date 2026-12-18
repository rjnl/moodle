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
 * Jest tests for the forum action bar Subscribe to forum button.
 *
 * @module     mod_forum/tests/actionbar/SubscribeToggle
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {render, screen} from '@testing-library/react';
import SubscribeToggle from '../../src/actionbar/SubscribeToggle';

const initMock = jest.fn();

const PROPS = {
    id: 'forum-subscription-toggle-7',
    label: 'Subscribe to forum',
    subscribed: false,
    forumId: 7,
    forumName: 'Test forum',
    userName: 'Sam Student',
};

describe('SubscribeToggle', () => {
    beforeEach(() => {
        initMock.mockClear();
        // .jest/globalSetup.ts mocks @moodle/lms/core/amd for every test; register the legacy module there.
        mockAmdModule('mod_forum/forum_overview_toggle', {init: initMock});
    });

    it('renders a button named by its visible text when not subscribed', () => {
        render(<SubscribeToggle {...PROPS} />);

        const button = screen.getByRole('button', {name: 'Subscribe to forum'});
        expect(button).toHaveAttribute('type', 'button');
        expect(button).toHaveAttribute('id', PROPS.id);
        expect(button).not.toHaveClass('mod_forum-subscribe-toggle--subscribed');
        expect(button).not.toHaveAttribute('aria-pressed');
    });

    it('renders the subscribed text and modifier class when subscribed', () => {
        render(<SubscribeToggle {...PROPS} subscribed label='Subscribed to forum' />);

        const button = screen.getByRole('button', {name: 'Subscribed to forum'});
        expect(button).toHaveClass('mod_forum-subscribe-toggle', 'mod_forum-subscribe-toggle--subscribed');
        expect(button).not.toHaveAttribute('aria-pressed');
    });

    it('carries the data attributes the subscription toggle module reads', () => {
        render(<SubscribeToggle {...PROPS} />);

        const button = screen.getByRole('button', {name: 'Subscribe to forum'});
        expect(button).toHaveAttribute('data-type', 'forum-subscription-toggle');
        expect(button).toHaveAttribute('data-action', 'toggle');
        expect(button).toHaveAttribute('data-forumid', '7');
        expect(button).toHaveAttribute('data-forumname', 'Test forum');
        expect(button).toHaveAttribute('data-username', 'Sam Student');
        expect(button).toHaveAttribute('data-targetstate', '1');
    });

    it('targets unsubscribing when subscribed', () => {
        render(<SubscribeToggle {...PROPS} subscribed label='Subscribed to forum' />);

        expect(screen.getByRole('button')).toHaveAttribute('data-targetstate', '0');
    });

    it('hides the bell from assistive technology', () => {
        render(<SubscribeToggle {...PROPS} />);

        const bell = screen.getByRole('button').querySelector('.mod_forum-subscribe-toggle__bell');
        expect(bell).toHaveAttribute('aria-hidden', 'true');
    });

    it('initialises the subscription toggle module once mounted', async() => {
        render(<SubscribeToggle {...PROPS} />);

        // Flush the requireAsync().then() microtasks queued by the effect.
        await Promise.resolve();
        await Promise.resolve();

        expect(initMock).toHaveBeenCalledWith('#' + PROPS.id, false);
        expect(initMock).toHaveBeenCalledTimes(1);
    });
});
