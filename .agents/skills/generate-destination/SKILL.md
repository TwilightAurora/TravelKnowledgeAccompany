---
name: generate-destination
description: >-
  Use this skill when the user provides a travel destination (city or scenic spot)
  and asks to generate or incrementally add structured travel knowledge data
  conforming to the TravelKnowledgeAccompany schemas using a multi-agent workflow
  (Chief Planner, KB Curator, Parallel Writers, Gate-0 Validator, Fact-Checker,
  Style-Editor, and Revisers).
---

# Generate Destination (`generate-destination`)

将一座城市或单个景区，通过 **5 阶段多 Subagent 协同流水线** 转化为符合 `schemas/` 协议的“旅游搭子”行前数据包，并同步更新共享轻量知识库与静态 Web 数据包。

## 支持模式

1. **`init-city`（整城初始化）**：为新城市生成 `manifest.json`（含古今地名演变时间轴与在途车窗看点）、10 大城市维度 `city/*.json`（含地名由来与演变 `toponymy`）、4 个覆盖四大形态（古建园林 / 自然山水 / 博物馆 / 历史街区）的 `spots/*.json`（含景区与亭阁得名流变 `name_origin`），并增量扩充 `data/kb/entities.json`。
2. **`add-spot`（增量追加景区）**：在已有城市基础上追加 1 个新景区/街区 `spots/<spot_slug>.json`，自动查重复用城市已有故事与知识库词条，并更新 `manifest.json`。

## 参考规范

- 撰稿与表达规范：[writing-rubric.md](./references/writing-rubric.md)
- 求真官与总编审校清单：[review-checklist.md](./references/review-checklist.md)
- 底层知识体系总纲：[旅游知识维度体系.md](../../../旅游知识维度体系.md)

## 执行步骤

1. **确定输入参数**：
   - `destination`：目的地中文名（如 `"长沙"`、`"济南"`）
   - `slug`：小写英文连字符标识（如 `"changsha"`、`"jinan"`）
   - `mode`：`"init-city"` 或 `"add-spot"`
   - `spot_hint`（可选）：整城模式下的推荐景区组合，或 `add-spot` 模式下要新增的具体景区名称。
2. **启动多 Agent 协同工作流**：
   使用 `run_workflow` 工具执行脚本 `.agents/skills/generate-destination/scripts/generate_workflow.py`：
   ```python
   run_workflow(
       ScriptPath="/Users/sicongliu/Desktop/TravelKnowledgeAccompany/.agents/skills/generate-destination/scripts/generate_workflow.py",
       Description="Generate travel knowledge data for <destination>",
       Args={
           "destination": "<destination>",
           "slug": "<slug>",
           "mode": "init-city",
           "spot_hint": "..."
       }
   )
   ```
3. **同步知识库回链并验证结果**：
   ```bash
   python3 scripts/sync_kb_links.py
   python3 scripts/validate_data.py --dest <slug>
   ```
4. **编译 Web 静态数据包**：
   全量编译生成 `web/public/data/`（含跨城 `backlinks` 反向索引）：
   ```bash
   python3 scripts/build_web_data.py
   ```
