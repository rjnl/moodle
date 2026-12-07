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
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use Psr\Http\Message\ResponseInterface;

defined('MOODLE_INTERNAL') || die();

global $CFG;
// The data providers use the forum constants.
require_once($CFG->dirroot . '/mod/forum/lib.php');

/**
 * Tests that the discussion list REST route keeps the business rules of the forum discussion list.
 *
 * Each rule is tested here, or in forums_test when the issue that added the response field already tests it. The
 * notices come from a helper that discussion_list_notices_test tests, and forums_test checks that they reach the
 * response.
 *
 * - Who sees the list: forums_test::test_without_capability(), test_hidden_forum(), test_not_enrolled(),
 *   test_site_home_visitor(), test_course_forum_not_logged_in() and test_site_home_not_logged_in_without_capability().
 * - Pinned first, then favourites: test_pinned_then_favourites_first().
 * - Hidden timed discussions: test_hidden_timed_discussions() and test_hidden_timed_discussions_in_a_group().
 * - Groups: forums_test::test_group_access(), test_current_group() and the other group tests, and
 *   test_forum_block_follows_resolved_group().
 * - Q and A: forums_test::test_get_discussions_forum_and_notices(), test_qanda_reply_count_before_posting() and
 *   test_qanda_participants_link().
 * - Each person posts one discussion: forums_test::test_get_discussions_forum_and_notices() and
 *   test_eachuser_create_after_posting().
 * - News: forums_test::test_get_discussions_forum_and_notices() and test_summaries_for_each_type().
 * - Read tracking: forums_test::test_get_discussions_user_state(), test_unread_counts() and
 *   test_unread_counts_skip_read_and_old_posts().
 * - Private replies: test_private_replies().
 * - Cut-off date and throttling: discussion_list_notices_test::test_get_notices(), test_cutoff_date() and
 *   test_throttling().
 * - Locked discussions: test_locked_discussions().
 * - Row actions: test_row_capabilities().
 * - Forum types: test_summaries_for_each_type().
 * - Paging: forums_test::test_get_discussions_sorted_pages() and test_get_discussions_page_out_of_range().
 *
 * @package    mod_forum
 * @category   test
 * @copyright  2026 Rajneel Totaram <rajneel.totaram@moodle.com>
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(forums::class)]
final class forums_business_rules_test extends route_testcase {
    /**
     * Send a GET request to the discussions of a forum.
     *
     * @param int $forumid
     * @param array $query Query parameters.
     * @return ResponseInterface
     */
    private function get_discussions(int $forumid, array $query = []): ResponseInterface {
        $this->add_class_routes_to_route_loader(forums::class, \core\router\route_loader_interface::ROUTE_GROUP_API);
        $path = "/forums/{$forumid}/discussions";
        if ($query) {
            $path .= '?' . http_build_query($query);
        }
        return $this->process_api_request('GET', $path);
    }

    /**
     * Get the discussion list of a forum as the current user, and check that the request succeeds.
     *
     * @param int $forumid
     * @param array $query Query parameters.
     * @return \stdClass The decoded response.
     */
    private function get_list(int $forumid, array $query = []): \stdClass {
        $response = $this->get_discussions($forumid, $query);
        $this->assert_valid_response($response);
        return $this->decode_response($response);
    }

    /**
     * Create a course with a forum, two students and an editing teacher.
     *
     * The welcome email is turned off. Otherwise a user enrolled after the first teacher, who is the course contact,
     * gets an email that sets up the page theme, and the route then cannot set the course of the page.
     *
     * @param array $forumoptions Extra settings for the forum.
     * @return array The course, the forum, the two students and the teacher.
     */
    private function create_course_with_users(array $forumoptions = []): array {
        global $DB;

        $generator = self::getDataGenerator();
        $course = $generator->create_course();
        $DB->set_field('enrol', 'customint1', ENROL_DO_NOT_SEND_EMAIL, ['courseid' => $course->id, 'enrol' => 'manual']);
        $forum = $generator->create_module('forum', ['course' => $course->id] + $forumoptions);
        return [
            $course,
            $forum,
            $generator->create_and_enrol($course, 'student'),
            $generator->create_and_enrol($course, 'student'),
            $generator->create_and_enrol($course, 'editingteacher'),
        ];
    }

    /**
     * Create a discussion in a forum.
     *
     * @param \stdClass $forum
     * @param \stdClass $user The user who starts the discussion.
     * @param array $record Extra settings for the discussion.
     * @return \stdClass The discussion.
     */
    private function create_discussion(\stdClass $forum, \stdClass $user, array $record = []): \stdClass {
        return self::getDataGenerator()->get_plugin_generator('mod_forum')->create_discussion(
            ['course' => $forum->course, 'forum' => $forum->id, 'userid' => $user->id] + $record,
        );
    }

    /**
     * Reply to the first post of a discussion.
     *
     * @param \stdClass $discussion
     * @param \stdClass $user The user who replies.
     * @param array $record Extra settings for the post.
     * @return \stdClass The reply.
     */
    private function create_reply(\stdClass $discussion, \stdClass $user, array $record = []): \stdClass {
        return self::getDataGenerator()->get_plugin_generator('mod_forum')->create_post(
            ['discussion' => $discussion->id, 'parent' => $discussion->firstpost, 'userid' => $user->id] + $record,
        );
    }

    /**
     * Set a capability of a role in the context of a forum.
     *
     * @param string $capability
     * @param int $permission
     * @param string $role The short name of the role.
     * @param \stdClass $forum
     */
    private function set_capability(string $capability, int $permission, string $role, \stdClass $forum): void {
        global $DB;

        $roleid = $DB->get_field('role', 'id', ['shortname' => $role], MUST_EXIST);
        assign_capability($capability, $permission, $roleid, context_module::instance($forum->cmid), true);
    }

    /**
     * Set the "Forum tracking" preference of a user, and log them in.
     *
     * @param \stdClass $user
     * @param int $trackforums 1 to track forums, 0 not to.
     */
    private function set_track_forums(\stdClass $user, int $trackforums): void {
        global $DB;

        $DB->set_field('user', 'trackforums', $trackforums, ['id' => $user->id]);
        $this->setUser(\core_user::get_user($user->id));
    }

    /**
     * Get the discussion names of a response, in the order of the response.
     *
     * @param \stdClass $result The decoded response.
     * @return string[]
     */
    private static function get_names(\stdClass $result): array {
        return array_map(fn(\stdClass $summary): string => $summary->discussion->name, $result->summaries);
    }

    /**
     * Get the summary of a discussion from a response.
     *
     * @param \stdClass $result The decoded response.
     * @param int $discussionid
     * @return \stdClass
     */
    private static function get_summary(\stdClass $result, int $discussionid): \stdClass {
        foreach ($result->summaries as $summary) {
            if ($summary->id === $discussionid) {
                return $summary;
            }
        }
        self::fail("Discussion {$discussionid} is not in the list.");
    }

    /**
     * Pinned discussions come first, then the favourites of the user, then the others in the requested direction.
     *
     * Every sort order puts the pinned discussions and the favourites first in the same way, so only the direction
     * changes between the cases.
     *
     * @param string $sortdirection
     * @param string[] $expected The expected discussion names, in order.
     */
    #[DataProvider('pinned_then_favourites_provider')]
    public function test_pinned_then_favourites_first(string $sortdirection, array $expected): void {
        $this->resetAfterTest();
        [, $forum, $student1, $student2, $teacher] = $this->create_course_with_users();
        $now = time();
        $discussions = [];
        foreach (['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'] as $index => $name) {
            $discussions[$name] = $this->create_discussion($forum, $teacher, [
                'name' => $name,
                'timemodified' => $now - (5 - $index) * HOURSECS,
                'pinned' => $name === 'Bravo' ? FORUM_DISCUSSION_PINNED : FORUM_DISCUSSION_UNPINNED,
            ]);
        }
        // Charlie is a favourite of the first student, and Delta of the second student only.
        $forumcontext = context_module::instance($forum->cmid);
        foreach ([[$student1, 'Charlie'], [$student2, 'Delta']] as [$user, $name]) {
            \core_favourites\service_factory::get_service_for_user_context(context_user::instance($user->id))
                ->create_favourite('mod_forum', 'discussions', $discussions[$name]->id, $forumcontext);
        }
        $this->setUser($student1);

        $result = $this->get_list($forum->id, ['sortOrder' => 'lastpost', 'sortDirection' => $sortdirection]);

        $this->assertSame($expected, self::get_names($result));
        $pinned = array_column(array_column($result->summaries, 'discussion'), 'pinned', 'name');
        $this->assertSame(['Bravo' => true], array_filter($pinned));
    }

    /**
     * Provides the sort directions and the expected order of the discussions.
     *
     * @return array
     */
    public static function pinned_then_favourites_provider(): array {
        return [
            'Newest first' => ['desc', ['Bravo', 'Charlie', 'Echo', 'Delta', 'Alpha']],
            // The pinned discussion and the favourite do not follow the direction.
            'Oldest first' => ['asc', ['Bravo', 'Charlie', 'Alpha', 'Delta', 'Echo']],
        ];
    }

    /**
     * Timed discussions outside their display period are only listed for their author and for users who can view
     * hidden timed posts, and only those users get the timed flags.
     *
     * @param string $viewer The user who gets the list: student1 or teacher.
     * @param array $expected The expected discussions by name, with null or the istimed and visible flags.
     */
    #[DataProvider('hidden_timed_discussions_provider')]
    public function test_hidden_timed_discussions(string $viewer, array $expected): void {
        $this->resetAfterTest();
        set_config('forum_enabletimedposts', 1);
        [, $forum, $student1, , $teacher] = $this->create_course_with_users();
        $now = time();
        $periods = [
            'untimed' => [],
            'current' => ['timestart' => $now - DAYSECS, 'timeend' => $now + DAYSECS],
            'future' => ['timestart' => $now + DAYSECS],
            'expired' => ['timestart' => $now - 2 * DAYSECS, 'timeend' => $now - DAYSECS],
        ];
        foreach ($periods as $name => $period) {
            $this->create_discussion($forum, $teacher, ['name' => $name] + $period);
        }
        $this->create_discussion($forum, $student1, ['name' => 'own future'] + $periods['future']);
        $this->setUser(['student1' => $student1, 'teacher' => $teacher][$viewer]);

        $result = $this->get_list($forum->id);

        $timed = [];
        foreach ($result->summaries as $summary) {
            $flags = $summary->discussion->timed;
            $timed[$summary->discussion->name] = $flags->istimed === null ? null : [$flags->istimed, $flags->visible];
        }
        ksort($timed);
        ksort($expected);
        $this->assertSame($expected, $timed);
        $this->assertSame(count($expected), $result->totalCount);
    }

    /**
     * Provides the users who get the list, and the discussions and timed flags they get.
     *
     * @return array
     */
    public static function hidden_timed_discussions_provider(): array {
        return [
            'Student, who started one' => ['student1', [
                'untimed' => null,
                'current' => null,
                'own future' => [true, false],
            ]],
            'Teacher, who can view hidden timed posts' => ['teacher', [
                'untimed' => [false, true],
                'current' => [true, true],
                'future' => [true, false],
                'expired' => [true, false],
                'own future' => [true, false],
            ]],
        ];
    }

    /**
     * In a group, the list and the total count also leave out the hidden timed discussions.
     *
     * The list and the count of a group come from other queries than those of the whole forum.
     *
     * @param string $viewer The user who gets the list: student1 or teacher.
     * @param string[] $expected The names of the expected discussions, sorted.
     */
    #[DataProvider('hidden_timed_discussions_in_a_group_provider')]
    public function test_hidden_timed_discussions_in_a_group(string $viewer, array $expected): void {
        $this->resetAfterTest();
        set_config('forum_enabletimedposts', 1);
        [$course, $forum, $student1, , $teacher] = $this->create_course_with_users(['groupmode' => SEPARATEGROUPS]);
        $group = self::getDataGenerator()->create_group(['courseid' => $course->id]);
        self::getDataGenerator()->create_group_member(['groupid' => $group->id, 'userid' => $student1->id]);
        $future = ['groupid' => $group->id, 'timestart' => time() + DAYSECS];
        $this->create_discussion($forum, $teacher, ['name' => 'untimed', 'groupid' => $group->id]);
        $this->create_discussion($forum, $teacher, ['name' => 'future'] + $future);
        $this->create_discussion($forum, $student1, ['name' => 'own future'] + $future);
        $this->setUser(['student1' => $student1, 'teacher' => $teacher][$viewer]);

        $result = $this->get_list($forum->id, ['groupId' => $group->id]);

        $names = self::get_names($result);
        sort($names);
        $this->assertSame($expected, $names);
        $this->assertSame(count($expected), $result->totalCount);
    }

    /**
     * Provides the users who get the list of a group, and the discussions they get.
     *
     * @return array
     */
    public static function hidden_timed_discussions_in_a_group_provider(): array {
        return [
            'Student, who started one' => ['student1', ['own future', 'untimed']],
            'Teacher, who can view hidden timed posts' => ['teacher', ['future', 'own future', 'untimed']],
        ];
    }

    /**
     * Whether the user can start a discussion, and the group notice, follow the group of the list: the current group
     * of the user when no group is requested, or else the requested group.
     */
    public function test_forum_block_follows_resolved_group(): void {
        $this->resetAfterTest();
        [$course, $forum, $student1] = $this->create_course_with_users(['groupmode' => VISIBLEGROUPS]);
        $generator = self::getDataGenerator();
        $own = $generator->create_group(['courseid' => $course->id]);
        $other = $generator->create_group(['courseid' => $course->id]);
        $generator->create_group_member(['groupid' => $own->id, 'userid' => $student1->id]);
        $this->setUser($student1);

        $result = $this->get_list($forum->id);
        $this->assertTrue($result->forum->capabilities->create);
        $this->assertSame([], $result->notices);

        $result = $this->get_list($forum->id, ['groupId' => $other->id]);
        $this->assertFalse($result->forum->capabilities->create);
        $this->assertSame([get_string('cannotadddiscussion', 'mod_forum')], array_column($result->notices, 'message'));
    }

    /**
     * In a Q and A forum, the reply count includes the replies the student cannot read before they post.
     */
    public function test_qanda_reply_count_before_posting(): void {
        $this->resetAfterTest();
        [, $forum, $student1, $student2, $teacher] = $this->create_course_with_users(['type' => 'qanda']);
        $discussion = $this->create_discussion($forum, $teacher);
        $this->create_reply($discussion, $student2);
        $this->setUser($student1);

        $summary = self::get_summary($this->get_list($forum->id), $discussion->id);

        $this->assertSame(1, $summary->replies);
        // The question itself stays visible.
        $this->assertSame(fullname($teacher), $summary->firstpostauthor->fullname);
        // The latest post author is not checked on purpose. The discussion summary exporter decides whether it can be
        // seen from the first post, which is always visible in a Q and A forum, so the student sees who replied last
        // before they post. Whether that should change is an open question, so this test does not lock it in.
    }

    /**
     * In a Q and A forum, the link to the participants of the discussion group needs the student to post first, unless
     * they can view the discussions without posting.
     */
    public function test_qanda_participants_link(): void {
        $this->resetAfterTest();
        [$course, $forum, $student1, $student2, $teacher] = $this->create_course_with_users([
            'type' => 'qanda',
            'groupmode' => VISIBLEGROUPS,
        ]);
        $group = self::getDataGenerator()->create_group(['courseid' => $course->id]);
        foreach ([$student1, $student2] as $student) {
            self::getDataGenerator()->create_group_member(['groupid' => $group->id, 'userid' => $student->id]);
        }
        $discussion = $this->create_discussion($forum, $teacher, ['groupid' => $group->id]);
        $this->setUser($student1);

        $urls = self::get_summary($this->get_list($forum->id), $discussion->id)->discussion->group->urls;
        $this->assertFalse(property_exists($urls, 'userlist'));

        $this->create_reply($discussion, $student1);

        $urls = self::get_summary($this->get_list($forum->id), $discussion->id)->discussion->group->urls;
        $this->assertTrue(property_exists($urls, 'userlist'));

        $this->set_capability('mod/forum:viewqandawithoutposting', CAP_ALLOW, 'student', $forum);
        $this->setUser($student2);

        $urls = self::get_summary($this->get_list($forum->id), $discussion->id)->discussion->group->urls;
        $this->assertTrue(property_exists($urls, 'userlist'));
    }

    /**
     * In a forum where each person posts one discussion, a student cannot start another one after their first.
     */
    public function test_eachuser_create_after_posting(): void {
        $this->resetAfterTest();
        [, $forum, $student1, $student2] = $this->create_course_with_users(['type' => 'eachuser']);
        $this->create_discussion($forum, $student1);

        $this->setUser($student1);
        $this->assertFalse($this->get_list($forum->id)->forum->capabilities->create);
        // A student who has not started a discussion yet still can.
        $this->setUser($student2);
        $this->assertTrue($this->get_list($forum->id)->forum->capabilities->create);
    }

    /**
     * The unread counts are there when the user can track the forum, and the tracked flag says whether the user tracks
     * it, which they can stop doing in a forum where tracking is optional.
     *
     * @param int $trackingtype The tracking type of the forum.
     * @param bool $stoptracking Whether the user stops tracking the forum.
     * @param int $tracked The expected tracked flag.
     * @param int $unread The expected unread count of the discussion.
     */
    #[DataProvider('unread_counts_provider')]
    public function test_unread_counts(int $trackingtype, bool $stoptracking, int $tracked, int $unread): void {
        $this->resetAfterTest();
        set_config('forum_trackreadposts', 1);
        [, $forum, $student1, , $teacher] = $this->create_course_with_users(['trackingtype' => $trackingtype]);
        $this->set_track_forums($student1, 1);
        if ($stoptracking) {
            forum_tp_stop_tracking($forum->id, $student1->id);
        }
        $discussion = $this->create_discussion($forum, $teacher);
        $this->create_reply($discussion, $teacher);
        $this->create_reply($discussion, $teacher);

        $result = $this->get_list($forum->id);

        $this->assertSame($tracked, $result->forum->userstate->tracked);
        $this->assertSame($unread, self::get_summary($result, $discussion->id)->unread);
    }

    /**
     * Provides the tracking types, and whether the user stops tracking the forum.
     *
     * @return array
     */
    public static function unread_counts_provider(): array {
        return [
            'Tracking off' => [FORUM_TRACKING_OFF, false, 0, 0],
            'Tracking optional' => [FORUM_TRACKING_OPTIONAL, false, 1, 3],
            // The user can still track the forum, so the unread count stays.
            'Tracking optional, user stopped tracking the forum' => [FORUM_TRACKING_OPTIONAL, true, 0, 3],
        ];
    }

    /**
     * The unread counts leave out the posts the user has read and the posts older than the "forum_oldpostdays" setting.
     */
    public function test_unread_counts_skip_read_and_old_posts(): void {
        global $DB;

        $this->resetAfterTest();
        set_config('forum_trackreadposts', 1);
        set_config('forum_oldpostdays', 14);
        [, $forum, $student1, , $teacher] = $this->create_course_with_users(['trackingtype' => FORUM_TRACKING_OPTIONAL]);
        $this->set_track_forums($student1, 1);
        $discussion = $this->create_discussion($forum, $teacher);
        $read = $this->create_reply($discussion, $teacher);
        $old = $this->create_reply($discussion, $teacher);
        $this->assertSame(3, self::get_summary($this->get_list($forum->id), $discussion->id)->unread);

        forum_tp_add_read_record($student1->id, $read->id);
        $this->assertSame(2, self::get_summary($this->get_list($forum->id), $discussion->id)->unread);

        $DB->set_field('forum_posts', 'modified', time() - 15 * DAYSECS, ['id' => $old->id]);
        $this->assertSame(1, self::get_summary($this->get_list($forum->id), $discussion->id)->unread);
    }

    /**
     * A private reply only counts for its author, its recipient and the users who can read private replies.
     *
     * @param string $viewer The user who gets the list: student1 (the recipient), student2, teacher (the author) or
     *      otherteacher (a teacher who is neither the author nor the recipient).
     * @param bool $prohibit Whether the teachers are prohibited from reading private replies.
     * @param int $replies The expected reply count.
     * @param bool $latestisprivate Whether the latest post is the private reply.
     * @param int $unread The expected unread count.
     */
    #[DataProvider('private_replies_provider')]
    public function test_private_replies(
        string $viewer,
        bool $prohibit,
        int $replies,
        bool $latestisprivate,
        int $unread,
    ): void {
        $this->resetAfterTest();
        set_config('forum_trackreadposts', 1);
        set_config('forum_allowforcedreadtracking', 1);
        [$course, $forum, $student1, $student2, $teacher] = $this->create_course_with_users([
            'trackingtype' => FORUM_TRACKING_FORCED,
        ]);
        $otherteacher = self::getDataGenerator()->create_and_enrol($course, 'editingteacher');
        $discussion = $this->create_discussion($forum, $student1);
        $private = $this->create_reply($discussion, $teacher, ['privatereplyto' => $student1->id]);
        if ($prohibit) {
            $this->set_capability('mod/forum:readprivatereplies', CAP_PROHIBIT, 'editingteacher', $forum);
        }
        $this->setUser([
            'student1' => $student1,
            'student2' => $student2,
            'teacher' => $teacher,
            'otherteacher' => $otherteacher,
        ][$viewer]);

        $summary = self::get_summary($this->get_list($forum->id), $discussion->id);

        $this->assertSame($replies, $summary->replies);
        $this->assertSame((int) ($latestisprivate ? $private->id : $discussion->firstpost), $summary->latestpostid);
        $this->assertSame($unread, $summary->unread);
    }

    /**
     * Provides the users who get the list, with their reply count, latest post and unread count.
     *
     * @return array
     */
    public static function private_replies_provider(): array {
        // Nobody has read the posts, so the unread count is 2 when the private reply counts, and 1 when it does not.
        return [
            'Recipient' => ['student1', false, 1, true, 2],
            'Another student' => ['student2', false, 0, false, 1],
            // Without the capability, only being the author gives access.
            'Author, who cannot read private replies' => ['teacher', true, 1, true, 2],
            // Neither the author nor the recipient, so only the capability gives access.
            'Another teacher, who can read private replies' => ['otherteacher', false, 1, true, 2],
        ];
    }

    /**
     * After the cut-off date, only users who can override it can start a discussion or reply.
     */
    public function test_cutoff_date(): void {
        $this->resetAfterTest();
        [, $forum, $student1, , $teacher] = $this->create_course_with_users(['cutoffdate' => time() - DAYSECS]);
        $discussion = $this->create_discussion($forum, $teacher);

        foreach ([[$student1, false], [$teacher, true]] as [$user, $canpost]) {
            $this->setUser($user);
            $result = $this->get_list($forum->id);
            $this->assertSame($canpost, $result->forum->capabilities->create);
            $this->assertSame($canpost, self::get_summary($result, $discussion->id)->discussion->capabilities->post);
        }
    }

    /**
     * A student who reached the posting limit cannot start a discussion or reply, unlike a teacher.
     */
    public function test_throttling(): void {
        $this->resetAfterTest();
        [, $forum, $student1, , $teacher] = $this->create_course_with_users([
            'blockafter' => 1,
            'blockperiod' => DAYSECS,
        ]);
        $discussion = $this->create_discussion($forum, $student1);

        foreach ([[$student1, false], [$teacher, true]] as [$user, $canpost]) {
            $this->setUser($user);
            $result = $this->get_list($forum->id);
            $this->assertSame($canpost, $result->forum->capabilities->create);
            $this->assertSame($canpost, self::get_summary($result, $discussion->id)->discussion->capabilities->post);
        }
    }

    /**
     * A discussion is locked by hand, or after the "Lock discussions after a period of inactivity" setting, and the
     * time-locked flag tells them apart.
     */
    public function test_locked_discussions(): void {
        $this->resetAfterTest();
        [, $forum, $student1, , $teacher] = $this->create_course_with_users(['lockdiscussionafter' => DAYSECS]);
        $bytheteacher = $this->create_discussion($forum, $teacher, ['timelocked' => time() - MINSECS]);
        $inactive = $this->create_discussion($forum, $teacher, ['timemodified' => time() - 2 * DAYSECS]);
        $this->setUser($student1);

        $result = $this->get_list($forum->id);

        foreach ([[$bytheteacher, false], [$inactive, true]] as [$discussion, $istimelocked]) {
            $exported = self::get_summary($result, $discussion->id)->discussion;
            $this->assertTrue($exported->locked);
            $this->assertSame($istimelocked, $exported->istimelocked);
        }
    }

    /**
     * The actions of each discussion follow the capabilities of the user and the subscription mode of the forum.
     *
     * @param string $role The role of the user in the course: student or editingteacher.
     * @param array $overrides Capability overrides for the role in the forum.
     * @param array $forumoptions Extra settings for the forum.
     * @param bool[] $expected The expected capabilities, by name.
     */
    #[DataProvider('row_capabilities_provider')]
    public function test_row_capabilities(string $role, array $overrides, array $forumoptions, array $expected): void {
        $this->resetAfterTest();
        [, $forum, $student1, , $teacher] = $this->create_course_with_users($forumoptions);
        foreach ($overrides as $capability => $permission) {
            $this->set_capability($capability, $permission, $role, $forum);
        }
        $discussion = $this->create_discussion($forum, $teacher);
        $this->setUser($role === 'student' ? $student1 : $teacher);

        $exported = self::get_summary($this->get_list($forum->id), $discussion->id)->discussion;

        foreach ($expected as $name => $value) {
            $this->assertSame($value, $exported->capabilities->$name, $name);
        }
    }

    /**
     * Provides the roles, overrides and forum settings, with the expected capabilities.
     *
     * @return array
     */
    public static function row_capabilities_provider(): array {
        return [
            'Student' => ['student', [], [], [
                'subscribe' => true,
                'move' => false,
                'pin' => false,
                'post' => true,
                'manage' => false,
                'favourite' => true,
            ]],
            'Editing teacher' => ['editingteacher', [], [], [
                'subscribe' => true,
                'move' => true,
                'pin' => true,
                'post' => true,
                'manage' => true,
                'favourite' => true,
            ]],
            // Both roles can favourite and subscribe by default.
            'Student who cannot favourite' => [
                'student', ['mod/forum:cantogglefavourite' => CAP_PROHIBIT], [], ['favourite' => false],
            ],
            'Student, subscription disabled' => [
                'student', [], ['forcesubscribe' => FORUM_DISALLOWSUBSCRIBE], ['subscribe' => false],
            ],
        ];
    }

    /**
     * Each forum type that uses the discussion list returns its discussions.
     *
     * @param string $type The forum type.
     */
    #[DataProvider('forum_types_provider')]
    public function test_summaries_for_each_type(string $type): void {
        $this->resetAfterTest();
        [, $forum, $student1, , $teacher] = $this->create_course_with_users(['type' => $type]);
        $discussion = $this->create_discussion($forum, $teacher);
        $this->setUser($student1);

        $result = $this->get_list($forum->id);

        $this->assertSame(1, $result->totalCount);
        $this->assertSame([(int) $discussion->id], array_column($result->summaries, 'id'));
    }

    /**
     * Provides the forum types that use the discussion list.
     *
     * @return array
     */
    public static function forum_types_provider(): array {
        return [
            'Standard forum for general use' => ['general'],
            'Each person posts one discussion' => ['eachuser'],
            'Q and A forum' => ['qanda'],
            'News forum' => ['news'],
        ];
    }
}
