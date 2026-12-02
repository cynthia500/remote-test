"""Start the built presentation UI and API together on localhost."""
from pathlib import Path
import argparse
import json
import threading
import webbrowser
from urllib.error import URLError
from urllib.request import ProxyHandler, build_opener
import uvicorn


def already_running(url):
    """Recognize this app without sending loopback requests through a proxy."""
    try:
        with build_opener(ProxyHandler({})).open(url + '/api/health', timeout=1) as response:
            health = json.loads(response.read(4096))
        return (isinstance(health, dict) and health.get('status') == 'ok'
                and health.get('service') == 'secret-keeper-local')
    except (OSError, URLError, ValueError):
        return False


def main(argv=None):
    parser = argparse.ArgumentParser(description='Secret Keeper local project')
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args(argv)
    if not 1 <= args.port <= 65535:
        parser.error('port must be between 1 and 65535')
    if not (Path(__file__).resolve().parent / 'frontend' / 'dist' / 'index.html').exists():
        raise SystemExit('请先在 frontend 目录执行 pnpm install 和 pnpm build。')
    url = f'http://127.0.0.1:{args.port}'
    if already_running(url):
        print(f'项目已经在运行，直接打开页面：{url}', flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        return
    print(f'Secret Keeper: {url}\nAPI docs: {url}/docs', flush=True)
    print('User: user / 123456    Admin: admin / 654321', flush=True)
    if not args.no_browser:
        timer = threading.Timer(1.5, webbrowser.open, args=(url,))
        timer.daemon = True
        timer.start()
    uvicorn.run('backend.main:app', host='127.0.0.1', port=args.port)


if __name__ == '__main__':
    main()
