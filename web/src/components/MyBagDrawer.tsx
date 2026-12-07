import React from 'react';
import { Bookmark, CheckCircle2, Trash2, X } from 'lucide-react';
import type { KnowledgeCard } from '../types';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

export interface SavedCardRef {
  destSlug: string;
  destName: string;
  sectionTitle: string;
  card: KnowledgeCard;
}

interface MyBagDrawerProps {
  open: boolean;
  favoriteItems: SavedCardRef[];
  readCount: number;
  totalCardsInCity: number;
  currentCityName: string;
  onClose: () => void;
  onJumpToCard: (item: SavedCardRef) => void;
  onRemoveFavorite: (cardId: string) => void;
}

export const MyBagDrawer: React.FC<MyBagDrawerProps> = ({
  open,
  favoriteItems,
  readCount,
  totalCardsInCity,
  currentCityName,
  onClose,
  onJumpToCard,
  onRemoveFavorite,
}) => {
  const { shouldRender, isVisible } = useAnimatedPresence(open, 280);
  if (!shouldRender) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/45 min-[680px]:items-stretch min-[680px]:justify-end min-[680px]:bg-black/25 backdrop-blur-[1px] transition-opacity duration-250 ease-out ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="我的行囊"
        className={`w-full max-h-[82dvh] rounded-t-3xl bg-[#FAF7F0] border-t border-[#DFD6C5] shadow-2xl flex flex-col overflow-hidden will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] min-[680px]:h-dvh min-[680px]:max-h-none min-[680px]:w-[380px] min-[680px]:max-w-[46vw] min-[680px]:rounded-none min-[680px]:border-t-0 min-[680px]:border-l ${
          isVisible
            ? 'translate-y-0 min-[680px]:translate-x-0'
            : 'translate-y-full min-[680px]:translate-y-0 min-[680px]:translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-[680px]:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="h-1 w-10 rounded-full bg-[#D6CBB8]" />
        </div>

        <div className="flex items-center justify-between border-b border-[#E5DCCA] px-5 py-3.5 shrink-0 bg-[#FAF7F0]">
          <div>
            <h2 className="font-serif-editorial text-xl font-bold text-[#17201C]">
              我的行囊 · 旅途备忘
            </h2>
            <p className="mt-0.5 text-xs text-[#6A756E]">
              离线保存在本机浏览器，断网随时翻看
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAE2D3] text-[#46514B] hover:bg-[#DFD6C5]"
            aria-label="关闭行囊"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain thin-scrollbar p-5 pb-safe space-y-5">
          <div className="rounded-xl bg-white border border-[#E5DCCA] p-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-[#2A312D]">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <span>{currentCityName}已读进度</span>
            </div>
            <span className="font-bold text-[#1B4D3E]">
              {readCount} / {totalCardsInCity} 张
            </span>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#17201C]">
              <Bookmark className="h-4 w-4 text-amber-600" />
              <span>收藏的金句与谈资 ({favoriteItems.length})</span>
            </div>

            {favoriteItems.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-[#D6CBB8] p-6 text-center text-sm text-[#6A756E]">
                还没有收藏卡片。浏览时点击卡片右上角书签，即可把最有意思的谈资放进行囊！
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {favoriteItems.map((item) => (
                  <div
                    key={item.card.id}
                    className="rounded-xl border border-[#E5DCCA] bg-white p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[#1B4D3E]/10 px-2 py-0.5 text-[11px] font-medium text-[#1B4D3E]">
                        {item.destName} · {item.sectionTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveFavorite(item.card.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                        title="移除收藏"
                        aria-label="移除收藏"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToCard(item)}
                      className="mt-2 block w-full text-left"
                    >
                      <div className="font-semibold text-sm text-[#17201C] hover:text-[#1B4D3E]">
                        {item.card.title}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#546059]">
                        {item.card.hook}
                      </p>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
