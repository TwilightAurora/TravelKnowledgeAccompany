import React from 'react';
import {
  Camera,
  Clock,
  Compass,
  Eye,
  Footprints,
  MapPin,
  ScrollText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { KBEntity, SpotGuide } from '../types';
import { AUTH_LEVEL_META, SPOT_CATEGORY_META } from '../utils';
import { KnowledgeCardView } from './KnowledgeCardView';

export const SPOT_SECTIONS = [
  { id: 'spot-sec-auth', label: '真伪鉴别' },
  { id: 'spot-sec-poems', label: '原址诗词' },
  { id: 'spot-sec-highlights', label: '必看&彩蛋' },
  { id: 'spot-sec-route', label: '动线机位' },
  { id: 'spot-sec-cards', label: '深度故事' },
] as const;

interface SpotDetailViewProps {
  spot: SpotGuide;
  distanceKm: number | null;
  entitiesMap: Record<string, KBEntity>;
  readIds: Set<string>;
  favoriteIds: Set<string>;
  onToggleRead: (cardId: string) => void;
  onToggleFavorite: (cardId: string) => void;
  onSelectEntity: (entityId: string) => void;
}

export const SpotDetailView: React.FC<SpotDetailViewProps> = ({
  spot,
  distanceKm,
  entitiesMap,
  readIds,
  favoriteIds,
  onToggleRead,
  onToggleFavorite,
  onSelectEntity,
}) => {
  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Quick Section Elevator */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {SPOT_SECTIONS.map((sec) => {
          if (sec.id === 'spot-sec-poems' && spot.on_site_poems.length === 0) return null;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className="shrink-0 rounded-full border border-[#DED4C1] bg-white px-3 py-1.5 text-xs font-medium text-[#3A4740] transition hover:border-[#1B4D3E] hover:text-[#1B4D3E] active:bg-[#1B4D3E] active:text-white"
            >
              {sec.label}
            </button>
          );
        })}
      </div>

      {/* Spot Header & Value Anchor */}
      <section
        id="spot-sec-anchor"
        className="scroll-mt-16 rounded-2xl border border-[#DED4C1] bg-white p-4 @lg:p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-[#1B4D3E] px-2.5 py-0.5 font-medium text-white">
            {SPOT_CATEGORY_META[spot.category]}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EFE6] px-2.5 py-0.5 text-[#46514B]">
            <Clock className="h-3 w-3" />
            建议游览：{spot.suggested_duration}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-stone-600">
            <MapPin className="h-3 w-3" />
            {spot.geo.place_name}
            {distanceKm !== null && ` · 距你约 ${distanceKm.toFixed(1)} km`}
          </span>
        </div>

        <h2 className="mt-3 font-serif-editorial text-2xl @lg:text-3xl font-bold text-[#17201C]">
          {spot.name}
        </h2>

        <div className="mt-4 grid grid-cols-1 @lg:grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#FAF7F0] border border-[#E8DFCE] p-3.5">
            <div className="text-xs font-semibold text-[#1B4D3E]">一句话硬核坐标</div>
            <p className="mt-1 text-sm leading-relaxed text-[#25302B]">
              {spot.value_anchor.status_coordinate}
            </p>
          </div>
          <div className="rounded-xl bg-[#FAF7F0] border border-[#E8DFCE] p-3.5">
            <div className="text-xs font-semibold text-[#8A4B08]">当初为何而建 / 诞生动机</div>
            <p className="mt-1 text-sm leading-relaxed text-[#25302B]">
              {spot.value_anchor.founding_motive}
            </p>
          </div>
          {spot.value_anchor.name_origin && (
            <div className="@lg:col-span-2 rounded-xl bg-[#FBF6EB] border border-[#E5D7BB] p-3.5">
              <div className="text-xs font-semibold text-[#7A3E0A]">地名与亭阁得名流变</div>
              <p className="mt-1 text-sm leading-relaxed text-[#25302B]">
                {spot.value_anchor.name_origin}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Authenticity Guide: Real vs Rebuilt vs Replica */}
      <section
        id="spot-sec-auth"
        className="scroll-mt-16 rounded-2xl border border-[#DED4C1] bg-white p-4 @lg:p-6 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#1B4D3E]" />
          <h3 className="font-serif-editorial text-lg font-bold text-[#17201C]">
            内行避坑 · 真古迹 vs 重修仿建鉴别
          </h3>
        </div>
        <div className="mt-3.5 grid grid-cols-1 @lg:grid-cols-2 gap-3">
          {spot.authenticity_guide.map((item, idx) => {
            const meta = AUTH_LEVEL_META[item.level];
            return (
              <div
                key={idx}
                className={`rounded-xl border p-3.5 ${meta.borderClass}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[15px] text-[#17201C]">
                    {item.item_name}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>
                <div className="mt-1 text-xs font-medium text-[#546059]">
                  断代：{item.era_note}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#2A312D]">{item.tip}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* On-Site Poems */}
      {spot.on_site_poems.length > 0 && (
        <section
          id="spot-sec-poems"
          className="scroll-mt-16 rounded-2xl border border-[#DECFAF] bg-[#FAF5EA] p-4 @lg:p-6 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-[#8A4B08]" />
            <h3 className="font-serif-editorial text-lg font-bold text-[#17201C]">
              站在原址读原诗 · 现场吟诵指南
            </h3>
          </div>
          <div className="mt-4 space-y-4">
            {spot.on_site_poems.map((poemRef, idx) => {
              const ent = entitiesMap[poemRef.entity_id];
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-[#E5D7BB] bg-white/90 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                        站位：{poemRef.spot_location}
                      </span>
                      <span className="font-serif-editorial text-base font-bold text-[#17201C]">
                        {ent ? ent.name : poemRef.entity_id}
                      </span>
                    </div>
                    {ent && (
                      <button
                        type="button"
                        onClick={() => onSelectEntity(ent.id)}
                        className="py-1 text-xs font-medium text-[#1B4D3E] hover:underline"
                      >
                        查看诗人详情与外链 →
                      </button>
                    )}
                  </div>
                  {ent?.poem_author_info && (
                    <div className="mt-1 text-xs text-[#6A5A42]">
                      {ent.poem_author_info}
                    </div>
                  )}
                  {ent?.poem_text && (
                    <pre className="mt-2.5 whitespace-pre-wrap rounded-lg bg-[#FAF7F0] p-3 font-serif-editorial text-[15px] leading-7 text-[#1E2421]">
                      {ent.poem_text}
                    </pre>
                  )}
                  <p className="mt-2.5 text-sm leading-relaxed text-[#3A4740]">
                    {poemRef.context_note}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Must-See & Hidden Gems */}
      <div
        id="spot-sec-highlights"
        className="scroll-mt-16 grid grid-cols-1 @xl:grid-cols-2 gap-4"
      >
        <section className="rounded-2xl border border-[#DED4C1] bg-white p-4 @lg:p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-[#1B4D3E]" />
            <h3 className="font-serif-editorial text-lg font-bold text-[#17201C]">
              时间有限必看 Top 精华
            </h3>
          </div>
          <ol className="mt-3 space-y-3">
            {spot.must_see_top.map((item, idx) => (
              <li key={idx} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1B4D3E] text-xs font-bold text-white">
                  {idx + 1}
                </span>
                <div>
                  <div className="font-semibold text-sm text-[#17201C]">{item.title}</div>
                  <p className="mt-0.5 text-sm leading-relaxed text-[#46514B]">
                    {item.why_special}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-2xl border border-[#DED4C1] bg-white p-4 @lg:p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-600" />
            <h3 className="font-serif-editorial text-lg font-bold text-[#17201C]">
              99% 游客擦肩而过的隐藏彩蛋
            </h3>
          </div>
          <ul className="mt-3 space-y-2.5">
            {spot.hidden_gems.map((gem, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 rounded-xl bg-[#FAF7F0] p-3 text-sm leading-relaxed text-[#2A312D]"
              >
                <Compass className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{gem}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Route & Photo Tips */}
      <section
        id="spot-sec-route"
        className="scroll-mt-16 rounded-2xl border border-[#DED4C1] bg-white p-4 @lg:p-5 shadow-xs"
      >
        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
          <div className="flex items-start gap-3">
            <Footprints className="mt-0.5 h-5 w-5 shrink-0 text-[#1B4D3E]" />
            <div>
              <div className="text-sm font-bold text-[#17201C]">古人视角游览动线</div>
              <p className="mt-1 text-sm leading-relaxed text-[#46514B]">
                {spot.route_and_photo_tips.ancient_logic_route}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Camera className="mt-0.5 h-5 w-5 shrink-0 text-[#8A4B08]" />
            <div>
              <div className="text-sm font-bold text-[#17201C]">黄金光影与构图机位</div>
              <p className="mt-1 text-sm leading-relaxed text-[#46514B]">
                {spot.route_and_photo_tips.best_photo_moment}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Deep Cards */}
      <div
        id="spot-sec-cards"
        className="scroll-mt-16 space-y-4"
      >
        <h3 className="font-serif-editorial text-lg font-bold text-[#17201C]">
          深度门道卡片 ({spot.cards.length})
        </h3>
        {spot.cards.map((card) => (
          <KnowledgeCardView
            key={card.id}
            card={card}
            entitiesMap={entitiesMap}
            isRead={readIds.has(card.id)}
            isFavorite={favoriteIds.has(card.id)}
            onToggleRead={onToggleRead}
            onToggleFavorite={onToggleFavorite}
            onSelectEntity={onSelectEntity}
          />
        ))}
      </div>
    </div>
  );
};
