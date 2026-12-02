"""Repeated launches must reuse the app without starting another server."""
import io
import json
import unittest
from unittest.mock import patch

import run_console


class LauncherTests(unittest.TestCase):
    def test_duplicate_launch_opens_existing_page_without_another_server(self):
        with patch.object(run_console, 'already_running', return_value=True), \
                patch.object(run_console.webbrowser, 'open') as browser, \
                patch.object(run_console.uvicorn, 'run') as server:
            run_console.main([])
        browser.assert_called_once_with('http://127.0.0.1:8000')
        server.assert_not_called()

    def test_duplicate_headless_launch_does_not_open_browser(self):
        with patch.object(run_console, 'already_running', return_value=True), \
                patch.object(run_console.webbrowser, 'open') as browser, \
                patch.object(run_console.uvicorn, 'run') as server:
            run_console.main(['--no-browser', '--port', '8010'])
        browser.assert_not_called()
        server.assert_not_called()

    def test_health_check_does_not_mistake_another_service_for_this_app(self):
        for payload, expected in [
            ({'status': 'ok', 'service': 'secret-keeper-local'}, True),
            ({'status': 'ok', 'service': 'other-app'}, False),
            ({'status': 'error', 'service': 'secret-keeper-local'}, False),
            ([], False),
        ]:
            with self.subTest(payload=payload):
                with patch.object(run_console, 'build_opener') as opener:
                    opener.return_value.open.return_value = io.BytesIO(json.dumps(payload).encode())
                    self.assertEqual(run_console.already_running('http://127.0.0.1:8000'), expected)
