import{useEffect as g}from"react";import{requireAsync as m}from"@moodle/lms/core/amd";import b from"@moodle/lms/core/pending";import{jsx as o,jsxs as c}from"react/jsx-runtime";/**
 * The forum action bar Subscribe to forum button: a bell and the subscription text.
 *
 * @module     mod_forum/actionbar/SubscribeToggle
 * @copyright  2026 Rajneel Totaram
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */function d({id:e,label:a,subscribed:r,forumId:s,forumName:i,userName:n}){return g(()=>{let t=!1;const u=new b("mod_forum/actionbar/SubscribeToggle:init");return m("mod_forum/forum_overview_toggle").then(l=>{t||l.init("#"+e,!1)}).finally(()=>{u.resolve()}),()=>{t=!0}},[e]),c("button",{type:"button",id:e,className:"mod_forum-subscribe-toggle"+(r?" mod_forum-subscribe-toggle--subscribed":""),"data-type":"forum-subscription-toggle","data-action":"toggle","data-forumid":s,"data-forumname":i,"data-username":n,"data-targetstate":r?"0":"1",children:[o("span",{className:"mod_forum-subscribe-toggle__bell","aria-hidden":"true",children:o("span",{className:"mod_forum-subscribe-toggle__icon"})}),o("span",{className:"mod_forum-subscribe-toggle__label",children:a})]})}export{d as default};
