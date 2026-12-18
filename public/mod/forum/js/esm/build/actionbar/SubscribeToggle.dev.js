var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
import { jsxDEV } from "react/jsx-dev-runtime";
/**
 * The forum action bar Subscribe to forum button: a bell and the subscription text.
 *
 * @module     mod_forum/actionbar/SubscribeToggle
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
import { useEffect } from "react";
import { requireAsync } from "@moodle/lms/core/amd";
import Pending from "@moodle/lms/core/pending";
function SubscribeToggle({ id, label, subscribed, forumId, forumName, userName }) {
  useEffect(() => {
    let cancelled = false;
    const pending = new Pending("mod_forum/actionbar/SubscribeToggle:init");
    void requireAsync("mod_forum/forum_overview_toggle").then((toggle) => {
      if (!cancelled) {
        toggle.init("#" + id, false);
      }
      return void 0;
    }).finally(() => {
      pending.resolve();
    });
    return () => {
      cancelled = true;
    };
  }, [id]);
  return /* @__PURE__ */ jsxDEV(
    "button",
    {
      type: "button",
      id,
      className: "mod_forum-subscribe-toggle" + (subscribed ? " mod_forum-subscribe-toggle--subscribed" : ""),
      "data-type": "forum-subscription-toggle",
      "data-action": "toggle",
      "data-forumid": forumId,
      "data-forumname": forumName,
      "data-username": userName,
      "data-targetstate": subscribed ? "0" : "1",
      children: [
        /* @__PURE__ */ jsxDEV("span", { className: "mod_forum-subscribe-toggle__bell", "aria-hidden": "true", children: /* @__PURE__ */ jsxDEV("span", { className: "mod_forum-subscribe-toggle__icon" }, void 0, false, {
          fileName: "public/mod/forum/js/esm/src/actionbar/SubscribeToggle.tsx",
          lineNumber: 95,
          columnNumber: 17
        }, this) }, void 0, false, {
          fileName: "public/mod/forum/js/esm/src/actionbar/SubscribeToggle.tsx",
          lineNumber: 94,
          columnNumber: 13
        }, this),
        /* @__PURE__ */ jsxDEV("span", { className: "mod_forum-subscribe-toggle__label", children: label }, void 0, false, {
          fileName: "public/mod/forum/js/esm/src/actionbar/SubscribeToggle.tsx",
          lineNumber: 97,
          columnNumber: 13
        }, this)
      ]
    },
    void 0,
    true,
    {
      fileName: "public/mod/forum/js/esm/src/actionbar/SubscribeToggle.tsx",
      lineNumber: 83,
      columnNumber: 9
    },
    this
  );
}
__name(SubscribeToggle, "SubscribeToggle");
export {
  SubscribeToggle as default
};
//# sourceMappingURL=SubscribeToggle.dev.js.map
