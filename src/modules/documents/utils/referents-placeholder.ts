import { REFERENTS_PLACEHOLDER } from '../schemas/document.schema';

export interface DynamicReferentEntry {
  fullName: string;
  roles: string[];
  trackNames: string[];
  roiReferenceTitle?: string | null;
}

const TEST_ACCOUNT_REGEX = /\b(alice|test)\b|@example\.|\.example\./i;

function isTestReferent(fullName: string): boolean {
  return TEST_ACCOUNT_REGEX.test(fullName.trim());
}

function formatReferentRole(entry: DynamicReferentEntry): string {
  const title = entry.roiReferenceTitle?.trim() || '';
  const hasTracks = entry.trackNames.length > 0;
  const tracksLabel = entry.trackNames.join(', ');

  if (title && hasTracks) return `${title} - ${tracksLabel}`;
  if (title) return title;
  if (hasTracks) {
    const base = `Référent ${tracksLabel}`;
    return entry.roles.includes('Buvette') ? `${base}, Buvette` : base;
  }
  return entry.roles.length > 0 ? entry.roles.join(', ') : 'Référent club';
}

export function buildReferentsMarkdownBlock(entries: DynamicReferentEntry[]): string {
  const filtered = entries.filter((e) => !isTestReferent(e.fullName));

  if (filtered.length === 0) {
    return '| Nom | Fonction |\n| --- | --- |\n| Aucun référent actif | En cours de désignation |';
  }

  const rows = filtered.map((entry) => {
    const safeName = entry.fullName.replace(/\|/g, '/').trim();
    const safeRole = formatReferentRole(entry).replace(/\|/g, '/').trim();
    return `| ${safeName} | ${safeRole} |`;
  });

  return ['| Nom | Fonction |', '| --- | --- |', ...rows].join('\n');
}

export function resolveReferentsPlaceholder(
  content: string,
  entries: DynamicReferentEntry[]
): string {
  if (!content.includes(REFERENTS_PLACEHOLDER)) return content;
  const replacement = buildReferentsMarkdownBlock(entries);
  return content.split(REFERENTS_PLACEHOLDER).join(replacement);
}
