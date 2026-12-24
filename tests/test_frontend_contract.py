"""Verify frontend strategy IDs against the API and the complete chat round trip."""
import os
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from backend import auth, lab, main
from backend.services import MODEL_ADAPTERS


class FrontendContractTests(unittest.TestCase):
    def test_frontend_modes_match_catalog_history_chat_settings_and_results(self):
        root = Path(__file__).resolve().parents[1]
        source = (root / 'frontend/src/api.ts').read_text(encoding='utf-8')
        declaration = re.search(r'export type UserStrategy\s*=\s*([^;]+);', source)
        self.assertIsNotNone(declaration)
        modes = re.findall(r'"([^"]+)"', declaration.group(1))
        previous = main._settings
        self.addCleanup(setattr, main, '_settings', previous)
        self.addCleanup(lab.reset)
        self.addCleanup(main._logs.clear)
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, SECRET_KEEPER_DATA_DIR=folder):
            with patch.dict(auth.ACCOUNTS, {
                'contract-admin': auth.Account('contract-admin', 'test-admin', 'admin', 'Admin'),
                'contract-user': auth.Account('contract-user', 'test-user', 'user', 'User'),
            }):
                client = TestClient(main.app)
                def login(name, password, role):
                    response = client.post('/api/auth/login', json={
                        'username': name, 'password': password, 'role': role})
                    self.assertEqual(response.status_code, 200)
                    return {'Authorization': 'Bearer ' + response.json()['token']}
                admin = login('contract-admin', 'test-admin', 'admin')
                user = login('contract-user', 'test-user', 'user')
                catalog = client.get('/api/strategies', headers=admin).json()
                self.assertEqual(set(modes), {s['id'] for s in catalog})
                results = client.get('/api/results', headers=admin).json()
                self.assertEqual(set(modes) - {"L2"}, {r['strategy_id'] for r in results['rows']})
                main._logs.clear()
                # Deterministic model only for contract validation; never used by the app.
                with patch.object(MODEL_ADAPTERS['ollama'], 'chat', return_value='Contract reply'):
                    for mode in modes:
                        with self.subTest(mode=mode):
                            settings = {**main.UserSettings().model_dump(), 'strategy_id': mode}
                            self.assertEqual(client.put('/api/admin/settings', headers=admin,
                                                        json=settings).status_code, 200)
                            query = {'conversation_id': str(uuid4()), 'strategy_id': mode}
                            history = client.get('/api/user/history', headers=user, params=query)
                            self.assertEqual(history.status_code, 200)
                            reply = client.post('/api/user/chat', headers=user, json={
                                **query, 'question': '请解释为什么天空是蓝色的。',
                                'scope': history.json()['scope']})
                            self.assertEqual(reply.status_code, 200, reply.text)
                            self.assertEqual(set(reply.json()), {'id', 'answer', 'duration_ms'})
                            saved = client.get('/api/user/history', headers=user, params=query).json()
                            self.assertEqual(saved['turns'][0]['key'], reply.json()['id'])
                            logs = client.get('/api/admin/logs', headers=admin).json()
                            self.assertEqual(logs[0]['strategy']['id'], mode)
