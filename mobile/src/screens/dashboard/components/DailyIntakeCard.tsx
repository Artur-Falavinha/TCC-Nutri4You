import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import DietIcon from '../../../assets/appointments/nav-diet.svg';
import { useAppAlert } from '../../../components/feedback/AppAlertProvider';
import { SectionCardHeader, sectionCardStyles } from '../../../components/layout/SectionCardHeader';
import { colors, fontFamily, radius, spacing } from '../../../theme/tokens';

type MedidaConsumo = { consumido: number | null; prescrito: number | null; meta: number | null };

type Props = {
  calorias: MedidaConsumo;
  proteinas: MedidaConsumo;
  carboidratos: MedidaConsumo;
};

const TAMANHO_ANEL = 80;
const ESPESSURA_ANEL = 6;
const CENTRO_ANEL = TAMANHO_ANEL / 2;
const RAIO_ANEL = (TAMANHO_ANEL - ESPESSURA_ANEL) / 2;
const CIRCUNFERENCIA_ANEL = 2 * Math.PI * RAIO_ANEL;
const EXPLICACAO_CONSUMO = 'O percentual representa o consumo das refeições previstas para hoje. Os totais prescritos podem variar em relação às metas nutricionais definidas pelo nutricionista.';

function percentualCumprido({ consumido, prescrito }: MedidaConsumo): number | null {
  if (consumido == null || prescrito == null || !Number.isFinite(consumido)
    || !Number.isFinite(prescrito) || prescrito <= 0) return null;
  return Math.min(100, Math.max(0, consumido / prescrito * 100));
}

function textoPercentual(percentual: number | null): string {
  if (percentual === null) return '—';
  return `${percentual.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

function rotuloCumprimento(nutriente: string, percentual: number | null): string {
  return percentual === null ? `Cumprimento de ${nutriente} indisponível`
    : `Cumprimento de ${nutriente}: ${textoPercentual(percentual)}`;
}

function quantidade(valor: number | null, unidade = ''): string {
  return valor == null || !Number.isFinite(valor) ? '—'
    : valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + (unidade ? ` ${unidade}` : '');
}

export function DailyIntakeCard({ calorias, proteinas, carboidratos }: Props) {
  const { showAlert } = useAppAlert();
  const percentual = percentualCumprido(calorias);
  const progressoCalorias = (percentual ?? 0) / 100;

  return (
    <View style={sectionCardStyles.superficie} testID="dashboard-consumo-card">
      <View style={styles.cabecalho}>
        <View style={styles.titulo}><SectionCardHeader titulo="Consumo diário" icone="activity" /></View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Entenda o percentual de consumo"
          onPress={() => showAlert('Percentual de consumo', EXPLICACAO_CONSUMO, [{ text: 'Entendi' }])}
          style={styles.informacao}
        >
          <Feather name="info" size={20} color={colors.brandDark} aria-hidden />
        </Pressable>
      </View>

      <View style={styles.resumo}>
        <View style={styles.calorias}>
          <Text style={styles.valorCalorias}>
            {quantidade(calorias.consumido)}
            {calorias.consumido !== null && <Text style={styles.unidade}> kcal</Text>}
          </Text>
          <Text style={styles.meta}>Prescrito hoje: {quantidade(calorias.prescrito, 'kcal')}</Text>
          <Text style={styles.meta}>Meta: {quantidade(calorias.meta, 'kcal')}</Text>
        </View>

        <View style={styles.anel}>
          <View aria-hidden>
            <Svg width={TAMANHO_ANEL} height={TAMANHO_ANEL}>
              <Circle cx={CENTRO_ANEL} cy={CENTRO_ANEL} r={RAIO_ANEL}
                stroke={colors.white} strokeWidth={ESPESSURA_ANEL} fill="none" />
              {progressoCalorias > 0 && (
                <Circle
                  cx={CENTRO_ANEL}
                  cy={CENTRO_ANEL}
                  r={RAIO_ANEL}
                  stroke={colors.brand}
                  strokeWidth={ESPESSURA_ANEL}
                  strokeDasharray={[CIRCUNFERENCIA_ANEL, CIRCUNFERENCIA_ANEL]}
                  strokeDashoffset={CIRCUNFERENCIA_ANEL * (1 - progressoCalorias)}
                  strokeLinecap="round"
                  fill="none"
                  rotation={-90}
                  originX={CENTRO_ANEL}
                  originY={CENTRO_ANEL}
                />
              )}
            </Svg>
          </View>
          <View style={styles.centroAnel}>
            <Text
              style={styles.percentualCalorias}
              maxFontSizeMultiplier={1.5}
              accessibilityLabel={rotuloCumprimento('calorias', percentual)}
              testID="dashboard-kcal-percent"
            >
              {textoPercentual(percentual)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.macros}>
        <MacroConsumo rotulo="Proteínas" medida={proteinas} />
        <MacroConsumo rotulo="Carboidratos" medida={carboidratos} />
      </View>
    </View>
  );
}

function MacroConsumo({ rotulo, medida }: { rotulo: 'Proteínas' | 'Carboidratos'; medida: MedidaConsumo }) {
  const percentual = percentualCumprido(medida);
  return (
    <View style={styles.macro}>
      <View style={styles.rotuloMacro}>
        <View aria-hidden>
          {rotulo === 'Proteínas'
            ? <DietIcon color={colors.brandDark} width={14} height={14} />
            : <Feather name="zap" size={14} color={colors.brandDark} />}
        </View>
        <Text style={styles.nomeMacro}>{rotulo}</Text>
      </View>
      <View style={styles.valoresMacro}>
        <Text style={styles.gramas}>{quantidade(medida.consumido, 'g')}</Text>
        <Text style={styles.percentualMacro} accessibilityLabel={rotuloCumprimento(rotulo.toLowerCase(), percentual)}>
          {textoPercentual(percentual)}
        </Text>
      </View>
      <Text style={styles.referenciaMacro}>Prescrito hoje: {quantidade(medida.prescrito, 'g')}</Text>
      <Text style={styles.referenciaMacro}>Meta: {quantidade(medida.meta, 'g')}</Text>
      <View style={styles.trilho} aria-hidden>
        {percentual !== null && <View style={[styles.barra, { width: `${percentual}%` }]} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  titulo: { flex: 1, minWidth: 0 },
  informacao: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  resumo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.confirmedBackground
  },
  calorias: { flex: 1, minWidth: 0, gap: spacing.xxs },
  valorCalorias: {
    color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 32, fontVariant: ['tabular-nums']
  },
  unidade: { color: colors.brandDeep, fontFamily: fontFamily.semibold, fontSize: 14 },
  meta: { color: colors.brandDeep, fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 19 },
  anel: { width: TAMANHO_ANEL, height: TAMANHO_ANEL },
  centroAnel: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  percentualCalorias: {
    color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 16, fontVariant: ['tabular-nums']
  },
  macros: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  macro: {
    flexBasis: 108,
    flexGrow: 1,
    gap: spacing.xs,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md
  },
  rotuloMacro: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  nomeMacro: { flexShrink: 1, color: colors.text, fontFamily: fontFamily.semibold, fontSize: 13 },
  valoresMacro: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.xxs
  },
  gramas: { color: colors.text, fontFamily: fontFamily.extrabold, fontSize: 17, fontVariant: ['tabular-nums'] },
  percentualMacro: {
    color: colors.textSecondary, fontFamily: fontFamily.bold, fontSize: 13, fontVariant: ['tabular-nums']
  },
  referenciaMacro: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 12 },
  trilho: { height: 5, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  barra: { height: '100%', backgroundColor: colors.brand, borderRadius: radius.pill }
});
