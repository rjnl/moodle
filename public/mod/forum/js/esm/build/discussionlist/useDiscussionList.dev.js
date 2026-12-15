var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
/**
 * Hook that owns the query and the result of the forum discussion list.
 *
 * @module     mod_forum/discussionlist/useDiscussionList
 * @copyright  2026 Andi Permana <andi.permana@moodle.com>
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
import { useCallback, useEffect, useState } from "react";
import { getDiscussionList } from "./services/discussions";
const DEFAULT_SORT_ORDER = 1;
const SORT_PARAMS = {
  1: { sortOrder: "lastpost", sortDirection: "desc" },
  2: { sortOrder: "lastpost", sortDirection: "asc" },
  3: { sortOrder: "created", sortDirection: "desc" },
  4: { sortOrder: "created", sortDirection: "asc" },
  5: { sortOrder: "replies", sortDirection: "desc" },
  6: { sortOrder: "replies", sortDirection: "asc" },
  7: { sortOrder: "discussion", sortDirection: "desc" },
  8: { sortOrder: "discussion", sortDirection: "asc" },
  9: { sortOrder: "starter", sortDirection: "desc" },
  10: { sortOrder: "starter", sortDirection: "asc" },
  11: { sortOrder: "group", sortDirection: "desc" },
  12: { sortOrder: "group", sortDirection: "asc" }
};
const getSortParams = /* @__PURE__ */ __name((sortOrder) => {
  if (sortOrder === void 0) {
    return {};
  }
  return SORT_PARAMS[sortOrder] ?? SORT_PARAMS[DEFAULT_SORT_ORDER];
}, "getSortParams");
const PAGE_RESETTING_FIELDS = ["sortOrder", "perPage", "groupId"];
const useDiscussionList = /* @__PURE__ */ __name((forumId, initialQuery = {}) => {
  const [query, setQueryState] = useState(initialQuery);
  const [data, setData] = useState(null);
  const [settled, setSettled] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);
  const {
    sortOrder,
    page,
    perPage,
    groupId
  } = query;
  const requestKey = JSON.stringify([forumId, sortOrder, page, perPage, groupId, reloadCount]);
  useEffect(() => {
    let cancelled = false;
    const load = /* @__PURE__ */ __name(async () => {
      try {
        const response = await getDiscussionList({
          forumId,
          ...getSortParams(sortOrder),
          page,
          perPage,
          groupId
        });
        if (!cancelled) {
          setData(response);
          setSettled({ key: requestKey, error: null });
        }
      } catch (error_) {
        if (!cancelled) {
          setSettled({ key: requestKey, error: error_ });
        }
      }
    }, "load");
    void load();
    return () => {
      cancelled = true;
    };
  }, [forumId, sortOrder, page, perPage, groupId, reloadCount, requestKey]);
  const setQuery = useCallback((changes) => {
    setQueryState((previous) => {
      const next = { ...previous, ...changes };
      const changesPage = PAGE_RESETTING_FIELDS.some((field) => next[field] !== previous[field]);
      if (changesPage && changes.page === void 0 && previous.page !== void 0 && previous.page !== 0) {
        next.page = 0;
      }
      return next;
    });
  }, []);
  const reload = useCallback(() => {
    setReloadCount((count) => count + 1);
  }, []);
  return {
    query,
    setQuery,
    reload,
    isLoading: settled?.key !== requestKey,
    error: settled?.key === requestKey ? settled.error : null,
    items: data?.summaries ?? [],
    data
  };
}, "useDiscussionList");
export {
  getSortParams,
  useDiscussionList
};
//# sourceMappingURL=useDiscussionList.dev.js.map
