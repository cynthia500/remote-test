"""Start the built presentation UI and API together on localhost."""
from pathlib import Path
import uvicorn

if __name__ == '__main__':
    if not (Path(__file__).resolve().parent / 'frontend' / 'dist' / 'index.html').exists():
        raise SystemExit('请先在 frontend 目录执行 pnpm install 和 pnpm build。')
    print('Secret Keeper 演示台：http://127.0.0.1:8000\n接口文档：http://127.0.0.1:8000/docs')
    uvicorn.run('backend.main:app', host='127.0.0.1', port=8000)
