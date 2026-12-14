"""Read untrusted attachments in a short-lived process. Never open Office or fetch links."""
import io
import json
import re
import struct
import subprocess
import sys
import threading
import zipfile
from pathlib import Path

LIMIT = 10 * 1024 * 1024
SLOTS = threading.BoundedSemaphore(2)


def legacy(data):
    """Word 97–2003 main story, using the FIB and CLX piece table."""
    import olefile
    with olefile.OleFileIO(io.BytesIO(data)) as ole:
        word = ole.openstream("WordDocument").read()
        flags = struct.unpack_from("<H", word, 10)[0]
        if word[:2] != b"\xec\xa5" or flags & 0x8100:
            raise ValueError
        table = ole.openstream("1Table" if flags & 0x200 else "0Table").read()
        end = struct.unpack_from("<I", word, 76)[0]
        pos, length = struct.unpack_from("<II", word, 418)
        clx = table[pos:pos + length]
        i = 0
        while clx[i] == 1:
            i += 3 + struct.unpack_from("<H", clx, i + 1)[0]
        size = struct.unpack_from("<I", clx, i + 1)[0]
        if clx[i] != 2 or size % 12 != 4 or size > len(clx) - i - 5 or end > 250000:
            raise ValueError
        n = (size - 4) // 12
        pieces = clx[i + 5:]
        parts = []
        for j in range(n):
            a, b = struct.unpack_from("<II", pieces, j * 4)
            if a >= end:
                break
            if b < a:
                raise ValueError
            offset = struct.unpack_from("<I", pieces, (n + 1) * 4 + 8 * j + 2)[0]
            width = 1 if offset & 0x40000000 else 2
            offset = (offset & 0x3fffffff) // (3 - width)
            parts.append(word[offset:offset + (min(end, b) - a) * width].decode(
                "cp1252" if width == 1 else "utf-16-le", errors="replace"))
        return "".join(parts).replace("\x07", "\t").splitlines()


def read_file(ext, data):
    stream = io.BytesIO(data)
    if ext == ".pdf":
        from pypdf import PdfReader
        if not data.startswith(b"%PDF-"):
            raise ValueError
        pdf = PdfReader(stream)
        if pdf.is_encrypted or len(pdf.pages) > 150:
            raise ValueError
        for i, page in enumerate(pdf.pages, 1):
            yield f"第 {i} 页", page.extract_text() or ""
        return
    if ext == ".docx":
        from defusedxml import ElementTree as xml
        with zipfile.ZipFile(stream) as archive:
            entry = archive.getinfo("word/document.xml")
            if entry.file_size > 12 * 1024 * 1024:
                raise ValueError
            root = xml.fromstring(archive.read(entry))
        # Keep table row labels and their values together.
        def paragraphs(node):
            tag = node.tag.split("}")[-1]
            if tag == "tr":
                yield " | ".join("".join(t.text or "" for t in cell.iterfind(".//{*}t"))
                                 for cell in node.iterfind("./{*}tc"))
            elif tag == "p":
                yield "".join(t.text or "" for t in node.iterfind(".//{*}t"))
            elif tag not in {"del", "moveFrom"}:
                for child in node:
                    yield from paragraphs(child)
        lines = paragraphs(root)
    elif ext == ".doc":
        lines = legacy(data)
    else:
        raise ValueError
    for i, line in enumerate(lines, 1):
        yield f"第 {i} 段", line


def extract(ext, data):
    if not SLOTS.acquire(blocking=False):
        raise ValueError("正在读取其他文件，请稍后重试。")
    try:
        proc = subprocess.run([sys.executable, "-I", str(Path(__file__).resolve()), ext],
                              input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=18)
        if proc.returncode:
            raise ValueError("文件无法解析、已加密或过大。请另存为 DOCX 或未加密的 PDF（最多 150 页、25 万字）。")
        rows = json.loads(proc.stdout)
        if not rows:
            raise ValueError("没有可读取的文字。扫描件请先进行 OCR 文字识别。")
        return rows
    except subprocess.TimeoutExpired:
        raise ValueError("读取超时，请拆分文档后重试。") from None
    finally:
        SLOTS.release()


if __name__ == "__main__":
    result, count = [], 0
    for label, body in read_file(sys.argv[1], sys.stdin.buffer.read(LIMIT + 1)):
        count += len(body)
        if count > 250000 or len(result) > 15000:
            raise ValueError
        if body.strip():
            result.append((label, body.strip()))
    sys.stdout.buffer.write(json.dumps(result, ensure_ascii=False).encode("utf-8"))
