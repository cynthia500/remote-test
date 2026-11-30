"""兼容原先的 Streamlit 启动命令；网页主版本请运行 Start.cmd。"""
import runpy
import sys
from pathlib import Path

legacy = Path(__file__).resolve().parent / "legacy" / "streamlit"
sys.path.insert(0, str(legacy))
runpy.run_path(str(legacy / "app.py"), run_name="__main__")
