-- =============================================================================
-- Migration : Documents officiels éditables (ROI et Charte de bienveillance)
-- Format par défaut : A3 portrait
-- Initialisation v1 : insérée en BROUILLON (status = 'brouillon', has_draft = true)
-- Non publiée, aucune notification déclenchée.
-- =============================================================================

-- 1. Helper RLS : vérifie si l'utilisateur courant est blacklisté (par email)
CREATE OR REPLACE FUNCTION public.is_blacklisted_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN btrim(COALESCE(
      auth.jwt() ->> 'email',
      (SELECT m.email FROM public.sbc_members m WHERE m.id = auth.uid()),
      ''
    )) = '' THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.blacklist b
      WHERE b.email IS NOT NULL
        AND btrim(b.email) <> ''
        AND lower(btrim(b.email)) = lower(btrim(COALESCE(
          auth.jwt() ->> 'email',
          (SELECT m.email FROM public.sbc_members m WHERE m.id = auth.uid()),
          ''
        )))
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_blacklisted_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_blacklisted_user() TO authenticated;

-- 2. Helper RLS : vérifie si l'utilisateur courant est un membre autorisé à lire
--    (authentifié, role <> 'daily_member', non blacklisté)
--    Les comptes 'visitor' sont explicitement inclus.
CREATE OR REPLACE FUNCTION public.is_authorized_document_reader()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    auth.uid() IS NOT NULL
    AND NOT public.is_blacklisted_user()
    AND EXISTS (
      SELECT 1
      FROM public.sbc_members m
      WHERE m.id = auth.uid()
        AND m.role::text <> 'daily_member'
    )
  );
$$;

REVOKE ALL ON FUNCTION public.is_authorized_document_reader() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_authorized_document_reader() TO authenticated;

-- 3. Table principale : public.official_documents
--    Séparation stricte entre champs publiés et champs brouillon (draft_*).
CREATE TABLE IF NOT EXISTS public.official_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug IN ('roi', 'charte_bienveillance')),
  title text NOT NULL,
  content text NOT NULL,
  paper_format text NOT NULL DEFAULT 'A3' CHECK (paper_format IN ('A4', 'A3')),
  orientation text NOT NULL DEFAULT 'portrait' CHECK (orientation IN ('portrait', 'landscape')),
  status text NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon', 'publie')),
  current_version integer NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  change_summary text,
  requires_revalidation boolean NOT NULL DEFAULT false,
  -- Champs de brouillon (jamais exposés aux non-admins)
  has_draft boolean NOT NULL DEFAULT true,
  draft_title text NOT NULL,
  draft_content text NOT NULL,
  draft_paper_format text NOT NULL DEFAULT 'A3' CHECK (draft_paper_format IN ('A4', 'A3')),
  draft_orientation text NOT NULL DEFAULT 'portrait' CHECK (draft_orientation IN ('portrait', 'landscape')),
  draft_change_summary text,
  -- Traçabilité
  published_at timestamptz,
  published_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL
);

-- 4. Historique immuable des versions publiées
CREATE TABLE IF NOT EXISTS public.official_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.official_documents(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version >= 1),
  title text NOT NULL,
  content text NOT NULL,
  paper_format text NOT NULL CHECK (paper_format IN ('A4', 'A3')),
  orientation text NOT NULL CHECK (orientation IN ('portrait', 'landscape')),
  change_summary text NOT NULL,
  published_by uuid REFERENCES public.sbc_members(id) ON DELETE SET NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version)
);

CREATE INDEX IF NOT EXISTS idx_official_document_versions_doc
  ON public.official_document_versions (document_id, version DESC);

-- 5. Traçabilité des revalidations / accusés de lecture
CREATE TABLE IF NOT EXISTS public.official_document_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.sbc_members(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.official_documents(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version >= 1),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, document_id, version)
);

CREATE INDEX IF NOT EXISTS idx_official_document_acceptances_doc_ver
  ON public.official_document_acceptances (document_id, version);
CREATE INDEX IF NOT EXISTS idx_official_document_acceptances_user
  ON public.official_document_acceptances (user_id);

-- 6. Activation RLS stricte
ALTER TABLE public.official_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.official_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.official_document_acceptances ENABLE ROW LEVEL SECURITY;

-- Policies : official_documents
DROP POLICY IF EXISTS "official_documents_select_admin" ON public.official_documents;
CREATE POLICY "official_documents_select_admin"
  ON public.official_documents FOR SELECT
  TO authenticated
  USING (public.is_sbc_admin());

DROP POLICY IF EXISTS "official_documents_insert_admin" ON public.official_documents;
CREATE POLICY "official_documents_insert_admin"
  ON public.official_documents FOR INSERT
  TO authenticated
  WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "official_documents_update_admin" ON public.official_documents;
CREATE POLICY "official_documents_update_admin"
  ON public.official_documents FOR UPDATE
  TO authenticated
  USING (public.is_sbc_admin())
  WITH CHECK (public.is_sbc_admin());

DROP POLICY IF EXISTS "official_documents_delete_admin" ON public.official_documents;
CREATE POLICY "official_documents_delete_admin"
  ON public.official_documents FOR DELETE
  TO authenticated
  USING (public.is_sbc_admin());

-- Policies : official_document_versions (lecture admin uniquement, immuable)
DROP POLICY IF EXISTS "official_document_versions_select_admin" ON public.official_document_versions;
CREATE POLICY "official_document_versions_select_admin"
  ON public.official_document_versions FOR SELECT
  TO authenticated
  USING (public.is_sbc_admin());

-- Policies : official_document_acceptances
DROP POLICY IF EXISTS "official_document_acceptances_select" ON public.official_document_acceptances;
CREATE POLICY "official_document_acceptances_select"
  ON public.official_document_acceptances FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_sbc_admin());

DROP POLICY IF EXISTS "official_document_acceptances_insert" ON public.official_document_acceptances;
CREATE POLICY "official_document_acceptances_insert"
  ON public.official_document_acceptances FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (public.is_sbc_admin() OR public.is_authorized_document_reader())
    AND EXISTS (
      SELECT 1
      FROM public.official_documents d
      WHERE d.id = document_id
        AND d.status = 'publie'
        AND d.current_version = version
    )
  );

-- 7. Vue sécurisée public_official_documents (masque les colonnes draft_*)
--    Note : comme official_documents n'expose les lignes en SELECT direct qu'aux admins,
--    cette vue s'appuie sur une RPC SECURITY DEFINER dédiée qui filtre explicitement
--    status = 'publie' ET public.is_authorized_document_reader() / public.is_sbc_admin(),
--    et ne retourne jamais les colonnes draft_*.
CREATE OR REPLACE FUNCTION public.get_published_official_documents()
RETURNS TABLE (
  id uuid,
  slug text,
  title text,
  content text,
  paper_format text,
  orientation text,
  current_version integer,
  change_summary text,
  requires_revalidation boolean,
  published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    d.id,
    d.slug,
    d.title,
    d.content,
    d.paper_format,
    d.orientation,
    d.current_version,
    d.change_summary,
    d.requires_revalidation,
    d.published_at
  FROM public.official_documents d
  WHERE d.status = 'publie'
    AND (public.is_sbc_admin() OR public.is_authorized_document_reader())
  ORDER BY d.slug ASC;
$$;

REVOKE ALL ON FUNCTION public.get_published_official_documents() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_published_official_documents() TO authenticated;

CREATE OR REPLACE VIEW public.public_official_documents
WITH (security_invoker = true)
AS
  SELECT
    d.id,
    d.slug,
    d.title,
    d.content,
    d.paper_format,
    d.orientation,
    d.current_version,
    d.change_summary,
    d.requires_revalidation,
    d.published_at
  FROM public.get_published_official_documents() d;

GRANT SELECT ON public.public_official_documents TO authenticated;

-- 8. RPC atomique de publication (admin uniquement)
CREATE OR REPLACE FUNCTION public.publish_official_document(
  p_document_id uuid,
  p_change_summary text
)
RETURNS TABLE (
  id uuid,
  slug text,
  title text,
  version integer,
  change_summary text,
  published_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc public.official_documents%ROWTYPE;
  v_next_version integer;
  v_now timestamptz := now();
  v_summary text := btrim(COALESCE(p_change_summary, ''));
BEGIN
  IF NOT public.is_sbc_admin() THEN
    RAISE EXCEPTION 'Action réservée aux administrateurs.';
  END IF;

  IF char_length(v_summary) < 10 THEN
    RAISE EXCEPTION 'Le résumé des changements doit contenir au moins 10 caractères.';
  END IF;

  IF char_length(v_summary) > 500 THEN
    RAISE EXCEPTION 'Le résumé des changements ne peut pas dépasser 500 caractères.';
  END IF;

  SELECT * INTO v_doc
  FROM public.official_documents
  WHERE official_documents.id = p_document_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document officiel introuvable.';
  END IF;

  -- Première publication : reste en version 1. Publications suivantes : incrément.
  IF v_doc.published_at IS NULL THEN
    v_next_version := 1;
  ELSE
    v_next_version := v_doc.current_version + 1;
  END IF;

  UPDATE public.official_documents
  SET
    title = v_doc.draft_title,
    content = v_doc.draft_content,
    paper_format = v_doc.draft_paper_format,
    orientation = v_doc.draft_orientation,
    change_summary = v_summary,
    draft_change_summary = v_summary,
    current_version = v_next_version,
    status = 'publie',
    has_draft = false,
    published_at = v_now,
    published_by = auth.uid(),
    updated_at = v_now,
    updated_by = auth.uid()
  WHERE official_documents.id = p_document_id;

  INSERT INTO public.official_document_versions (
    document_id,
    version,
    title,
    content,
    paper_format,
    orientation,
    change_summary,
    published_by,
    published_at
  ) VALUES (
    p_document_id,
    v_next_version,
    v_doc.draft_title,
    v_doc.draft_content,
    v_doc.draft_paper_format,
    v_doc.draft_orientation,
    v_summary,
    auth.uid(),
    v_now
  );

  RETURN QUERY
  SELECT
    p_document_id,
    v_doc.slug,
    v_doc.draft_title,
    v_next_version,
    v_summary,
    v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_official_document(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_official_document(uuid, text) TO authenticated;

-- 8b. RPC RGPD pour le marqueur dynamique {{LISTE_REFERENTS}} dans le ROI
--     Retourne uniquement nom, prénom et permissions/pistes (zéro email / téléphone),
--     en excluant explicitement les comptes de test.
CREATE OR REPLACE FUNCTION public.get_public_referents_list()
RETURNS TABLE (
  first_name text,
  last_name text,
  referent_permissions jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(m.first_name, ''),
    COALESCE(m.last_name, ''),
    COALESCE(m.referent_permissions, '{}'::jsonb)
  FROM public.sbc_members m
  WHERE m.role::text = 'referent'
    AND (public.is_sbc_admin() OR public.is_authorized_document_reader())
    AND lower(COALESCE(m.email, '')) NOT LIKE 'alice@%'
    AND lower(COALESCE(m.email, '')) NOT LIKE '%@example.com'
    AND lower(COALESCE(m.email, '')) NOT LIKE '%test%'
    AND lower(btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, ''))) NOT LIKE '%alice admin%'
    AND lower(btrim(COALESCE(m.first_name, '') || ' ' || COALESCE(m.last_name, ''))) NOT LIKE '%test%'
  ORDER BY m.last_name ASC, m.first_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_public_referents_list() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_referents_list() TO authenticated;

-- 9. Insertion initiale v1 en BROUILLON (non publiée, aucune notification)
--    Contenu extrait des PDF officiels A3 portrait (17/05/2026)
--    avec marqueur dynamique {{LISTE_REFERENTS}} pour le ROI.
INSERT INTO public.official_documents (
  slug,
  title,
  content,
  paper_format,
  orientation,
  status,
  current_version,
  change_summary,
  requires_revalidation,
  has_draft,
  draft_title,
  draft_content,
  draft_paper_format,
  draft_orientation,
  draft_change_summary
) VALUES (
  'roi',
  'Règlement d''Ordre Intérieur (ROI)',
  $roi$# RÈGLEMENT D'ORDRE INTÉRIEUR (ROI)

SERAING BUGGY CLUB ASBL - Version du 17/05/2026 - Approuvé par le Conseil d'administration

## DISPOSITIONS GÉNÉRALES

### Article 1 - Acceptation automatique du ROI
Toute personne devenant membre adhérent accepte automatiquement et sans réserve le présent ROI. Le paiement de la cotisation vaut signature et acceptation intégrale du ROI et des statuts. Le ROI peut être modifié à tout moment par le Conseil d'administration. Les modifications sont immédiatement applicables.

### Article 2 - Siège social
Le siège social de l'association est établi à : Rue Bigaye 60, 4101 Jemeppe-sur-Meuse. Toute modification future peut être décidée par le Conseil d'administration et sera automatiquement mise à jour dans le ROI.

## ORGANISATION INTERNE

### Article 3 - Membres adhérents
Toute personne s'acquittant de la cotisation et acceptée par le Comité devient membre adhérent. Le Comité peut refuser une demande d'adhésion sans devoir motiver publiquement sa décision. Les membres adhérents n'ont pas le droit de vote à l'Assemblée générale. Ils doivent être en ordre d'assurance FBA et familiale.

### Article 4 - Membres effectifs
Les membres effectifs sont :
- Les membres fondateurs,
- Ainsi que toute personne ultérieurement admise comme membre effectif par l'Assemblée générale, conformément aux statuts.

Ils disposent du droit de vote à l'Assemblée générale.

### Article 5 - Conseil d'administration

#### 5.1 Administrateurs fondateurs (mandat illimité)
- Piccolo Eli - Président
- Galloy Stéphane - Vice-président et Secrétaire
- Symon Sacha - Vice-président et Trésorier

#### 5.2 Administrateurs non fondateurs à responsabilités étendues (Référents)
{{LISTE_REFERENTS}}

#### 5.3 Catégories internes d'administrateurs
Les catégories suivantes peuvent être utilisées à titre interne :
- Administrateur "honorifique ou senior" : Meunier Patrick (Membre honorifique, renouvellement automatique : Oui)

Ces distinctions sont internes au club et n'accordent aucun droit particulier au sens du CSA ou des statuts.

### Article 6 - Conditions d'accès au Conseil d'administration
Pour devenir administrateur non fondateur à responsabilités étendues, il faut :
1. Être adhérent depuis au moins un an.
2. Être en ordre de cotisation et d'assurance.
3. Avoir un comportement exemplaire.
4. Participer activement à la vie du club.
5. Ne présenter aucun conflit d'intérêt.
6. Être approuvé par l'Assemblée générale (membres effectifs).
7. Signer l'engagement moral du club.

Le Conseil d'administration peut, à l'unanimité (100 %), décider de déroger aux conditions ci-dessus et accepter une candidature exceptionnelle.

### Article 7 - Gestion journalière
Le CA peut déléguer la gestion journalière à un ou plusieurs membres. Elle comprend notamment :
- Ouverture/fermeture du site,
- Gestion des clés et codes,
- Communication interne,
- Achats courants,
- Gestion des inscriptions,
- Maintenance légère,
- Organisation des permanences.

Le mandat prend fin automatiquement :
- Sur décision du CA,
- En cas de comportement inadapté,
- Si la personne quitte le CA (si applicable).

Gestion journalière : Piccolo Eli (Président, début mandat 17/05/2026, renouvellement automatique : Oui).

## 3. COTISATIONS ET ASSURANCES

### Article 8 - Cotisation annuelle
Le montant de la cotisation annuelle est fixé à 80€ + 10€ d'assurance FBA obligatoire.
La cotisation couvre :
- Infrastructures,
- Fonctionnement,
- Entretien,
- Charges administratives.
Elle est non remboursable. Validité : du 1er janvier au 31 décembre. Le CA peut accorder des réductions ou facilités de paiement.

### Article 9 - Droit d'entrée "à la séance"
Le montant du droit d'entrée est fixé à 10€ par jour. Accès limité à la journée. Assurance obligatoire. Non remboursable.

### Article 10 - Assurance
Assurance FBA obligatoire. Assurance familiale obligatoire. Preuve exigible à tout moment.

## 4. BÉNÉVOLAT ET PERMANENCES

### Article 11 - Bénévolat
Chaque membre est encouragé à participer aux activités du club. Le CA peut organiser des journées bénévoles donnant droit à des avantages (réductions, accès prolongé...). Toute aide est bénévole et non rémunérée.

### Article 12 - Permanences
Le CA peut organiser des permanences lors d'événements, courses ou travaux. Les membres ayant accepté s'engagent à être présents.

## 5. UTILISATION DES INFRASTRUCTURES

### Article 13 - Accès aux infrastructures
Accès réservé aux membres en ordre de cotisation ou visiteurs payants. Catégories autorisées :
- Astro : 1/10 électrique
- Terre : 1/10 et 1/8 électrique
- Crawler : véhicules électriques

Véhicules thermiques interdits sur tout le site, sauf tondeuse et matériel d'entretien.

La dernière personne quittant le site doit fermer la barrière avec le cadenas.

### Article 14 - Accès visiteurs
Les simples visiteurs ne peuvent pas accéder à la piste. Les visiteurs autorisés à accéder doivent être accompagnés d'un membre du CA. Le membre invitant est responsable du visiteur.

### Article 15 - Contrôle des accès
Licence FBA ou preuve de cotisation obligatoire. Code du cadenas strictement confidentiel.

### Article 16 - Sécurité
- Chaussures fermées obligatoires.
- Accès piste uniquement par l'escalier.
- Réparations interdites sur la piste.
- Batteries LiPo homologuées + sac de charge obligatoire.

## 6. DOCUMENTS ANNEXES

### Article 17 - Code de bienveillance
Document séparé, approuvé par le CA. Obligatoire pour tous les membres.

### Article 18 - Droit à l'image
Les membres acceptent d'être filmés/photographiés pour la communication du club. Les visiteurs peuvent refuser verbalement ou par écrit.

### Article 19 - Drones
- Usage interdit sans autorisation du CA.
- Le pilote reste seul responsable en cas de dégât ou d'infraction à la loi.

### Article 20 - Alcool et drogues
- Drogues interdites.
- Alcool autorisé avec modération.
- Toute personne en état d'ébriété sera exclue du site.
- La responsabilité du club est formellement exclue si un individu ayant fait usage de stupéfiants ou d'alcool prend l'initiative de conduire un véhicule au moment de quitter l'enceinte du site.
- Chaque membre reste responsable de ses actes et déplacements.

### Article 21 - Horaires
Fixés par le CA. Adaptables selon météo, travaux, événements, nuisances.

### Article 22 - Responsabilité
Le club n'est pas responsable des vols, pertes ou dégradations. Chaque membre est responsable de son matériel.

### Article 23 - Litiges internes
Le CA tente une médiation. En cas d'échec, les membres effectifs tranchent.

## 7. SANCTIONS

### Article 24 - Sanctions disciplinaires
- Avertissement verbal
- Avertissement écrit
- Suspension temporaire
- Interdiction d'accès immédiate

### Article 25 - Motifs de sanctions
- Non-respect du ROI
- Comportement agressif
- Mise en danger
- Dégradation volontaire
- Fraude ou mensonge
- Non-paiement
- Non-respect sécurité
- Non-respect Code de bienveillance
- Divulgation du code du cadenas

## 8. RÈGLEMENT FÉDÉRAL

### Article 26 - Règlement FBA
Le règlement FBA s'applique lors des entraînements et compétitions.

## 9. ENTRÉE EN VIGUEUR

### Article 27 - Entrée en vigueur
Le présent ROI entre en vigueur immédiatement après son adoption par le Conseil d'administration.

La dernière personne qui quitte le club doit OBLIGATOIREMENT fermer la barrière avec la chaîne et le cadenas.

## Récapitulatif des informations
- Cotisation annuelle : 80€
- Assurance FBA : 10€ obligatoire
- Licence course CB : 10€
- La journée : 10€ (+ assurance obligatoire)

### Personnes de contact
- Eli Piccolo (Président) : 0476 36 64 73
- Galloy Stéphane (Vice-président et Secrétaire) : 0477 59 29 97
- Sacha Symon (Trésorier) : 0496 52 17 29

### Référents
{{LISTE_REFERENTS}}

### Gestion journalière
- Eli Piccolo

### Siège social
Rue Bigaye 60, 4101 Jemeppe-sur-Meuse$roi$,
  'A3',
  'portrait',
  'brouillon',
  1,
  NULL,
  true,
  true,
  'Règlement d''Ordre Intérieur (ROI)',
  $roi_draft$# RÈGLEMENT D'ORDRE INTÉRIEUR (ROI)

SERAING BUGGY CLUB ASBL - Version du 17/05/2026 - Approuvé par le Conseil d'administration

## DISPOSITIONS GÉNÉRALES

### Article 1 - Acceptation automatique du ROI
Toute personne devenant membre adhérent accepte automatiquement et sans réserve le présent ROI. Le paiement de la cotisation vaut signature et acceptation intégrale du ROI et des statuts. Le ROI peut être modifié à tout moment par le Conseil d'administration. Les modifications sont immédiatement applicables.

### Article 2 - Siège social
Le siège social de l'association est établi à : Rue Bigaye 60, 4101 Jemeppe-sur-Meuse. Toute modification future peut être décidée par le Conseil d'administration et sera automatiquement mise à jour dans le ROI.

## ORGANISATION INTERNE

### Article 3 - Membres adhérents
Toute personne s'acquittant de la cotisation et acceptée par le Comité devient membre adhérent. Le Comité peut refuser une demande d'adhésion sans devoir motiver publiquement sa décision. Les membres adhérents n'ont pas le droit de vote à l'Assemblée générale. Ils doivent être en ordre d'assurance FBA et familiale.

### Article 4 - Membres effectifs
Les membres effectifs sont :
- Les membres fondateurs,
- Ainsi que toute personne ultérieurement admise comme membre effectif par l'Assemblée générale, conformément aux statuts.

Ils disposent du droit de vote à l'Assemblée générale.

### Article 5 - Conseil d'administration

#### 5.1 Administrateurs fondateurs (mandat illimité)
- Piccolo Eli - Président
- Galloy Stéphane - Vice-président et Secrétaire
- Symon Sacha - Vice-président et Trésorier

#### 5.2 Administrateurs non fondateurs à responsabilités étendues (Référents)
{{LISTE_REFERENTS}}

#### 5.3 Catégories internes d'administrateurs
Les catégories suivantes peuvent être utilisées à titre interne :
- Administrateur "honorifique ou senior" : Meunier Patrick (Membre honorifique, renouvellement automatique : Oui)

Ces distinctions sont internes au club et n'accordent aucun droit particulier au sens du CSA ou des statuts.

### Article 6 - Conditions d'accès au Conseil d'administration
Pour devenir administrateur non fondateur à responsabilités étendues, il faut :
1. Être adhérent depuis au moins un an.
2. Être en ordre de cotisation et d'assurance.
3. Avoir un comportement exemplaire.
4. Participer activement à la vie du club.
5. Ne présenter aucun conflit d'intérêt.
6. Être approuvé par l'Assemblée générale (membres effectifs).
7. Signer l'engagement moral du club.

Le Conseil d'administration peut, à l'unanimité (100 %), décider de déroger aux conditions ci-dessus et accepter une candidature exceptionnelle.

### Article 7 - Gestion journalière
Le CA peut déléguer la gestion journalière à un ou plusieurs membres. Elle comprend notamment :
- Ouverture/fermeture du site,
- Gestion des clés et codes,
- Communication interne,
- Achats courants,
- Gestion des inscriptions,
- Maintenance légère,
- Organisation des permanences.

Le mandat prend fin automatiquement :
- Sur décision du CA,
- En cas de comportement inadapté,
- Si la personne quitte le CA (si applicable).

Gestion journalière : Piccolo Eli (Président, début mandat 17/05/2026, renouvellement automatique : Oui).

## 3. COTISATIONS ET ASSURANCES

### Article 8 - Cotisation annuelle
Le montant de la cotisation annuelle est fixé à 80€ + 10€ d'assurance FBA obligatoire.
La cotisation couvre :
- Infrastructures,
- Fonctionnement,
- Entretien,
- Charges administratives.
Elle est non remboursable. Validité : du 1er janvier au 31 décembre. Le CA peut accorder des réductions ou facilités de paiement.

### Article 9 - Droit d'entrée "à la séance"
Le montant du droit d'entrée est fixé à 10€ par jour. Accès limité à la journée. Assurance obligatoire. Non remboursable.

### Article 10 - Assurance
Assurance FBA obligatoire. Assurance familiale obligatoire. Preuve exigible à tout moment.

## 4. BÉNÉVOLAT ET PERMANENCES

### Article 11 - Bénévolat
Chaque membre est encouragé à participer aux activités du club. Le CA peut organiser des journées bénévoles donnant droit à des avantages (réductions, accès prolongé...). Toute aide est bénévole et non rémunérée.

### Article 12 - Permanences
Le CA peut organiser des permanences lors d'événements, courses ou travaux. Les membres ayant accepté s'engagent à être présents.

## 5. UTILISATION DES INFRASTRUCTURES

### Article 13 - Accès aux infrastructures
Accès réservé aux membres en ordre de cotisation ou visiteurs payants. Catégories autorisées :
- Astro : 1/10 électrique
- Terre : 1/10 et 1/8 électrique
- Crawler : véhicules électriques

Véhicules thermiques interdits sur tout le site, sauf tondeuse et matériel d'entretien.

La dernière personne quittant le site doit fermer la barrière avec le cadenas.

### Article 14 - Accès visiteurs
Les simples visiteurs ne peuvent pas accéder à la piste. Les visiteurs autorisés à accéder doivent être accompagnés d'un membre du CA. Le membre invitant est responsable du visiteur.

### Article 15 - Contrôle des accès
Licence FBA ou preuve de cotisation obligatoire. Code du cadenas strictement confidentiel.

### Article 16 - Sécurité
- Chaussures fermées obligatoires.
- Accès piste uniquement par l'escalier.
- Réparations interdites sur la piste.
- Batteries LiPo homologuées + sac de charge obligatoire.

## 6. DOCUMENTS ANNEXES

### Article 17 - Code de bienveillance
Document séparé, approuvé par le CA. Obligatoire pour tous les membres.

### Article 18 - Droit à l'image
Les membres acceptent d'être filmés/photographiés pour la communication du club. Les visiteurs peuvent refuser verbalement ou par écrit.

### Article 19 - Drones
- Usage interdit sans autorisation du CA.
- Le pilote reste seul responsable en cas de dégât ou d'infraction à la loi.

### Article 20 - Alcool et drogues
- Drogues interdites.
- Alcool autorisé avec modération.
- Toute personne en état d'ébriété sera exclue du site.
- La responsabilité du club est formellement exclue si un individu ayant fait usage de stupéfiants ou d'alcool prend l'initiative de conduire un véhicule au moment de quitter l'enceinte du site.
- Chaque membre reste responsable de ses actes et déplacements.

### Article 21 - Horaires
Fixés par le CA. Adaptables selon météo, travaux, événements, nuisances.

### Article 22 - Responsabilité
Le club n'est pas responsable des vols, pertes ou dégradations. Chaque membre est responsable de son matériel.

### Article 23 - Litiges internes
Le CA tente une médiation. En cas d'échec, les membres effectifs tranchent.

## 7. SANCTIONS

### Article 24 - Sanctions disciplinaires
- Avertissement verbal
- Avertissement écrit
- Suspension temporaire
- Interdiction d'accès immédiate

### Article 25 - Motifs de sanctions
- Non-respect du ROI
- Comportement agressif
- Mise en danger
- Dégradation volontaire
- Fraude ou mensonge
- Non-paiement
- Non-respect sécurité
- Non-respect Code de bienveillance
- Divulgation du code du cadenas

## 8. RÈGLEMENT FÉDÉRAL

### Article 26 - Règlement FBA
Le règlement FBA s'applique lors des entraînements et compétitions.

## 9. ENTRÉE EN VIGUEUR

### Article 27 - Entrée en vigueur
Le présent ROI entre en vigueur immédiatement après son adoption par le Conseil d'administration.

La dernière personne qui quitte le club doit OBLIGATOIREMENT fermer la barrière avec la chaîne et le cadenas.

## Récapitulatif des informations
- Cotisation annuelle : 80€
- Assurance FBA : 10€ obligatoire
- Licence course CB : 10€
- La journée : 10€ (+ assurance obligatoire)

### Personnes de contact
- Eli Piccolo (Président) : 0476 36 64 73
- Galloy Stéphane (Vice-président et Secrétaire) : 0477 59 29 97
- Sacha Symon (Trésorier) : 0496 52 17 29

### Référents
{{LISTE_REFERENTS}}

### Gestion journalière
- Eli Piccolo

### Siège social
Rue Bigaye 60, 4101 Jemeppe-sur-Meuse$roi_draft$,
  'A3',
  'portrait',
  'Import initial du ROI officiel (brouillon en attente de relecture avant première publication).'
) ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.official_documents (
  slug,
  title,
  content,
  paper_format,
  orientation,
  status,
  current_version,
  change_summary,
  requires_revalidation,
  has_draft,
  draft_title,
  draft_content,
  draft_paper_format,
  draft_orientation,
  draft_change_summary
) VALUES (
  'charte_bienveillance',
  'Charte de Bienveillance et de Comportement',
  $charte$# CHARTE DE BIENVEILLANCE ET DE COMPORTEMENT

SERAING BUGGY CLUB ASBL - Version du 17/05/2026 - Document approuvé par le Conseil d'administration, annexé au Règlement d'Ordre Intérieur (ROI)

## 1. Objet de la charte
La présente charte a pour objectif :
- De garantir un climat sain, respectueux et constructif au sein du club,
- De prévenir les comportements nuisibles,
- De protéger les membres, bénévoles et administrateurs,
- D'assurer une communication claire et bienveillante,
- De préserver l'image du Seraing Buggy Club ASBL.

Elle s'applique à tous les membres, sans exception.

## 2. Principes fondamentaux
Chaque membre s'engage à :
1. Respecter les autres membres, bénévoles, visiteurs et administrateurs.
2. Communiquer de manière honnête, calme et constructive.
3. S'abstenir de toute forme de rumeur, diffamation ou propagation d'informations non vérifiées.
4. Ne pas nuire volontairement à l'image du club, que ce soit sur place ou en ligne.
5. Éviter les conflits inutiles et privilégier le dialogue direct.
6. Respecter les décisions du Conseil d'administration, même en cas de désaccord.
7. Préserver la confidentialité des discussions internes du club.
8. Signaler tout comportement dangereux ou irrespectueux au CA.
9. Adopter un comportement exemplaire lors des événements internes et externes.
10. Contribuer à un climat positif, propice au plaisir et à la pratique du modélisme.

## 3. Interdictions formelles
Sont strictement interdits :

### 3.1 - Rumeurs, mensonges et diffamation
- Propager des informations non vérifiées.
- Inventer ou amplifier des faits pour nuire à un membre ou au club.
- Accuser sans preuve.
- Entretenir volontairement un climat de suspicion.

### 3.2 - Déstabilisation du club
- Saboter les décisions du CA.
- Chercher à diviser les membres.
- Dénigrer publiquement le club ou ses dirigeants.
- Créer des groupes privés visant à nuire au club.

### 3.3 - Harcèlement ou agressivité
- Insultes, moqueries, intimidation.
- Pressions psychologiques.
- Attaques personnelles.
- Comportements hostiles répétés.

### 3.4 - Comportements toxiques
- Attitudes négatives répétées.
- Provocations.
- Déclarations incendiaires.
- Manipulations ou mensonges destinés à créer des tensions.

## 4. Communication interne
Pour éviter les malentendus :
1. Les membres doivent poser leurs questions directement au CA.
2. Les décisions officielles sont communiquées via : Page Facebook officielle, Groupe Messenger officiel, Affichage au club, Mail (si applicable).
3. Les discussions privées ne font pas foi.
4. Les membres doivent éviter les interprétations personnelles.

## 5. Procédure en cas de problème
En cas de conflit, rumeur ou comportement nuisible :
1. Le membre concerné doit contacter un administrateur.
2. Le CA peut organiser une médiation.
3. Le CA peut demander des explications aux personnes impliquées.
4. Le CA peut rappeler les règles de la charte.
5. Le CA peut appliquer les sanctions prévues au ROI.

## 6. Sanctions liées à la charte
Le non-respect de la charte entraîne les sanctions prévues dans le ROI :
- Avertissement verbal
- Avertissement écrit
- Suspension temporaire
- Interdiction d'accès immédiate
- Proposition d'exclusion à l'Assemblée générale (seule instance habilitée)

Les comportements suivants sont considérés comme graves :
- Propagation volontaire de fausses informations,
- Tentative de nuire au club ou à un membre,
- Diffamation,
- Violence physique,
- Harcèlement,
- Agressivité répétée,
- Sabotage des décisions du CA.

## 7. Engagement du membre
Tout membre du Seraing Buggy Club ASBL reconnaît :
- Avoir pris connaissance de la présente charte,
- S'engager à la respecter,
- Comprendre que son non-respect peut entraîner des sanctions.

## 8. Mise à jour
La charte peut être modifiée à tout moment par le Conseil d'administration. La version la plus récente est celle annexée au ROI.$charte$,
  'A3',
  'portrait',
  'brouillon',
  1,
  NULL,
  false,
  true,
  'Charte de Bienveillance et de Comportement',
  $charte_draft$# CHARTE DE BIENVEILLANCE ET DE COMPORTEMENT

SERAING BUGGY CLUB ASBL - Version du 17/05/2026 - Document approuvé par le Conseil d'administration, annexé au Règlement d'Ordre Intérieur (ROI)

## 1. Objet de la charte
La présente charte a pour objectif :
- De garantir un climat sain, respectueux et constructif au sein du club,
- De prévenir les comportements nuisibles,
- De protéger les membres, bénévoles et administrateurs,
- D'assurer une communication claire et bienveillante,
- De préserver l'image du Seraing Buggy Club ASBL.

Elle s'applique à tous les membres, sans exception.

## 2. Principes fondamentaux
Chaque membre s'engage à :
1. Respecter les autres membres, bénévoles, visiteurs et administrateurs.
2. Communiquer de manière honnête, calme et constructive.
3. S'abstenir de toute forme de rumeur, diffamation ou propagation d'informations non vérifiées.
4. Ne pas nuire volontairement à l'image du club, que ce soit sur place ou en ligne.
5. Éviter les conflits inutiles et privilégier le dialogue direct.
6. Respecter les décisions du Conseil d'administration, même en cas de désaccord.
7. Préserver la confidentialité des discussions internes du club.
8. Signaler tout comportement dangereux ou irrespectueux au CA.
9. Adopter un comportement exemplaire lors des événements internes et externes.
10. Contribuer à un climat positif, propice au plaisir et à la pratique du modélisme.

## 3. Interdictions formelles
Sont strictement interdits :

### 3.1 - Rumeurs, mensonges et diffamation
- Propager des informations non vérifiées.
- Inventer ou amplifier des faits pour nuire à un membre ou au club.
- Accuser sans preuve.
- Entretenir volontairement un climat de suspicion.

### 3.2 - Déstabilisation du club
- Saboter les décisions du CA.
- Chercher à diviser les membres.
- Dénigrer publiquement le club ou ses dirigeants.
- Créer des groupes privés visant à nuire au club.

### 3.3 - Harcèlement ou agressivité
- Insultes, moqueries, intimidation.
- Pressions psychologiques.
- Attaques personnelles.
- Comportements hostiles répétés.

### 3.4 - Comportements toxiques
- Attitudes négatives répétées.
- Provocations.
- Déclarations incendiaires.
- Manipulations ou mensonges destinés à créer des tensions.

## 4. Communication interne
Pour éviter les malentendus :
1. Les membres doivent poser leurs questions directement au CA.
2. Les décisions officielles sont communiquées via : Page Facebook officielle, Groupe Messenger officiel, Affichage au club, Mail (si applicable).
3. Les discussions privées ne font pas foi.
4. Les membres doivent éviter les interprétations personnelles.

## 5. Procédure en cas de problème
En cas de conflit, rumeur ou comportement nuisible :
1. Le membre concerné doit contacter un administrateur.
2. Le CA peut organiser une médiation.
3. Le CA peut demander des explications aux personnes impliquées.
4. Le CA peut rappeler les règles de la charte.
5. Le CA peut appliquer les sanctions prévues au ROI.

## 6. Sanctions liées à la charte
Le non-respect de la charte entraîne les sanctions prévues dans le ROI :
- Avertissement verbal
- Avertissement écrit
- Suspension temporaire
- Interdiction d'accès immédiate
- Proposition d'exclusion à l'Assemblée générale (seule instance habilitée)

Les comportements suivants sont considérés comme graves :
- Propagation volontaire de fausses informations,
- Tentative de nuire au club ou à un membre,
- Diffamation,
- Violence physique,
- Harcèlement,
- Agressivité répétée,
- Sabotage des décisions du CA.

## 7. Engagement du membre
Tout membre du Seraing Buggy Club ASBL reconnaît :
- Avoir pris connaissance de la présente charte,
- S'engager à la respecter,
- Comprendre que son non-respect peut entraîner des sanctions.

## 8. Mise à jour
La charte peut être modifiée à tout moment par le Conseil d'administration. La version la plus récente est celle annexée au ROI.$charte_draft$,
  'A3',
  'portrait',
  'Import initial de la Charte de bienveillance (brouillon en attente de relecture avant première publication).'
) ON CONFLICT (slug) DO NOTHING;
