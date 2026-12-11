#!/usr/bin/env python3
"""将 data/ 下分片数据源编译打包为 web/public/data/ 静态消费包（仅依赖 Python 3.8 标准库）。

功能：
1. 执行全量硬校验，不通过则拒绝编译。
2. 扫描全量目的地，自动计算每个知识库词条的跨城反向引用 (backlinks)。
3. 生成 index.json、kb.json 以及每个城市离线全量包 destinations/<slug>.json。
"""

import datetime
import json
import os
import re
import sys
from typing import Any, Dict, List, Set

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import validate_data  # noqa: E402

ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
DATA_DIR = os.path.join(ROOT_DIR, "data")
KB_PATH = os.path.join(DATA_DIR, "kb", "entities.json")
DESTS_DIR = os.path.join(DATA_DIR, "destinations")
OUT_DIR = os.path.join(ROOT_DIR, "web", "public", "data")

INLINE_REF_RE = re.compile(r"\[\[([a-z]+\.[a-z0-9-]+)(?:\|[^\]]+)?\]\]")


def _load_json(path: str) -> Any:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _write_json(path: str, payload: Any) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)


def _collect_card_refs(card: Dict[str, Any]) -> Set[str]:
    refs: Set[str] = set()
    for field in ("hook", "body_md", "takeaway"):
        val = card.get(field, "")
        if isinstance(val, str):
            refs.update(INLINE_REF_RE.findall(val))
    for eid in card.get("related_entities", []):
        if isinstance(eid, str):
            refs.add(eid)
    return refs


def build_all() -> int:
    ok, errors, warnings, _ = validate_data.run_validation()
    if warnings:
        print(f"[编译提示] 发现 {len(warnings)} 条警告：")
        for w in warnings:
            print(f"  - {w}")
    if not ok:
        print(f"[编译中止] 发现 {len(errors)} 条校验错误：", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    kb_raw = _load_json(KB_PATH)
    entities_map: Dict[str, Dict[str, Any]] = {
        ent["id"]: ent for ent in kb_raw.get("entities", [])
    }

    backlinks: Dict[str, List[Dict[str, str]]] = {eid: [] for eid in entities_map}
    dest_slugs = sorted(
        d for d in os.listdir(DESTS_DIR)
        if os.path.isdir(os.path.join(DESTS_DIR, d)) and not d.startswith(".")
    )

    index_destinations: List[Dict[str, Any]] = []
    total_cards = 0
    total_spots = 0

    for slug in dest_slugs:
        dest_dir = os.path.join(DESTS_DIR, slug)
        manifest = _load_json(os.path.join(dest_dir, "manifest.json"))
        dest_name = manifest["name"]
        dest_refs: Set[str] = set()
        dest_card_count = 0

        def add_backlink(
            eid: str,
            scope: str,
            section_slug: str,
            section_title: str,
            card_id: str,
            card_title: str,
        ) -> None:
            if eid not in backlinks:
                return
            entry = {
                "dest_slug": slug,
                "dest_name": dest_name,
                "scope": scope,
                "section_slug": section_slug,
                "section_title": section_title,
                "card_id": card_id,
                "card_title": card_title,
            }
            if entry not in backlinks[eid]:
                backlinks[eid].append(entry)

        # 1. 在途卡片
        for card in manifest.get("in_transit_cards", []):
            dest_card_count += 1
            refs = _collect_card_refs(card)
            dest_refs |= refs
            for eid in refs:
                add_backlink(eid, "transit", "in_transit", "在途车窗看点", card["id"], card["title"])

        # 2. 城市 10 维模块
        city_modules: List[Dict[str, Any]] = []
        for dim in manifest.get("city_dimensions", []):
            mod = _load_json(os.path.join(dest_dir, "city", f"{dim}.json"))
            city_modules.append(mod)
            for card in mod.get("cards", []):
                dest_card_count += 1
                refs = _collect_card_refs(card)
                dest_refs |= refs
                for eid in refs:
                    add_backlink(eid, "city", dim, mod["title"], card["id"], card["title"])

        # 3. 景区模块
        spot_guides: List[Dict[str, Any]] = []
        for spot_slug in manifest.get("spots", []):
            spot = _load_json(os.path.join(dest_dir, "spots", f"{spot_slug}.json"))
            spot_guides.append(spot)
            for poem in spot.get("on_site_poems", []):
                eid = poem["entity_id"]
                dest_refs.add(eid)
                add_backlink(
                    eid,
                    "spot",
                    spot_slug,
                    spot["name"],
                    f"poem-{eid}",
                    f"原址诗词 · {poem['spot_location']}",
                )
            for card in spot.get("cards", []):
                dest_card_count += 1
                refs = _collect_card_refs(card)
                dest_refs |= refs
                for eid in refs:
                    add_backlink(eid, "spot", spot_slug, spot["name"], card["id"], card["title"])

        referenced_entities = {
            eid: entities_map[eid] for eid in sorted(dest_refs) if eid in entities_map
        }

        dest_bundle = {
            "manifest": manifest,
            "city_modules": city_modules,
            "spot_guides": spot_guides,
            "referenced_entities": referenced_entities,
        }
        _write_json(os.path.join(OUT_DIR, "destinations", f"{slug}.json"), dest_bundle)

        total_cards += dest_card_count
        total_spots += len(spot_guides)
        index_destinations.append(
            {
                "slug": slug,
                "name": dest_name,
                "province": manifest["province"],
                "tagline": manifest["tagline"],
                "center_geo": manifest["center_geo"],
                "spot_count": len(spot_guides),
                "card_count": dest_card_count,
                "generated_at": manifest["generated_at"],
            }
        )

    cross_city_ids = sorted(
        eid
        for eid, links in backlinks.items()
        if len({item["dest_slug"] for item in links}) >= 2
    )

    kb_bundle = {
        "updated_at": kb_raw.get("updated_at", datetime.date.today().isoformat()),
        "entities_map": entities_map,
        "backlinks": backlinks,
        "cross_city_ids": cross_city_ids,
    }
    _write_json(os.path.join(OUT_DIR, "kb.json"), kb_bundle)

    index_bundle = {
        "built_at": datetime.date.today().isoformat(),
        "stats": {
            "destination_count": len(index_destinations),
            "total_cards": total_cards,
            "total_spots": total_spots,
            "total_kb_entities": len(entities_map),
            "cross_city_entities": len(cross_city_ids),
        },
        "destinations": index_destinations,
    }
    _write_json(os.path.join(OUT_DIR, "index.json"), index_bundle)

    print(
        f"编译完成！目的地={len(index_destinations)}, 总卡片={total_cards}, "
        f"景区={total_spots}, KB词条={len(entities_map)}, 跨城共享词条={len(cross_city_ids)}"
    )
    if cross_city_ids:
        print(f"跨城共现词条列表: {', '.join(cross_city_ids)}")
    return 0


if __name__ == "__main__":
    sys.exit(build_all())
