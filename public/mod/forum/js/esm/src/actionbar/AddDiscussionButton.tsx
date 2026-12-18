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
 * The forum action bar Add discussion topic button, rendered with the design system Button.
 *
 * @module     mod_forum/actionbar/AddDiscussionButton
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {Button} from '@moodlehq/design-system';

export type AddDiscussionButtonProps = {
    /** The visible and accessible label. */
    label: string;
    /** The rendered pix icon HTML. */
    icon: string;
    /** The id of the inline add discussion form this button opens. */
    targetId: string;
};

/**
 * Render the Add discussion topic button.
 *
 * It holds no state: Bootstrap collapse opens the inline form and owns aria-expanded after the
 * first click. The NonJS fallback in forum_new_discussion_actionbar.mustache mirrors this DOM.
 *
 * @param props Component props.
 * @returns The rendered button.
 */
export default function AddDiscussionButton({label, icon, targetId}: AddDiscussionButtonProps) {
    return (
        <Button
            variant='primary'
            size='lg'
            label={label}
            startIcon={<i aria-hidden='true' dangerouslySetInnerHTML={{__html: icon}} />}
            data-bs-toggle='collapse'
            data-bs-target={`#${targetId}`}
            aria-controls={targetId}
            aria-expanded='false'
        />
    );
}
