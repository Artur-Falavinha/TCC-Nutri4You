import { StyleSheet, Text, View } from 'react-native';

import { formatGrams, formatNutrientAmount, nutrientEntries } from '../../../features/dieta/dieta.formatters';
import { MacroDistribution, Nutrients } from '../../../features/dieta/dieta.models';
import { colors, fontFamily, radius, shadows, spacing } from '../../../theme/tokens';

interface NutrientSummaryCardProps {
  title: string;
  nutrients: Nutrients;
  distribution?: MacroDistribution | null;
  subtitle?: string;
  /** `goals` exibe o percentual energético em destaque e as gramas como valor secundário. */
  mode?: 'summary' | 'goals';
}

interface GoalRow {
  key: string;
  label: string;
  primary: string;
  secondary?: string;
}

function percentOfEnergy(grams: number, kcal: number, factor: number): number {
  return kcal > 0 ? Math.round(((grams * factor) / kcal) * 100 * 100) / 100 : 0;
}

export function buildGoalRows(nutrients: Nutrients, distribution?: MacroDistribution | null): GoalRow[] {
  const rows: GoalRow[] = [
    { key: 'kcal', label: 'Calorias', primary: `${formatGrams(nutrients.kcal)} kcal` }
  ];
  const macros = [
    { key: 'carboidratos', label: 'Carboidratos', grams: nutrients.carboidratos, factor: 4, informed: distribution?.carboidratos },
    { key: 'proteinas', label: 'Proteínas', grams: nutrients.proteinas, factor: 4, informed: distribution?.proteinas },
    { key: 'gorduras', label: 'Gorduras', grams: nutrients.gorduras, factor: 9, informed: distribution?.gorduras }
  ];
  macros.forEach((macro) => {
    const percent = macro.informed ?? percentOfEnergy(macro.grams, nutrients.kcal, macro.factor);
    rows.push({
      key: macro.key,
      label: macro.label,
      primary: `${formatGrams(percent)}%`,
      secondary: `${formatGrams(macro.grams)} g`
    });
  });
  if (nutrients.fibras != null) {
    rows.push({ key: 'fibras', label: 'Fibras', primary: formatNutrientAmount(nutrients.fibras) });
  }
  return rows;
}

export function NutrientSummaryCard({
  title,
  nutrients,
  distribution,
  subtitle,
  mode = 'summary'
}: NutrientSummaryCardProps) {
  if (mode === 'goals') {
    return (
      <View style={styles.card} testID="nutrient-goals-card">
        <View style={styles.headerBlock}>
          <Text style={styles.title} accessibilityRole="header" aria-level={2}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        <View>
          {buildGoalRows(nutrients, distribution).map((row, index, all) => (
            <View
              key={row.key}
              style={[styles.goalRow, index === all.length - 1 && styles.goalRowLast]}
              testID={`nutrient-goal-row-${row.key}`}
            >
              <Text style={styles.goalLabel}>
                {row.label}
                {row.secondary ? (
                  <Text style={styles.goalSecondary} testID={`nutrient-goal-secondary-${row.key}`}>
                    {` ${row.secondary}`}
                  </Text>
                ) : null}
              </Text>
              <Text style={styles.goalPrimary} testID={`nutrient-goal-primary-${row.key}`}>
                {row.primary}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  const entries = nutrientEntries(nutrients);

  return (
    <View style={styles.card} testID="nutrient-summary-card">
      <View style={styles.headerBlock}>
        <Text style={styles.title} accessibilityRole="header" aria-level={2}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <View style={styles.grid}>
        {entries.map(entry => (
          <View key={entry.label} style={styles.cell}>
            <Text style={styles.label}>{entry.label}</Text>
            <Text style={styles.value}>{entry.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
    ...shadows.card
  },
  headerBlock: {
    gap: 2
  },
  title: {
    color: colors.brandDeep,
    fontFamily: fontFamily.extrabold,
    fontSize: 18,
    lineHeight: 25
  },
  subtitle: {
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    fontSize: 13,
    lineHeight: 19
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm
  },
  cell: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 120,
    backgroundColor: colors.page,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 6
  },
  label: {
    flexShrink: 1,
    color: colors.textSecondary,
    fontFamily: fontFamily.semibold,
    fontSize: 13
  },
  value: {
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: 16,
    fontVariant: ['tabular-nums']
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  goalRowLast: {
    borderBottomWidth: 0
  },
  goalLabel: {
    flexShrink: 1,
    color: colors.text,
    fontFamily: fontFamily.semibold,
    fontSize: 14
  },
  goalSecondary: {
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    fontSize: 13
  },
  goalPrimary: {
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: 18,
    fontVariant: ['tabular-nums']
  }
});
