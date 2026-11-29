import { formatarDataCivil } from '../../core/utils/date-mask.util';
import { Nutrients } from './dieta.models';

export function formatNutrient(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export function formatNutrientAmount(value: number | null | undefined): string {
  return value == null ? '—' : `${formatNutrient(value)} g`;
}

export function formatGrams(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

export function formatDate(value: string | null): string {
  return formatarDataCivil(value) || '—';
}

export function formatTime(value: string): string {
  const time = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!time || Number(time[1]) > 23 || Number(time[2]) > 59) {
    return value;
  }
  return `${time[1]}:${time[2]}`;
}

export function nutrientEntries(
  nutrients: Partial<Record<keyof Nutrients, number | null>>
): { label: string; value: string }[] {
  return [
    { label: 'Energia', value: nutrients.kcal == null ? '—' : `${formatNutrient(nutrients.kcal)} kcal` },
    { label: 'Proteínas', value: formatNutrientAmount(nutrients.proteinas) },
    { label: 'Carboidratos', value: formatNutrientAmount(nutrients.carboidratos) },
    { label: 'Gorduras', value: formatNutrientAmount(nutrients.gorduras) },
    { label: 'Fibras', value: formatNutrientAmount(nutrients.fibras) }
  ];
}
