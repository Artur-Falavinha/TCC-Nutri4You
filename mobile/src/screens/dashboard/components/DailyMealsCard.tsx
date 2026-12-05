import { toast } from '../../../components/feedback/toast';
import { Feather } from '@expo/vector-icons';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { dataIsoDaClinica, formatarDataCivil } from '../../../core/utils/date-mask.util';
import { useAtualizacaoDieta, useCargaVigente } from '../../../features/dieta/dieta.atualizacao';
import { DailyConsumption, getConsumption, markMeal } from '../../../features/dieta/consumo.service';
import { SectionCardHeader, sectionCardStyles } from '../../../components/layout/SectionCardHeader';
import { colors, fontFamily, radius, spacing } from '../../../theme/tokens';

const formatoDiaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' });

export function DailyMealsCard({ onChanged, atualizacao = 0, onConsumptionLoaded }: {
  onChanged: () => Promise<void>;
  atualizacao?: number;
  onConsumptionLoaded?: (registro: DailyConsumption | null, data: string) => void;
}) {
  const [registro, setRegistro] = useState<DailyConsumption | null>(null);
  const [selecao, setSelecao] = useState<{ data?: string }>({});
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const { executar, invalidar } = useCargaVigente();
  const diaDaMarcacao = useRef<string | null>(null);
  const recarregar = useCallback(() => {
    const hoje = dataIsoDaClinica();
    if (diaDaMarcacao.current === hoje) return;
    void executar(`${hoje}/${selecao.data ?? 'hoje'}/${atualizacao}`, async atual => {
      setCarregando(true);
      setErro('');
      onConsumptionLoaded?.(null, selecao.data ?? hoje);
      try {
        const resposta = await getConsumption(selecao.data);
        if (atual()) {
          setRegistro(resposta);
          onConsumptionLoaded?.(resposta, resposta.data);
        }
      } catch (falha) {
        if (!atual()) return;
        setRegistro(null);
        setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar as refeições.');
      } finally {
        if (atual()) setCarregando(false);
      }
    });
  }, [atualizacao, executar, selecao, onConsumptionLoaded]);
  useAtualizacaoDieta(recarregar);

  const dataExibida = selecao.data ?? registro?.data ?? dataIsoDaClinica();
  const diaSemana = formatoDiaSemana.format(new Date(`${dataExibida}T12:00:00Z`));
  const total = registro?.refeicoes.length ?? 0;
  const consumidas = registro?.refeicoes.filter(refeicao => refeicao.consumida).length ?? 0;
  const ocupado = carregando || salvando;
  const dataFutura = dataExibida > dataIsoDaClinica();

  function mudarDia(diferenca: number) {
    if (ocupado) return;
    const data = new Date(`${dataExibida}T12:00:00`);
    data.setDate(data.getDate() + diferenca);
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    const proximoDia = `${ano}-${mes}-${dia}`;
    onConsumptionLoaded?.(null, proximoDia);
    setSelecao({ data: proximoDia });
  }

  async function alternarConsumo(id: number, consumida: boolean) {
    if (!registro?.editavel || ocupado || diaDaMarcacao.current) return;
    diaDaMarcacao.current = registro.data;
    invalidar();
    setSalvando(true);
    setErro('');
    try {
      const resposta = await markMeal(id, registro.data, !consumida);
      if (dataIsoDaClinica() === resposta.data) {
        setRegistro(resposta);
        onConsumptionLoaded?.(resposta, resposta.data);
      }
      await onChanged();
    } catch (falha) {
      toast.erro(falha instanceof Error ? falha.message : 'Não foi possível salvar o consumo.');
    } finally {
      diaDaMarcacao.current = null;
      setSalvando(false);
      if (registro.data !== dataIsoDaClinica()) recarregar();
    }
  }

  return (
    <View style={sectionCardStyles.superficie} testID="daily-meals-card" aria-busy={ocupado}>
      <SectionCardHeader titulo="Refeições consumidas" icone="check-square" />

      <View style={styles.navegacao}>
        <Text style={styles.data} aria-live="polite" accessibilityLiveRegion="polite">
          {`${formatarDataCivil(dataExibida)} · ${diaSemana.charAt(0).toUpperCase()}${diaSemana.slice(1)}`}
        </Text>
        <View style={styles.acoesData}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Consumo do dia anterior"
            disabled={ocupado}
            onPress={() => mudarDia(-1)}
            style={({ pressed }) => [styles.botaoData, pressed && styles.botaoPressionado, ocupado && styles.desabilitado]}
          >
            <Feather name="chevron-left" size={18} color={colors.brandDark} aria-hidden />
            <Text style={styles.textoBotao}>Anterior</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar ao consumo de hoje"
            disabled={ocupado}
            onPress={() => {
              onConsumptionLoaded?.(null, dataIsoDaClinica());
              setSelecao({});
            }}
            style={({ pressed }) => [
              styles.botaoData,
              dataExibida !== dataIsoDaClinica() && styles.botaoHoje,
              pressed && styles.botaoPressionado,
              ocupado && styles.desabilitado
            ]}
          >
            <Text style={styles.textoBotao}>Hoje</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Consumo do próximo dia"
            disabled={ocupado}
            onPress={() => mudarDia(1)}
            style={({ pressed }) => [styles.botaoData, pressed && styles.botaoPressionado, ocupado && styles.desabilitado]}
          >
            <Text style={styles.textoBotao}>Próximo</Text>
            <Feather name="chevron-right" size={18} color={colors.brandDark} aria-hidden />
          </Pressable>
        </View>
      </View>

      {carregando ? (
        <View style={styles.estado} accessibilityRole="progressbar" accessibilityLabel="Carregando refeições">
          <ActivityIndicator color={colors.brand} />
          <Text style={styles.textoSecundario}>Carregando refeições…</Text>
        </View>
      ) : registro && total === 0 ? (
        <View style={styles.estado}>
          <View style={styles.iconeEstado}>
            <Feather name="inbox" size={20} color={colors.brandDeep} aria-hidden />
          </View>
          <Text style={styles.textoEstado}>Nenhuma refeição prevista para esta data.</Text>
        </View>
      ) : registro && (
        <View style={styles.conteudo}>
          <View style={styles.resumo}>
            <Text style={styles.progressoTexto} aria-live="polite" accessibilityLiveRegion="polite">
              {dataFutura
                ? `${total} ${total === 1 ? 'refeição prevista' : 'refeições previstas'}`
                : `${consumidas} de ${total} ${total === 1 ? 'refeição consumida' : 'refeições consumidas'}`}
            </Text>
            {!dataFutura && <View style={styles.trilho} aria-hidden>
              <View style={[styles.barra, { width: `${consumidas / total * 100}%` }]} />
            </View>}
            <Text style={styles.textoSecundario}>
              {dataFutura ? 'Refeições previstas · somente leitura'
                : registro.editavel ? 'Marque as refeições que você consumiu.' : 'Histórico de consumo · somente leitura'}
            </Text>
          </View>
          {registro.refeicoes.map(refeicao => (
            <Pressable
              key={refeicao.id}
              accessibilityRole="checkbox"
              accessibilityLabel={`${refeicao.nome} ${refeicao.horario.slice(0, 5)}, ${Math.round(refeicao.totais.kcal)} kcal`}
              aria-checked={refeicao.consumida}
              accessibilityState={{ checked: refeicao.consumida, disabled: !registro.editavel || ocupado }}
              disabled={!registro.editavel || ocupado}
              onPress={() => void alternarConsumo(refeicao.id, refeicao.consumida)}
              onKeyDown={Platform.OS === 'web' ? evento => {
                if (evento.nativeEvent.key !== ' ') return;
                evento.preventDefault();
                if (!evento.nativeEvent.repeat) void alternarConsumo(refeicao.id, refeicao.consumida);
              } : undefined}
              style={({ pressed }) => [
                styles.refeicao,
                refeicao.consumida && styles.refeicaoConsumida,
                !registro.editavel && styles.refeicaoSomenteLeitura,
                registro.editavel && pressed && styles.botaoPressionado
              ]}
            >
              <View style={styles.dadosRefeicao}>
                <Text style={styles.nomeRefeicao}>{refeicao.nome}</Text>
                <Text style={styles.textoSecundario}>
                  {refeicao.horario.slice(0, 5)} · {Math.round(refeicao.totais.kcal)} kcal
                </Text>
              </View>
              <View style={[
                styles.marcador,
                refeicao.consumida && styles.marcadorAtivo,
                !registro.editavel && refeicao.consumida && styles.marcadorConsumidoSomenteLeitura
              ]} aria-hidden>
                {refeicao.consumida && <Feather name="check" size={16} color={colors.white} aria-hidden />}
              </View>
            </Pressable>
          ))}
        </View>
      )}

      {!!erro && (
        <View style={styles.erro}>
          <Text accessibilityRole="alert" style={styles.textoErro}>{erro}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={ocupado}
            onPress={() => setSelecao(atual => ({ ...atual }))}
            style={({ pressed }) => [styles.botaoData, styles.tentarNovamente, pressed && styles.botaoPressionado]}
          >
            <Text style={styles.textoBotao}>Tentar novamente</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  navegacao: {
    gap: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.subtle,
    padding: spacing.xxs
  },
  acoesData: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xxs },
  data: {
    textAlign: 'center',
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    lineHeight: 22
  },
  botaoData: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
    borderRadius: radius.sm
  },
  botaoHoje: { paddingHorizontal: spacing.sm, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  textoBotao: { color: colors.brandDark, fontFamily: fontFamily.bold, fontSize: 13, lineHeight: 19 },
  botaoPressionado: { backgroundColor: colors.brandSoft },
  desabilitado: { opacity: 0.55 },
  estado: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm
  },
  iconeEstado: {
    backgroundColor: colors.subtle,
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center'
  },
  textoEstado: { flex: 1, color: colors.textSecondary, fontFamily: fontFamily.semibold, fontSize: 14, lineHeight: 21 },
  conteudo: { gap: spacing.xs },
  resumo: { gap: spacing.xs, marginBottom: spacing.xxs },
  progressoTexto: { color: colors.brandDeep, fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 21 },
  trilho: { height: 4, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  barra: { height: '100%', backgroundColor: colors.brand, borderRadius: radius.pill },
  refeicao: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm
  },
  refeicaoConsumida: { backgroundColor: colors.confirmedBackground, borderColor: colors.brandSoft },
  refeicaoSomenteLeitura: { backgroundColor: colors.pageAlt, borderColor: colors.border, opacity: 0.75 },
  dadosRefeicao: { flex: 1, minWidth: 0, gap: spacing.xxs },
  nomeRefeicao: { color: colors.text, fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 21 },
  textoSecundario: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19 },
  marcador: {
    width: 24,
    height: 24,
    borderWidth: 1,
    borderColor: colors.textSecondary,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center'
  },
  marcadorAtivo: { backgroundColor: colors.brand, borderColor: colors.brand },
  marcadorConsumidoSomenteLeitura: { backgroundColor: colors.textSecondary, borderColor: colors.textSecondary },
  erro: { backgroundColor: colors.dangerButtonBackground, borderRadius: radius.md, padding: spacing.sm },
  textoErro: { color: colors.dangerText, fontFamily: fontFamily.semibold, fontSize: 14, lineHeight: 21 },
  tentarNovamente: { alignSelf: 'flex-start', paddingHorizontal: 0 }
});
