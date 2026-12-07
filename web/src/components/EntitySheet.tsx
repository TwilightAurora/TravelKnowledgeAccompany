import React, { useRef } from 'react';
import { ArrowUpRight, BookOpen, Compass, ExternalLink, ScrollText, X } from 'lucide-react';
import type { BacklinkItem, KBEntity } from '../types';
import { ENTITY_TYPE_META } from '../utils';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

interface EntityDetailPanelProps {
  entity: KBEntity;
  backlinks: BacklinkItem[];
  onJumpToBacklink: (item: BacklinkItem) => void;
  onClose?: () => void;
  inline?: boolean;
}

export const EntityDetailPanel: React.FC<EntityDetailPanelProps> = ({
  entity,
  backlinks,
  onJumpToBacklink,
  onClose,
  inline = false,
}) => {
  const uniqueDestNames = Array.from(new Set(backlinks.map((b) => b.dest_name)));

  return (
    <div className="flex h-full flex-col">
      {/* Drag indicator on mobile sheet */}
      {!inline && (
        <div className="min-[680px]:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="h-1 w-10 rounded-full bg-[#D6CBB8]" />
        </div>
      )}

      {/* Sticky Header */}
      <div
        className={`flex items-start justify-between gap-3 border-b border-[#E7DEC9] px-5 py-3.5 shrink-0 ${
          inline ? 'bg-white rounded-t-2xl' : 'bg-[#FAF7F0]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#1B4D3E] px-2.5 py-0.5 text-xs font-medium text-white">
              <BookOpen className="h-3 w-3" />
              {ENTITY_TYPE_META[entity.type]}
            </span>
            <span className="rounded-full bg-[#EAE2D3] px-2.5 py-0.5 text-xs font-medium text-[#46514B]">
              {entity.era}
            </span>
            {uniqueDestNames.length >= 2 && (
              <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                跨{uniqueDestNames.length}城共享词条
              </span>
            )}
          </div>
          <h2 className="mt-2 font-serif-editorial text-xl sm:text-2xl font-bold text-[#17201C] break-words">
            {entity.name}
          </h2>
          {entity.aliases.length > 0 && (
            <p className="mt-0.5 text-xs text-[#6A756E]">
              别称 / 相关：{entity.aliases.join(' · ')}
            </p>
          )}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EAE2D3]/80 text-[#46514B] hover:bg-[#DFD6C5] active:scale-95"
            aria-label="关闭知识卡片"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Body */}
      <div
        className={`flex-1 overflow-y-auto overscroll-contain thin-scrollbar px-5 py-4 space-y-4 ${
          inline ? 'bg-white rounded-b-2xl' : 'pb-safe pb-6'
        }`}
      >
        <div className="rounded-xl bg-[#FAF7F0] border border-[#E6DEC8] p-4 text-[15px] leading-relaxed text-[#25302B]">
          {entity.one_liner}
        </div>

        {entity.poem_text && (
          <div className="rounded-xl bg-[#F3ECE0] border border-[#DECFAF] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8A4B08]">
              <ScrollText className="h-3.5 w-3.5" />
              <span>诗词名篇原文</span>
            </div>
            {entity.poem_author_info && (
              <div className="mt-1 text-xs text-[#6A5A42]">{entity.poem_author_info}</div>
            )}
            <pre className="mt-2.5 whitespace-pre-wrap font-serif-editorial text-[16px] leading-8 text-[#1E2421]">
              {entity.poem_text}
            </pre>
          </div>
        )}

        {backlinks.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#546059]">
              <Compass className="h-3.5 w-3.5 text-[#1B4D3E]" />
              <span>旅途足迹关联（在以下城市与景区中被提及）</span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2">
              {backlinks.map((bl, idx) => (
                <button
                  key={`${bl.dest_slug}-${bl.card_id}-${idx}`}
                  type="button"
                  onClick={() => onJumpToBacklink(bl)}
                  className="flex items-center justify-between rounded-xl border border-[#E4DAC8] bg-white px-3.5 py-2.5 text-left transition hover:border-[#1B4D3E] hover:bg-emerald-50/30 active:bg-emerald-50"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#1B4D3E]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#1B4D3E]">
                        {bl.dest_name}
                      </span>
                      <span className="text-xs font-medium text-[#46514B] truncate">
                        {bl.section_title}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-sm text-[#17201C]">
                      {bl.card_title}
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#6A756E]" />
                </button>
              ))}
            </div>
          </div>
        )}

        {entity.links.length > 0 && (
          <div className="pb-2">
            <div className="text-xs font-semibold text-[#546059]">延伸百科与权威信源</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {entity.links.map((lk, idx) => (
                <a
                  key={idx}
                  href={lk.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#D4C8B3] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1B4D3E] transition hover:bg-[#1B4D3E] hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{lk.label}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface EntitySheetProps {
  entity: KBEntity | null;
  backlinks: BacklinkItem[];
  onClose: () => void;
  onJumpToBacklink: (item: BacklinkItem) => void;
}

export const EntitySheet: React.FC<EntitySheetProps> = ({
  entity,
  backlinks,
  onClose,
  onJumpToBacklink,
}) => {
  const { shouldRender, isVisible } = useAnimatedPresence(Boolean(entity), 280);
  const lastEntityRef = useRef<KBEntity | null>(null);
  const lastBacklinksRef = useRef<BacklinkItem[]>([]);

  if (entity) {
    lastEntityRef.current = entity;
    lastBacklinksRef.current = backlinks;
  }

  const displayEntity = entity || lastEntityRef.current;
  const displayBacklinks = entity ? backlinks : lastBacklinksRef.current;

  if (!shouldRender || !displayEntity) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/45 min-[680px]:items-stretch min-[680px]:justify-end min-[680px]:bg-black/20 backdrop-blur-[1px] transition-opacity duration-250 ease-out ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={displayEntity.name}
        className={`w-full max-h-[84dvh] rounded-t-3xl bg-[#FAF7F0] border-t border-[#DFD6C5] shadow-2xl overflow-hidden flex flex-col will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] min-[680px]:h-dvh min-[680px]:max-h-none min-[680px]:w-[360px] lg:w-[400px] min-[680px]:max-w-[48vw] min-[680px]:rounded-none min-[680px]:border-t-0 min-[680px]:border-l ${
          isVisible
            ? 'translate-y-0 min-[680px]:translate-x-0'
            : 'translate-y-full min-[680px]:translate-y-0 min-[680px]:translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <EntityDetailPanel
          entity={displayEntity}
          backlinks={displayBacklinks}
          onJumpToBacklink={onJumpToBacklink}
          onClose={onClose}
        />
      </div>
    </div>
  );
};
