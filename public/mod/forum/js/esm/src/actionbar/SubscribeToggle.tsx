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
 * The forum action bar Subscribe to forum button: a bell and the subscription text.
 *
 * @module     mod_forum/actionbar/SubscribeToggle
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {useEffect} from 'react';
import {requireAsync} from '@moodle/lms/core/amd';
import Pending from '@moodle/lms/core/pending';

/**
 * Minimal shape of the legacy `mod_forum/forum_overview_toggle` AMD module this component drives.
 */
type ForumOverviewToggleModule = {
    init: (toggleSelector: string, changeLabel?: boolean) => void;
};

export type SubscribeToggleProps = {
    /** The id shared with the NonJS fallback markup, so behaviour attaches to the same element. */
    id: string;
    /** The visible text, which is also the accessible name: "Subscribe to forum" or "Subscribed to forum". */
    label: string;
    /** Whether the user is subscribed to the forum. */
    subscribed: boolean;
    /** The forum id. */
    forumId: number;
    /** The forum name, used in the toast. */
    forumName: string;
    /** The user's full name, used in the toast. */
    userName: string;
};

/**
 * Render the Subscribe to forum button and wire it up to the existing subscription behaviour.
 *
 * The design system has no subscribe toggle yet, so this is a custom component: the bell follows the
 * design system FavouriteButton pattern and the visible text is the button's accessible name, so there
 * is no aria-label or aria-pressed. It holds no React state: after mount the
 * mod_forum/forum_overview_toggle AMD module owns the text, the modifier class and data-targetstate,
 * and changes them only once the web service call succeeds. This effect is the only caller of its
 * init(). The NonJS fallback in forum_actionbar.mustache mirrors this DOM.
 *
 * @param props Component props.
 * @returns The rendered button.
 */
export default function SubscribeToggle({id, label, subscribed, forumId, forumName, userName}: SubscribeToggleProps) {
    useEffect(() => {
        let cancelled = false;
        // Wrapped in Pending so Behat waits for the click handler to be bound.
        const pending = new Pending('mod_forum/actionbar/SubscribeToggle:init');
        void requireAsync<ForumOverviewToggleModule>('mod_forum/forum_overview_toggle').then(toggle => {
            if (!cancelled) {
                toggle.init('#' + id, false);
            }

            return undefined;
        }).finally(() => {
            pending.resolve();
        });
        return () => {
            cancelled = true;
        };
    }, [id]);

    return (
        <button
            type='button'
            id={id}
            className={'mod_forum-subscribe-toggle' + (subscribed ? ' mod_forum-subscribe-toggle--subscribed' : '')}
            data-type='forum-subscription-toggle'
            data-action='toggle'
            data-forumid={forumId}
            data-forumname={forumName}
            data-username={userName}
            data-targetstate={subscribed ? '0' : '1'}
        >
            <span className='mod_forum-subscribe-toggle__bell' aria-hidden='true'>
                <span className='mod_forum-subscribe-toggle__icon' />
            </span>
            <span className='mod_forum-subscribe-toggle__label'>{label}</span>
        </button>
    );
}
