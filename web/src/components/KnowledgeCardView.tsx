import React, { useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  MapPin,
  Sparkles,
} from 'lucide-react';
import type { KBEntity, KnowledgeCard } from '../types';
import { EPISTEMIC_META, SCENE_META } from '../utils';
import { RichText } from './RichText';

interface KnowledgeCardViewProps {
  card: KnowledgeCard;
  entitiesMap: Record<string, KBEntity>;
  isRead: boolean;
  isFavorite: boolean;
  onToggleRead: (cardId: string) => void;
  onToggleFavorite: (cardId: string) => void;
  onSelectEntity: (entityId: string) => void;
  defaultExpanded?: boolean;
}

export const KnowledgeCardView: React.FC<KnowledgeCardViewProps> = ({
  card,
  entitiesMap,
  isRead,
  isFavorite,
  onToggleRead,
  onToggleFavorite,
  onSelectEntity,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showSources, setShowSources] = useState(false);

  const ep = EPISTEMIC_META[card.epistemic_tag];

  return (
    <article
      id={`card-${card.id}`}
      className={`scroll-mt-16 rounded-2xl border bg-white p-4 sm:p-6 shadow-xs transition ${
        isRead ? 'border-[#E7E0D3]/85 opacity-95' : 'border-[#E0D6C4]'
      }`}
    >
      {/* Clickable Summary Header + Hook */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((prev) => !prev);
          }
        }}
        className="cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4D3E]/40"
      >
        {/* Top metadata row */}
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${ep.className}`}
            >
              {ep.label}
            </span>
            <span className="rounded-full bg-[#F3EFE6] px-2.5 py-0.5 text-[11px] font-medium text-[#546059]">
              {card.sub_category}
            </span>
            {card.geo?.place_name && (
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate max-w-[160px]">{card.geo.place_name}</span>
              </span>
            )}
          </div>

          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onToggleFavorite(card.id)}
              className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl transition ${
                isFavorite
                  ? 'bg-amber-50 text-amber-600'
                  : 'text-[#6A756E] hover:bg-[#F3EFE6] active:bg-[#EAE2D3]'
              }`}
              title={isFavorite ? '取消收藏' : '收藏金句谈资'}
              aria-label="收藏"
            >
              <Bookmark className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onToggleRead(card.id)}
              className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl transition ${
                isRead
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-[#6A756E] hover:bg-[#F3EFE6] active:bg-[#EAE2D3]'
              }`}
              title={isRead ? '标为未读' : '标为已读'}
              aria-label="标记已读"
            >
              <CheckCircle2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Title & 30s Hook */}
        <h3 className="font-serif-editorial text-[17.5px] sm:text-[19px] font-bold leading-snug text-[#17201C]">
          {card.title}
        </h3>

        <div className="mt-2.5 rounded-xl bg-[#FAF7F0] px-3.5 py-3 border-l-4 border-[#1B4D3E]">
          <div className="mb-1 text-[11px] font-semibold tracking-wider text-[#1B4D3E] uppercase">
            30秒搭子钩子
          </div>
          <RichText
            text={card.hook}
            entitiesMap={entitiesMap}
            onSelectEntity={onSelectEntity}
            compact
          />
        </div>
      </div>

      {/* Expand / Collapse Footer */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {card.scene_tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-500"
            >
              #{SCENE_META[tag]}
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-[#1B4D3E]/10 px-3 py-1 text-xs font-semibold text-[#1B4D3E] transition hover:bg-[#1B4D3E]/20 active:scale-[0.98]"
        >
          <span>{expanded ? '收起故事' : '展开因果故事'}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              expanded ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>
      </div>

      {/* Smooth Progressive Expand / Collapse Story Body */}
      <div
        aria-hidden={!expanded}
        className={`grid transition-[grid-template-rows,opacity,margin,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded
            ? 'mt-4 grid-rows-[1fr] opacity-100 visible'
            : 'mt-0 grid-rows-[0fr] opacity-0 invisible pointer-events-none'
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-t border-[#EFE9DC] pt-4 space-y-4">
            <RichText
              text={card.body_md}
              entitiesMap={entitiesMap}
              onSelectEntity={onSelectEntity}
            />

            <div className="rounded-xl bg-amber-50/75 border border-amber-200/75 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <Sparkles className="h-3.5 w-3.5" />
                <span>搭子划重点</span>
              </div>
              <div className="mt-1 text-sm text-amber-950/90">
                <RichText
                  text={card.takeaway}
                  entitiesMap={entitiesMap}
                  onSelectEntity={onSelectEntity}
                  compact
                />
              </div>
            </div>

            {card.related_entities.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-xs text-[#6A756E]">关联词条：</span>
                {card.related_entities.map((eid) => {
                  const ent = entitiesMap[eid];
                  if (!ent) return null;
                  return (
                    <button
                      key={eid}
                      type="button"
                      onClick={() => onSelectEntity(eid)}
                      className="min-h-8 rounded-full border border-[#D8CEBC] bg-[#FAF7F0] px-3 py-1 text-xs font-medium text-[#3A4740] transition hover:border-[#1B4D3E] hover:text-[#1B4D3E]"
                    >
                      {ent.name}
                    </button>
                  );
                })}
              </div>
            )}

            {card.sources.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowSources((s) => !s)}
                  className="py-1 text-xs text-[#6A756E] underline decoration-dotted underline-offset-4 hover:text-[#1E2421]"
                >
                  {showSources ? '收起参考信源' : `查看参考信源 (${card.sources.length})`}
                </button>
                <div
                  aria-hidden={!showSources}
                  className={`grid transition-[grid-template-rows,opacity,margin,visibility] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    showSources
                      ? 'mt-2 grid-rows-[1fr] opacity-100 visible'
                      : 'mt-0 grid-rows-[0fr] opacity-0 invisible pointer-events-none'
                  }`}
                >
                  <div className="overflow-hidden">
                    <ul className="space-y-1.5">
                      {card.sources.map((src, i) => (
                        <li key={i}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-[#1B4D3E] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span>{src.title}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
