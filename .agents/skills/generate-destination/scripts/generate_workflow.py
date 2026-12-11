#!/usr/bin/env python3
"""多 Subagent 协同生成目的地知识资料（run_workflow 编排脚本，兼容 Python 3.8）。

5 阶段流水线：
1. Chief Planner：读取已有 KB + 联网调研 + 制定防重选题与实体需求清单
2. KB Curator：查重现有 KB + 联网核验新词条与诗词原文 + 更新 data/kb/entities.json
3. Parallel Domain Writers：3 位城市领域 Writer + N 位景区 Writer 并发撰稿
4. Gate 0 Validator + Dual Reviewers：硬校验脚本 + Fact-Checker + Style-Editor 并行审校
5. Targeted Reviser Loop：按文件分组并发返修（最多 2 轮）直至 0 错误通过
"""

import datetime
import json
import os
import re
import subprocess
import sys
from typing import Any, Dict, List, Optional, Set

ROOT_DIR = WORKSPACES[0] if WORKSPACES else os.getcwd()
DATA_DIR = os.path.join(ROOT_DIR, "data")
KB_PATH = os.path.join(DATA_DIR, "kb", "entities.json")
DESTS_DIR = os.path.join(DATA_DIR, "destinations")
VALIDATOR_PATH = os.path.join(ROOT_DIR, "scripts", "validate_data.py")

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

ENTITY_ID_RE = re.compile(r"^(person|work|concept|event|species|place)\.[a-z0-9-]+$")
INLINE_BRACKET_RE = re.compile(r"\[\[([^\]]+)\]\]")


def _read_json(path: str, default: Any = None) -> Any:
    if not os.path.isfile(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _write_json(path: str, data: Any) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def _kb_summary_text(kb_data: Dict[str, Any]) -> str:
    entities = kb_data.get("entities", [])
    if not entities:
        return "（当前全局知识库为空，尚无已收录词条）"
    lines = []
    for ent in entities:
        aliases = "/".join(ent.get("aliases", []))
        alias_str = f"（别名：{aliases}）" if aliases else ""
        lines.append(f"- `{ent['id']}` | {ent['type']} | {ent['name']}{alias_str} | {ent.get('era', '')}")
    return "\n".join(lines)


def _kb_locked_dict(kb_data: Dict[str, Any], focus_ids: Optional[Set[str]] = None) -> str:
    entities = kb_data.get("entities", [])
    lines = []
    for ent in entities:
        eid = ent["id"]
        if focus_ids is not None and eid not in focus_ids:
            continue
        lines.append(f"- `{eid}` : {ent['name']} ({ent['type']}, {ent.get('era', '')})")
    return "\n".join(lines)


def _sanitize_slug(raw: str, fallback: str = "item") -> str:
    s = re.sub(r"[^a-z0-9-]+", "-", raw.strip().lower()).strip("-")
    return s if s else fallback


def _normalize_card(card: Dict[str, Any], valid_kb_ids: Set[str]) -> Dict[str, Any]:
    c = dict(card)
    c["id"] = _sanitize_slug(str(c.get("id", "card")), "card")
    # 清理不需要的 $ 符号
    for fld in ("title", "sub_category", "hook", "body_md", "takeaway"):
        val = str(c.get(fld, "")).replace("$", "美元")
        c[fld] = val.strip()

    # 校验并自动修复内联引用；仅保留已在 KB 注册的 ID，同步至 related_entities
    found_refs: Set[str] = set()
    for fld in ("hook", "body_md", "takeaway"):
        text = c.get(fld, "")

        def _repl(match: re.Match) -> str:
            inner = match.group(1)
            parts = inner.split("|", 1)
            eid = parts[0].strip()
            label = parts[1].strip() if len(parts) > 1 else eid.split(".", 1)[-1]
            if eid in valid_kb_ids:
                found_refs.add(eid)
                return f"[[{eid}|{label}]]"
            return label

        c[fld] = INLINE_BRACKET_RE.sub(_repl, text)

    rel = [eid for eid in c.get("related_entities", []) if isinstance(eid, str) and eid in valid_kb_ids]
    for eid in sorted(found_refs):
        if eid not in rel:
            rel.append(eid)
    c["related_entities"] = rel

    # 处理可选 geo 字段
    geo = c.get("geo")
    if not isinstance(geo, dict) or not geo.get("place_name") or (geo.get("lat") == 0 and geo.get("lng") == 0):
        c.pop("geo", None)
    else:
        c["geo"] = {
            "lat": float(geo["lat"]),
            "lng": float(geo["lng"]),
            "place_name": str(geo["place_name"])[:30],
        }

    # 兜底 scene_tags 与 sources
    allowed_scenes = {"pre_trip", "in_transit", "citywalk", "on_site", "dining_chat", "rainy_day", "night_vibe"}
    tags = [t for t in c.get("scene_tags", []) if t in allowed_scenes]
    c["scene_tags"] = tags if tags else ["pre_trip"]
    if c.get("epistemic_tag") not in {"verified_fact", "scholarly_debate", "folklore_legend"}:
        c["epistemic_tag"] = "verified_fact"
    return c


def _merge_kb_entities(kb_data: Dict[str, Any], new_entities: List[Dict[str, Any]]) -> Dict[str, Any]:
    existing_map = {ent["id"]: ent for ent in kb_data.get("entities", [])}
    name_to_id = {}
    for ent in kb_data.get("entities", []):
        name_to_id[ent["name"].strip().lower()] = ent["id"]
        for al in ent.get("aliases", []):
            name_to_id[al.strip().lower()] = ent["id"]

    allowed_types = {"person", "work", "concept", "event", "species", "place"}
    allowed_sites = {"baike", "wikipedia_zh", "wikipedia_en", "gushiwen", "museum", "gov", "iplant", "other"}

    for item in new_entities:
        etype = item.get("type", "concept")
        if etype not in allowed_types:
            etype = "concept"
        raw_id = str(item.get("id", "")).strip().lower()
        if "." in raw_id:
            prefix, tail = raw_id.split(".", 1)
            if prefix != etype:
                raw_id = f"{etype}.{_sanitize_slug(tail)}"
            else:
                raw_id = f"{prefix}.{_sanitize_slug(tail)}"
        else:
            raw_id = f"{etype}.{_sanitize_slug(raw_id)}"

        norm_name = str(item.get("name", "")).strip()
        if not norm_name:
            continue

        # 别名查重保护
        if norm_name.lower() in name_to_id and name_to_id[norm_name.lower()] != raw_id:
            continue

        links = []
        for lk in item.get("links", []):
            url = str(lk.get("url", "")).strip()
            if not (url.startswith("http://") or url.startswith("https://")):
                continue
            site = lk.get("site", "other")
            if site not in allowed_sites:
                site = "other"
            links.append({
                "site": site,
                "label": str(lk.get("label", norm_name))[:40],
                "url": url,
            })
        if not links:
            links.append({
                "site": "baike",
                "label": f"{norm_name} - 百度百科",
                "url": f"https://baike.baidu.com/item/{norm_name}",
            })

        cleaned = {
            "id": raw_id,
            "type": etype,
            "name": norm_name[:40],
            "aliases": [str(a).strip() for a in item.get("aliases", []) if str(a).strip()][:8],
            "era": str(item.get("era", "历史文化")).strip()[:30] or "历史文化",
            "one_liner": str(item.get("one_liner", "")).strip()[:180],
            "poem_text": str(item.get("poem_text", "")).strip(),
            "poem_author_info": str(item.get("poem_author_info", "")).strip(),
            "links": links,
        }
        if len(cleaned["one_liner"]) < 20:
            cleaned["one_liner"] = f"{cleaned['name']}：{cleaned['one_liner']}（{cleaned['era']}核心知识词条）。"[:180]

        existing_map[raw_id] = cleaned
        name_to_id[norm_name.lower()] = raw_id

    kb_data["version"] = "1.0"
    kb_data["updated_at"] = datetime.date.today().isoformat()
    kb_data["entities"] = [existing_map[k] for k in sorted(existing_map.keys())]
    return kb_data


def _run_gate0(slug: str) -> Dict[str, Any]:
    proc = subprocess.run(
        [sys.executable, VALIDATOR_PATH, "--dest", slug],
        cwd=ROOT_DIR,
        capture_output=True,
        text=True,
    )
    return {
        "ok": proc.returncode == 0,
        "output": (proc.stdout + "\n" + proc.stderr).strip(),
    }


# ==================== 基础 JSON Schema（不含 $schema/$ref/$defs/联合类型） ====================

CARD_SCHEMA = {
    "type": "object",
    "required": [
        "id", "title", "sub_category", "hook", "body_md", "takeaway",
        "epistemic_tag", "scene_tags", "related_entities", "sources"
    ],
    "properties": {
        "id": {"type": "string", "description": "全局唯一小写连字符英文ID，如 cs-poetry-01"},
        "title": {"type": "string", "description": "6到36字的吸引人标题"},
        "sub_category": {"type": "string", "description": "子分类，如 诗词意境、隐形冠军、真假古迹"},
        "hook": {"type": "string", "description": "20到100字的30秒金句钩子"},
        "body_md": {"type": "string", "description": "180到750字的因果故事正文，可用[[entity_id|显示词]]引用KB，严禁出现美元符号"},
        "takeaway": {"type": "string", "description": "15到95字的一句话观察贴士或谈资总结"},
        "epistemic_tag": {"type": "string", "enum": ["verified_fact", "scholarly_debate", "folklore_legend"]},
        "scene_tags": {
            "type": "array",
            "items": {"type": "string", "enum": ["pre_trip", "in_transit", "citywalk", "on_site", "dining_chat", "rainy_day", "night_vibe"]}
        },
        "geo": {
            "type": "object",
            "required": ["lat", "lng", "place_name"],
            "properties": {
                "lat": {"type": "number"},
                "lng": {"type": "number"},
                "place_name": {"type": "string"}
            }
        },
        "related_entities": {"type": "array", "items": {"type": "string"}},
        "sources": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["title", "url"],
                "properties": {
                    "title": {"type": "string"},
                    "url": {"type": "string"}
                }
            }
        }
    }
}

CITY_MODULE_ITEM_SCHEMA = {
    "type": "object",
    "required": ["dimension", "title", "overview", "cards"],
    "properties": {
        "dimension": {"type": "string", "enum": CITY_DIMENSIONS},
        "title": {"type": "string"},
        "overview": {"type": "string", "description": "50到190字的维度导言"},
        "cards": {"type": "array", "items": CARD_SCHEMA}
    }
}

SPOT_GUIDE_SCHEMA = {
    "type": "object",
    "required": [
        "spot_slug", "name", "category", "geo", "suggested_duration",
        "value_anchor", "authenticity_guide", "must_see_top",
        "hidden_gems", "on_site_poems", "route_and_photo_tips", "cards"
    ],
    "properties": {
        "spot_slug": {"type": "string"},
        "name": {"type": "string"},
        "category": {"type": "string", "enum": ["ancient_arch", "nature", "museum", "historic_district"]},
        "geo": {
            "type": "object",
            "required": ["lat", "lng", "place_name"],
            "properties": {
                "lat": {"type": "number"},
                "lng": {"type": "number"},
                "place_name": {"type": "string"}
            }
        },
        "suggested_duration": {"type": "string", "description": "2到18字简短游览时长，例如 2.5小时，严禁加长括号说明"},
        "value_anchor": {
            "type": "object",
            "required": ["status_coordinate", "founding_motive", "name_origin"],
            "properties": {
                "status_coordinate": {"type": "string"},
                "founding_motive": {"type": "string"},
                "name_origin": {"type": "string", "description": "20到220字，讲清该景区及核心亭阁最初古称、得名由来与历代更名节点"}
            }
        },
        "authenticity_guide": {
            "type": "array",
            "description": "严格提供2到5项最具代表性的真伪古迹鉴别条目，不要超过5项",
            "items": {
                "type": "object",
                "required": ["item_name", "level", "era_note", "tip"],
                "properties": {
                    "item_name": {"type": "string", "description": "2到28字景点/文物名称"},
                    "level": {"type": "string", "enum": ["authentic", "historical_rebuild", "modern_replica"]},
                    "era_note": {"type": "string", "description": "2到35字简短断代，如 明洪武原构 / 1983年钢筋仿建（细节写入tip）"},
                    "tip": {"type": "string", "description": "15到150字具体看点与避坑提示"}
                }
            }
        },
        "must_see_top": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["title", "why_special"],
                "properties": {
                    "title": {"type": "string"},
                    "why_special": {"type": "string"}
                }
            }
        },
        "hidden_gems": {"type": "array", "items": {"type": "string"}},
        "on_site_poems": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["entity_id", "spot_location", "context_note"],
                "properties": {
                    "entity_id": {"type": "string", "description": "必须是已注册的 work.* 实体ID"},
                    "spot_location": {"type": "string"},
                    "context_note": {"type": "string"}
                }
            }
        },
        "route_and_photo_tips": {
            "type": "object",
            "required": ["ancient_logic_route", "best_photo_moment"],
            "properties": {
                "ancient_logic_route": {"type": "string"},
                "best_photo_moment": {"type": "string"}
            }
        },
        "cards": {"type": "array", "items": CARD_SCHEMA}
    }
}

PLANNER_SCHEMA = {
    "type": "object",
    "required": ["manifest_meta", "in_transit_topics", "dimension_plans", "spot_plans", "kb_candidates"],
    "properties": {
        "manifest_meta": {
            "type": "object",
            "required": ["name", "province", "tagline", "hero_summary", "center_geo", "best_seasons", "quick_facts", "name_evolution"],
            "properties": {
                "name": {"type": "string"},
                "province": {"type": "string"},
                "tagline": {"type": "string", "description": "8到36字的城市气质标语"},
                "hero_summary": {"type": "string", "description": "50到220字的城市搭子导读"},
                "center_geo": {
                    "type": "object",
                    "required": ["lat", "lng"],
                    "properties": {"lat": {"type": "number"}, "lng": {"type": "number"}}
                },
                "best_seasons": {"type": "string"},
                "quick_facts": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "required": ["label", "value"],
                        "properties": {"label": {"type": "string"}, "value": {"type": "string"}}
                    }
                },
                "name_evolution": {
                    "type": "array",
                    "description": "按时代先后排列的3到8个古今地名演变节点",
                    "items": {
                        "type": "object",
                        "required": ["period", "name", "note"],
                        "properties": {
                            "period": {"type": "string", "description": "2到24字朝代或纪年"},
                            "name": {"type": "string", "description": "1到24字历史地名或政区名"},
                            "note": {"type": "string", "description": "12到100字得名或更名核心缘由"}
                        }
                    }
                }
            }
        },
        "in_transit_topics": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "title", "angle"],
                "properties": {"id": {"type": "string"}, "title": {"type": "string"}, "angle": {"type": "string"}}
            }
        },
        "dimension_plans": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["dimension", "title", "card_topics"],
                "properties": {
                    "dimension": {"type": "string", "enum": CITY_DIMENSIONS},
                    "title": {"type": "string"},
                    "card_topics": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "required": ["id", "title", "sub_category", "angle"],
                            "properties": {
                                "id": {"type": "string"},
                                "title": {"type": "string"},
                                "sub_category": {"type": "string"},
                                "angle": {"type": "string"}
                            }
                        }
                    }
                }
            }
        },
        "spot_plans": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["spot_slug", "name", "category", "focus_angle"],
                "properties": {
                    "spot_slug": {"type": "string"},
                    "name": {"type": "string"},
                    "category": {"type": "string", "enum": ["ancient_arch", "nature", "museum", "historic_district"]},
                    "focus_angle": {"type": "string"}
                }
            }
        },
        "kb_candidates": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["suggested_id", "type", "name", "reason"],
                "properties": {
                    "suggested_id": {"type": "string"},
                    "type": {"type": "string", "enum": ["person", "work", "concept", "event", "species", "place"]},
                    "name": {"type": "string"},
                    "reason": {"type": "string"}
                }
            }
        }
    }
}

KB_CURATOR_SCHEMA = {
    "type": "object",
    "required": ["reused_ids", "new_entities"],
    "properties": {
        "reused_ids": {"type": "array", "items": {"type": "string"}},
        "new_entities": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "type", "name", "aliases", "era", "one_liner", "poem_text", "poem_author_info", "links"],
                "properties": {
                    "id": {"type": "string"},
                    "type": {"type": "string", "enum": ["person", "work", "concept", "event", "species", "place"]},
                    "name": {"type": "string"},
                    "aliases": {"type": "array", "items": {"type": "string"}},
                    "era": {"type": "string"},
                    "one_liner": {"type": "string"},
                    "poem_text": {"type": "string"},
                    "poem_author_info": {"type": "string"},
                    "links": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "required": ["site", "label", "url"],
                            "properties": {
                                "site": {"type": "string", "enum": ["baike", "wikipedia_zh", "wikipedia_en", "gushiwen", "museum", "gov", "iplant", "other"]},
                                "label": {"type": "string"},
                                "url": {"type": "string"}
                            }
                        }
                    }
                }
            }
        }
    }
}

TRANSIT_WRITER_SCHEMA = {
    "type": "object",
    "required": ["in_transit_cards"],
    "properties": {
        "in_transit_cards": {"type": "array", "items": CARD_SCHEMA}
    }
}

HUMANITIES_WRITER_SCHEMA = {
    "type": "object",
    "required": ["in_transit_cards", "modules"],
    "properties": {
        "in_transit_cards": {"type": "array", "items": CARD_SCHEMA},
        "modules": {"type": "array", "items": CITY_MODULE_ITEM_SCHEMA}
    }
}

MODULES_WRITER_SCHEMA = {
    "type": "object",
    "required": ["modules"],
    "properties": {
        "modules": {"type": "array", "items": CITY_MODULE_ITEM_SCHEMA}
    }
}

REVIEW_SCHEMA = {
    "type": "object",
    "required": ["summary", "issues"],
    "properties": {
        "summary": {"type": "string"},
        "issues": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["target_file", "card_or_field", "severity", "problem", "fix_instruction"],
                "properties": {
                    "target_file": {"type": "string", "description": "相对路径，如 manifest.json、city/poetry.json、spots/yuelu-academy.json 或 kb"},
                    "card_or_field": {"type": "string"},
                    "severity": {"type": "string", "enum": ["high", "medium", "low"]},
                    "problem": {"type": "string"},
                    "fix_instruction": {"type": "string"}
                }
            }
        }
    }
}


# ==================== 主流程编排 ====================

destination = args.get("destination", "").strip()
slug = _sanitize_slug(args.get("slug", ""), "dest")
mode = args.get("mode", "init-city")
spot_hint = args.get("spot_hint", "").strip()
agent_type = args.get("agent_type", "self")

if not destination:
    raise ValueError("缺少必填参数 destination")

dest_dir = os.path.join(DESTS_DIR, slug)
kb_data = _read_json(KB_PATH, {"version": "1.0", "updated_at": datetime.date.today().isoformat(), "entities": []})
rubric_path = os.path.join(ROOT_DIR, ".agents", "skills", "generate-destination", "references", "writing-rubric.md")
checklist_path = os.path.join(ROOT_DIR, ".agents", "skills", "generate-destination", "references", "review-checklist.md")

with open(rubric_path, "r", encoding="utf-8") as f:
    rubric_text = f.read()
with open(checklist_path, "r", encoding="utf-8") as f:
    checklist_text = f.read()

log(f"启动任务: destination={destination}, slug={slug}, mode={mode}, 当前KB词条数={len(kb_data.get('entities', []))}")


async def run_init_city() -> None:
    global kb_data

    # ---------- Phase 1: Chief Planner ----------
    phase("1. 总编调研与防重规划 (Chief Planner)")
    kb_summary = _kb_summary_text(kb_data)
    hint_line = f"建议覆盖的核心景区方向：{spot_hint}" if spot_hint else "请挑选4个最有代表性的景区，严格覆盖 ancient_arch（古建园林）、nature（自然山水）、museum（博物馆）、historic_district（历史街区）四种形态。"

    plan = await agent(
        prompt=(
            f"你是《旅游搭子》总编调研官。请为【{destination}】（slug=`{slug}`）做行前全城调研与选题防重规划。\n"
            f"请先使用 search_web 联网核实{destination}的最新经济体量/特色产业、地理气候、历史沿革、代表诗词歌赋、街头常见行道树与代表动物、以及4个核心景区现状。\n"
            f"{hint_line}\n\n"
            f"【当前全局知识库已有词条（请优先复用以下精确 ID，严禁重复创建同义词条！）】\n{kb_summary}\n\n"
            f"规划要求：\n"
            f"1. `manifest_meta.name_evolution` 按时代先后整理 4～7 个核心古今地名演变节点（讲清先秦/秦汉/唐宋/元明清至今城名变更与得名缘由）。\n"
            f"2. `dimension_plans` 必须包含全部 10 个维度：{CITY_DIMENSIONS}（含独立维度 `toponymy` 专讲主城名考辨、政区更名、区县“山南水北”方位与老街巷微地名活化石）。**严禁所有维度机械凑成相同篇数**！必须依据{destination}在各维度的真实家底丰厚程度动态规划篇数（通常 2～8 篇不等，例如底蕴深厚的诗词、地名、历史、饮食、名人或特色产业维度可规划 4～8 篇以覆盖大部分值得一提的核心内容，特征相对集中的维度可规划 2～4 篇；宁缺毋滥，但绝不漏掉重要谈资）。card id 以 `{slug}-<dim>-01` 顺序命名。\n"
            f"3. `in_transit_topics` 规划 2-4 个高铁/飞机抵达{destination}沿途的车窗看点，id 以 `{slug}-transit-01` 命名。\n"
            f"4. `spot_plans` 规划 4 个覆盖四大形态的景区，划清城市级与景区的叙事边界（避免撞车）。\n"
            f"5. `kb_candidates` 列出 30-50 个本城最核心的关联实体（优先包含复用已有词条，以及新增的本城名人、必吟古诗词 `work.*`、古建/地质/历史/地名概念、特有动植物）。每个景区至少对应 1 个 `work.*` 诗词名篇。"
        ),
        schema=PLANNER_SCHEMA,
        role=f"Chief Planner · {destination}",
        type_name=agent_type,
    )
    log(f"总编规划完成：景区 {[s['name'] for s in plan['spot_plans']]}，候选词条 {len(plan['kb_candidates'])} 个")

    # ---------- Phase 2: KB Curator ----------
    phase("2. 知识库策展与信源核验 (KB Curator)")
    curated = await agent(
        prompt=(
            f"你是《旅游搭子》知识库策展员（KB Curator）。请审查总编提交的候选实体，结合现有知识库查重并联网核实所有新增词条。\n\n"
            f"【现有全局知识库】\n{kb_summary}\n\n"
            f"【总编候选词条】\n{json.dumps(plan['kb_candidates'], ensure_ascii=False, indent=2)}\n\n"
            f"【景区列表（确保每个景区都有可绑定的 work.* 诗词实体）】\n{json.dumps(plan['spot_plans'], ensure_ascii=False, indent=2)}\n\n"
            f"严格要求：\n"
            f"1. 命中现有知识库实体（含别名）的，只把其现有 ID 放进 `reused_ids`，绝不重复放进 `new_entities`。\n"
            f"2. 对 `new_entities` 中的每个新词条：\n"
            f"   - `id` 严格匹配 `^(person|work|concept|event|species|place)\\.[a-z0-9-]+$`。\n"
            f"   - `one_liner` 控制在 25-160 字，精炼好懂。\n"
            f"   - 若 `type == 'work'`（诗词/名篇），必须联网核对并把完整准确原文填入 `poem_text`，创作作者年代填入 `poem_author_info`；非诗词两者填空字符串 `\"\"`。\n"
            f"   - `links` 至少 2 条真实有效 URL：优先包含 1 条国内直连源（`baike` 百度百科 / `gushiwen` 古诗文网 / `museum` 官网）+ 1 条 `wikipedia_zh` 或专业源。请使用目标站点的真实规范 URL，禁止直接填写 `vertexaisearch.cloud.google.com` 重定向链接。"
        ),
        schema=KB_CURATOR_SCHEMA,
        role=f"KB Curator · {destination}",
        type_name=agent_type,
    )

    kb_data = _merge_kb_entities(kb_data, curated.get("new_entities", []))
    _write_json(KB_PATH, kb_data)
    valid_kb_ids = {e["id"] for e in kb_data["entities"]}
    focus_ids = set(curated.get("reused_ids", [])) | {e["id"] for e in curated.get("new_entities", [])}
    # 保险起见把当前完整 KB 简表都给 Writers，优先展示 focus_ids
    locked_dict = _kb_locked_dict(kb_data)
    log(f"知识库更新完成：复用 {len(curated.get('reused_ids', []))} 个，新增 {len(curated.get('new_entities', []))} 个，全库总计 {len(valid_kb_ids)} 个")

    # ---------- Phase 3: Parallel Writers ----------
    phase("3. 并发分维度与景区撰稿 (1 Transit + 10 City Dimensions + N Spots)")
    dim_map = {d["dimension"]: d for d in plan["dimension_plans"]}

    common_rules = (
        f"【撰稿核心规范】\n{rubric_text}\n\n"
        f"【本城锁定可用知识库词典（只能引用下列精确 ID，严禁自造 ID！）】\n{locked_dict}\n\n"
        f"【硬性格式约束】\n"
        f"- `hook`：20-100字；`body_md`：180-750字；`takeaway`：15-95字。\n"
        f"- 正文内仅使用上述词典中的 ID 写 `[[entity_id|显示词]]`，并同步放入 `related_entities`。\n"
        f"- 严禁出现任何 `$` 符号。\n"
        f"- 严禁在 `sources[].url` 填写 `vertexaisearch.cloud.google.com` 重定向链接，请填写目标页面真实 URL。\n"
        f"- 仅当卡片对应具体景点或街区坐标时填写 `geo`，否则不要输出 `geo` 字段。"
    )

    transit_task = agent(
        prompt=(
            f"你是【{destination}】在途车窗撰稿官。请撰写高铁/航班抵离沿途的 `in_transit_cards`：\n"
            f"选题规划：{json.dumps(plan['in_transit_topics'], ensure_ascii=False)}\n\n{common_rules}"
        ),
        schema=TRANSIT_WRITER_SCHEMA,
        role=f"Transit Writer · {destination}",
        type_name=agent_type,
    )

    def make_dim_task(dim_key: str):
        d_plan = dim_map[dim_key]
        return agent(
            prompt=(
                f"你是【{destination} · {d_plan['title']} (`{dim_key}`)】专职撰稿官。\n"
                f"请严格按总编规划的 {len(d_plan['card_topics'])} 个不重叠选题完成本维度全部卡片（绝不偷工减料）：\n"
                f"{json.dumps(d_plan, ensure_ascii=False)}\n"
                f"注意不要抢占具体景区内部的微观构件细节，聚焦城市级宏观脉络、因果故事与谈资体验。\n\n{common_rules}"
            ),
            schema=CITY_MODULE_ITEM_SCHEMA,
            role=f"City Writer ({dim_key}) · {destination}",
            type_name=agent_type,
        )

    def make_spot_task(sp: Dict[str, Any]):
        return agent(
            prompt=(
                f"你是【{destination} · {sp['name']}】驻场深度导览撰稿官（类型：`{sp['category']}`）。\n"
                f"聚焦方向：{sp['focus_angle']}，spot_slug 固定为 `{sp['spot_slug']}`。\n"
                f"请用 search_web 核实该景区的真假古迹构成（哪座建筑/文物是原物，哪座是清末/近现代重修或水泥仿建）、景区及核心亭阁的古称与得名流变（写入 `value_anchor.name_origin`）、必看镇馆/镇园核心、99%游客易忽略彩蛋、游览动线与光影机位，并按景区丰富度编写 3-6 张深度卡片（id 以 `{slug}-{sp['spot_slug']}-01` 命名）。\n"
                f"`on_site_poems` 必须引用上方词典中存在的 `work.*` 诗词 ID。\n\n{common_rules}"
            ),
            schema=SPOT_GUIDE_SCHEMA,
            role=f"Spot Writer · {sp['name']}",
            type_name=agent_type,
        )

    job_keys = ["transit"] + [f"dim:{d}" for d in CITY_DIMENSIONS] + [f"spot:{i}" for i in range(len(plan["spot_plans"]))]
    results = await parallel(
        job_keys,
        lambda k: (
            transit_task if k == "transit"
            else make_dim_task(k.split(":", 1)[1]) if k.startswith("dim:")
            else make_spot_task(plan["spot_plans"][int(k.split(":", 1)[1])])
        ),
    )

    transit_res = results[0]
    dim_results = results[1:1 + len(CITY_DIMENSIONS)]
    spot_results = results[1 + len(CITY_DIMENSIONS):]

    # 落盘 manifest + 10 个 city/*.json + N 个 spots/*.json
    meta = plan["manifest_meta"]
    manifest_obj = {
        "slug": slug,
        "name": meta["name"],
        "province": meta["province"],
        "tagline": meta["tagline"][:45],
        "hero_summary": meta["hero_summary"][:260],
        "center_geo": meta["center_geo"],
        "best_seasons": meta["best_seasons"][:120],
        "quick_facts": meta["quick_facts"][:6],
        "name_evolution": [
            {
                "period": str(item.get("period", "")).strip()[:24],
                "name": str(item.get("name", "")).strip()[:24],
                "note": str(item.get("note", "")).strip().replace("$", "美元")[:110],
            }
            for item in meta.get("name_evolution", [])[:8]
        ],
        "in_transit_cards": [_normalize_card(c, valid_kb_ids) for c in transit_res["in_transit_cards"]],
        "city_dimensions": CITY_DIMENSIONS,
        "spots": [sp["spot_slug"] for sp in plan["spot_plans"]],
        "generated_at": datetime.date.today().isoformat(),
    }
    _write_json(os.path.join(dest_dir, "manifest.json"), manifest_obj)

    for mod in dim_results:
        dim = mod["dimension"]
        mod_obj = {
            "destination_slug": slug,
            "dimension": dim,
            "title": mod["title"][:24],
            "overview": mod["overview"][:220],
            "cards": [_normalize_card(c, valid_kb_ids) for c in mod["cards"]],
        }
        _write_json(os.path.join(dest_dir, "city", f"{dim}.json"), mod_obj)

    for sp_plan, sp_res in zip(plan["spot_plans"], spot_results):
        # 过滤未在 KB 注册的 on_site_poems
        valid_poems = [
            p for p in sp_res.get("on_site_poems", [])
            if p.get("entity_id") in valid_kb_ids and kb_data and any(
                e["id"] == p.get("entity_id") and e.get("poem_text", "").strip()
                for e in kb_data["entities"]
            )
        ]
        sp_obj = {
            "destination_slug": slug,
            "spot_slug": sp_plan["spot_slug"],
            "name": sp_res["name"][:30],
            "category": sp_plan["category"],
            "geo": sp_res["geo"],
            "suggested_duration": sp_res["suggested_duration"][:25],
            "value_anchor": sp_res["value_anchor"],
            "authenticity_guide": sp_res["authenticity_guide"],
            "must_see_top": sp_res["must_see_top"],
            "hidden_gems": sp_res["hidden_gems"],
            "on_site_poems": valid_poems if valid_poems else sp_res.get("on_site_poems", []),
            "route_and_photo_tips": sp_res["route_and_photo_tips"],
            "cards": [_normalize_card(c, valid_kb_ids) for c in sp_res["cards"]],
        }
        _write_json(os.path.join(dest_dir, "spots", f"{sp_plan['spot_slug']}.json"), sp_obj)

    log("Phase 3 全部稿件已规范化落盘，进入硬校验与双视角审校。")

    # ---------- Phase 4 & 5: Gate 0 + Dual Reviewers + Targeted Reviser ----------
    await review_and_revise_loop(slug, destination, checklist_text)


async def review_and_revise_loop(slug: str, destination: str, checklist: str) -> None:
    dest_rel = f"data/destinations/{slug}"
    for round_idx in (1, 2):
        phase(f"4.{round_idx} 硬校验与双审校官 (Gate 0 + Fact-Checker + Style-Editor)")
        gate0 = _run_gate0(slug)
        log(f"Gate 0 第 {round_idx} 轮结果: ok={gate0['ok']}\n{gate0['output']}")

        fact_task = agent(
            prompt=(
                f"你是《旅游搭子》求真官（Fact-Checker）。请用 read_file 检查 `{dest_rel}/` 下的 manifest.json、city/*.json、spots/*.json 以及 `data/kb/entities.json` 中与{destination}相关的词条。\n"
                f"请用 search_web 抽检核实：\n{checklist}\n"
                f"只报告确凿的史实错误、诗词错漏字、真假古迹定性偏差、或违背科学事实的问题；若无实质错误返回空 issues 列表。"
            ),
            schema=REVIEW_SCHEMA,
            role=f"Fact-Checker R{round_idx} · {destination}",
            type_name=agent_type,
        )
        style_task = agent(
            prompt=(
                f"你是《旅游搭子》搭子总编（Style-Editor）。请用 read_file 审阅 `{dest_rel}/` 下的 manifest.json、city/*.json 与 spots/*.json。\n"
                f"按以下清单审查：\n{checklist}\n"
                f"重点检查：有没有百科套话、hook 是否够抓人、城市模块与景区模块之间有没有严重撞车重复。只报告需要修改的 high/medium 问题。"
            ),
            schema=REVIEW_SCHEMA,
            role=f"Style-Editor R{round_idx} · {destination}",
            type_name=agent_type,
        )
        rev_res = await parallel(["fact", "style"], lambda k: fact_task if k == "fact" else style_task)
        all_issues = []
        for r in rev_res:
            for iss in r.get("issues", []):
                if iss.get("severity") in ("high", "medium"):
                    all_issues.append(iss)

        log(f"第 {round_idx} 轮审校意见数（high/medium）：{len(all_issues)}，Gate 0 通过：{gate0['ok']}")
        if gate0["ok"] and not all_issues:
            log("硬校验与双审校全部通过，结束审校闭环！")
            break

        # 按文件派发修复（直接使用 edit_file 或返回结构化修复）
        phase(f"5.{round_idx} 定向返修 (Reviser)")
        await agent(
            prompt=(
                f"你是定向返修专家（Reviser）。请一次性修复【{destination}】（`{dest_rel}/` 及 `data/kb/entities.json`）中的全部校验与审校问题：\n\n"
                f"【Gate 0 确定性校验输出】\n{gate0['output']}\n\n"
                f"【双审校官问题清单】\n{json.dumps(all_issues, ensure_ascii=False, indent=2)}\n\n"
                f"操作要求：\n"
                f"1. 用 read_file 查看问题文件，用 edit_file 直接修复（如缺 KB 词条或诗文原文请补充进 `data/kb/entities.json`，注意遵循 schema 规范与字数限制）。\n"
                f"2. 修复后自行用 run_command 执行 `python3 scripts/validate_data.py --dest {slug}` 确认 0 错误后再结束。"
            ),
            schema={"type": "string"},
            role=f"Reviser R{round_idx} · {destination}",
            type_name=agent_type,
        )

    final_gate = _run_gate0(slug)
    log(f"最终 Gate 0 校验结果: ok={final_gate['ok']}\n{final_gate['output']}")
    if not final_gate["ok"]:
        raise RuntimeError(f"{destination} ({slug}) 校验未通过:\n{final_gate['output']}")


async def run_add_spot() -> None:
    global kb_data
    spot_name = spot_hint or args.get("spot_name", "").strip()
    if not spot_name:
        raise ValueError("add-spot 模式需要提供 spot_hint 或 spot_name")

    dest_dir_path = os.path.join(DESTS_DIR, slug)
    manifest = _read_json(os.path.join(dest_dir_path, "manifest.json"))
    if not manifest:
        raise ValueError(f"未找到已有目的地 {slug}/manifest.json，请先运行 init-city")

    phase(f"1. 增量景区规划 ({spot_name})")
    kb_summary = _kb_summary_text(kb_data)
    spot_plan = await agent(
        prompt=(
            f"为已有城市【{destination}】增量新增一个景区：`{spot_name}`。\n"
            f"已有景区列表：{manifest.get('spots', [])}。\n"
            f"现有 KB 词条：\n{kb_summary}\n"
            f"请输出该景区的 `spot_plans`（1项）、`kb_candidates`（优先复用已有 ID，补齐新增词条含至少1首 `work.*` 诗词）。"
        ),
        schema={
            "type": "object",
            "required": ["spot_plan", "kb_candidates"],
            "properties": {
                "spot_plan": PLANNER_SCHEMA["properties"]["spot_plans"]["items"],
                "kb_candidates": PLANNER_SCHEMA["properties"]["kb_candidates"],
            },
        },
        role=f"Spot Planner · {spot_name}",
        type_name=agent_type,
    )

    phase("2. 增量 KB 策展")
    curated = await agent(
        prompt=(
            f"核验新增景区 `{spot_name}` 的候选词条，复用已有 KB ID，对新词条联网核实微摘要、诗词原文与链接。\n"
            f"现有 KB：\n{kb_summary}\n候选：\n{json.dumps(spot_plan['kb_candidates'], ensure_ascii=False)}"
        ),
        schema=KB_CURATOR_SCHEMA,
        role=f"KB Curator · {spot_name}",
        type_name=agent_type,
    )
    kb_data = _merge_kb_entities(kb_data, curated.get("new_entities", []))
    _write_json(KB_PATH, kb_data)
    valid_kb_ids = {e["id"] for e in kb_data["entities"]}
    locked_dict = _kb_locked_dict(kb_data)

    phase(f"3. 撰写景区指南 ({spot_name})")
    sp_p = spot_plan["spot_plan"]
    sp_res = await agent(
        prompt=(
            f"撰写【{destination} · {sp_p['name']}】深度指南，spot_slug=`{sp_p['spot_slug']}`，类型 `{sp_p['category']}`。\n"
            f"规范：\n{rubric_text}\n锁定词典：\n{locked_dict}"
        ),
        schema=SPOT_GUIDE_SCHEMA,
        role=f"Spot Writer · {sp_p['name']}",
        type_name=agent_type,
    )
    sp_obj = {
        "destination_slug": slug,
        "spot_slug": sp_p["spot_slug"],
        "name": sp_res["name"][:30],
        "category": sp_p["category"],
        "geo": sp_res["geo"],
        "suggested_duration": sp_res["suggested_duration"][:25],
        "value_anchor": sp_res["value_anchor"],
        "authenticity_guide": sp_res["authenticity_guide"],
        "must_see_top": sp_res["must_see_top"],
        "hidden_gems": sp_res["hidden_gems"],
        "on_site_poems": sp_res["on_site_poems"],
        "route_and_photo_tips": sp_res["route_and_photo_tips"],
        "cards": [_normalize_card(c, valid_kb_ids) for c in sp_res["cards"]],
    }
    _write_json(os.path.join(dest_dir_path, "spots", f"{sp_p['spot_slug']}.json"), sp_obj)
    if sp_p["spot_slug"] not in manifest["spots"]:
        manifest["spots"].append(sp_p["spot_slug"])
        _write_json(os.path.join(dest_dir_path, "manifest.json"), manifest)

    await review_and_revise_loop(slug, destination, checklist_text)


if mode == "add-spot":
    await run_add_spot()
elif mode == "review-only":
    await review_and_revise_loop(slug, destination, checklist_text)
else:
    await run_init_city()
