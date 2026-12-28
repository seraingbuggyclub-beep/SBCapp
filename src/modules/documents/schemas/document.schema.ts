import { z } from 'zod';

export const DOCUMENT_SLUGS = ['roi', 'charte_bienveillance'] as const;
export type DocumentSlug = (typeof DOCUMENT_SLUGS)[number];

export const PAPER_FORMATS = ['A4', 'A3'] as const;
export type PaperFormat = (typeof PAPER_FORMATS)[number];

export const PAPER_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type PaperOrientation = (typeof PAPER_ORIENTATIONS)[number];

export const documentSlugSchema = z.enum(DOCUMENT_SLUGS);

export const saveDraftSchema = z.object({
  id: z.string().uuid('Identifiant document invalide.'),
  title: z.string().trim().min(3, 'Titre requis (min. 3 caractères).').max(160),
  content: z.string().trim().min(20, 'Contenu trop court (min. 20 caractères).').max(60000),
  paper_format: z.enum(PAPER_FORMATS),
  orientation: z.enum(PAPER_ORIENTATIONS),
  change_summary: z.string().trim().max(500).optional().nullable(),
});

export const publishDocumentSchema = z.object({
  id: z.string().uuid('Identifiant document invalide.'),
  change_summary: z
    .string()
    .trim()
    .min(10, 'Le résumé des changements doit contenir au moins 10 caractères.')
    .max(500, 'Résumé trop long (max. 500 caractères).'),
});

export const acceptDocumentSchema = z.object({
  document_id: z.string().uuid('Identifiant document invalide.'),
  version: z.number().int().min(1),
});

export const savePrintShopEmailSchema = z.object({
  email: z
    .string()
    .trim()
    .max(160, 'Adresse e-mail trop longue (max. 160 caractères).')
    .refine((v) => v === '' || z.string().email().safeParse(v).success, {
      message: 'Adresse e-mail invalide.',
    }),
});

export const sendDocumentsForPrintSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Adresse e-mail d’impression invalide.')
    .max(160, 'Adresse e-mail trop longue.'),
  slugs: z
    .array(documentSlugSchema)
    .min(1, 'Sélectionnez au moins un document à envoyer.')
    .max(2),
});

export type SaveDraftInput = z.infer<typeof saveDraftSchema>;
export type PublishDocumentInput = z.infer<typeof publishDocumentSchema>;
export type SavePrintShopEmailInput = z.infer<typeof savePrintShopEmailSchema>;
export type SendDocumentsForPrintInput = z.infer<typeof sendDocumentsForPrintSchema>;

export interface PublishedDocument {
  id: string;
  slug: DocumentSlug;
  title: string;
  content: string;
  paper_format: PaperFormat;
  orientation: PaperOrientation;
  current_version: number;
  change_summary: string | null;
  requires_revalidation: boolean;
  published_at: string | null;
}

export interface AdminOfficialDocument extends PublishedDocument {
  status: 'brouillon' | 'publie';
  has_draft: boolean;
  draft_title: string;
  draft_content: string;
  draft_paper_format: PaperFormat;
  draft_orientation: PaperOrientation;
  draft_change_summary: string | null;
  updated_at: string;
}

export interface DocumentVersionItem {
  id: string;
  document_id: string;
  version: number;
  title: string;
  content: string;
  paper_format: PaperFormat;
  orientation: PaperOrientation;
  change_summary: string;
  published_by: string | null;
  published_by_name: string | null;
  published_at: string;
}

export interface DocumentAcceptanceState {
  roiPublished: boolean;
  roiVersion: number | null;
  roiAcceptedVersion: number | null;
  roiNeedsRevalidation: boolean;
  roiChangeSummary: string | null;
  chartePublished: boolean;
  charteVersion: number | null;
  charteNeedsAck: boolean;
  charteChangeSummary: string | null;
}

export const REFERENTS_PLACEHOLDER = '{{LISTE_REFERENTS}}';
