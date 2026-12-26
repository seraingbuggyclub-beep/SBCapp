import { z } from 'zod';

export const fbaMemberVerificationStatusSchema = z.enum([
  'unknown',
  'verified',
  'name_mismatch',
  'license_mismatch',
  'ambiguous',
  'not_found',
  'missing_from_registry',
]);

export type FbaMemberVerificationStatus = z.infer<typeof fbaMemberVerificationStatusSchema>;

export const FBA_ALERT_STATUSES: ReadonlyArray<FbaMemberVerificationStatus> = [
  'missing_from_registry',
  'not_found',
  'name_mismatch',
  'license_mismatch',
  'ambiguous',
];

export const fbaScrapedMemberSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  club: z.string().trim().min(1),
  type: z.string().trim().default(''),
  licenseNumber: z.string().trim().min(1),
});

export type FbaScrapedMember = z.infer<typeof fbaScrapedMemberSchema>;

export const fbaClubOptionSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
});

export type FbaClubOption = z.infer<typeof fbaClubOptionSchema>;

export const fbaSyncRunSummarySchema = z.object({
  id: z.string().uuid(),
  trigger_type: z.enum(['manual', 'cron']),
  status: z.enum(['running', 'success', 'partial', 'failed']),
  registry_total: z.number().int().min(0),
  clubs_count: z.number().int().min(0),
  checked_count: z.number().int().min(0),
  verified_count: z.number().int().min(0),
  mismatch_count: z.number().int().min(0),
  missing_count: z.number().int().min(0),
  error_message: z.string().nullable().optional(),
  started_at: z.string(),
  finished_at: z.string().nullable().optional(),
});

export type FbaSyncRunSummary = z.infer<typeof fbaSyncRunSummarySchema>;

export const fbaAckWarningSchema = z.object({
  status: fbaMemberVerificationStatusSchema,
});

export const fbaSingleSyncInputSchema = z.object({
  memberId: z.string().uuid('Identifiant membre invalide.').optional(),
});

export const FBA_STATUS_LABELS: Record<FbaMemberVerificationStatus, string> = {
  unknown: 'Non vérifiée',
  verified: 'Vérifiée',
  name_mismatch: 'Écart nom',
  license_mismatch: 'Écart numéro',
  ambiguous: 'Homonymes',
  not_found: 'Introuvable',
  missing_from_registry: 'Disparue du registre',
};

export function isFbaAlertStatus(
  status?: string | null
): status is FbaMemberVerificationStatus {
  if (!status) return false;
  return FBA_ALERT_STATUSES.includes(status as FbaMemberVerificationStatus);
}
