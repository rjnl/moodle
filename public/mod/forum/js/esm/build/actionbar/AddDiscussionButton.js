import{Button as r}from"@moodlehq/design-system";import{jsx as a}from"react/jsx-runtime";/**
 * The forum action bar Add discussion topic button, rendered with the design system Button.
 *
 * @module     mod_forum/actionbar/AddDiscussionButton
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */function s({label:n,icon:o,targetId:t}){return a(r,{variant:"primary",size:"lg",label:n,startIcon:a("i",{"aria-hidden":"true",dangerouslySetInnerHTML:{__html:o}}),"data-bs-toggle":"collapse","data-bs-target":`#${t}`,"aria-controls":t,"aria-expanded":"false"})}export{s as default};
