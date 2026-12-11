import React from 'react';
import {
  BookMarked,
  ChevronRight,
  Landmark,
  Layers,
  MapPin,
  Navigation,
  Train,
  X,
} from 'lucide-react';
import type {
  CityDimension,
  DestinationBundle,
  KBBundle,
  SceneTag,
  SpotGuide,
} from '../types';
import { DIMENSION_META, SCENE_META, SPOT_CATEGORY_META } from '../utils';
import { BrandMasthead } from './BrandMasthead';
import { SPOT_SECTIONS } from './SpotDetailView';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

export type MainTab = 'pre_trip' | 'city' | 'spots' | 'kb';

interface NavigationDrawerProps {
  open: boolean;
  totalCitiesCount: number;
  currentBundle: DestinationBundle | null;
  kbData: KBBundle | null;
  activeTab: MainTab;
  activeDimension: CityDimension;
  activeSpotSlug: string;
  sceneFilter: SceneTag | 'all';
  sortedSpots: Array<{ spot: SpotGuide; distanceKm: number | null }>;
  userGeoLabel: string | null;
  geoStatus: string;
  readIds: Set<string>;
  readInCurrentCity: number;
  totalCardsInCity: number;
  onClose: () => void;
  onOpenCityPicker: () => void;
  onSelectPreTrip: (scene?: SceneTag | 'all') => void;
  onSelectDimension: (dim: CityDimension) => void;
  onSelectSpot: (spotSlug: string, sectionAnchorId?: string) => void;
  onSelectKb: () => void;
  onRequestRealGeo: () => void;
  onActivateMockGeo: () => void;
  onResetGeo: () => void;
}

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  open,
  totalCitiesCount,
  currentBundle,
  kbData,
  activeTab,
  activeDimension,
  activeSpotSlug,
  sceneFilter,
  sortedSpots,
  userGeoLabel,
  geoStatus,
  readIds,
  readInCurrentCity,
  totalCardsInCity,
  onClose,
  onOpenCityPicker,
  onSelectPreTrip,
  onSelectDimension,
  onSelectSpot,
  onSelectKb,
  onRequestRealGeo,
  onActivateMockGeo,
  onResetGeo,
}) => {
  const { shouldRender, isVisible } = useAnimatedPresence(open, 280);
  if (!shouldRender) return null;

  const progressPct =
    totalCardsInCity > 0
      ? Math.round((readInCurrentCity / totalCardsInCity) * 100)
      : 0;

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/40 backdrop-blur-[1px] transition-opacity duration-250 ease-out ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="章节导航抽屉"
        className={`flex h-dvh w-[310px] sm:w-[350px] max-w-[86vw] flex-col border-r border-[#DFD6C5] bg-[#FAF7F0] shadow-2xl will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isVisible ? 'translate-x-0' : '-translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Masthead (Non-interactive Brand Mark + Close) */}
        <div className="pt-safe shrink-0 border-b border-[#E5DCCA] px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <BrandMasthead />
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAE2D3] text-[#46514B] hover:bg-[#DFD6C5]"
              aria-label="关闭目录"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Current City Switcher Card */}
          {currentBundle && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCityPicker();
              }}
              className="mt-3 flex w-full items-center justify-between rounded-2xl border border-[#D8CEBC] bg-white px-3.5 py-3 text-left transition hover:border-[#1B4D3E]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] text-[#6A756E]">
                  <MapPin className="h-3 w-3 text-[#1B4D3E]" />
                  <span>{currentBundle.manifest.province}</span>
                </div>
                <div className="mt-0.5 font-serif-editorial text-lg font-bold text-[#17201C]">
                  {currentBundle.manifest.name}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1 rounded-full bg-[#1B4D3E]/10 px-2.5 py-1 text-xs font-semibold text-[#1B4D3E]">
                <span>切换({totalCitiesCount}城)</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </div>
            </button>
          )}
        </div>

        {/* Scrollable Navigation Sections */}
        <div className="flex-1 overflow-y-auto overscroll-contain thin-scrollbar px-4 py-4 space-y-6">
          {/* 1. 行前与在途 */}
          <section className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onSelectPreTrip('all');
                onClose();
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                activeTab === 'pre_trip'
                  ? 'bg-[#1B4D3E] text-white shadow-xs'
                  : 'bg-white border border-[#E2D9C8] text-[#17201C] hover:border-[#1B4D3E]'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Train className="h-4 w-4" />
                <span>行前总览 · 在途车窗</span>
              </span>
              <ChevronRight className="h-4 w-4 opacity-70" />
            </button>

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {(Object.keys(SCENE_META) as SceneTag[]).map((tag) => {
                const active = activeTab === 'pre_trip' && sceneFilter === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onSelectPreTrip(tag);
                      onClose();
                    }}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'bg-[#17201C] text-white'
                        : 'bg-white border border-[#E2D9C8] text-[#546059] hover:border-[#1B4D3E]'
                    }`}
                  >
                    #{SCENE_META[tag]}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. 城市多维知识 */}
          {currentBundle && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 px-1 text-xs font-bold text-[#546059]">
                <Layers className="h-3.5 w-3.5 text-[#1B4D3E]" />
                <span>城市 {currentBundle.city_modules.length} 维 · 读懂整座城</span>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {currentBundle.city_modules.map((mod) => {
                  const active =
                    activeTab === 'city' && mod.dimension === activeDimension;
                  const isPoetry = mod.dimension === 'poetry';
                  const isToponymy = mod.dimension === 'toponymy';
                  const readInDim = mod.cards.filter((c) => readIds.has(c.id)).length;
                  return (
                    <button
                      key={mod.dimension}
                      type="button"
                      onClick={() => {
                        onSelectDimension(mod.dimension);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-[#1B4D3E] bg-[#1B4D3E] text-white shadow-xs'
                          : isPoetry
                          ? 'border-amber-300 bg-amber-50/80 text-amber-950 hover:bg-amber-100/70'
                          : isToponymy
                          ? 'border-[#D9C8A9] bg-[#FAF5EA] text-[#17201C] hover:border-[#1B4D3E]'
                          : 'border-[#E2D9C8] bg-white text-[#17201C] hover:border-[#1B4D3E]'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-bold">
                          {DIMENSION_META[mod.dimension]?.short || mod.title}
                        </div>
                        <div
                          className={`truncate text-[11px] ${
                            active ? 'text-emerald-100/90' : 'text-[#6A756E]'
                          }`}
                        >
                          {mod.title}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[#F3EFE6] text-[#46514B]'
                        }`}
                      >
                        {readInDim}/{mod.cards.length} 篇
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. 逛景区看门道 */}
          {currentBundle && (
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#546059]">
                  <Landmark className="h-3.5 w-3.5 text-[#1B4D3E]" />
                  <span>景区门道 ({sortedSpots.length})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRequestRealGeo}
                    className="inline-flex items-center gap-0.5 rounded-md bg-[#1B4D3E]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1B4D3E]"
                  >
                    <Navigation className="h-3 w-3" />
                    <span>GPS</span>
                  </button>
                  <button
                    type="button"
                    onClick={userGeoLabel ? onResetGeo : onActivateMockGeo}
                    className="rounded-md border border-[#D8CEBC] bg-white px-2 py-0.5 text-[11px] font-medium text-[#46514B]"
                  >
                    {userGeoLabel ? '重置' : '模拟定位'}
                  </button>
                </div>
              </div>

              {geoStatus && (
                <div className="px-1 text-[11px] text-[#1B4D3E]">{geoStatus}</div>
              )}

              <div className="space-y-1.5">
                {sortedSpots.map(({ spot, distanceKm }) => {
                  const active =
                    activeTab === 'spots' && activeSpotSlug === spot.spot_slug;
                  return (
                    <div
                      key={spot.spot_slug}
                      className={`rounded-xl border transition ${
                        active
                          ? 'border-[#1B4D3E] bg-white shadow-xs'
                          : 'border-[#E2D9C8] bg-white/80'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSpot(spot.spot_slug);
                          onClose();
                        }}
                        className={`w-full rounded-xl px-3 py-2.5 text-left transition ${
                          active
                            ? 'bg-[#1B4D3E] text-white'
                            : 'text-[#17201C] hover:bg-[#FAF7F0]'
                        }`}
                      >
                        <div
                          className={`text-[11px] ${
                            active ? 'text-emerald-100' : 'text-[#6A756E]'
                          }`}
                        >
                          {SPOT_CATEGORY_META[spot.category]}
                          {distanceKm !== null && ` · ${distanceKm.toFixed(1)}km`}
                        </div>
                        <div className="mt-0.5 font-serif-editorial text-sm font-bold">
                          {spot.name}
                        </div>
                      </button>

                      {active && (
                        <div className="flex flex-wrap gap-1 px-2.5 py-2">
                          {SPOT_SECTIONS.map((sec) => {
                            if (
                              sec.id === 'spot-sec-poems' &&
                              spot.on_site_poems.length === 0
                            ) {
                              return null;
                            }
                            return (
                              <button
                                key={sec.id}
                                type="button"
                                onClick={() => {
                                  onSelectSpot(spot.spot_slug, sec.id);
                                  onClose();
                                }}
                                className="rounded-md bg-[#FAF7F0] px-2 py-1 text-[11px] font-medium text-[#3A4740] hover:bg-[#EAE2D3]"
                              >
                                {sec.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. 跨城知识词典 */}
          {kbData && (
            <section>
              <button
                type="button"
                onClick={() => {
                  onSelectKb();
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left transition ${
                  activeTab === 'kb'
                    ? 'bg-[#1B4D3E] text-white shadow-xs'
                    : 'bg-white border border-[#E2D9C8] text-[#17201C] hover:border-[#1B4D3E]'
                }`}
              >
                <div>
                  <div className="inline-flex items-center gap-2 text-sm font-bold">
                    <BookMarked className="h-4 w-4" />
                    <span>共享知识词典</span>
                  </div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      activeTab === 'kb' ? 'text-emerald-100' : 'text-[#6A756E]'
                    }`}
                  >
                    {Object.keys(kbData.entities_map).length} 词条 ·{' '}
                    {kbData.cross_city_ids.length} 跨城共享
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 opacity-70" />
              </button>
            </section>
          )}
        </div>

        {/* Footer Progress */}
        {currentBundle && (
          <div className="shrink-0 border-t border-[#E5DCCA] bg-[#F4EFE4] px-4 py-3 pb-safe">
            <div className="flex items-center justify-between text-[11px] text-[#546059]">
              <span>{currentBundle.manifest.name}已读进度</span>
              <span className="font-bold text-[#1B4D3E]">
                {readInCurrentCity} / {totalCardsInCity} ({progressPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#DFD6C5]">
              <div
                className="h-full rounded-full bg-[#1B4D3E] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
