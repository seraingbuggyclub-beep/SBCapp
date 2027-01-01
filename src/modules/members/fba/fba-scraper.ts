import {
  FbaClubOption,
  FbaScrapedMember,
  fbaClubOptionSchema,
  fbaScrapedMemberSchema,
} from './fba-schemas';

const FBA_LEDEN_URL = 'https://fba-rc.be/fr/leden/';
const FBA_CACHE_TTL_MS = 30 * 60 * 1000;
const FBA_FETCH_TIMEOUT_MS = 25_000;
export const FBA_MIN_REGISTRY_SIZE = 100;
export const FBA_EARLY_SEASON_MIN_REGISTRY_SIZE = 1;
export const FBA_MAX_DROP_RATIO = 0.3;

export function getEffectiveMinRegistrySize(date: Date = new Date()): number {
  const month = date.getMonth(); // 0 = janvier, 1 = février
  return month === 0 || month === 1
    ? FBA_EARLY_SEASON_MIN_REGISTRY_SIZE
    : FBA_MIN_REGISTRY_SIZE;
}

const FBA_UNAVAILABLE_MSG =
  'Registre fba-rc.be temporairement indisponible ou délai dépassé. Aucun statut modifié.';

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
};

export interface FbaRegistrySnapshot {
  members: FbaScrapedMember[];
  clubs: FbaClubOption[];
  error: string | null;
}

let fbaRegistryCache: {
  members: FbaScrapedMember[];
  clubs: FbaClubOption[];
  expiresAt: number;
} | null = null;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function parseClubsFromHtml(html: string): FbaClubOption[] {
  const selectMatch = html.match(
    /<select[^>]*name=["']managed_club_id["'][^>]*>([\s\S]*?)<\/select>/i
  );
  if (!selectMatch) return [];

  const clubs: FbaClubOption[] = [];
  const optionRegex = /<option[^>]*value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;
  let match: RegExpExecArray | null;

  while ((match = optionRegex.exec(selectMatch[1])) !== null) {
    const id = match[1].trim();
    const name = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ''));
    if (!id) continue;
    const parsed = fbaClubOptionSchema.safeParse({ id, name });
    if (parsed.success) clubs.push(parsed.data);
  }

  return clubs;
}

function buildListingFormData(): URLSearchParams {
  const formData = new URLSearchParams();
  formData.append('action', 'jet_engine_ajax');
  formData.append('handler', 'get_listing');
  formData.append('widget_settings[lisitng_id]', '567');
  formData.append('widget_settings[columns]', '1');
  formData.append('widget_settings[posts_num]', '2000');
  formData.append('widget_settings[custom_query]', 'yes');
  formData.append('widget_settings[custom_query_id]', '3');
  formData.append('widget_settings[_element_id]', 'leden');
  formData.append('page_settings[post_id]', '570');
  formData.append('page_settings[queried_id]', '570|WP_Post');
  formData.append('page_settings[element_id]', 'leden');
  formData.append('page_settings[page]', '1');
  formData.append('listing_type', 'false');
  formData.append('isEditMode', 'false');
  return formData;
}

function parseMembersFromListingHtml(html: string): FbaScrapedMember[] {
  const items = html.split(/<div class="[^"]*jet-listing-grid__item/);
  const parsedMembers: FbaScrapedMember[] = [];
  const fieldRegex =
    /<div class="[^"]*jet-listing-dynamic-field__content"[^>]*>([\s\S]*?)<\/div>/g;

  for (let i = 1; i < items.length; i++) {
    const block = items[i];
    const fields: string[] = [];
    let match: RegExpExecArray | null;
    fieldRegex.lastIndex = 0;

    while ((match = fieldRegex.exec(block)) !== null) {
      fields.push(decodeHtmlEntities(match[1].replace(/<[^>]+>/g, '')));
    }

    // Index 0: Prénom | 1: Nom | 2: Club réel | 3: Type | 4: Numéro licence
    if (fields.length >= 5) {
      const candidate = fbaScrapedMemberSchema.safeParse({
        firstName: fields[0],
        lastName: fields[1],
        club: fields[2],
        type: fields[3],
        licenseNumber: fields[4],
      });
      if (candidate.success) {
        parsedMembers.push(candidate.data);
      }
    }
  }

  return parsedMembers;
}

export async function fetchFbaRegistrySnapshot(
  options: { bypassCache?: boolean } = {}
): Promise<FbaRegistrySnapshot> {
  const now = Date.now();
  if (!options.bypassCache && fbaRegistryCache && fbaRegistryCache.expiresAt > now) {
    return {
      members: fbaRegistryCache.members,
      clubs: fbaRegistryCache.clubs,
      error: null,
    };
  }

  try {
    const [pageRes, ajaxRes] = await Promise.all([
      fetch(FBA_LEDEN_URL, {
        method: 'GET',
        headers: REQUEST_HEADERS,
        signal: AbortSignal.timeout(FBA_FETCH_TIMEOUT_MS),
        cache: 'no-store',
      }),
      fetch(FBA_LEDEN_URL, {
        method: 'POST',
        headers: {
          ...REQUEST_HEADERS,
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: buildListingFormData(),
        signal: AbortSignal.timeout(FBA_FETCH_TIMEOUT_MS),
        cache: 'no-store',
      }),
    ]);

    if (!ajaxRes.ok) {
      return { members: [], clubs: [], error: `Erreur réseau FBA (statut ${ajaxRes.status}).` };
    }

    const json = (await ajaxRes.json()) as { data?: { html?: string } };
    const html = json?.data?.html || '';
    if (!html) {
      return { members: [], clubs: [], error: FBA_UNAVAILABLE_MSG };
    }

    const members = parseMembersFromListingHtml(html);
    const minRegistrySize = getEffectiveMinRegistrySize();
    if (members.length < minRegistrySize) {
      return {
        members,
        clubs: [],
        error: `Scan FBA interrompu : seulement ${members.length} membre(s) reçu(s) (seuil minimal ${minRegistrySize}).`,
      };
    }

    const htmlClubs = pageRes.ok ? parseClubsFromHtml(await pageRes.text()) : [];
    const uniqueClubNames = new Set(members.map((m) => m.club));
    const clubs =
      htmlClubs.length > 0
        ? htmlClubs
        : Array.from(uniqueClubNames).map((name) => ({ id: name, name }));

    fbaRegistryCache = {
      members,
      clubs,
      expiresAt: Date.now() + FBA_CACHE_TTL_MS,
    };

    return { members, clubs, error: null };
  } catch (err: unknown) {
    console.error('Erreur scraping fba-rc.be:', err);
    return { members: [], clubs: [], error: FBA_UNAVAILABLE_MSG };
  }
}

export function isRegistryDropTooLarge(currentTotal: number, previousTotal: number | null): {
  blocked: boolean;
  reason: string | null;
} {
  if (currentTotal < FBA_MIN_REGISTRY_SIZE) {
    return {
      blocked: true,
      reason: `Total FBA trop faible (${currentTotal} < ${FBA_MIN_REGISTRY_SIZE}).`,
    };
  }
  if (!previousTotal || previousTotal <= 0) {
    return { blocked: false, reason: null };
  }
  const minAllowed = Math.floor(previousTotal * (1 - FBA_MAX_DROP_RATIO));
  if (currentTotal < minAllowed) {
    const dropPct = Math.round(((previousTotal - currentTotal) / previousTotal) * 100);
    return {
      blocked: true,
      reason: `Chute suspecte du registre FBA (-${dropPct}% : ${currentTotal} vs ${previousTotal} au dernier scan réussi). Mise à jour annulée par sécurité.`,
    };
  }
  return { blocked: false, reason: null };
}
