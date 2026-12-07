#!/usr/bin/env python3
"""知识库全局回链同步脚本（仅依赖 Python 3.8 标准库）。

用途：
1. 在多城先后生成后，先生成的城市可能以纯文本提到了后生成城市才入库的词条（如白鹭）或公共概念（如歇山顶、斗拱、文庙）。
2. 本脚本在不破坏已有 [[...]] 引用且保证 body_md 长度 <= 890 的前提下，将各城市卡片正文中首次出现的已注册词条自动包裹为 [[entity_id|匹配词]]。
3. 同步补齐每张卡片的 related_entities 数组，消除未列入引用警告。
"""

import json
import os
import re
from typing import Any, Dict, List, Set, Tuple

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATA_DIR = os.path.join(ROOT_DIR, "data")
KB_PATH = os.path.join(DATA_DIR, "kb", "entities.json")
DESTS_DIR = os.path.join(DATA_DIR, "destinations")

BRACKET_SPLIT_RE = re.compile(r"(\[\[[^\]]+\]\])")
INLINE_ID_RE = re.compile(r"\[\[([a-z]+\.[a-z0-9-]+)(?:\|[^\]]+)?\]\]")
MAX_BODY_LEN = 890


def _load_json(path: str) -> Any:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _write_json(path: str, data: Any) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def _build_term_index(entities: List[Dict[str, Any]]) -> List[Tuple[str, str]]:
    term_map: Dict[str, str] = {}
    for ent in entities:
        eid = ent["id"]
        candidates = [ent.get("name", "")] + list(ent.get("aliases", []))
        for raw in candidates:
            term = raw.strip()
            # 跳过过短词（<2字）以及带书名号/括注过长别名（保留纯净词形）
            if len(term) < 2:
                continue
            if term not in term_map:
                term_map[term] = eid
    # 按词长降序排列，避免短词抢先匹配长词内部
    return sorted(term_map.items(), key=lambda kv: len(kv[0]), reverse=True)


def _sync_card(card: Dict[str, Any], terms: List[Tuple[str, str]], valid_ids: Set[str]) -> bool:
    changed = False
    body = card.get("body_md", "")
    if not isinstance(body, str):
        return False

    already_in_body = set(INLINE_ID_RE.findall(body))

    for term, eid in terms:
        if eid in already_in_body:
            continue
        if term not in body:
            continue

        parts = BRACKET_SPLIT_RE.split(body)
        replaced = False
        for i in range(0, len(parts), 2):
            seg = parts[i]
            idx = seg.find(term)
            if idx != -1:
                parts[i] = seg[:idx] + f"[[{eid}|{term}]]" + seg[idx + len(term):]
                replaced = True
                break

        if replaced:
            candidate_body = "".join(parts)
            if len(candidate_body) <= MAX_BODY_LEN:
                body = candidate_body
                already_in_body.add(eid)
                changed = True

    if changed:
        card["body_md"] = body

    # 同步所有内联引用到 related_entities
    all_inline: List[str] = []
    for fld in ("hook", "body_md", "takeaway"):
        val = card.get(fld, "")
        if isinstance(val, str):
            for eid in INLINE_ID_RE.findall(val):
                if eid in valid_ids and eid not in all_inline:
                    all_inline.append(eid)

    existing_rel = [e for e in card.get("related_entities", []) if e in valid_ids]
    merged_rel = list(existing_rel)
    for eid in all_inline:
        if eid not in merged_rel:
            merged_rel.append(eid)

    if merged_rel != card.get("related_entities", []):
        card["related_entities"] = merged_rel
        changed = True

    return changed


def sync_all() -> None:
    kb = _load_json(KB_PATH)
    entities = kb.get("entities", [])
    valid_ids = {e["id"] for e in entities}
    terms = _build_term_index(entities)

    updated_files = 0
    updated_cards = 0

    if not os.path.isdir(DESTS_DIR):
        print("未找到 data/destinations 目录，跳过同步。")
        return

    for slug in sorted(os.listdir(DESTS_DIR)):
        dest_dir = os.path.join(DESTS_DIR, slug)
        if not os.path.isdir(dest_dir) or slug.startswith("."):
            continue

        # 1. manifest.json (in_transit_cards)
        m_path = os.path.join(dest_dir, "manifest.json")
        if os.path.isfile(m_path):
            m_data = _load_json(m_path)
            file_changed = False
            for card in m_data.get("in_transit_cards", []):
                if _sync_card(card, terms, valid_ids):
                    file_changed = True
                    updated_cards += 1
            if file_changed:
                _write_json(m_path, m_data)
                updated_files += 1

        # 2. city/*.json & spots/*.json
        for sub in ("city", "spots"):
            sub_dir = os.path.join(dest_dir, sub)
            if not os.path.isdir(sub_dir):
                continue
            for fname in sorted(os.listdir(sub_dir)):
                if not fname.endswith(".json"):
                    continue
                f_path = os.path.join(sub_dir, fname)
                f_data = _load_json(f_path)
                file_changed = False
                for card in f_data.get("cards", []):
                    if _sync_card(card, terms, valid_ids):
                        file_changed = True
                        updated_cards += 1
                if file_changed:
                    _write_json(f_path, f_data)
                    updated_files += 1

    print(f"回链同步完成：更新文件 {updated_files} 个，补全卡片引用 {updated_cards} 张。")


if __name__ == "__main__":
    sync_all()
