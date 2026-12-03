import json
import unittest

from app.graph import _accept_story_usage, _stage_question
from app.tools import get_context, mark_story_used, set_context


class StoryMemoryTests(unittest.TestCase):
    def setUp(self):
        self.session_id = "story-memory-test"
        set_context(self.session_id, {
            "interview_mode": "行为面",
            "difficulty": "中级 · 标准",
            "job": {"title": "Java开发", "skills": ["Java"]},
            "resume": {"projects": [{"name": "校园二手交易平台"}]},
            "project_evidence": {"projectName": "校园二手交易平台", "role": "后端开发"},
            "story_bank": [
                {"id": 72, "title": "订单库存冲突处理", "projectName": "校园二手交易平台"},
                {"id": 73, "title": "接口联调与分工", "projectName": "校园二手交易平台"},
            ],
        })

    def test_mark_story_used_is_idempotent_per_session(self):
        first = json.loads(mark_story_used.invoke({"session_id": self.session_id, "story_id": 72, "purpose": "追问冲突处理"}))
        second = json.loads(mark_story_used.invoke({"session_id": self.session_id, "story_id": 72, "purpose": "重复引用"}))
        self.assertTrue(first["accepted"])
        self.assertFalse(second["accepted"])
        self.assertEqual(second["reason"], "story-already-used-in-this-session")
        self.assertEqual(get_context(self.session_id)["used_story_ids"], [72])

    def test_reported_story_usage_rejects_repeat(self):
        context = get_context(self.session_id)
        accepted, repeated = _accept_story_usage(context, "你之前讲过订单库存冲突处理，请换个例子", {"usedStoryIds": [72]}, set())
        self.assertEqual(accepted, [72])
        self.assertFalse(repeated)
        accepted, repeated = _accept_story_usage(context, "你之前讲过订单库存冲突处理，请换个例子", {"usedStoryIds": [72]}, {72})
        self.assertEqual(accepted, [])
        self.assertTrue(repeated)

    def test_stage_question_skips_already_used_story(self):
        context = get_context(self.session_id)
        context["used_story_ids"] = [72]
        context["pending_stage"] = "团队协作"
        question = _stage_question(1, context)
        self.assertIn("接口联调与分工", question)
        self.assertNotIn("订单库存冲突处理", question)


if __name__ == "__main__":
    unittest.main()
