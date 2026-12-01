-- =============================================================================
-- ENTAN — Migration fix-34 : la DURÉE devient une donnée de première classe,
-- et les JOURS OUVRÉS sont définis par le projet.
--
-- Avant : une action portait `start_date` et `due_date`. La durée n'existait
-- nulle part — `PlanningPage.linkActions` la reconstituait à chaque fois par
-- `diffDays(start, due)` pour la réappliquer après décalage. Symptôme d'un
-- modèle qui se bat contre lui-même : la grandeur qui compte était implicite.
--
-- Après : `duration_days` porte l'estimation, `due_date` reste l'engagement
-- (jamais déplacé automatiquement), `start_date` devient l'ancrage dérivé.
--
-- ⚠️ AUCUN BACKFILL, volontairement. L'écart entre les deux dates est en jours
-- CALENDAIRES ; `duration_days` est en jours OUVRÉS. Remplir la colonne depuis
-- cet écart écrirait des valeurs fausses qui ont l'air justes (3 jours à cheval
-- sur un week-end en vaudraient 5, définitivement). La durée se dérive donc à
-- la lecture tant qu'elle est nulle, et ne se matérialise que lorsqu'un
-- utilisateur la saisit.
--
-- Prérequis : fix-33 appliqué. Idempotent.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. La durée d'une action, en jours OUVRÉS
-- -----------------------------------------------------------------------------
ALTER TABLE actions ADD COLUMN IF NOT EXISTS duration_days SMALLINT;

COMMENT ON COLUMN actions.duration_days IS
  'Durée estimée en jours OUVRÉS (motif de semaine du projet). NULL = dérivée des dates.';

-- NOT VALID : on ne revalide pas les lignes existantes (toutes à NULL de toute
-- façon), la contrainte s'applique aux écritures futures.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'actions_duration_sane') THEN
    ALTER TABLE actions ADD CONSTRAINT actions_duration_sane
      CHECK (duration_days IS NULL OR duration_days BETWEEN 1 AND 365) NOT VALID;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Les jours ouvrés du projet
-- -----------------------------------------------------------------------------
-- Numéros ISO : 1 = lundi … 7 = dimanche. Choisi plutôt qu'un masque de bits
-- pour rester lisible tel quel dans une console SQL.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS working_days SMALLINT[] DEFAULT '{1,2,3,4,5}';

COMMENT ON COLUMN projects.working_days IS
  'Jours ouvrés du projet, numéros ISO (1 = lundi). Défaut lundi-vendredi.';

-- Au moins un jour : sans cela toute durée serait infinie et le Gantt bouclerait.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_working_days_non_vide') THEN
    ALTER TABLE projects ADD CONSTRAINT projects_working_days_non_vide
      CHECK (working_days IS NULL OR array_length(working_days, 1) >= 1) NOT VALID;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Cache PostgREST — sinon les écritures sur les nouvelles colonnes sont
--    rejetées silencieusement.
-- -----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
