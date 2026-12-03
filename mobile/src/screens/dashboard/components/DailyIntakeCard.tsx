import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import DietIcon from '../../../assets/appointments/nav-diet.svg';
import { useAppAlert } from '../../../components/feedback/AppAlertProvider';
import { SectionCardHeader, sectionCardStyles } from '../../../components/layout/SectionCardHeader';
import { colors, fontFamily, radius, spacing } from '../../../theme/tokens';
import { dataIsoDaClinica, formatarDataCivil } from '../../../core/utils/date-mask.util';

type MedidaConsumo = { consumido: number | null; prescrito: number | null; meta?: number | null };

type Props = {
  data?: string;
  calorias: MedidaConsumo;
  proteinas: MedidaConsumo;
  carboidratos: MedidaConsumo;
  gorduras?: MedidaConsumo;
  fibras?: MedidaConsumo;
};

const TAMANHO_ANEL = 80;
const ESPESSURA_ANEL = 6;
const CENTRO_ANEL = TAMANHO_ANEL / 2;
const RAIO_ANEL = (TAMANHO_ANEL - ESPESSURA_ANEL) / 2;
const CIRCUNFERENCIA_ANEL = 2 * Math.PI * RAIO_ANEL;
const EXPLICACAO_CONSUMO = 'O percentual compara o valor atingido nas refeições marcadas como consumidas com o total prescrito para a data selecionada. Use as setas para consultar proteínas, carboidratos, gorduras e fibras.';
const MEDIDA_INDISPONIVEL: MedidaConsumo = { consumido: null, prescrito: null };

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

export function DailyIntakeCard({ calorias, proteinas, carboidratos, gorduras = MEDIDA_INDISPONIVEL, fibras = MEDIDA_INDISPONIVEL, data = dataIsoDaClinica() }: Props) {
  const { showAlert } = useAppAlert();
  const [pagina, setPagina] = useState(0);
  const percentual = percentualCumprido(calorias);
  const progressoCalorias = (percentual ?? 0) / 100;
  const nutrientes = [
    [{ rotulo: 'Proteínas', medida: proteinas }, { rotulo: 'Carboidratos', medida: carboidratos }],
    [{ rotulo: 'Gorduras', medida: gorduras }, { rotulo: 'Fibras', medida: fibras }]
  ];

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

      <Text style={styles.referenciaMacro}>Data: {formatarDataCivil(data)}</Text>

      <View style={styles.resumo}>
        <View style={styles.calorias}>
          <Text style={styles.valorCalorias}>
            Calorias
          </Text>
          <Text style={styles.meta}>Prescrito: {quantidade(calorias.prescrito, 'kcal')}</Text>
          <Text style={styles.atingido}>Atingido: <Text style={styles.gramas}>{quantidade(calorias.consumido, 'kcal')}</Text></Text>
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

      <View style={styles.navegacaoMacros}>
        <Text style={styles.nomeMacro}>Nutrientes</Text>
        <View style={styles.setasMacros}>
          <Text style={styles.referenciaMacro} accessibilityLiveRegion="polite" aria-live="polite">{pagina + 1} de {nutrientes.length}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver nutrientes anteriores"
            disabled={pagina === 0}
            accessibilityState={{ disabled: pagina === 0 }}
            onPress={() => setPagina(atual => Math.max(0, atual - 1))}
            style={({ pressed }) => [styles.setaMacro, pagina === 0 && styles.setaDesabilitada, pressed && styles.setaPressionada]}
          >
            <Feather name="chevron-left" size={22} color={colors.brandDark} aria-hidden />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver próximos nutrientes"
            disabled={pagina === nutrientes.length - 1}
            accessibilityState={{ disabled: pagina === nutrientes.length - 1 }}
            onPress={() => setPagina(atual => Math.min(nutrientes.length - 1, atual + 1))}
            style={({ pressed }) => [styles.setaMacro, pagina === nutrientes.length - 1 && styles.setaDesabilitada, pressed && styles.setaPressionada]}
          >
            <Feather name="chevron-right" size={22} color={colors.brandDark} aria-hidden />
          </Pressable>
        </View>
      </View>
      <View style={styles.macros}>
        {nutrientes[pagina].map(({ rotulo, medida }) => <MacroConsumo key={rotulo} rotulo={rotulo} medida={medida} />)}
      </View>
    </View>
  );
}

function MacroConsumo({ rotulo, medida }: { rotulo: string; medida: MedidaConsumo }) {
  const percentual = percentualCumprido(medida);
  return (
    <View style={styles.macro}>
      <View style={styles.rotuloMacro}>
        <View aria-hidden>
          {rotulo === 'Proteínas'
            ? <DietIcon color={colors.brandDark} width={14} height={14} />
            : <Feather name={rotulo === 'Gorduras' ? 'droplet' : rotulo === 'Fibras' ? 'feather' : 'zap'} size={14} color={colors.brandDark} />}
        </View>
        <Text style={styles.nomeMacro}>{rotulo}</Text>
        <Text style={styles.percentualMacro} accessibilityLabel={rotuloCumprimento(rotulo.toLowerCase(), percentual)}>
          {textoPercentual(percentual)}
        </Text>
      </View>
      <Text style={styles.referenciaMacro}>Prescrito: {quantidade(medida.prescrito, 'g')}</Text>
      <Text style={styles.atingido}>Atingido: <Text style={styles.gramas}>{quantidade(medida.consumido, 'g')}</Text></Text>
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
    color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 18
  },
  atingido: { color: colors.brandDeep, fontFamily: fontFamily.semibold, fontSize: 12, lineHeight: 25 },
  meta: { color: colors.brandDeep, fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 19 },
  anel: { width: TAMANHO_ANEL, height: TAMANHO_ANEL },
  centroAnel: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  percentualCalorias: {
    color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 16, fontVariant: ['tabular-nums']
  },
  macros: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  navegacaoMacros: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  setasMacros: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  setaMacro: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: colors.pageAlt },
  setaDesabilitada: { opacity: 0.35 },
  setaPressionada: { backgroundColor: colors.brandSoft },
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
  gramas: { color: colors.text, fontFamily: fontFamily.extrabold, fontSize: 17, fontVariant: ['tabular-nums'] },
  percentualMacro: {
    color: colors.textSecondary, fontFamily: fontFamily.bold, fontSize: 13, fontVariant: ['tabular-nums']
  },
  referenciaMacro: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 12 },
  trilho: { height: 5, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  barra: { height: '100%', backgroundColor: colors.brand, borderRadius: radius.pill }
});
