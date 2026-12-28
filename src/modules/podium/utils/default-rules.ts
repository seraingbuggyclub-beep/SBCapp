export const DEFAULT_POINTS_SCALE: number[] = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export function buildDefaultRaceRules(mode: 'solo' | 'equipe'): string {
  if (mode === 'equipe') {
    return [
      '# Règlement Endurance par équipes',
      '',
      '## 1. Participation',
      'Ouvert aux membres du club et aux pilotes externes, sans distinction.',
      'Chaque équipe inscrit un nom d\'équipe et la liste complète de ses pilotes avant le départ.',
      '',
      '## 2. Format et finales',
      'Les équipes sont réparties librement selon le nombre d\'inscrits (finale unique ou finales A, B, C).',
      'Le classement général enchaîne automatiquement les finales selon le nombre réel de participants dans chaque groupe.',
      '',
      '## 3. Barème et manche flottante',
      'Les points sont attribués selon la position générale et le barème défini dans les paramètres de la course.',
      'Les places au-delà du barème valent 0 point par défaut.',
      'Si la manche flottante est activée, la ou les moins bonnes manches (ou absences) sont retirées du total saison.',
      '',
      '## 4. Départage des égalités',
      'En cas d\'égalité de points au classement général :',
      '1. Plus grand nombre de victoires.',
      '2. Meilleure place obtenue lors de la dernière manche disputée.',
      '',
      '## 5. Fair-play et sécurité',
      'Le respect du ROI et de la Charte de Bienveillance et de Comportement s\'applique à toute l\'équipe.',
    ].join('\n');
  }

  return [
    '# Règlement sportif de base',
    '',
    '## 1. Participation',
    'Les courses sont ouvertes aux membres du club et aux pilotes externes, sans distinction.',
    '',
    '## 2. Finales et classement du jour',
    'Le nombre de pilotes par finale (A, B, C...) est souple selon les présents.',
    'Le classement général du jour enchaîne automatiquement les finales selon le nombre réel de pilotes (ex. 8 en A, donc le 1er de B est 9e au général).',
    '',
    '## 3. Barème et manche flottante',
    'Les points sont attribués selon la position générale et le barème configuré pour ce type de course.',
    'Les places au-delà du barème valent 0 point par défaut.',
    'Si la manche flottante est activée, la ou les moins bonnes manches (ou absences) sont automatiquement retirées du cumul saison.',
    '',
    '## 4. Départage des égalités',
    'En cas d\'égalité de points au classement général :',
    '1. Plus grand nombre de victoires.',
    '2. Meilleure place obtenue lors de la dernière manche disputée.',
    '',
    '## 5. Esprit sportif',
    'Le ROI et la Charte de Bienveillance et de Comportement s\'appliquent à tous les participants.',
  ].join('\n');
}

export function getPointsForPosition(position: number, scale: number[]): number {
  if (position < 1 || !Array.isArray(scale)) return 0;
  const val = scale[position - 1];
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}
