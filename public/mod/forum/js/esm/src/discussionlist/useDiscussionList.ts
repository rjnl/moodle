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
 * Hook that owns the query and the result of the forum discussion list.
 *
 * @module     mod_forum/discussionlist/useDiscussionList
 * @copyright  2026 Andi Permana <andi.permana@moodle.com>
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {useCallback, useEffect, useState} from 'react';
import {getDiscussionList} from './services/discussions';
import type {
    DiscussionListResponse,
    DiscussionSortOrder,
    DiscussionSummary,
    GetDiscussionListArgs,
    SortDirection,
} from './types';

/**
 * What to ask the discussion list route for, without the forum id.
 *
 * The sort is the number of the old list (a discussion_list::SORTORDER_* constant, 1 to 12), the same value as the saved
 * preference and the mount prop. The hook turns it into the sortOrder and sortDirection the route takes.
 */
export type DiscussionListQuery = Omit<GetDiscussionListArgs, 'forumId' | 'sortOrder' | 'sortDirection'> & {
    /** The sort order, 1 to 12. A number outside that range is treated as 1 (last post, newest first). */
    sortOrder?: number;
};

/** The sortOrder and sortDirection the discussion list route takes. */
type SortParams = {sortOrder: DiscussionSortOrder; sortDirection: SortDirection};

/** The sort used when none is saved, and when the number is not a sort order: discussion_list::SORTORDER_LASTPOST_DESC. */
const DEFAULT_SORT_ORDER = 1;

/** The discussion_list::SORTORDER_* numbers: odd is descending and even is ascending, in pairs. Mirrors forums::SORT_ORDERS. */
const SORT_PARAMS: Record<number, SortParams> = {
    1: {sortOrder: 'lastpost', sortDirection: 'desc'},
    2: {sortOrder: 'lastpost', sortDirection: 'asc'},
    3: {sortOrder: 'created', sortDirection: 'desc'},
    4: {sortOrder: 'created', sortDirection: 'asc'},
    5: {sortOrder: 'replies', sortDirection: 'desc'},
    6: {sortOrder: 'replies', sortDirection: 'asc'},
    7: {sortOrder: 'discussion', sortDirection: 'desc'},
    8: {sortOrder: 'discussion', sortDirection: 'asc'},
    9: {sortOrder: 'starter', sortDirection: 'desc'},
    10: {sortOrder: 'starter', sortDirection: 'asc'},
    11: {sortOrder: 'group', sortDirection: 'desc'},
    12: {sortOrder: 'group', sortDirection: 'asc'},
};

/**
 * Turn a sort order number into the sort parameters of the route.
 *
 * @param sortOrder The sort order number, or undefined to leave the sort to the route.
 * @returns The sort parameters, none if the sort is undefined.
 */
export const getSortParams = (sortOrder: number | undefined): Partial<SortParams> => {
    if (sortOrder === undefined) {
        return {};
    }

    return SORT_PARAMS[sortOrder] ?? SORT_PARAMS[DEFAULT_SORT_ORDER];
};

export type UseDiscussionListResult = {
    /** The query the list is showing or loading. */
    query: DiscussionListQuery;
    /**
     * Change the query, which loads the new list.
     *
     * Only the given fields change. Changing the sort, the page size or the group without giving a page goes back to the
     * first page, because the old page number no longer points at the same discussions.
     */
    setQuery: (changes: Partial<DiscussionListQuery>) => void;
    /**
     * Load the list again with the same query, for example after an action that changes the order or the content of the list.
     *
     * The old items stay on screen while it loads, and a request still in flight is ignored.
     */
    reload: () => void;
    /** Whether the list for the current query is still loading. It is true from the render that has the new query. */
    isLoading: boolean;
    /**
     * Why the request for the current query failed: the failed Response, or an Error for a network failure.
     *
     * Null while that request is loading and when it did not fail, so a retry never shows the old error.
     */
    error: Response | Error | null;
    /** The discussion summaries of the last successful response, kept on screen while the next query loads. */
    items: DiscussionSummary[];
    /** The last successful response (forum, notices, total count and so on), or null before the first one. */
    data: DiscussionListResponse | null;
};

/** The query fields that change which discussions a page holds. */
const PAGE_RESETTING_FIELDS = ['sortOrder', 'perPage', 'groupId'] as const;

/**
 * Load the discussion list of a forum, and load it again when the query changes.
 *
 * A response to an older query or an older reload is ignored, so a slow request can never replace a newer list.
 *
 * The forum id is expected to stay the same for the life of the hook. If it changes, the list of the new forum is loaded
 * with the same query, and the items of the old forum stay in the result until it arrives. Key the component that uses
 * the hook by the forum id to start from an empty list instead.
 *
 * @param forumId The forum instance id.
 * @param initialQuery The query to load first. Later changes go through setQuery.
 * @returns The query, the result and the state of the request.
 */
export const useDiscussionList = (forumId: number, initialQuery: DiscussionListQuery = {}): UseDiscussionListResult => {
    const [query, setQueryState] = useState<DiscussionListQuery>(initialQuery);
    const [data, setData] = useState<DiscussionListResponse | null>(null);
    // Which request settled last, and how: the key of the request and the error it ended with, if any.
    const [settled, setSettled] = useState<{key: string; error: Response | Error | null} | null>(null);
    // Counts the calls of reload, so that the effect runs again for the same query.
    const [reloadCount, setReloadCount] = useState(0);

    const {
        sortOrder,
        page,
        perPage,
        groupId,
    } = query;

    // Identifies the request the current query, forum and reload count ask for. Deriving isLoading and error from it
    // means they are never out of step with the query, even in the render before the effect starts the request.
    const requestKey = JSON.stringify([forumId, sortOrder, page, perPage, groupId, reloadCount]);

    useEffect(() => {
        // Set by the cleanup when the query, the forum or the component changes while this request is in flight.
        let cancelled = false;

        const load = async () => {
            try {
                const response = await getDiscussionList({
                    forumId,
                    ...getSortParams(sortOrder),
                    page,
                    perPage,
                    groupId,
                });
                if (!cancelled) {
                    setData(response);
                    setSettled({key: requestKey, error: null});
                }
            } catch (error_: unknown) {
                if (!cancelled) {
                    setSettled({key: requestKey, error: error_ as Response | Error});
                }
            }
        };

        void load();

        return () => {
            cancelled = true;
        };
    }, [forumId, sortOrder, page, perPage, groupId, reloadCount, requestKey]);

    const setQuery = useCallback((changes: Partial<DiscussionListQuery>) => {
        setQueryState(previous => {
            const next = {...previous, ...changes};
            const changesPage = PAGE_RESETTING_FIELDS.some(field => next[field] !== previous[field]);
            if (changesPage && changes.page === undefined && previous.page !== undefined && previous.page !== 0) {
                next.page = 0;
            }

            return next;
        });
    }, []);

    const reload = useCallback(() => {
        setReloadCount(count => count + 1);
    }, []);

    return {
        query,
        setQuery,
        reload,
        isLoading: settled?.key !== requestKey,
        error: settled?.key === requestKey ? settled.error : null,
        items: data?.summaries ?? [],
        data,
    };
};
