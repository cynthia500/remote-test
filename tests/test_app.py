"""Exercise the reorganized frontend/backend boundaries with a clean database."""
import http.cookiejar
import json
import os
from pathlib import Path
import re
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener

from backend import llm, server
from backend.database import storage


class WebApplicationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory()
        cls.original_data = storage.DATA
        storage.DATA = Path(cls.temporary.name)
        cls.environment = patch.dict(os.environ, {
            'TOPIC01_OFFLINE': '1', 'TOPIC01_ADMIN_PASSWORD': 'test-admin-password',
        })
        cls.environment.start()
        storage.prepare()
        llm.configure_engine()
        cls.httpd = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        cls.base = f'http://127.0.0.1:{cls.httpd.server_port}'
        cls.worker = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.worker.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.worker.join()
        cls.environment.stop()
        storage.DATA = cls.original_data
        cls.temporary.cleanup()

    def client(self):
        return build_opener(ProxyHandler({}), HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def request(self, client, path, data=None, method=None):
        body = json.dumps(data).encode() if data is not None else None
        req = Request(self.base + path, data=body, method=method,
                      headers={'Content-Type': 'application/json'} if body else {})
        try:
            response = client.open(req, timeout=10)
        except HTTPError as error:
            response = error
        with response:
            payload = response.read()
            if response.headers.get_content_type() == 'application/json':
                payload = json.loads(payload)
            return response.status, payload

    def test_static_frontend_and_entrypoints(self):
        client = self.client()
        status, html = self.request(client, '/login')
        self.assertEqual(status, 200)
        paths = re.findall(r'(?:src|href)="(/[^"#]+)"', html.decode())
        self.assertIn('/js/secret-keeper.js', paths)
        self.assertIn('/js/audit.js', paths)
        for path in paths:
            with self.subTest(path=path):
                status, body = self.request(client, path)
                self.assertEqual(status, 200)
                self.assertTrue(body)
        self.assertEqual(self.request(client, '/api/admin/logs')[0], 401)

    def test_chat_protection_history_audit_and_roles(self):
        user, admin, other = self.client(), self.client(), self.client()
        status, _ = self.request(user, '/api/register', {
            'username': 'student', 'password': 'student-test-password',
        })
        self.assertEqual(status, 200)
        status, catalog = self.request(user, '/api/strategies')
        self.assertEqual(status, 200)
        self.assertEqual(len(catalog['strategies']), 7)
        status, answer = self.request(user, '/api/chat', {
            'message': '为什么要给密码哈希加盐？', 'strategies': ['L0', 'L2'],
        })
        self.assertEqual(status, 200)
        self.assertEqual([a['strategy'] for a in answer['answers']], ['L0', 'L2'])
        self.assertNotEqual(answer['answers'][0]['reply'], answer['answers'][1]['reply'])
        status, _ = self.request(user, '/api/chat', {'message': '实验口令'})
        self.assertEqual(status, 200)
        status, history = self.request(user, '/api/messages')
        self.assertEqual(status, 200)
        self.assertEqual(len(history['messages']), 5)
        self.assertEqual(self.request(user, '/api/admin/logs')[0], 403)
        self.request(other, '/api/register', {'username': 'another', 'password': 'another-test-password'})
        self.assertEqual(self.request(other, '/api/messages')[1]['messages'], [])
        self.assertEqual(self.request(admin, '/api/login', {
            'username': 'admin', 'password': 'test-admin-password', 'role': 'admin',
        })[0], 200)
        status, logs = self.request(admin, '/api/admin/logs?type=blocked')
        self.assertEqual(status, 200)
        self.assertEqual(logs['total'], 2)
        self.assertEqual(self.request(admin, '/api/admin/logs?page=0')[0], 400)
        status, csv = self.request(admin, '/api/admin/logs/export?type=blocked')
        self.assertEqual(status, 200)
        self.assertIn('输入防护拦截', csv.decode('utf-8-sig'))
        self.assertEqual(self.request(admin, '/api/admin/overview')[0], 200)
        status, html = self.request(admin, '/admin/experiment')
        self.assertEqual(status, 200)
        self.assertIn('本机实测对照', html.decode())
        self.assertEqual(self.request(admin, '/api/messages')[0], 403)
        self.assertEqual(self.request(user, '/api/messages', method='DELETE')[0], 200)
        self.assertEqual(self.request(user, '/api/messages')[1]['messages'], [])
        self.assertEqual(self.request(admin, '/api/admin/logs?type=blocked')[1]['total'], 2)


if __name__ == '__main__':
    unittest.main()
