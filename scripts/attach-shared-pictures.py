#!/usr/bin/env python3
"""给课本／考试词书挂上「共享插画」清单。

雅思图鉴里有 7,298 张一审过的插画。课本、四六级、考研的大部分词与雅思同形，
只要释义也对得上，就可以直接借这张图——不用重新生成、不增加安装包体积。

产出 public/books/<book>/pictures.json：
    {"source": "atlas", "words": ["apple", "book", ...]}

前端 loadOpenAtlas 会读取这份清单，本词书自己没有图片时按词形回落到
/atlas/img/<word>.webp（thumb 同理）。

用法：python3 scripts/attach-shared-pictures.py [--dry]
"""
from __future__ import annotations

import difflib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
BOOKS = ["pep-xiaoxue", "pep-chuzhong", "pep-gaozhong", "cet4", "cet6", "kaoyan"]

POS = re.compile(r"^(?:[a-z]{1,5}\.\s*)+", re.I)
PAREN = re.compile(r"[（(][^）)]*[）)]")
SPLIT = re.compile(r"[；;，,/、]")


def senses(zh: str) -> list[str]:
    """把 `n. 观点；看法（常复数）` 拆成干净的义项列表。"""
    s = zh.strip()
    s = POS.sub("", s)
    s = PAREN.sub("", s)
    s = s.replace("…", "").replace("...", "")
    out = []
    for part in SPLIT.split(s):
        part = part.strip().strip("。.． ")
        if len(part) >= 1:
            out.append(part)
    return out


def score(a: str, b: str) -> float:
    """义项相似度：包含关系直接满分，否则取「字二元组重合」与「序列相似」的较大者。"""
    if a == b or a in b or b in a:
        return 1.0
    ga, gb = bigrams(a), bigrams(b)
    jac = len(ga & gb) / len(ga | gb) if ga and gb else 0.0
    return max(jac, difflib.SequenceMatcher(None, a, b).ratio() * 0.85)


def bigrams(s: str) -> set[str]:
    s = re.sub(r"[\s，,。.、；;：:！!？?\"'“”‘’]", "", s)
    return {s[i : i + 2] for i in range(len(s) - 1)} or {s}


THRESHOLD = 0.5


def alike(a: str, b: str) -> bool:
    return bool(a) and bool(b) and score(a, b) >= THRESHOLD


def related(book_zh: str, atlas_zh: str) -> bool:
    for x in senses(book_zh):
        for y in senses(atlas_zh):
            if alike(x, y):
                return True
    return False


def main() -> None:
    dry = "--dry" in sys.argv
    atlas = json.loads((PUBLIC / "atlas" / "index.json").read_text())
    # 雅思：词形 -> 释义（同形多义取第一条）
    at: dict[str, str] = {}
    for row in atlas["words"]:
        if not row[6] & 1:  # 没有图片位的词不参与
            continue
        at.setdefault(row[0].lower(), row[2])

    total = hit = 0
    for book in BOOKS:
        path = PUBLIC / "books" / book / "index.json"
        idx = json.loads(path.read_text())
        keep: list[str] = []
        for row in idx["words"]:
            total += 1
            word, zh = row[0].lower(), row[2]
            zh_at = at.get(word)
            if zh_at is None:
                continue
            if related(zh, zh_at):
                keep.append(word)
                hit += 1
        out = PUBLIC / "books" / book / "pictures.json"
        data = {"source": "atlas", "words": sorted(set(keep))}
        print(f"{book:14s} {len(keep):5d} / {len(idx['words']):5d}  （{len(keep)/len(idx['words']):.0%}）")
        if not dry:
            out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")

    # 抽样看看被拒掉的词，方便抽查过滤是否过严
    book = "cet4"
    idx = json.loads((PUBLIC / "books" / book / "index.json").read_text())
    rejected = [
        (r[0], r[2], at[r[0].lower()])
        for r in idx["words"]
        if r[0].lower() in at and not related(r[2], at[r[0].lower()])
    ]
    print(f"\n{book} 因释义不同而拒绝复用：{len(rejected)} 个，抽样：")
    for w, zh, at_zh in rejected[:12]:
        print(f"  {w:14s} 本书:{zh[:24]:26s} 雅思:{at_zh[:24]}")
    print(f"\n合计 {hit} / {total} = {hit/total:.0%} 可复用雅思插画")


if __name__ == "__main__":
    main()
