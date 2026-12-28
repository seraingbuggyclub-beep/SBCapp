import { z } from 'zod';

export const raceCategoryParamSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Nom requis (min. 2 caractères).')
    .max(80, 'Nom trop long (max. 80 caractères).'),
  default_fee: z
    .number({ message: 'Tarif invalide.' })
    .finite('Tarif invalide.')
    .min(0, 'Le tarif ne peut pas être négatif.'),
  power_type: z
    .string()
    .trim()
    .min(1, 'Motorisation/type requis.')
    .max(40, 'Type trop long.'),
  display_order: z.number().int().min(0).default(0),
});

export const mealOptionParamSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Nom requis (min. 2 caractères).')
    .max(80, 'Nom trop long (max. 80 caractères).'),
  default_price: z
    .number({ message: 'Prix invalide.' })
    .finite('Prix invalide.')
    .min(0, 'Le prix ne peut pas être négatif.'),
  description: z.string().trim().max(200).nullable().optional(),
  display_order: z.number().int().min(0).default(0),
});

export const eventTrackAssignmentSchema = z
  .object({
    event_type: z.enum(['sbc_race', 'belgian_championship', 'holiday', 'club_meeting']),
    track_id: z.string().uuid('Piste invalide.').nullable().optional(),
  })
  .refine((data) => data.event_type !== 'sbc_race' || Boolean(data.track_id), {
    message: 'Veuillez sélectionner une piste pour une Course Club SBC.',
    path: ['track_id'],
  });

export interface RaceCategoryParamRow {
  id: string;
  name: string;
  default_fee: number;
  power_type: string;
  display_order: number;
  is_active: boolean;
}

export interface MealOptionParamRow {
  id: string;
  name: string;
  default_price: number;
  description: string | null;
  display_order: number;
  is_active: boolean;
}

export const registrationModeSchema = z.enum(['solo', 'equipe']);
export type RegistrationMode = z.infer<typeof registrationModeSchema>;

export const eventTitleParamSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Nom requis (min. 2 caractères).')
    .max(80, 'Nom trop long (max. 80 caractères).'),
  event_type: z
    .enum(['sbc_race', 'belgian_championship', 'holiday', 'club_meeting'])
    .nullable()
    .optional(),
  has_round: z.boolean().default(false),
  display_order: z.number().int().min(0).default(0),
  registration_mode: registrationModeSchema.default('solo'),
  championship_rounds: z.number().int().min(1).max(50).nullable().optional(),
  drop_rounds_enabled: z.boolean().default(false),
  drop_rounds_count: z.number().int().min(0).max(20).default(0),
  points_scale: z
    .array(z.number().finite('Point invalide.').min(0, 'Point négatif interdit.'))
    .max(100, 'Maximum 100 positions.')
    .default([25, 18, 15, 12, 10, 8, 6, 4, 2, 1]),
  rules_markdown: z.string().max(20000, 'Règlement trop long (max. 20 000 car.).').default(''),
});

export interface EventTitleParamRow {
  id: string;
  name: string;
  event_type: 'sbc_race' | 'belgian_championship' | 'holiday' | 'club_meeting' | null;
  has_round: boolean;
  display_order: number;
  is_active: boolean;
  registration_mode: RegistrationMode;
  championship_rounds: number | null;
  drop_rounds_enabled: boolean;
  drop_rounds_count: number;
  points_scale: number[];
  rules_markdown: string;
  rules_updated_at: string | null;
}
