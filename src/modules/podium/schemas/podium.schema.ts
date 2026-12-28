import { z } from 'zod';

export const resultStatusSchema = z.enum(['brouillon', 'publie']);
export type ResultStatus = z.infer<typeof resultStatusSchema>;

export const resultEntryTypeSchema = z.enum(['solo', 'equipe']);
export type ResultEntryType = z.infer<typeof resultEntryTypeSchema>;

export const raceResultEntryInputSchema = z.object({
  id: z.string().uuid().optional(),
  position_in_group: z.number().int().min(1, 'Position invalide.'),
  entry_type: resultEntryTypeSchema.default('solo'),
  member_id: z.string().uuid().nullable().optional(),
  team_id: z.string().uuid().nullable().optional(),
  display_name: z
    .string()
    .trim()
    .min(2, 'Nom requis (min. 2 caractères).')
    .max(120, 'Nom trop long (max. 120 caractères).'),
  best_lap: z.string().trim().max(20, 'Temps trop long (max. 20 car.).').nullable().optional(),
  source_note: z.string().trim().max(200).nullable().optional(),
});

export const raceFinalGroupInputSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1, 'Nom de finale requis.').max(20, 'Nom trop long.'),
  group_order: z.number().int().min(1),
  entries: z.array(raceResultEntryInputSchema),
});

export const saveRaceResultSessionSchema = z.object({
  session_id: z.string().uuid().optional(),
  event_id: z.string().uuid('Événement invalide.'),
  event_title_id: z.string().uuid().nullable().optional(),
  season_year: z.number().int().min(2020).max(2100),
  category_name: z
    .string()
    .trim()
    .min(2, 'Catégorie requise.')
    .max(80, 'Catégorie trop longue.'),
  status: resultStatusSchema,
  groups: z.array(raceFinalGroupInputSchema).min(1, 'Ajoutez au moins une finale.'),
});

export type RaceResultEntryInput = z.infer<typeof raceResultEntryInputSchema>;
export type RaceFinalGroupInput = z.infer<typeof raceFinalGroupInputSchema>;
export type SaveRaceResultSessionInput = z.infer<typeof saveRaceResultSessionSchema>;

/** Contrat prévu pour le futur import CSV / Google Sheet (Lot 5). */
export interface ParsedImportRow {
  group_label: string;
  position_in_group: number;
  display_name: string;
  entry_type: ResultEntryType;
  matched_member_id?: string | null;
  best_lap?: string | null;
  source_note?: string | null;
}

export interface ComputedResultRow {
  group_label: string;
  group_order: number;
  position_in_group: number;
  overall_position: number;
  points_awarded: number;
  entry_type: ResultEntryType;
  member_id: string | null;
  team_id: string | null;
  display_name: string;
  best_lap: string | null;
  source_note: string | null;
}

export const saveRaceRulesSchema = z.object({
  event_title_id: z.string().uuid('Type de course invalide.'),
  registration_mode: z.enum(['solo', 'equipe']),
  championship_rounds: z.number().int().min(1).max(50).nullable().optional(),
  drop_rounds_enabled: z.boolean(),
  drop_rounds_count: z.number().int().min(0).max(20),
  points_scale: z
    .array(z.number().finite('Point invalide.').min(0, 'Point négatif interdit.'))
    .max(100, 'Maximum 100 positions.'),
  rules_markdown: z.string().max(20000, 'Règlement trop long (max. 20 000 car.).'),
  reason: z
    .string()
    .trim()
    .min(3, 'Le motif de la modification est obligatoire (min. 3 caractères).')
    .max(300, 'Motif trop long (max. 300 caractères).'),
});

export type SaveRaceRulesInput = z.infer<typeof saveRaceRulesSchema>;
