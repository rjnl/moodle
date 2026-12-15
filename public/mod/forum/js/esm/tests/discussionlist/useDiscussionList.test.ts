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
 * Jest tests for the useDiscussionList hook.
 *
 * @module     mod_forum/tests/discussionlist/useDiscussionList
 * @copyright  2026 Andi Permana <andi.permana@moodle.com>
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {act, renderHook, waitFor} from '@testing-library/react';
import {getSortParams, useDiscussionList} from '../../src/discussionlist/useDiscussionList';
import type {DiscussionListResponse, DiscussionSummary} from '../../src/discussionlist/types';

const mockGetDiscussionList = jest.fn();
jest.mock('../../src/discussionlist/services/discussions', () => ({
    getDiscussionList: (...args: unknown[]) => mockGetDiscussionList(...args),
}));

/**
 * Build a response whose only meaningful content is the ids of its discussions.
 *
 * @param ids The discussion ids.
 * @param overrides Fields of the response to replace.
 * @returns The response.
 */
const makeResponse = (ids: number[], overrides: Partial<DiscussionListResponse> = {}): DiscussionListResponse => ({
    forum: {
        state: {groupmode: 0},
        userstate: {tracked: 1, subscribed: 0},
        capabilities: {create: true, selfenrol: false, subscribe: true, grade: false},
        urls: {create: 'https://example.test/mod/forum/post.php?forum=7'},
    },
    notices: [],
    summaries: ids.map(id => ({id}) as DiscussionSummary),
    state: {hasdiscussions: ids.length > 0},
    totalCount: ids.length,
    page: 0,
    perPage: 100,
    sortOrder: 'lastpost',
    sortDirection: 'desc',
    ...overrides,
});

/**
 * A request that the test settles when it chooses to.
 *
 * @returns The promise and the functions that settle it.
 */
const deferred = () => {
    let resolve!: (value: DiscussionListResponse) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<DiscussionListResponse>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return {promise, resolve, reject};
};

const ids = (items: DiscussionSummary[]) => items.map(item => item.id);

describe('useDiscussionList', () => {
    beforeEach(() => {
        mockGetDiscussionList.mockReset();
    });

    describe('loading', () => {
        it('requests the forum with the initial query and reports loading until the response arrives', async() => {
            const request = deferred();
            mockGetDiscussionList.mockReturnValue(request.promise);

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 6, page: 1}));

            expect(result.current.isLoading).toBe(true);
            expect(result.current.items).toEqual([]);
            expect(result.current.data).toBeNull();
            expect(mockGetDiscussionList).toHaveBeenCalledTimes(1);
            expect(mockGetDiscussionList).toHaveBeenCalledWith({
                forumId: 7,
                sortOrder: 'replies',
                sortDirection: 'asc',
                page: 1,
                perPage: undefined,
                groupId: undefined,
            });

            const response = makeResponse([11, 12]);
            await act(async() => {
                request.resolve(response);
            });

            expect(result.current.isLoading).toBe(false);
            expect(result.current.error).toBeNull();
            expect(ids(result.current.items)).toEqual([11, 12]);
            expect(result.current.data).toBe(response);
        });

        it('is loading in every render that has the new query, including the one before the request starts', async() => {
            mockGetDiscussionList.mockResolvedValueOnce(makeResponse([1]));
            mockGetDiscussionList.mockReturnValueOnce(deferred().promise);
            const renders: {sortOrder?: number; isLoading: boolean}[] = [];

            const {result} = renderHook(() => {
                const hook = useDiscussionList(7, {sortOrder: 1});
                renders.push({sortOrder: hook.query.sortOrder, isLoading: hook.isLoading});
                return hook;
            });
            await waitFor(() => expect(result.current.isLoading).toBe(false));
            const before = renders.length;

            act(() => result.current.setQuery({sortOrder: 5}));

            const after = renders.slice(before);
            expect(after.length).toBeGreaterThan(0);
            expect(after.every(render => render.sortOrder === 5 && render.isLoading)).toBe(true);
        });

        it('exposes the query it is showing', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([]));

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 5, groupId: 0}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            expect(result.current.query).toEqual({sortOrder: 5, groupId: 0});
        });

        it('sends groupId 0 and leaves groupId out when the query does not set it', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([]));

            const {result} = renderHook(() => useDiscussionList(7, {groupId: 0}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));
            expect(mockGetDiscussionList.mock.calls[0][0].groupId).toBe(0);

            mockGetDiscussionList.mockClear();
            const {result: unset} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(unset.current.isLoading).toBe(false));
            expect(mockGetDiscussionList.mock.calls[0][0].groupId).toBeUndefined();
        });
    });

    describe('errors', () => {
        it('reports the failed response, stops loading and shows no items', async() => {
            const failure = {ok: false, status: 403} as Response;
            mockGetDiscussionList.mockRejectedValue(failure);

            const {result} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            expect(result.current.error).toBe(failure);
            expect(result.current.items).toEqual([]);
            expect(result.current.data).toBeNull();
        });

        it('reports a network failure as an Error', async() => {
            const failure = new TypeError('Failed to fetch');
            mockGetDiscussionList.mockRejectedValue(failure);

            const {result} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(result.current.error).toBe(failure));
        });

        it('clears the error when the next query succeeds', async() => {
            mockGetDiscussionList.mockRejectedValueOnce({ok: false, status: 500} as Response);
            mockGetDiscussionList.mockResolvedValueOnce(makeResponse([21]));

            const {result} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(result.current.error).not.toBeNull());

            act(() => result.current.setQuery({sortOrder: 3}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            expect(result.current.error).toBeNull();
            expect(ids(result.current.items)).toEqual([21]);
        });

        it('clears the error as soon as a reload starts, and shows it again if the reload fails', async() => {
            const retry = deferred();
            mockGetDiscussionList.mockRejectedValueOnce({ok: false, status: 500} as Response);
            mockGetDiscussionList.mockReturnValueOnce(retry.promise);

            const {result} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(result.current.error).not.toBeNull());

            act(() => result.current.reload());

            expect(result.current.isLoading).toBe(true);
            expect(result.current.error).toBeNull();

            const failure = {ok: false, status: 503} as Response;
            await act(async() => {
                retry.reject(failure);
            });

            expect(result.current.isLoading).toBe(false);
            expect(result.current.error).toBe(failure);
        });

        it('clears the error as soon as the query changes', async() => {
            const next = deferred();
            mockGetDiscussionList.mockRejectedValueOnce({ok: false, status: 500} as Response);
            mockGetDiscussionList.mockReturnValueOnce(next.promise);

            const {result} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(result.current.error).not.toBeNull());

            act(() => result.current.setQuery({sortOrder: 3}));

            expect(result.current.isLoading).toBe(true);
            expect(result.current.error).toBeNull();
        });
    });

    describe('refetching', () => {
        it('requests the list again when the query changes and keeps the old items while it loads', async() => {
            const second = deferred();
            mockGetDiscussionList.mockResolvedValueOnce(makeResponse([1, 2]));
            mockGetDiscussionList.mockReturnValueOnce(second.promise);

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 1}));
            await waitFor(() => expect(ids(result.current.items)).toEqual([1, 2]));

            act(() => result.current.setQuery({sortOrder: 6}));

            expect(mockGetDiscussionList).toHaveBeenCalledTimes(2);
            expect(mockGetDiscussionList).toHaveBeenLastCalledWith(
                expect.objectContaining({forumId: 7, sortOrder: 'replies', sortDirection: 'asc'}),
            );
            expect(result.current.isLoading).toBe(true);
            expect(ids(result.current.items)).toEqual([1, 2]);

            await act(async() => {
                second.resolve(makeResponse([2, 1]));
            });

            expect(result.current.isLoading).toBe(false);
            expect(ids(result.current.items)).toEqual([2, 1]);
        });

        it('does not request the list again when the query is set to the values it already has', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([1]));

            const {result, rerender} = renderHook(() => useDiscussionList(7, {sortOrder: 3, page: 0}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            act(() => result.current.setQuery({sortOrder: 3, page: 0}));
            rerender();

            expect(mockGetDiscussionList).toHaveBeenCalledTimes(1);
            expect(result.current.isLoading).toBe(false);
        });

        it('does not request the list again when the parent re-renders with an equal initial query', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([1]));

            const {result, rerender} = renderHook(() => useDiscussionList(7, {sortOrder: 3}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            rerender();

            expect(mockGetDiscussionList).toHaveBeenCalledTimes(1);
        });

        it('requests the list again when the forum changes', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([1]));

            const {result, rerender} = renderHook(({forumId}) => useDiscussionList(forumId), {initialProps: {forumId: 7}});
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            rerender({forumId: 8});

            expect(mockGetDiscussionList).toHaveBeenCalledTimes(2);
            expect(mockGetDiscussionList).toHaveBeenLastCalledWith(expect.objectContaining({forumId: 8}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));
        });

        it('keeps the items and the page of the old forum while the new forum loads', async() => {
            const second = deferred();
            mockGetDiscussionList.mockResolvedValueOnce(makeResponse([1]));
            mockGetDiscussionList.mockReturnValueOnce(second.promise);

            const {result, rerender} = renderHook(
                ({forumId}) => useDiscussionList(forumId, {page: 2}),
                {initialProps: {forumId: 7}},
            );
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            rerender({forumId: 8});

            expect(result.current.isLoading).toBe(true);
            expect(ids(result.current.items)).toEqual([1]);
            expect(mockGetDiscussionList).toHaveBeenLastCalledWith(expect.objectContaining({forumId: 8, page: 2}));

            await act(async() => {
                second.resolve(makeResponse([80]));
            });

            expect(result.current.isLoading).toBe(false);
            expect(ids(result.current.items)).toEqual([80]);
        });
    });

    describe('page', () => {
        const setUp = async(initialQuery: Parameters<typeof useDiscussionList>[1]) => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([1]));
            const hook = renderHook(() => useDiscussionList(7, initialQuery));
            await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
            return hook;
        };

        it.each([
            ['sortOrder', {sortOrder: 3}],
            ['perPage', {perPage: 20}],
            ['groupId', {groupId: 5}],
        ] as const)('goes back to the first page when the %s changes', async(_field, changes) => {
            const {result} = await setUp({page: 3});

            act(() => result.current.setQuery(changes));

            expect(result.current.query.page).toBe(0);
            await waitFor(() => expect(result.current.isLoading).toBe(false));
        });

        it('keeps the page it is given together with a new sort', async() => {
            const {result} = await setUp({page: 3});

            act(() => result.current.setQuery({sortOrder: 3, page: 2}));

            expect(result.current.query.page).toBe(2);
            await waitFor(() => expect(result.current.isLoading).toBe(false));
        });

        it('keeps the page when only the page changes', async() => {
            const {result} = await setUp({page: 3});

            act(() => result.current.setQuery({page: 4}));

            expect(result.current.query.page).toBe(4);
            await waitFor(() => expect(result.current.isLoading).toBe(false));
        });

        it('keeps the page when the sort is set to the value it already has', async() => {
            const {result} = await setUp({page: 3, sortOrder: 3});

            act(() => result.current.setQuery({sortOrder: 3}));

            expect(result.current.query.page).toBe(3);
        });

        it('does not add a page to a query that had none', async() => {
            const {result} = await setUp({});

            act(() => result.current.setQuery({sortOrder: 3}));

            expect(result.current.query).toEqual({sortOrder: 3});
            await waitFor(() => expect(result.current.isLoading).toBe(false));
        });
    });

    describe('reload', () => {
        it('requests the list again with the same query and keeps the old items while it loads', async() => {
            const second = deferred();
            mockGetDiscussionList.mockResolvedValueOnce(makeResponse([1, 2]));
            mockGetDiscussionList.mockReturnValueOnce(second.promise);

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 5, page: 2, groupId: 0}));
            await waitFor(() => expect(ids(result.current.items)).toEqual([1, 2]));

            act(() => result.current.reload());

            expect(mockGetDiscussionList).toHaveBeenCalledTimes(2);
            expect(mockGetDiscussionList.mock.calls[1][0]).toEqual(mockGetDiscussionList.mock.calls[0][0]);
            expect(result.current.isLoading).toBe(true);
            expect(ids(result.current.items)).toEqual([1, 2]);

            await act(async() => {
                second.resolve(makeResponse([2, 1]));
            });

            expect(result.current.isLoading).toBe(false);
            expect(ids(result.current.items)).toEqual([2, 1]);
        });

        it('does not change the query or go back to the first page', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([1]));

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 5, page: 2}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            act(() => result.current.reload());
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            expect(result.current.query).toEqual({sortOrder: 5, page: 2});
        });

        it('ignores the response of a request that a reload replaced', async() => {
            const slow = deferred();
            const fast = deferred();
            mockGetDiscussionList.mockReturnValueOnce(slow.promise);
            mockGetDiscussionList.mockReturnValueOnce(fast.promise);

            const {result} = renderHook(() => useDiscussionList(7));
            act(() => result.current.reload());

            await act(async() => {
                fast.resolve(makeResponse([2]));
            });
            await act(async() => {
                slow.resolve(makeResponse([1]));
            });

            expect(ids(result.current.items)).toEqual([2]);
            expect(result.current.isLoading).toBe(false);
        });

        it('clears the error when the reload succeeds', async() => {
            mockGetDiscussionList.mockRejectedValueOnce({ok: false, status: 500} as Response);
            mockGetDiscussionList.mockResolvedValueOnce(makeResponse([3]));

            const {result} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(result.current.error).not.toBeNull());

            act(() => result.current.reload());
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            expect(result.current.error).toBeNull();
            expect(ids(result.current.items)).toEqual([3]);
        });

        it('is the same function on every render, so it can be a dependency', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([1]));

            const {result, rerender} = renderHook(() => useDiscussionList(7));
            const first = result.current.reload;
            await waitFor(() => expect(result.current.isLoading).toBe(false));
            rerender();

            expect(result.current.reload).toBe(first);
            expect(mockGetDiscussionList).toHaveBeenCalledTimes(1);
        });
    });

    describe('sort order', () => {
        // The discussion_list::SORTORDER_* numbers against the sortOrder and sortDirection of forums::SORT_ORDERS.
        // Copied by hand, so that a change to the route or to the hook breaks this test.
        it.each([
            [1, 'lastpost', 'desc'],
            [2, 'lastpost', 'asc'],
            [3, 'created', 'desc'],
            [4, 'created', 'asc'],
            [5, 'replies', 'desc'],
            [6, 'replies', 'asc'],
            [7, 'discussion', 'desc'],
            [8, 'discussion', 'asc'],
            [9, 'starter', 'desc'],
            [10, 'starter', 'asc'],
            [11, 'group', 'desc'],
            [12, 'group', 'asc'],
        ] as const)('turns sort order %i into %s %s', (number, sortOrder, sortDirection) => {
            expect(getSortParams(number)).toEqual({sortOrder, sortDirection});
        });

        it.each([0, 13, -1, 2.5, Number.NaN])('treats %p as the default, last post newest first', number => {
            expect(getSortParams(number)).toEqual({sortOrder: 'lastpost', sortDirection: 'desc'});
        });

        it('leaves the sort to the route when the query has none', () => {
            expect(getSortParams(undefined)).toEqual({});
        });

        it('requests the list with the sort pair of the sort order number', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([]));

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 9}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            expect(mockGetDiscussionList).toHaveBeenCalledWith(
                expect.objectContaining({sortOrder: 'starter', sortDirection: 'desc'}),
            );
            expect(result.current.query.sortOrder).toBe(9);
        });

        it('requests the default sort for a sort order number outside 1 to 12', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([]));

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 0}));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            expect(mockGetDiscussionList).toHaveBeenCalledWith(
                expect.objectContaining({sortOrder: 'lastpost', sortDirection: 'desc'}),
            );
        });

        it('sends no sort parameters when the query has no sort order', async() => {
            mockGetDiscussionList.mockResolvedValue(makeResponse([]));

            const {result} = renderHook(() => useDiscussionList(7));
            await waitFor(() => expect(result.current.isLoading).toBe(false));

            const args = mockGetDiscussionList.mock.calls[0][0];
            expect(args.sortOrder).toBeUndefined();
            expect(args.sortDirection).toBeUndefined();
        });
    });

    describe('stale responses', () => {
        it('ignores a slow response to an old query that arrives after the newer one', async() => {
            const slow = deferred();
            const fast = deferred();
            mockGetDiscussionList.mockReturnValueOnce(slow.promise);
            mockGetDiscussionList.mockReturnValueOnce(fast.promise);

            const {result} = renderHook(() => useDiscussionList(7, {sortOrder: 1}));
            act(() => result.current.setQuery({sortOrder: 5}));

            await act(async() => {
                fast.resolve(makeResponse([2], {sortOrder: 'replies'}));
            });
            expect(ids(result.current.items)).toEqual([2]);

            await act(async() => {
                slow.resolve(makeResponse([1], {sortOrder: 'lastpost'}));
            });

            expect(ids(result.current.items)).toEqual([2]);
            expect(result.current.data?.sortOrder).toBe('replies');
            expect(result.current.isLoading).toBe(false);
        });

        it('keeps loading while only the response to an old query has arrived', async() => {
            const slow = deferred();
            const fast = deferred();
            mockGetDiscussionList.mockReturnValueOnce(slow.promise);
            mockGetDiscussionList.mockReturnValueOnce(fast.promise);

            const {result} = renderHook(() => useDiscussionList(7));
            act(() => result.current.setQuery({sortOrder: 5}));

            await act(async() => {
                slow.resolve(makeResponse([1]));
            });

            expect(result.current.isLoading).toBe(true);
            expect(result.current.items).toEqual([]);
        });

        it('shows the newer response when it arrives after the old one was ignored', async() => {
            const slow = deferred();
            const fast = deferred();
            mockGetDiscussionList.mockReturnValueOnce(slow.promise);
            mockGetDiscussionList.mockReturnValueOnce(fast.promise);

            const {result} = renderHook(() => useDiscussionList(7));
            act(() => result.current.setQuery({sortOrder: 5}));

            await act(async() => {
                slow.resolve(makeResponse([1]));
            });
            await act(async() => {
                fast.resolve(makeResponse([2]));
            });

            expect(ids(result.current.items)).toEqual([2]);
            expect(result.current.isLoading).toBe(false);
        });

        it('ignores the failure of an old query once a newer one has succeeded', async() => {
            const slow = deferred();
            mockGetDiscussionList.mockReturnValueOnce(slow.promise);
            mockGetDiscussionList.mockResolvedValueOnce(makeResponse([2]));

            const {result} = renderHook(() => useDiscussionList(7));
            act(() => result.current.setQuery({sortOrder: 5}));
            await waitFor(() => expect(ids(result.current.items)).toEqual([2]));

            await act(async() => {
                slow.reject({ok: false, status: 500} as Response);
            });

            expect(result.current.error).toBeNull();
            expect(ids(result.current.items)).toEqual([2]);
        });

        it('ignores a response for another forum after the forum changed', async() => {
            const first = deferred();
            const second = deferred();
            mockGetDiscussionList.mockReturnValueOnce(first.promise);
            mockGetDiscussionList.mockReturnValueOnce(second.promise);

            const {result, rerender} = renderHook(({forumId}) => useDiscussionList(forumId), {initialProps: {forumId: 7}});
            rerender({forumId: 8});

            await act(async() => {
                second.resolve(makeResponse([80]));
            });
            await act(async() => {
                first.resolve(makeResponse([70]));
            });

            expect(ids(result.current.items)).toEqual([80]);
        });
    });
});
