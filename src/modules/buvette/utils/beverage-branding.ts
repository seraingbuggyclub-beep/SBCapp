import { z } from 'zod';
import { BarItem } from '@/types/models';

export const barItemImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || /^https?:\/\/.+/i.test(val),
    'URL invalide (doit commencer par http:// ou https://)'
  );

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const SVG_KEYWORD_RULES: Array<{ keywords: string[]; src: string; order: number }> = [
  { keywords: ['coca zero', 'coca-cola zero', 'cola zero'], src: '/images/buvette/coca-zero.svg', order: 11 },
  { keywords: ['coca', 'cola'], src: '/images/buvette/coca-cola.svg', order: 10 },
  { keywords: ['fanta citron', 'fanta lemon'], src: '/images/buvette/fanta-citron.svg', order: 21 },
  { keywords: ['fanta'], src: '/images/buvette/fanta-orange.svg', order: 20 },
  { keywords: ['sprite'], src: '/images/buvette/sprite.svg', order: 30 },
  {
    keywords: ['ice tea peche', 'icetea peche', 'lipton peche', 'peach'],
    src: '/images/buvette/ice-tea-peche.svg',
    order: 41,
  },
  { keywords: ['ice tea', 'icetea', 'lipton'], src: '/images/buvette/ice-tea.svg', order: 40 },
  {
    keywords: ['eau petillante', 'eau gazeuse', 'spa intense', 'petillante', 'gazeuse', 'bru'],
    src: '/images/buvette/eau-petillante.svg',
    order: 51,
  },
  { keywords: ['eau', 'spa', 'chaudfontaine', 'water'], src: '/images/buvette/eau-plate.svg', order: 50 },
  { keywords: ['red bull', 'redbull', 'monster'], src: '/images/buvette/red-bull.svg', order: 60 },
  { keywords: ['jupiler', 'biere', 'pils', 'leffe', 'maes', 'stella'], src: '/images/buvette/jupiler.svg', order: 70 },
  { keywords: ['cafe', 'coffee', 'expresso', 'espresso', 'cappuccino'], src: '/images/buvette/cafe.svg', order: 80 },
  { keywords: ['chips paprika', 'paprika'], src: '/images/buvette/chips-paprika.svg', order: 91 },
  { keywords: ['chips sel', 'chips nature', 'chips'], src: '/images/buvette/chips-sel.svg', order: 90 },
  { keywords: ['gaufre', 'gauffre', 'waffle'], src: '/images/buvette/gaufre.svg', order: 95 },
  {
    keywords: ['inscription', 'course', 'engagement', 'pilote'],
    src: '/images/buvette/inscription-course.svg',
    order: 110,
  },
];

const SNACK_FALLBACK_KEYWORDS = [
  'snack',
  'mars',
  'snickers',
  'twix',
  'croque',
  'pain',
  'repas',
  'food',
  'bonbon',
  'gateau',
];

function getFamilyOrder(name: string): number {
  const normalizedName = normalizeText(name);
  const match = SVG_KEYWORD_RULES.find((rule) =>
    rule.keywords.some((kw) => normalizedName.includes(kw))
  );
  if (match) return match.order;
  if (SNACK_FALLBACK_KEYWORDS.some((kw) => normalizedName.includes(kw))) return 99;
  return 999;
}

/**
 * Trie les articles de buvette par famille logique de comptoir puis par nom.
 */
export function sortBarItems(items: BarItem[]): BarItem[] {
  return [...items].sort((a, b) => {
    const orderDiff = getFamilyOrder(a.name) - getFamilyOrder(b.name);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  });
}

/**
 * Retourne le chemin vers le visuel SVG local correspondant au nom de l'article.
 */
export function resolveBeverageSvgPath(name: string, categoryName?: string): string {
  const normalizedName = normalizeText(name);
  const match = SVG_KEYWORD_RULES.find((rule) =>
    rule.keywords.some((kw) => normalizedName.includes(kw))
  );

  if (match) return match.src;

  const combined = `${normalizedName} ${normalizeText(categoryName || '')}`;
  if (SNACK_FALLBACK_KEYWORDS.some((kw) => combined.includes(kw))) {
    return '/images/buvette/fallback-snack.svg';
  }

  return '/images/buvette/fallback-boisson.svg';
}
