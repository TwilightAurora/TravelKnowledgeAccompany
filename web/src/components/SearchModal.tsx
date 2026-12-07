import React, { useEffect, useRef } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import type { KBEntity, KnowledgeCard } from '../types';
import { ENTITY_TYPE_META } from '../utils';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

export interface SearchCardMatch {
  card: KnowledgeCard;
  sectionTitle: string;
}

interface SearchModalProps {
  open: boolean;
  query: string;
  cityName: string;
  matchedCards: SearchCardMatch[];
  matchedEntities: KBEntity[];
  onQueryChange: (val: string) => void;
  onClose: () => void;
  onSelectEntity: (entityId: string) => void;
  onSelectCard: (card: KnowledgeCard) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  query,
  cityName,
  matchedCards,
  matchedEntities,
  onQueryChange,
  onClose,
  onSelectEntity,
  onSelectCard,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { shouldRender, isVisible } = useAnimatedPresence(open, 220);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  if (!shouldRender) return null;

  const hasQuery = query.trim().length > 0;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col bg-[#F7F4EE] min-[680px]:items-center min-[680px]:justify-start min-[680px]:bg-black/35 min-[680px]:pt-12 min-[680px]:px-4 backdrop-blur-[2px] transition-opacity duration-200 ease-out ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="全局搜索"
        className={`flex h-full w-full flex-col bg-[#F7F4EE] min-[680px]:max-h-[80dvh] min-[680px]:max-w-2xl min-[680px]:rounded-2xl min-[680px]:border min-[680px]:border-[#DFD6C5] min-[680px]:shadow-2xl overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isVisible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 translate-y-3 min-[680px]:scale-[0.98]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Input Row (16px font size prevents iOS Safari auto-zoom) */}
        <div className="pt-safe border-b border-[#E3DAC9] bg-white px-4 py-3 shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A756E]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder={`搜${cityName}卡片、诗词名句或知识库词条...`}
                className="w-full rounded-xl border border-[#DED4C1] bg-[#FAF7F0] py-2.5 pl-9 pr-8 text-base text-[#1E2421] placeholder:text-[#8B948E] focus:border-[#1B4D3E] focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onQueryChange('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6A756E]"
                  aria-label="清空搜索"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-10 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#1B4D3E] hover:bg-[#F3EFE6]"
            >
              取消
            </button>
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto overscroll-contain thin-scrollbar p-4 pb-safe space-y-5">
          {!hasQuery ? (
            <div className="rounded-2xl border border-dashed border-[#D6CBB8] bg-white/60 p-6 text-center space-y-2">
              <p className="text-sm font-medium text-[#3A4740]">
                输入关键词即时检索，断网也能毫秒匹配
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {['杜甫', '歇山顶', '趵突泉', '岳麓书院', '银杏', '辣椒'].map((hot) => (
                  <button
                    key={hot}
                    type="button"
                    onClick={() => onQueryChange(hot)}
                    className="rounded-full border border-[#DED4C1] bg-white px-3 py-1 text-xs font-medium text-[#46514B] hover:border-[#1B4D3E]"
                  >
                    {hot}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {matchedEntities.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#546059]">
                    知识库词条 ({matchedEntities.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matchedEntities.map((ent) => (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectEntity(ent.id);
                        }}
                        className="rounded-xl border border-[#DED4C1] bg-white p-3.5 text-left hover:border-[#1B4D3E]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-[#17201C]">
                            {ent.name}
                          </span>
                          <span className="rounded bg-[#F3EFE6] px-2 py-0.5 text-[11px] text-[#546059]">
                            {ENTITY_TYPE_META[ent.type]} · {ent.era}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-[#46514B]">
                          {ent.one_liner}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[#546059]">
                  {cityName}知识卡片 ({matchedCards.length})
                </h3>
                {matchedCards.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#D6CBB8] bg-white/50 p-6 text-center text-sm text-[#6A756E]">
                    当前城市没有匹配卡片，可以切换城市或尝试其他关键词。
                  </div>
                ) : (
                  matchedCards.map(({ card, sectionTitle }) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectCard(card);
                      }}
                      className="flex w-full items-start justify-between gap-3 rounded-xl border border-[#DED4C1] bg-white p-3.5 text-left hover:border-[#1B4D3E]"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-[#1B4D3E]">
                          {sectionTitle} · {card.sub_category}
                        </div>
                        <div className="mt-0.5 font-serif-editorial font-bold text-sm text-[#17201C]">
                          {card.title}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-[#546059]">
                          {card.hook}
                        </p>
                      </div>
                      <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-[#6A756E]" />
                    </button>
                  ))
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
