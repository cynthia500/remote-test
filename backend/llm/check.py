"""Read-only connectivity check: python -m backend.llm.check."""
from .client import OLLAMA_HOST
from .ollama import OllamaAdapter


def main():
    print(f'Ollama: {OLLAMA_HOST}')
    try:
        models = OllamaAdapter().models()
    except (OSError, ValueError, KeyError) as error:
        raise SystemExit(f'无法连接 Ollama，请打开应用或运行 ollama serve。详情：{error}') from None
    print('连接正常。已下载模型：')
    for model in models:
        print(f'  {model}')
    if not models:
        print('尚无模型，请执行 ollama pull qwen2.5:1.5b')


if __name__ == '__main__':
    main()
