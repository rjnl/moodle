var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
import { jsxDEV } from "react/jsx-dev-runtime";
/**
 * The forum action bar Add discussion topic button, rendered with the design system Button.
 *
 * @module     mod_forum/actionbar/AddDiscussionButton
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
import { Button } from "@moodlehq/design-system";
function AddDiscussionButton({ label, icon, targetId }) {
  return /* @__PURE__ */ jsxDEV(
    Button,
    {
      variant: "primary",
      size: "lg",
      label,
      startIcon: /* @__PURE__ */ jsxDEV("i", { "aria-hidden": "true", dangerouslySetInnerHTML: { __html: icon } }, void 0, false, {
        fileName: "public/mod/forum/js/esm/src/actionbar/AddDiscussionButton.tsx",
        lineNumber: 50,
        columnNumber: 24
      }, this),
      "data-bs-toggle": "collapse",
      "data-bs-target": `#${targetId}`,
      "aria-controls": targetId,
      "aria-expanded": "false"
    },
    void 0,
    false,
    {
      fileName: "public/mod/forum/js/esm/src/actionbar/AddDiscussionButton.tsx",
      lineNumber: 46,
      columnNumber: 9
    },
    this
  );
}
__name(AddDiscussionButton, "AddDiscussionButton");
export {
  AddDiscussionButton as default
};
//# sourceMappingURL=AddDiscussionButton.dev.js.map
