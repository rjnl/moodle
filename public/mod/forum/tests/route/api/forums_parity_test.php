<?php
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

namespace mod_forum\route\api;

use core\context\module as context_module;
use core\context\user as context_user;
use core\tests\router\route_testcase;
use mod_forum\local\container;
use mod_forum\local\vaults\discussion_list;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;

defined('MOODLE_INTERNAL') || die();

global $CFG;
// The data provider uses the forum constants, and the spy renderer extends the forum renderer.
require_once($CFG->dirroot . '/mod/forum/lib.php');
require_once($CFG->dirroot . '/mod/forum/renderer.php');

/**
 * Tests that the discussion list REST route gives the same data as the old discussion list renderer.
 *
 * Each test gets the list from the route, then renders the old list for the same user and inputs, and compares the
 * route payload with the template context. forums_business_rules_test tests the rules themselves. This test catches
 * drift between the two sides only: a change to the code they share, such as the summaries builder, the exporters or
 * the capability manager, changes both sides, so it does not fail here (see MDL-90426).
 *
 * Not compared, and why:
 * - Forum types blog and single, and news on the site home: view.php renders them with other renderers or templates.
 *   The list types of the route work are general, eachuser, qanda and news.
 * - state.sortorder: MDL-90421 dropped it. It is the saved sort preference, not the requested sort.
 * - Empty list: the renderer leaves out summaries and state, so they are compared as an empty list and no discussions.
 * - Notice kind, closebutton, announce and extraclasses: presentation. The renderer only uses the kind to add a margin.
 * - Order of the group options: the menu lists the user's groups first, the route lists all of them by name (MDL-90444).
 * - Encoding of group names: format_string() in the route, HTML escaping in the menu. They are compared decoded.
 * - Forum fields the route leaves out: id, name, state.gradingenabled, capabilities.viewdiscussions (the route answers
 *   403 instead), and the urls other than create.
 * - Page fields: contextid, cmid, courseid, coursename, name, userid, settings, experimentaldisplaymode,
 *   enablediscussioncreation and pagination. newdiscussionhtml and groupchangemenu are HTML, compared through the create
 *   capability and the groups.
 * - Grading fields: the grade button moves to the action bar (MDL-90456).
 * - Default inputs: view.php takes the sort from the user preference and the page size from forum_manydiscussions. Each
 *   test gives both sides the same inputs.
 * - The groupId parameter: view.php takes the group from the URL and the session. forums_test tests the parameter.
 *
 * @package    mod_forum
 * @category   test
 * @copyright  2026 Rajneel Totaram <rajneel.totaram@moodle.com>
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(forums::class)]
#[CoversClass(\mod_forum\local\renderers\discussion_list::class)]
final class forums_parity_test extends route_testcase {
    /** @var string[] The template of the old list, by forum type. */
    private const TEMPLATES = [
        'general' => 'mod_forum/discussion_list',
        'eachuser' => 'mod_forum/discussion_list',
        'qanda' => 'mod_forum/qanda_discussion_list',
        'news' => 'mod_forum/news_discussion_list',
    ];

    /** @var array[] The discussion list vault sort order of each sortOrder and sortDirection. */
    private const SORTORDERS = [
        'lastpost' => [
            'asc' => discussion_list::SORTORDER_LASTPOST_ASC,
            'desc' => discussion_list::SORTORDER_LASTPOST_DESC,
        ],
        'created' => [
            'asc' => discussion_list::SORTORDER_CREATED_ASC,
            'desc' => discussion_list::SORTORDER_CREATED_DESC,
        ],
        'replies' => [
            'asc' => discussion_list::SORTORDER_REPLIES_ASC,
            'desc' => discussion_list::SORTORDER_REPLIES_DESC,
        ],
        'discussion' => [
            'asc' => discussion_list::SORTORDER_DISCUSSION_ASC,
            'desc' => discussion_list::SORTORDER_DISCUSSION_DESC,
        ],
        'starter' => [
            'asc' => discussion_list::SORTORDER_STARTER_ASC,
            'desc' => discussion_list::SORTORDER_STARTER_DESC,
        ],
        'group' => [
            'asc' => discussion_list::SORTORDER_GROUP_ASC,
            'desc' => discussion_list::SORTORDER_GROUP_DESC,
        ],
    ];

    /**
     * Create a course with a forum, two groups, two students, an editing teacher and six discussions.
     *
     * The welcome email is turned off. Otherwise a user enrolled after the first teacher, who is the course contact,
     * gets an email that sets up the page theme, and the route then cannot set the course of the page. Read tracking is
     * forced, so that the unread counts do not depend on user preferences. The times, names, starters, replies and groups
     * of the discussions are set so that, for the teacher, each sort order gives a list order that differs from the others.
     *
     * @param array $forumoptions Settings for the forum.
     * @param string|null $student1group The group of student1: A, B, or null for none.
     * @param bool $withdiscussions Whether to create the discussions.
     * @return \stdClass The forum, its cm, student1 and the teacher.
     */
    private function create_fixture(array $forumoptions, ?string $student1group, bool $withdiscussions = true): \stdClass {
        global $DB;

        set_config('forum_trackreadposts', 1);
        set_config('forum_allowforcedreadtracking', 1);
        set_config('forum_enabletimedposts', 1);
        $generator = self::getDataGenerator();
        $course = $generator->create_course();
        $DB->set_field('enrol', 'customint1', ENROL_DO_NOT_SEND_EMAIL, ['courseid' => $course->id, 'enrol' => 'manual']);
        $forum = $generator->create_module(
            'forum',
            ['course' => $course->id, 'trackingtype' => FORUM_TRACKING_FORCED] + $forumoptions,
        );
        $student1 = $generator->create_and_enrol($course, 'student');
        // The two starters of discussions get set names, as the starter sort uses the first name.
        $student2 = $generator->create_and_enrol($course, 'student', ['firstname' => 'Ann']);
        $teacher = $generator->create_and_enrol($course, 'editingteacher', ['firstname' => 'Tom']);
        $groups = [
            // The ampersand checks that the group names are compared decoded.
            'A' => $generator->create_group(['courseid' => $course->id, 'name' => 'A & co']),
            'B' => $generator->create_group(['courseid' => $course->id, 'name' => 'B']),
        ];
        $generator->create_group_member(['groupid' => $groups['A']->id, 'userid' => $student2->id]);
        if ($student1group !== null) {
            $generator->create_group_member(['groupid' => $groups[$student1group]->id, 'userid' => $student1->id]);
        }

        if ($withdiscussions) {
            $forumgenerator = $generator->get_plugin_generator('mod_forum');
            $now = time();
            $discussions = [];
            foreach (
                [
                    'Pinned' => [$teacher, ['pinned' => FORUM_DISCUSSION_PINNED]],
                    'Favourite' => [$student2, []],
                    'Replies' => [$student2, []],
                    'Locked' => [$teacher, ['timelocked' => $now - MINSECS]],
                    'Group A' => [$student2, ['groupid' => $groups['A']->id]],
                    'Timed' => [$teacher, ['timestart' => $now + DAYSECS]],
                ] as $name => [$user, $record]
            ) {
                $discussions[$name] = $forumgenerator->create_discussion([
                    'course' => $course->id,
                    'forum' => $forum->id,
                    'userid' => $user->id,
                    'name' => $name,
                    'timemodified' => $now - (count($discussions) + 1) * MINSECS,
                ] + $record);
            }
            $favourite = $discussions['Favourite']->id;
            \core_favourites\service_factory::get_service_for_user_context(context_user::instance($student1->id))
                ->create_favourite('mod_forum', 'discussions', $favourite, context_module::instance($forum->cmid));
            $reply = ['discussion' => $discussions['Replies']->id, 'parent' => $discussions['Replies']->firstpost];
            $forumgenerator->create_post($reply + ['userid' => $teacher->id, 'privatereplyto' => $student2->id]);
            $forumgenerator->create_post($reply + ['userid' => $student2->id]);
        }

        return (object) [
            'forum' => $forum,
            'cm' => get_fast_modinfo($course)->get_cm($forum->cmid),
            'student1' => $student1,
            'teacher' => $teacher,
        ];
    }

    /**
     * Get the discussion list of a forum from the route, as the current user, and check that the request succeeds.
     *
     * @param int $forumid
     * @param array $query Query parameters.
     * @return array The decoded payload.
     */
    private function get_payload(int $forumid, array $query): array {
        $this->add_class_routes_to_route_loader(forums::class, \core\router\route_loader_interface::ROUTE_GROUP_API);
        $path = "/forums/{$forumid}/discussions";
        if ($query) {
            $path .= '?' . http_build_query($query);
        }
        $response = $this->process_api_request('GET', $path);
        $this->assert_valid_response($response);
        return $this->decode_response($response, true);
    }

    /**
     * Render the old discussion list like view.php does, and get the context of its template.
     *
     * The renderer factory takes the forum renderer from the page it is given, so a page double hands it a renderer
     * that records the context of each template it renders.
     *
     * @param \stdClass $fixture
     * @param \stdClass $user The user who gets the list.
     * @param int|null $groupid The group, or null for all participants.
     * @param int $sortorder A discussion list vault sort order.
     * @param int $pageno
     * @param int $perpage
     * @param string $template The template of the forum type.
     * @return array The template context, after a JSON round trip like the route payload.
     */
    private function get_context(
        \stdClass $fixture,
        \stdClass $user,
        ?int $groupid,
        int $sortorder,
        int $pageno,
        int $perpage,
        string $template,
    ): array {
        global $PAGE;

        $PAGE->set_url('/mod/forum/view.php', ['id' => $fixture->cm->id]);
        $spy = new class ($PAGE, RENDERER_TARGET_GENERAL) extends \mod_forum_renderer {
            /** @var array The context of each rendered template, by template name. */
            public array $contexts = [];

            /**
             * Record the context, then render the template.
             *
             * @param string $templatename
             * @param array|\stdClass $context
             * @return string
             */
            public function render_from_template($templatename, $context) {
                $this->contexts[$templatename] = $context;
                return parent::render_from_template($templatename, $context);
            }
        };
        $page = new class ($spy) extends \moodle_page {
            /**
             * Create a page that hands out the given renderer.
             *
             * @param \renderer_base $spy
             */
            public function __construct(
                /** @var \renderer_base The renderer to hand out. */
                private \renderer_base $spy,
            ) {
            }

            /**
             * Hand out the spy renderer, whatever renderer is asked for.
             *
             * @param string $component
             * @param string|null $subtype
             * @param string|null $target
             * @return \renderer_base
             */
            public function get_renderer($component, $subtype = null, $target = null) {
                return $this->spy;
            }
        };
        $factory = new \mod_forum\local\factories\renderer(
            container::get_legacy_data_mapper_factory(),
            container::get_exporter_factory(),
            container::get_vault_factory(),
            container::get_manager_factory(),
            container::get_entity_factory(),
            container::get_builder_factory(),
            container::get_url_factory(),
            $page,
        );
        $forum = container::get_vault_factory()->get_forum_vault()->get_from_id($fixture->forum->id);

        $factory->get_discussion_list_renderer($forum)
            ->render($user, $fixture->cm, $groupid, $sortorder, $pageno, $perpage, null, false);

        $this->assertArrayHasKey($template, $spy->contexts);
        return json_decode(json_encode($spy->contexts[$template]), true);
    }

    /**
     * Check that the route payload has the same data as the template context of the old list.
     *
     * @param array $payload The route payload.
     * @param array $context The template context.
     */
    private function assert_parity(array $payload, array $context): void {
        // Without discussions, the renderer leaves out the summaries and the state.
        $this->assertSame($context['summaries'] ?? [], $payload['summaries']);
        $state = $context['state'] ?? ['hasdiscussions' => false];
        unset($state['sortorder']);
        $this->assertSame($state, $payload['state']);
        $this->assertSame($context['totaldiscussioncount'], $payload['totalCount']);

        $forum = $context['forum'];
        $this->assertSame([
            'state' => ['groupmode' => $forum['state']['groupmode']],
            'userstate' => $forum['userstate'],
            'capabilities' => array_intersect_key(
                $forum['capabilities'],
                array_flip(['create', 'selfenrol', 'subscribe', 'grade']),
            ),
            'urls' => ['create' => $forum['urls']['create']],
        ], $payload['forum']);

        $this->assertSame(
            array_map(
                fn(array $notice): array => [$notice['iswarning'] ? 'warning' : 'info', $notice['message']],
                $context['notifications'],
            ),
            array_map(fn(array $notice): array => [$notice['type'], $notice['message']], $payload['notices']),
        );

        // Fields of the old list that the route leaves to the client.
        $this->assertSame($context['visiblediscussioncount'], count($payload['summaries']));
        $this->assertSame($context['hasmore'], $payload['totalCount'] > $payload['perPage']);
        $this->assertSame(isset($context['newdiscussionhtml']), $payload['forum']['capabilities']['create']);
        if ($payload['summaries']) {
            // The renderer checks the forum, and each summary its discussion, which gives the same answers.
            $actions = $payload['summaries'][0]['discussion']['capabilities'];
            $this->assertSame($context['hasanyactions'], $actions['favourite'] || $actions['pin'] || $actions['manage']);
        }

        if (!$forum['state']['groupmode']) {
            $this->assertArrayNotHasKey('groups', $payload);
            $this->assertSame('', $context['groupchangemenu']);
            return;
        }
        $groups = $payload['groups'];
        $this->assertSame($context['groupid'], $groups['current'] ?: null);
        $options = array_map(
            fn(string $name): string => html_entity_decode($name, ENT_QUOTES | ENT_HTML5),
            array_column($groups['options'], 'name', 'id'),
        );
        $menu = self::get_group_menu($context['groupchangemenu']);
        if ($menu['options'] === null) {
            $this->assertSame([$menu['name']], array_values($options));
        } else {
            // The menu lists the groups of the user first, and the route lists all groups by name, so the order differs.
            ksort($options);
            ksort($menu['options']);
            $this->assertSame($menu['options'], $options);
            $this->assertSame($menu['selected'], $groups['current']);
        }
    }

    /**
     * Get the options of the group menu of the old list.
     *
     * The menu is a select, with the groups of the user and the other groups in two option groups. With one option
     * only, it is the text "<group mode>: <option name>" instead.
     *
     * @param string $html The group menu.
     * @return array The options by group id and the selected group id, or for a static menu the name of its option.
     */
    private static function get_group_menu(string $html): array {
        $document = new \DOMDocument();
        $document->loadHTML('<meta charset="utf-8">' . $html, LIBXML_NOERROR);
        $options = (new \DOMXPath($document))->query("//select[@name='group']//option");
        if ($options->length === 0) {
            $text = trim($document->textContent);
            return ['options' => null, 'selected' => null, 'name' => substr($text, strrpos($text, ': ') + 2)];
        }

        $menu = ['options' => [], 'selected' => null, 'name' => null];
        foreach ($options as $option) {
            $id = (int) $option->getAttribute('value');
            $menu['options'][$id] = trim($option->textContent);
            if ($option->hasAttribute('selected')) {
                $menu['selected'] = $id;
            }
        }
        return $menu;
    }

    /**
     * The route gives the same discussion list as the old renderer, for the same user and inputs.
     *
     * @param array $forumoptions Settings for the forum, with its type.
     * @param string $viewer The user who gets the list: student1 or teacher.
     * @param string|null $student1group The group of student1: A, B, or null for none.
     * @param array $query The query parameters of the route.
     * @param bool $withdiscussions Whether the forum has discussions.
     */
    #[DataProvider('parity_provider')]
    public function test_parity(
        array $forumoptions,
        string $viewer,
        ?string $student1group,
        array $query,
        bool $withdiscussions,
    ): void {
        global $USER;

        $this->resetAfterTest();
        $fixture = $this->create_fixture($forumoptions, $student1group, $withdiscussions);
        $this->setUser($fixture->{$viewer});

        // One route call only: a second one in the same test changes the context of the page again, which is a notice.
        $payload = $this->get_payload($fixture->forum->id, $query);

        // The inputs view.php would pass for the same query. The route reads the current group without changing it.
        $groupid = (int) groups_get_activity_group($fixture->cm, true) ?: null;
        $context = $this->get_context(
            $fixture,
            $USER,
            $groupid,
            self::SORTORDERS[$query['sortOrder'] ?? 'lastpost'][$query['sortDirection'] ?? 'desc'],
            $query['page'] ?? 0,
            $query['perPage'] ?? forums::DEFAULT_PERPAGE,
            self::TEMPLATES[$forumoptions['type']],
        );

        $this->assert_parity($payload, $context);
    }

    /**
     * Provides the forums, the users who get the list and the queries.
     *
     * @return array
     */
    public static function parity_provider(): array {
        $rows = [];
        foreach (['general', 'eachuser', 'qanda', 'news'] as $type) {
            foreach (['student1' => 'student', 'teacher' => 'teacher'] as $viewer => $label) {
                $rows["{$type}, {$label}"] = [['type' => $type], $viewer, null, [], true];
            }
        }
        $general = ['type' => 'general'];
        $separate = $general + ['groupmode' => SEPARATEGROUPS];
        $visible = $general + ['groupmode' => VISIBLEGROUPS];
        // The route maps each sort to a vault sort order itself. The rows above use the default, lastpost desc. The
        // teacher sees the timed discussion and has no favourite, so the sort applies to more discussions.
        foreach (self::SORTORDERS as $order => $directions) {
            foreach (array_keys($directions) as $direction) {
                if ($order !== 'lastpost' || $direction !== 'desc') {
                    $query = ['sortOrder' => $order, 'sortDirection' => $direction];
                    $rows["Sorted by {$order}, {$direction}"] = [$general, 'teacher', null, $query, true];
                }
            }
        }
        return $rows + [
            'Second page' => [$general, 'student1', null, ['page' => 1, 'perPage' => 3], true],
            // The route does not query the discussions of a page past the end.
            'Page past the end' => [$general, 'student1', null, ['page' => 9, 'perPage' => 3], true],
            'No discussions' => [$general, 'student1', null, [], false],
            'Separate groups, student in A' => [$separate, 'student1', 'A', [], true],
            // The menu is static text, and the student gets the notice that they cannot post.
            'Separate groups, student in no group' => [$separate, 'student1', null, [], true],
            'Visible groups, student in B' => [$visible, 'student1', 'B', [], true],
            // The current group is the first group.
            'Visible groups, student in no group' => [$visible, 'student1', null, [], true],
            'Separate groups, teacher' => [$separate, 'teacher', null, [], true],
        ];
    }
}
