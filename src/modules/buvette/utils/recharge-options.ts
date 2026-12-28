export const BASE_RECHARGE_PACKS = [10, 20, 50, 100] as const;
export const DEBT_TOP_UP_PACKS = [20, 50, 100] as const;
export const MIN_MEMBER_RECHARGE_EUR = 10;

export interface RechargePresetOption {
  amount: number;
  label: string;
  isSettleExact: boolean;
}

export function roundEur(value: number): number {
  const rounded = Number(Number(value || 0).toFixed(2));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function isVisitorOrDailyRole(role?: string | null): boolean {
  return role === 'visitor' || role === 'daily_member';
}

export function getMinRechargeAmount(
  netBalance: number,
  isVisitorOrDaily: boolean
): number {
  const debt = netBalance < 0 ? roundEur(Math.abs(netBalance)) : 0;
  if (debt > 0 && isVisitorOrDaily && debt < MIN_MEMBER_RECHARGE_EUR) {
    return debt;
  }
  return MIN_MEMBER_RECHARGE_EUR;
}

export function buildRechargePresets(
  netBalance: number,
  isVisitorOrDaily: boolean
): RechargePresetOption[] {
  const debt = netBalance < 0 ? roundEur(Math.abs(netBalance)) : 0;

  if (debt <= 0) {
    return BASE_RECHARGE_PACKS.map((pack) => ({
      amount: pack,
      label: `+${pack} €`,
      isSettleExact: false,
    }));
  }

  // Membre SBC avec petite ardoise (< 10 €) : minimum 10 € maintenu
  if (!isVisitorOrDaily && debt < MIN_MEMBER_RECHARGE_EUR) {
    return BASE_RECHARGE_PACKS.map((pack) => ({
      amount: pack,
      label: `${pack} €`,
      isSettleExact: false,
    }));
  }

  const exactOption: RechargePresetOption = {
    amount: debt,
    label: `Solder l'ardoise (${debt.toFixed(2)} €)`,
    isSettleExact: true,
  };

  const higherPacks = DEBT_TOP_UP_PACKS.filter((pack) => pack > debt).map(
    (pack) => ({
      amount: pack,
      label: `${pack} €`,
      isSettleExact: false,
    })
  );

  return [exactOption, ...higherPacks];
}

export function getDefaultRechargeAmount(
  netBalance: number,
  isVisitorOrDaily: boolean
): number {
  const presets = buildRechargePresets(netBalance, isVisitorOrDaily);
  if (netBalance < 0 && presets.length > 0) {
    return presets[0].amount;
  }
  return 20;
}

export function formatProjectedBalance(
  netBalance: number,
  amount: number
): string {
  const projected = roundEur(netBalance + (Number.isFinite(amount) ? amount : 0));
  if (projected === 0) return '0.00 €';
  if (projected > 0) return `+${projected.toFixed(2)} €`;
  return `-${Math.abs(projected).toFixed(2)} €`;
}
