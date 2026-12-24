export type BarBalanceStatus = 'credit' | 'tab' | 'zero';

/**
 * Calcule le solde net unique buvette d'un membre :
 * - positif (> 0) : crédit Portefeuille SBC
 * - négatif (< 0) : ardoise en cours
 * - 0 : compte à l'équilibre
 */
export function computeNetBarBalance(
  walletBalance: number | null | undefined,
  tabBalance: number | null | undefined
): number {
  const wallet = Number(walletBalance || 0);
  const tab = Number(tabBalance || 0);
  const net = wallet - tab;
  return Object.is(net, -0) ? 0 : Number(net.toFixed(2));
}

export function getBarBalanceStatus(netBalance: number): BarBalanceStatus {
  if (netBalance > 0) return 'credit';
  if (netBalance < 0) return 'tab';
  return 'zero';
}

export function formatNetBarBalance(netBalance: number): string {
  const rounded = Number(netBalance.toFixed(2));
  if (rounded > 0) return `+${rounded.toFixed(2)} €`;
  if (rounded < 0) return `-${Math.abs(rounded).toFixed(2)} €`;
  return '0.00 €';
}
