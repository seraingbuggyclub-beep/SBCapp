/**
 * Utilitaires de formatage universels (Clean Code & DRY) — SBC App
 */

/**
 * Formate un montant numérique en devise Euro (€)
 * @example formatCurrency(20.5) => "20,50 €" (ou "20.50 €")
 */
export function formatCurrency(amount: number | null | undefined): string {
  const value = Number(amount || 0);
  return `${value.toFixed(2)} €`;
}

/**
 * Formate une date en chaîne lisible (Français par défaut)
 * @example formatDate("2026-08-18") => "18/08/2026"
 */
export function formatDate(
  date: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }
): string {
  if (!date) return '-';
  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('fr-FR', options);
  } catch {
    return '-';
  }
}

/**
 * Formate une date avec heure complète
 * @example formatDateTime("2026-08-18T14:30:00Z") => "18/08/2026 à 16:30"
 */
export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '-';
  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

/**
 * Formate une date ISO (YYYY-MM-DD ou timestamptz) au format belge jj-mm-aaaa
 * sans décalage de fuseau horaire.
 * @example formatDateBE("2026-12-25") => "25-12-2026"
 */
export function formatDateBE(date: string | Date | null | undefined): string {
  if (!date) return '-';
  if (typeof date === 'string') {
    const m = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  }
  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return '-';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  } catch {
    return '-';
  }
}
