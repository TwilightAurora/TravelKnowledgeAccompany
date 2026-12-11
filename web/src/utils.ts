import type {
  AuthLevel,
  CityDimension,
  EntityType,
  EpistemicTag,
  SceneTag,
  SpotCategory,
} from './types';

export const DIMENSION_META: Record<CityDimension, { label: string; short: string }> = {
  poetry: { label: '诗词歌赋与文学', short: '诗词歌赋' },
  toponymy: { label: '地名寻根与古今演变', short: '地名演变' },
  geography: { label: '地理地质与气候', short: '地理气候' },
  history: { label: '历史风云与城建', short: '历史城建' },
  economy: { label: '经济与隐形冠军', short: '经济产业' },
  folklore: { label: '方言民俗与非遗', short: '方言民俗' },
  cuisine: { label: '饮食风味人类学', short: '饮食风味' },
  celebrities: { label: '桑梓先贤与客卿', short: '古今名人' },
  ecology: { label: '花木行道与生灵', short: '生物风物' },
  architecture_infra: { label: '民居基建与对比', short: '建筑对比' },
};

export const SCENE_META: Record<SceneTag, string> = {
  pre_trip: '行前必读',
  in_transit: '在途车窗',
  citywalk: '街巷漫步',
  on_site: '现场必看',
  dining_chat: '餐桌谈资',
  rainy_day: '雨天绝佳',
  night_vibe: '夜游氛围',
};

export const EPISTEMIC_META: Record<
  EpistemicTag,
  { label: string; className: string }
> = {
  verified_fact: {
    label: '史实 / 定论',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  scholarly_debate: {
    label: '学界探讨',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  folklore_legend: {
    label: '民间传说',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export const SPOT_CATEGORY_META: Record<SpotCategory, string> = {
  ancient_arch: '古建园林',
  nature: '自然山水',
  museum: '博物展馆',
  historic_district: '历史街区',
};

export const AUTH_LEVEL_META: Record<
  AuthLevel,
  { label: string; badgeClass: string; borderClass: string }
> = {
  authentic: {
    label: '历代真迹原物',
    badgeClass: 'bg-emerald-700 text-white',
    borderClass: 'border-emerald-200 bg-emerald-50/50',
  },
  historical_rebuild: {
    label: '古代重修遗存',
    badgeClass: 'bg-amber-600 text-white',
    borderClass: 'border-amber-200 bg-amber-50/50',
  },
  modern_replica: {
    label: '近现代仿建',
    badgeClass: 'bg-stone-500 text-white',
    borderClass: 'border-stone-200 bg-stone-50/80',
  },
};

export const ENTITY_TYPE_META: Record<EntityType, string> = {
  person: '历史人物',
  work: '诗词名篇',
  concept: '核心概念',
  event: '历史事件',
  species: '特色动植物',
  place: '地理坐标',
};

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function stripEntityMarkup(text: string): string {
  return text
    .replace(/\[\[[a-z]+\.[a-z0-9-]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([a-z]+\.[a-z0-9-]+)\]\]/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1');
}
