#!/usr/bin/env python3
"""确定性数据校验脚本（仅依赖 Python 3.8 标准库）。

校验范围：
1. 全局知识库 data/kb/entities.json 的结构、ID 正则、重复 ID、别名冲突、诗词原文与信源链接。
2. 目的地 manifest.json（含古今地名演变时间轴）、10 个 city/<dimension>.json 与所有 spots/<spot_slug>.json 的完整度与字段合法性。
3. 卡片 ID 唯一性、[[entity_id|label]] 内联引用、related_entities 与 on_site_poems 的零悬空引用检查。
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Set, Tuple

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATA_DIR = os.path.join(ROOT_DIR, "data")
KB_PATH = os.path.join(DATA_DIR, "kb", "entities.json")
DESTS_DIR = os.path.join(DATA_DIR, "destinations")

CITY_DIMENSIONS = [
    "poetry",
    "toponymy",
    "geography",
    "history",
    "economy",
    "folklore",
    "cuisine",
    "celebrities",
    "ecology",
    "architecture_infra",
]

ENTITY_TYPES = {"person", "work", "concept", "event", "species", "place"}
LINK_SITES = {
    "baike",
    "wikipedia_zh",
    "wikipedia_en",
    "gushiwen",
    "museum",
    "gov",
    "iplant",
    "other",
}
EPISTEMIC_TAGS = {"verified_fact", "scholarly_debate", "folklore_legend"}
SCENE_TAGS = {
    "pre_trip",
    "in_transit",
    "citywalk",
    "on_site",
    "dining_chat",
    "rainy_day",
    "night_vibe",
}
SPOT_CATEGORIES = {"ancient_arch", "nature", "museum", "historic_district"}
AUTH_LEVELS = {"authentic", "historical_rebuild", "modern_replica"}

ENTITY_ID_RE = re.compile(r"^(person|work|concept|event|species|place)\.[a-z0-9-]+$")
SLUG_RE = re.compile(r"^[a-z0-9-]+$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
URL_RE = re.compile(r"^https?://\S+$")
INLINE_BRACKET_RE = re.compile(r"\[\[([^\]]+)\]\]")


def _load_json(path: str, errors: List[str]) -> Optional[Any]:
    if not os.path.isfile(path):
        errors.append(f"[缺失文件] {os.path.relpath(path, ROOT_DIR)}")
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as exc:
        errors.append(f"[JSON解析失败] {os.path.relpath(path, ROOT_DIR)}: {exc}")
        return None


def _check_str(
    val: Any,
    ctx: str,
    min_len: Optional[int] = None,
    max_len: Optional[int] = None,
    pattern: Optional[re.Pattern] = None,
    errors: Optional[List[str]] = None,
) -> bool:
    if errors is None:
        errors = []
    if not isinstance(val, str):
        errors.append(f"{ctx}: 期望字符串，实际为 {type(val).__name__}")
        return False
    length = len(val.strip())
    if min_len is not None and length < min_len:
        errors.append(f"{ctx}: 长度 {length} 小于最小要求 {min_len}")
        return False
    if max_len is not None and len(val) > max_len:
        errors.append(f"{ctx}: 长度 {len(val)} 超过最大限制 {max_len}")
        return False
    if pattern is not None and not pattern.match(val):
        errors.append(f"{ctx}: 值 '{val}' 不匹配格式 {pattern.pattern}")
        return False
    return True


def _check_geo(geo: Any, ctx: str, errors: List[str]) -> None:
    if not isinstance(geo, dict):
        errors.append(f"{ctx}: geo 必须为对象")
        return
    lat = geo.get("lat")
    lng = geo.get("lng")
    if not isinstance(lat, (int, float)) or not (-90 <= lat <= 90):
        errors.append(f"{ctx}.lat: 非法纬度 {lat}")
    if not isinstance(lng, (int, float)) or not (-180 <= lng <= 180):
        errors.append(f"{ctx}.lng: 非法经度 {lng}")
    if "place_name" in geo:
        _check_str(geo.get("place_name"), f"{ctx}.place_name", 1, 30, errors=errors)


def validate_kb(errors: List[str], warnings: List[str]) -> Dict[str, Dict[str, Any]]:
    kb_data = _load_json(KB_PATH, errors)
    kb_map: Dict[str, Dict[str, Any]] = {}
    if not isinstance(kb_data, dict):
        if kb_data is not None:
            errors.append("data/kb/entities.json: 顶层必须是 JSON 对象")
        return kb_map

    for key in ("version", "updated_at", "entities"):
        if key not in kb_data:
            errors.append(f"data/kb/entities.json: 缺少顶层字段 '{key}'")

    if "updated_at" in kb_data:
        _check_str(kb_data["updated_at"], "kb.updated_at", pattern=DATE_RE, errors=errors)

    entities = kb_data.get("entities")
    if not isinstance(entities, list):
        errors.append("data/kb/entities.json: entities 必须是数组")
        return kb_map

    seen_names: Dict[str, str] = {}
    for idx, ent in enumerate(entities):
        ctx = f"kb.entities[{idx}]"
        if not isinstance(ent, dict):
            errors.append(f"{ctx}: 必须为对象")
            continue
        eid = ent.get("id")
        if _check_str(eid, f"{ctx}.id", pattern=ENTITY_ID_RE, errors=errors):
            if eid in kb_map:
                errors.append(f"{ctx}.id: 重复的实体 ID '{eid}'")
            else:
                kb_map[eid] = ent

        etype = ent.get("type")
        if etype not in ENTITY_TYPES:
            errors.append(f"{ctx}.type: 非法类型 '{etype}'")
        elif isinstance(eid, str) and "." in eid and eid.split(".", 1)[0] != etype:
            errors.append(f"{ctx}: id 前缀 '{eid.split('.', 1)[0]}' 与 type '{etype}' 不一致")

        name = ent.get("name")
        if _check_str(name, f"{ctx}.name", 1, 40, errors=errors):
            norm_name = name.strip().lower()
            if norm_name in seen_names and seen_names[norm_name] != eid:
                warnings.append(
                    f"{ctx}.name: 名称 '{name}' 与 {seen_names[norm_name]} 重名，请确认是否应复用"
                )
            elif isinstance(eid, str):
                seen_names[norm_name] = eid

        aliases = ent.get("aliases")
        if not isinstance(aliases, list) or any(not isinstance(a, str) for a in aliases):
            errors.append(f"{ctx}.aliases: 必须为字符串数组")

        _check_str(ent.get("era"), f"{ctx}.era", 1, 30, errors=errors)
        _check_str(ent.get("one_liner"), f"{ctx}.one_liner", 20, 180, errors=errors)

        if not isinstance(ent.get("poem_text"), str):
            errors.append(f"{ctx}.poem_text: 必须为字符串（非诗词可为空字符串）")
        if not isinstance(ent.get("poem_author_info"), str):
            errors.append(f"{ctx}.poem_author_info: 必须为字符串")

        links = ent.get("links")
        if not isinstance(links, list) or len(links) < 1:
            errors.append(f"{ctx}.links: 必须包含至少 1 条外链")
        else:
            for l_idx, link in enumerate(links):
                l_ctx = f"{ctx}.links[{l_idx}]"
                if not isinstance(link, dict):
                    errors.append(f"{l_ctx}: 必须为对象")
                    continue
                if link.get("site") not in LINK_SITES:
                    errors.append(f"{l_ctx}.site: 非法站点 '{link.get('site')}'")
                _check_str(link.get("label"), f"{l_ctx}.label", 2, 40, errors=errors)
                _check_str(link.get("url"), f"{l_ctx}.url", pattern=URL_RE, errors=errors)

    return kb_map


def _extract_inline_refs(
    text: str, ctx: str, kb_map: Dict[str, Dict[str, Any]], errors: List[str]
) -> Set[str]:
    refs: Set[str] = set()
    for raw_inner in INLINE_BRACKET_RE.findall(text):
        entity_id = raw_inner.split("|", 1)[0].strip()
        if not ENTITY_ID_RE.match(entity_id):
            errors.append(f"{ctx}: 非法内联引用语法 '[[{raw_inner}]]'，ID 不符合规范")
            continue
        if entity_id not in kb_map:
            errors.append(f"{ctx}: 悬空内联引用 '{entity_id}'（未在 data/kb/entities.json 中注册）")
            continue
        refs.add(entity_id)
    return refs


def validate_card(
    card: Any,
    ctx: str,
    kb_map: Dict[str, Dict[str, Any]],
    seen_card_ids: Set[str],
    errors: List[str],
    warnings: List[str],
) -> None:
    if not isinstance(card, dict):
        errors.append(f"{ctx}: 卡片必须为对象")
        return

    cid = card.get("id")
    if _check_str(cid, f"{ctx}.id", 3, 64, SLUG_RE, errors):
        if cid in seen_card_ids:
            errors.append(f"{ctx}.id: 重复的卡片 ID '{cid}'")
        seen_card_ids.add(cid)

    _check_str(card.get("title"), f"{ctx}.title", 4, 48, errors=errors)
    _check_str(card.get("sub_category"), f"{ctx}.sub_category", 2, 20, errors=errors)
    _check_str(card.get("hook"), f"{ctx}.hook", 15, 120, errors=errors)
    _check_str(card.get("body_md"), f"{ctx}.body_md", 120, 900, errors=errors)
    _check_str(card.get("takeaway"), f"{ctx}.takeaway", 12, 110, errors=errors)

    if card.get("epistemic_tag") not in EPISTEMIC_TAGS:
        errors.append(f"{ctx}.epistemic_tag: 非法值 '{card.get('epistemic_tag')}'")

    scene_tags = card.get("scene_tags")
    if not isinstance(scene_tags, list) or len(scene_tags) < 1:
        errors.append(f"{ctx}.scene_tags: 必须包含至少 1 个场景标签")
    else:
        for t in scene_tags:
            if t not in SCENE_TAGS:
                errors.append(f"{ctx}.scene_tags: 非法标签 '{t}'")

    if card.get("geo") is not None:
        _check_geo(card["geo"], f"{ctx}.geo", errors)

    inline_refs: Set[str] = set()
    for field in ("hook", "body_md", "takeaway"):
        val = card.get(field)
        if isinstance(val, str):
            inline_refs |= _extract_inline_refs(val, f"{ctx}.{field}", kb_map, errors)
            if "$" in val:
                warnings.append(f"{ctx}.{field}: 包含 '$' 符号，建议改用中文货币单位防止公式误渲染")

    rel_entities = card.get("related_entities")
    if not isinstance(rel_entities, list):
        errors.append(f"{ctx}.related_entities: 必须为数组")
    else:
        for r_idx, eid in enumerate(rel_entities):
            if not isinstance(eid, str) or not ENTITY_ID_RE.match(eid):
                errors.append(f"{ctx}.related_entities[{r_idx}]: 非法实体 ID '{eid}'")
            elif eid not in kb_map:
                errors.append(f"{ctx}.related_entities[{r_idx}]: 悬空实体引用 '{eid}'")
        missing_rel = inline_refs - set(x for x in rel_entities if isinstance(x, str))
        if missing_rel:
            warnings.append(
                f"{ctx}.related_entities: 正文引用了 {sorted(missing_rel)} 但未列入 related_entities"
            )

    sources = card.get("sources")
    if not isinstance(sources, list) or len(sources) < 1:
        errors.append(f"{ctx}.sources: 必须包含至少 1 条参考来源")
    else:
        for s_idx, src in enumerate(sources):
            s_ctx = f"{ctx}.sources[{s_idx}]"
            if not isinstance(src, dict):
                errors.append(f"{s_ctx}: 必须为对象")
                continue
            _check_str(src.get("title"), f"{s_ctx}.title", 2, 60, errors=errors)
            _check_str(src.get("url"), f"{s_ctx}.url", pattern=URL_RE, errors=errors)


def validate_destination(
    slug: str,
    kb_map: Dict[str, Dict[str, Any]],
    errors: List[str],
    warnings: List[str],
) -> Dict[str, int]:
    dest_dir = os.path.join(DESTS_DIR, slug)
    stats = {"cards": 0, "spots": 0, "city_modules": 0}
    seen_card_ids: Set[str] = set()

    manifest_path = os.path.join(dest_dir, "manifest.json")
    manifest = _load_json(manifest_path, errors)
    if not isinstance(manifest, dict):
        return stats

    m_ctx = f"{slug}/manifest.json"
    if manifest.get("slug") != slug:
        errors.append(f"{m_ctx}.slug: 期望 '{slug}'，实际为 '{manifest.get('slug')}'")
    _check_str(manifest.get("name"), f"{m_ctx}.name", 1, 20, errors=errors)
    _check_str(manifest.get("province"), f"{m_ctx}.province", 1, 20, errors=errors)
    _check_str(manifest.get("tagline"), f"{m_ctx}.tagline", 6, 45, errors=errors)
    _check_str(manifest.get("hero_summary"), f"{m_ctx}.hero_summary", 40, 260, errors=errors)
    _check_geo(manifest.get("center_geo"), f"{m_ctx}.center_geo", errors)
    _check_str(manifest.get("best_seasons"), f"{m_ctx}.best_seasons", 6, 120, errors=errors)
    _check_str(manifest.get("generated_at"), f"{m_ctx}.generated_at", pattern=DATE_RE, errors=errors)

    q_facts = manifest.get("quick_facts")
    if not isinstance(q_facts, list) or not (4 <= len(q_facts) <= 6):
        errors.append(f"{m_ctx}.quick_facts: 需包含 4 到 6 项")
    else:
        for i, qf in enumerate(q_facts):
            if not isinstance(qf, dict):
                errors.append(f"{m_ctx}.quick_facts[{i}]: 必须为对象")
                continue
            _check_str(qf.get("label"), f"{m_ctx}.quick_facts[{i}].label", 2, 16, errors=errors)
            _check_str(qf.get("value"), f"{m_ctx}.quick_facts[{i}].value", 2, 50, errors=errors)

    name_evo = manifest.get("name_evolution")
    if not isinstance(name_evo, list) or not (3 <= len(name_evo) <= 8):
        errors.append(f"{m_ctx}.name_evolution: 需包含 3 到 8 个古今地名演变节点")
    else:
        for i, item in enumerate(name_evo):
            n_ctx = f"{m_ctx}.name_evolution[{i}]"
            if not isinstance(item, dict):
                errors.append(f"{n_ctx}: 必须为对象")
                continue
            _check_str(item.get("period"), f"{n_ctx}.period", 2, 24, errors=errors)
            _check_str(item.get("name"), f"{n_ctx}.name", 1, 24, errors=errors)
            _check_str(item.get("note"), f"{n_ctx}.note", 10, 110, errors=errors)
            for fld in ("period", "name", "note"):
                val = item.get(fld)
                if isinstance(val, str) and "$" in val:
                    warnings.append(f"{n_ctx}.{fld}: 包含 '$' 符号，建议改用中文单位")

    transit_cards = manifest.get("in_transit_cards")
    if not isinstance(transit_cards, list) or not (1 <= len(transit_cards) <= 6):
        errors.append(f"{m_ctx}.in_transit_cards: 需包含 1 到 6 张在途卡片")
    else:
        for i, card in enumerate(transit_cards):
            validate_card(card, f"{m_ctx}.in_transit_cards[{i}]", kb_map, seen_card_ids, errors, warnings)
            stats["cards"] += 1

    dims = manifest.get("city_dimensions")
    if dims != CITY_DIMENSIONS:
        errors.append(f"{m_ctx}.city_dimensions: 必须严格等于 10 大维度 {CITY_DIMENSIONS}")

    for dim in CITY_DIMENSIONS:
        c_path = os.path.join(dest_dir, "city", f"{dim}.json")
        c_data = _load_json(c_path, errors)
        if not isinstance(c_data, dict):
            continue
        stats["city_modules"] += 1
        c_ctx = f"{slug}/city/{dim}.json"
        if c_data.get("destination_slug") != slug:
            errors.append(f"{c_ctx}.destination_slug: 期望 '{slug}'")
        if c_data.get("dimension") != dim:
            errors.append(f"{c_ctx}.dimension: 期望 '{dim}'")
        _check_str(c_data.get("title"), f"{c_ctx}.title", 2, 24, errors=errors)
        _check_str(c_data.get("overview"), f"{c_ctx}.overview", 40, 220, errors=errors)
        cards = c_data.get("cards")
        if not isinstance(cards, list) or not (1 <= len(cards) <= 15):
            errors.append(f"{c_ctx}.cards: 需包含 1 到 15 张卡片")
        else:
            for i, card in enumerate(cards):
                validate_card(card, f"{c_ctx}.cards[{i}]", kb_map, seen_card_ids, errors, warnings)
                stats["cards"] += 1

    spots = manifest.get("spots")
    if not isinstance(spots, list) or len(spots) < 1:
        errors.append(f"{m_ctx}.spots: 至少包含 1 个景区")
        return stats

    for spot_slug in spots:
        if not isinstance(spot_slug, str) or not SLUG_RE.match(spot_slug):
            errors.append(f"{m_ctx}.spots: 非法 spot_slug '{spot_slug}'")
            continue
        s_path = os.path.join(dest_dir, "spots", f"{spot_slug}.json")
        s_data = _load_json(s_path, errors)
        if not isinstance(s_data, dict):
            continue
        stats["spots"] += 1
        s_ctx = f"{slug}/spots/{spot_slug}.json"
        if s_data.get("destination_slug") != slug:
            errors.append(f"{s_ctx}.destination_slug: 期望 '{slug}'")
        if s_data.get("spot_slug") != spot_slug:
            errors.append(f"{s_ctx}.spot_slug: 期望 '{spot_slug}'")
        _check_str(s_data.get("name"), f"{s_ctx}.name", 2, 30, errors=errors)
        if s_data.get("category") not in SPOT_CATEGORIES:
            errors.append(f"{s_ctx}.category: 非法类别 '{s_data.get('category')}'")
        _check_geo(s_data.get("geo"), f"{s_ctx}.geo", errors)
        _check_str(s_data.get("suggested_duration"), f"{s_ctx}.suggested_duration", 2, 25, errors=errors)

        va = s_data.get("value_anchor")
        if not isinstance(va, dict):
            errors.append(f"{s_ctx}.value_anchor: 必须为对象")
        else:
            _check_str(va.get("status_coordinate"), f"{s_ctx}.value_anchor.status_coordinate", 15, 150, errors=errors)
            _check_str(va.get("founding_motive"), f"{s_ctx}.value_anchor.founding_motive", 15, 200, errors=errors)
            _check_str(va.get("name_origin"), f"{s_ctx}.value_anchor.name_origin", 15, 240, errors=errors)
            if isinstance(va.get("name_origin"), str) and "$" in va["name_origin"]:
                warnings.append(f"{s_ctx}.value_anchor.name_origin: 包含 '$' 符号，建议改用中文单位")

        auth = s_data.get("authenticity_guide")
        if not isinstance(auth, list) or not (2 <= len(auth) <= 8):
            errors.append(f"{s_ctx}.authenticity_guide: 需包含 2 到 8 项真伪鉴别")
        else:
            for i, item in enumerate(auth):
                a_ctx = f"{s_ctx}.authenticity_guide[{i}]"
                if not isinstance(item, dict):
                    errors.append(f"{a_ctx}: 必须为对象")
                    continue
                _check_str(item.get("item_name"), f"{a_ctx}.item_name", 2, 30, errors=errors)
                if item.get("level") not in AUTH_LEVELS:
                    errors.append(f"{a_ctx}.level: 非法级别 '{item.get('level')}'")
                _check_str(item.get("era_note"), f"{a_ctx}.era_note", 2, 40, errors=errors)
                _check_str(item.get("tip"), f"{a_ctx}.tip", 10, 160, errors=errors)

        must_see = s_data.get("must_see_top")
        if not isinstance(must_see, list) or not (3 <= len(must_see) <= 5):
            errors.append(f"{s_ctx}.must_see_top: 需包含 3 到 5 项")
        else:
            for i, item in enumerate(must_see):
                if not isinstance(item, dict):
                    errors.append(f"{s_ctx}.must_see_top[{i}]: 必须为对象")
                    continue
                _check_str(item.get("title"), f"{s_ctx}.must_see_top[{i}].title", 2, 36, errors=errors)
                _check_str(item.get("why_special"), f"{s_ctx}.must_see_top[{i}].why_special", 12, 160, errors=errors)

        gems = s_data.get("hidden_gems")
        if not isinstance(gems, list) or not (2 <= len(gems) <= 5):
            errors.append(f"{s_ctx}.hidden_gems: 需包含 2 到 5 条彩蛋")
        else:
            for i, g in enumerate(gems):
                _check_str(g, f"{s_ctx}.hidden_gems[{i}]", 12, 160, errors=errors)

        poems = s_data.get("on_site_poems")
        if not isinstance(poems, list) or not (1 <= len(poems) <= 4):
            errors.append(f"{s_ctx}.on_site_poems: 需包含 1 到 4 条原址诗词/名篇")
        else:
            for i, p in enumerate(poems):
                p_ctx = f"{s_ctx}.on_site_poems[{i}]"
                if not isinstance(p, dict):
                    errors.append(f"{p_ctx}: 必须为对象")
                    continue
                eid = p.get("entity_id")
                if not isinstance(eid, str) or not eid.startswith("work.") or not ENTITY_ID_RE.match(eid):
                    errors.append(f"{p_ctx}.entity_id: 必须是 work.* 格式，实际 '{eid}'")
                elif eid not in kb_map:
                    errors.append(f"{p_ctx}.entity_id: 悬空诗词引用 '{eid}'")
                elif not kb_map[eid].get("poem_text", "").strip():
                    errors.append(f"{p_ctx}.entity_id: '{eid}' 在知识库中缺少 poem_text 原文")
                _check_str(p.get("spot_location"), f"{p_ctx}.spot_location", 2, 40, errors=errors)
                _check_str(p.get("context_note"), f"{p_ctx}.context_note", 15, 200, errors=errors)

        tips = s_data.get("route_and_photo_tips")
        if not isinstance(tips, dict):
            errors.append(f"{s_ctx}.route_and_photo_tips: 必须为对象")
        else:
            _check_str(tips.get("ancient_logic_route"), f"{s_ctx}.route_and_photo_tips.ancient_logic_route", 15, 220, errors=errors)
            _check_str(tips.get("best_photo_moment"), f"{s_ctx}.route_and_photo_tips.best_photo_moment", 15, 180, errors=errors)

        s_cards = s_data.get("cards")
        if not isinstance(s_cards, list) or not (2 <= len(s_cards) <= 10):
            errors.append(f"{s_ctx}.cards: 需包含 2 到 10 张深度卡片")
        else:
            for i, card in enumerate(s_cards):
                validate_card(card, f"{s_ctx}.cards[{i}]", kb_map, seen_card_ids, errors, warnings)
                stats["cards"] += 1

    return stats


def check_kb_urls(kb_map: Dict[str, Dict[str, Any]], warnings: List[str]) -> None:
    for eid, ent in kb_map.items():
        for link in ent.get("links", []):
            url = link.get("url", "")
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}, method="HEAD")
            try:
                with urllib.request.urlopen(req, timeout=6) as resp:
                    if resp.status >= 400:
                        warnings.append(f"[URL状态异常] {eid} -> {url} ({resp.status})")
            except urllib.error.HTTPError as exc:
                if exc.code in (404, 410):
                    warnings.append(f"[URL疑似死链] {eid} -> {url} ({exc.code})")
            except Exception:
                # 国内部分网络无法连通维基百科，跳过超时提示避免误报
                pass


def run_validation(dest_slug: Optional[str] = None, verify_urls: bool = False) -> Tuple[bool, List[str], List[str], Dict[str, Any]]:
    errors: List[str] = []
    warnings: List[str] = []
    kb_map = validate_kb(errors, warnings)

    dest_stats: Dict[str, Dict[str, int]] = {}
    if dest_slug:
        dest_list = [dest_slug]
    elif os.path.isdir(DESTS_DIR):
        dest_list = sorted(
            d for d in os.listdir(DESTS_DIR)
            if os.path.isdir(os.path.join(DESTS_DIR, d)) and not d.startswith(".")
        )
    else:
        dest_list = []

    for slug in dest_list:
        dest_stats[slug] = validate_destination(slug, kb_map, errors, warnings)

    if verify_urls and kb_map:
        check_kb_urls(kb_map, warnings)

    summary = {
        "kb_entities": len(kb_map),
        "destinations": dest_stats,
    }
    return len(errors) == 0, errors, warnings, summary


def main() -> int:
    parser = argparse.ArgumentParser(description="校验旅游搭子知识库与目的地数据")
    parser.add_argument("--dest", help="仅校验指定目的地 slug（例如 changsha）", default=None)
    parser.add_argument("--check-urls", action="store_true", help="联网探测 KB 链接可达性")
    args = parser.parse_args()

    ok, errors, warnings, summary = run_validation(args.dest, args.check_urls)
    print(f"=== 校验统计: KB词条={summary['kb_entities']}, 目的地={summary['destinations']} ===")
    if warnings:
        print(f"\n[警告 {len(warnings)} 条]")
        for w in warnings:
            print(f"  - {w}")
    if errors:
        print(f"\n[错误 {len(errors)} 条]")
        for e in errors:
            print(f"  - {e}")
        return 1
    print("\n校验全部通过（0 错误）。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
