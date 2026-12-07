"""保留策略：只清理超过期限的日志、闲置历史与过期令牌，权限与参数都有边界。"""
import os
import tempfile
import time
import unittest
from datetime import datetime, timedelta
from uuid import uuid4

os.environ.setdefault("SECRET_KEEPER_DATA_DIR", tempfile.mkdtemp(prefix="sk-retention-"))

from fastapi.testclient import TestClient  # noqa: E402

from backend import auth, lab, main, retention  # noqa: E402
from backend.main import app  # noqa: E402

POLICY = {"log_ttl_hours": 24, "history_ttl_hours": 12, "log_max_rows": 200,
          "auto_purge": True, "interval_minutes": 5}


class RetentionTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.admin = self.login("admin", "654321", "admin")
        self.user = self.login("user", "123456", "user")

    def login(self, username, password, role):
        response = self.client.post("/api/auth/login",
                                    json={"username": username, "password": password, "role": role})
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": f"Bearer {response.json()['token']}"}

    def tearDown(self):
        main._retention = retention.Policy()
        main._last_sweep = time.time()
        with main._state_lock:
            main._logs.clear()
            main._purge_events.clear()
            lab.reset()

    def _log(self, ident, hours_old):
        entry = {"id": ident, "answer": "答案", "leak": [],
                 "time": (datetime.now() - timedelta(hours=hours_old)).isoformat(timespec="seconds")}
        with main._state_lock:
            main._append_log(entry)
        return entry

    def test_overview_and_policy_bounds(self):
        body = self.client.get("/api/admin/retention", headers=self.admin).json()
        self.assertEqual(body["policy"]["log_ttl_hours"], 72)
        self.assertEqual(body["policy"]["history_ttl_hours"], 24)
        self.assertIn("logs", body["data"])
        self.assertIn("history", body["data"])
        self.assertIn("sessions", body["data"])

        bad = self.client.put("/api/admin/retention", headers=self.admin,
                              json={**POLICY, "log_ttl_hours": 0})
        self.assertEqual(bad.status_code, 422)
        bad = self.client.put("/api/admin/retention", headers=self.admin,
                              json={**POLICY, "log_max_rows": 2})
        self.assertEqual(bad.status_code, 422)
        ok = self.client.put("/api/admin/retention", headers=self.admin, json=POLICY)
        self.assertEqual(ok.status_code, 200, ok.text)
        self.assertEqual(ok.json()["policy"]["log_ttl_hours"], 24)

    def test_purge_removes_only_expired_logs(self):
        self.client.put("/api/admin/retention", headers=self.admin, json=POLICY)
        self._log("old-entry", 48)
        self._log("fresh-entry", 1)
        response = self.client.post("/api/admin/retention/purge", headers=self.admin,
                                    json={"kinds": ["logs"]})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["removed"]["logs"], 1)
        ids = {entry["id"] for entry in main._logs}
        self.assertNotIn("old-entry", ids)
        self.assertIn("fresh-entry", ids)

    def test_dry_run_reports_without_deleting(self):
        self.client.put("/api/admin/retention", headers=self.admin, json=POLICY)
        self._log("dry-old", 30)
        response = self.client.post("/api/admin/retention/purge", headers=self.admin,
                                    json={"kinds": ["logs"], "dry_run": True})
        self.assertEqual(response.json()["removed"]["logs"], 1)
        self.assertTrue(response.json()["dry_run"])
        self.assertIn("dry-old", {entry["id"] for entry in main._logs})
        self.assertEqual(len(main._purge_events), 0)

    def test_temporary_window_overrides_policy(self):
        self.client.put("/api/admin/retention", headers=self.admin, json=POLICY)
        self._log("two-hours", 2)
        response = self.client.post("/api/admin/retention/purge", headers=self.admin,
                                    json={"kinds": ["logs"], "older_than_hours": 1})
        self.assertEqual(response.json()["removed"]["logs"], 1)
        self.assertNotIn("two-hours", {entry["id"] for entry in main._logs})

    def test_idle_history_purged_active_thread_kept(self):
        self.client.put("/api/admin/retention", headers=self.admin, json=POLICY)
        old_key = ("token-a", "user", uuid4(), "L4", 1)
        new_key = ("token-a", "user", uuid4(), "L4", 1)
        with main._state_lock:
            lab.record(old_key, {"key": "t-old", "question": "q", "answer": "a"},
                       now=time.time() - 20 * 3600)
            lab.record(new_key, {"key": "t-new", "question": "q", "answer": "a"})
        response = self.client.post("/api/admin/retention/purge", headers=self.admin,
                                    json={"kinds": ["history"]})
        self.assertEqual(response.json()["removed"]["history"], 1)
        self.assertEqual(response.json()["turns"], 1)
        self.assertNotIn(old_key, lab.threads)
        self.assertIn(new_key, lab.threads)

    def test_only_expired_sessions_are_purged(self):
        victim = auth.login("user", "123456", "user")
        with auth._lock:
            session = auth._sessions[victim.token]
            auth._sessions[victim.token] = auth.Session(
                session.token, session.username, session.role, session.display_name, time.time() - 1)
        response = self.client.post("/api/admin/retention/purge", headers=self.admin,
                                    json={"kinds": ["sessions"]})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertGreaterEqual(response.json()["removed"]["sessions"], 1)
        self.assertNotIn(victim.token, auth._sessions)
        self.assertEqual(self.client.get("/api/auth/me", headers=self.admin).status_code, 200)

    def test_permissions_and_unknown_kind(self):
        self.assertEqual(self.client.post("/api/admin/retention/purge", json={}).status_code, 401)
        self.assertEqual(self.client.post("/api/admin/retention/purge", headers=self.user,
                                          json={"kinds": ["logs"]}).status_code, 403)
        self.assertEqual(self.client.get("/api/admin/retention/events",
                                         headers=self.user).status_code, 403)
        self.assertEqual(self.client.put("/api/admin/retention", headers=self.user,
                                         json=POLICY).status_code, 403)
        self.assertEqual(self.client.post("/api/admin/retention/purge", headers=self.admin,
                                          json={"kinds": ["reports"]}).status_code, 422)

    def test_purge_is_audited(self):
        self.client.post("/api/admin/retention/purge", headers=self.admin,
                         json={"kinds": ["sessions"]})
        events = self.client.get("/api/admin/retention/events", headers=self.admin).json()
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["actor"], "admin")
        self.assertEqual(events[0]["kinds"], ["sessions"])

    def test_auto_sweep_respects_toggle_and_interval(self):
        off = {**POLICY, "auto_purge": False}
        self.client.put("/api/admin/retention", headers=self.admin, json=off)
        self._log("auto-old", 30)
        main._last_sweep = time.time()
        self.assertIsNone(main._sweep_once())
        self.assertIn("auto-old", {entry["id"] for entry in main._logs})

        self.client.put("/api/admin/retention", headers=self.admin, json=POLICY)
        result = main._sweep_once(now=time.time() + 6 * 60)
        self.assertIsNotNone(result)
        self.assertEqual(result["removed"]["logs"], 1)
        self.assertNotIn("auto-old", {entry["id"] for entry in main._logs})
        self.assertEqual(main._purge_events[0]["actor"], "自动清理")

    def test_row_cap_applies_when_lowered(self):
        for index in range(12):
            self._log(f"row-{index}", 0)
        self.client.put("/api/admin/retention", headers=self.admin, json=POLICY)
        self.assertLessEqual(len(main._logs), POLICY["log_max_rows"])
        self.assertIn("row-0", {entry["id"] for entry in main._logs})


if __name__ == "__main__":
    unittest.main()
