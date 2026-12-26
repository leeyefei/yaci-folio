#!/usr/bin/env python3
"""把人教版教材词表（小学 / 初中 / 高中）编译成雅词可加载的词库。

数据源：qwerty-learner 公开词库（教材单词 + 中文释义 + 音标）。
输出：public/books/<book>/index.json + entries/<n>.json，
格式与 public/atlas 完全一致，前端用同一套 loadOpenAtlas 读取。

用法：
    python3 scripts/build-pep-books.py            # 用本地缓存（~/.cache/yaci-dicts）
    python3 scripts/build-pep-books.py --fetch    # 缺失时联网下载
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "books"
CACHE = Path(os.environ.get("YACI_DICT_CACHE", Path.home() / ".cache" / "yaci-dicts"))
RAW = "https://raw.githubusercontent.com/Kaiyiwing/qwerty-learner/master/public/dicts"

BOOKS = [
    {
        "id": "pep-xiaoxue",
        "name": "小学英语（人教 PEP）",
        "grades": ["三年级", "四年级", "五年级", "六年级"],
        "files": [
            ("PEP2024XiaoXue3_1.json", 0),
            ("PEP2024XiaoXue3_2.json", 0),
            ("PEP2024XiaoXue4_1.json", 1),
            ("PEP2024XiaoXue4_2.json", 1),
            ("PEP2024XiaoXue5_1.json", 2),
            ("PEP2024XiaoXue6_1.json", 3),
        ],
    },
    {
        "id": "pep-chuzhong",
        "name": "初中英语（人教 PEP）",
        "grades": ["七年级", "八年级", "九年级"],
        "files": [
            ("PEP2024ChuZhong7_1.json", 0),
            ("PEP2024ChuZhong7_2.json", 0),
            ("PEP2024ChuZhong8_1.json", 1),
            ("PEP2024ChuZhong8_2.json", 1),
            ("PEP2024ChuZhong9_1.json", 2),
        ],
    },
    {
        "id": "pep-gaozhong",
        "name": "高中英语（人教 PEP）",
        "grades": ["必修", "选择性必修"],
        "files": [
            ("PEP2019GaoZhong_BiXiu1.json", 0),
            ("PEP2019GaoZhong_BiXiu2.json", 0),
            ("PEP2019GaoZhong_BiXiu3.json", 0),
            ("PEP2019GaoZhong_XuanBi1.json", 1),
            ("PEP2019GaoZhong_XuanBi2.json", 1),
            ("PEP2019GaoZhong_XuanBi3.json", 1),
            ("PEP2019GaoZhong_XuanBi4.json", 1),
        ],
    },
    {
        "id": "cet4",
        "name": "四级词汇（CET-4 大纲）",
        "grades": ["四级大纲"],
        "topic": "考试",
        "files": [("cet4-outline.json", 0)],
    },
    {
        "id": "cet6",
        "name": "六级词汇（CET-6 大纲）",
        "grades": ["六级大纲"],
        "topic": "考试",
        "files": [("cet6-outline.json", 0)],
    },
    {
        "id": "kaoyan",
        "name": "考研词汇（英语一）",
        "grades": ["考研大纲"],
        "topic": "考试",
        "files": [("kaoyan-outline.json", 0)],
    },
]

CHUNK = 200
POS = re.compile(r"^([a-z]+\.(?:\s*&\s*[a-z]+\.)?)\s*")
WORD_OK = re.compile(r"^[A-Za-z][A-Za-z'\-\. ]*$")


def fetch(name: str) -> list:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / name
    if not path.exists():
        url = f"{RAW}/{name}"
        print(f"  ↓ {name}", flush=True)
        req = urllib.request.Request(url, headers={"User-Agent": "yaci-book-builder"})
        with urllib.request.urlopen(req, timeout=60) as r:
            path.write_bytes(r.read())
    return json.loads(path.read_text(encoding="utf-8"))


def slug(word: str) -> str:
    s = word.strip().lower()
    s = re.sub(r"\s+", "-", s)
    s = re.sub(r"[^a-z0-9\-'.]", "", s)
    return s or hashlib.sha1(word.encode()).hexdigest()[:8]


def senses_of(trans: list) -> list:
    out = []
    for t in trans or []:
        t = str(t).strip()
        if not t:
            continue
        m = POS.match(t)
        pos, zh = (m.group(1), t[m.end():]) if m else ("", t)
        zh = zh.strip().rstrip("。")
        if not zh:
            continue
        out.append({"pos": pos, "zh": zh, "en": ""})
    return out


def build(book: dict, fetch_missing: bool) -> None:
    words: list[dict] = []
    seen: set[str] = set()
    for fname, grade in book["files"]:
        try:
            rows = fetch(fname)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! 跳过 {fname}: {exc}")
            continue
        for row in rows:
            w = str(row.get("name", "")).strip()
            if not w or not WORD_OK.match(w):
                continue
            key = w.lower()
            if key in seen:
                continue
            senses = senses_of(row.get("trans"))
            if not senses:
                continue
            seen.add(key)
            ipa = str(row.get("usphone") or row.get("ukphone") or "").strip()
            words.append(
                {
                    "id": slug(w),
                    "w": w,
                    "uk": f"/{ipa}/" if ipa else "",
                    "us": f"/{ipa}/" if ipa else "",
                    "senses": senses,
                    "ex": [],
                    "col": [],
                    "fam": [],
                    "syn": [],
                    "ant": [],
                    "tip": "",
                    "cefr": grade,
                    "topic": 0,
                    "note": "",
                    "m": 0,
                }
            )

    dest = OUT / book["id"]
    (dest / "entries").mkdir(parents=True, exist_ok=True)
    for old in (dest / "entries").glob("*.json"):
        old.unlink()

    rows = []
    for order, e in enumerate(words):
        zh = e["senses"][0]["zh"]
        pos = e["senses"][0]["pos"]
        head = f"{pos} {zh}".strip()
        more = "|".join(f"{s['pos']} {s['zh']}".strip() for s in e["senses"][1:])
        rows.append([e["id"], e["w"], head, e["uk"], e["cefr"], 0, 0, more or None])
        if order % CHUNK == 0:
            pass
    for n, start in enumerate(range(0, len(words), CHUNK)):
        chunk = words[start:start + CHUNK]
        (dest / "entries" / f"{n}.json").write_text(
            json.dumps(chunk, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
        )

    index = {
        "id": book["id"],
        "name": book["name"],
        "count": len(words),
        "examples": 0,
        "illustrated": 0,
        "chunk": CHUNK,
        "topics": [["book", book.get("topic", "课本")]],
        "cefr": book["grades"],
        "words": rows,
    }
    (dest / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    size = sum(f.stat().st_size for f in dest.rglob("*.json")) / 1024
    print(f"  ✓ {book['id']}: {len(words)} 词 · {size:.0f} KB")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch", action="store_true", help="缺失词库时联网下载")
    args = ap.parse_args()
    if not RAW.startswith("http"):
        return 1
    for book in BOOKS:
        print(f"· {book['name']}")
        build(book, args.fetch)
    return 0


if __name__ == "__main__":
    sys.exit(main())
