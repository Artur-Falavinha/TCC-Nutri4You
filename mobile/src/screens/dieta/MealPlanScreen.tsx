import { toast } from '../../components/feedback/toast';
import { Feather } from '@expo/vector-icons';
import { CommonActions } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { AppHeader } from '../../components/layout/AppHeader';
import { MenuDestination, SideMenu } from '../../components/navigation/SideMenu';
import { ApiError } from '../../core/api/api-response.types';
import { logout } from '../../core/auth/auth.service';
import { useAtualizacaoDieta, useCargaVigente } from '../../features/dieta/dieta.atualizacao';
import { dataIsoDaClinica, formatDateFromDate } from '../../core/utils/date-mask.util';
import {
  formatDate,
  formatGrams,
  formatTime,
  nutrientEntries
} from '../../features/dieta/dieta.formatters';
import { FoodSubstitute, HydrationProgress, Meal, MealPlan, MealPlanItem, Nutrients } from '../../features/dieta/dieta.models';
import { addWater, getActiveMealPlan, getHydrationProgress } from '../../features/dieta/dieta.service';
import { RootStackParamList } from '../../navigation/types';
import { colors, fontFamily, radius, shadows, spacing } from '../../theme/tokens';
import { NutrientSummaryCard } from './components/NutrientSummaryCard';
import { ExpandableDetails } from './components/ExpandableDetails';

type Props = NativeStackScreenProps<RootStackParamList, 'Dieta'>;

const DAYS = [
  { key: 'DOM', label: 'DOM' },
  { key: 'SEG', label: 'SEG' },
  { key: 'TER', label: 'TER' },
  { key: 'QUA', label: 'QUA' },
  { key: 'QUI', label: 'QUI' },
  { key: 'SEX', label: 'SEX' },
  { key: 'SAB', label: 'SÁB' }
];

function semanaAtual(hoje: Date) {
  return DAYS.map((dia, indice) => {
    const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - hoje.getDay() + indice);
    return { ...dia, data };
  });
}

function totaisRefeicoes(refeicoes: Meal[]): Nutrients {
  return refeicoes.reduce<Nutrients>((total, { totais }) => ({
    kcal: total.kcal + totais.kcal,
    proteinas: total.proteinas + totais.proteinas,
    carboidratos: total.carboidratos + totais.carboidratos,
    gorduras: total.gorduras + totais.gorduras,
    fibras: total.fibras == null || totais.fibras == null ? null : total.fibras + totais.fibras
  }), { kcal: 0, proteinas: 0, carboidratos: 0, gorduras: 0, fibras: 0 });
}

function carregarDieta() {
  return Promise.allSettled([getActiveMealPlan(), getHydrationProgress()]);
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Não foi possível carregar sua dieta. Tente novamente.';
}

function formatLiters(ml: number): string {
  return `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 })} L`;
}

function MealCategoryIcon({ mealName }: { mealName: string }) {
  const normalized = mealName.toLowerCase();
  if (normalized.includes('café') || normalized.includes('cafe') || normalized.includes('manhã')) {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M17 8h1a4 4 0 110 8h-1M3 8h14v7a4 4 0 01-4 4H7a4 4 0 01-4-4V8zM6 2v3M10 2v3M14 2v3"
          stroke={colors.brand}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (normalized.includes('almoço') || normalized.includes('almoco') || normalized.includes('jantar')) {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 3v7a4 4 0 004 4v7M8 3v7M12 3v7M19 3v18M19 3a4 4 0 00-4 4v6h4"
          stroke={colors.brand}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3c4.97 0 9 4.03 9 9s-4.03 9-9 9-9-4.03-9-9 4.03-9 9-9zm0 4v5l3 3"
        stroke={colors.brand}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function FoodPortion({ food }: { food: FoodSubstitute }) {
  const quantity = formatGrams(food.quantidadeGramas);

  return (
    <View style={styles.foodRow}>
      <Text style={styles.foodName}>{food.alimento.nome}</Text>
      <Text style={styles.foodQuantity} accessibilityLabel={`${quantity} gramas`}>
        {quantity} g
      </Text>
    </View>
  );
}

function FoodNutrition({ nutrients }: { nutrients: Nutrients }) {
  const details = nutrientEntries(nutrients).map(({ label, value }) => `${label}: ${value}`).join(' · ');
  return <Text style={styles.foodMeta}>{details}</Text>;
}

interface PrescribedFoodProps {
  item: MealPlanItem;
  itemKey: string;
  onOpenSubstitutes: () => void;
}

function PrescribedFood({ item, itemKey, onOpenSubstitutes }: PrescribedFoodProps) {
  const [expanded, setExpanded] = useState(false);
  const nutritionId = `meal-food-nutrition-${itemKey}`;

  return (
    <View style={styles.foodItem} testID={`meal-food-${itemKey}`}>
      <Pressable
        style={({ pressed }) => [styles.foodDetailsBtn, pressed && styles.pressed]}
        onPress={() => setExpanded(current => !current)}
        accessibilityRole="button"
        accessibilityLabel={`Informações nutricionais de ${item.alimento.nome}`}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        aria-controls={expanded ? nutritionId : undefined}
      >
        <View style={styles.foodPortion}><FoodPortion food={item} /></View>
        <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.brandDeep} aria-hidden />
      </Pressable>
      <ExpandableDetails expanded={expanded} nativeID={nutritionId}>
        <FoodNutrition nutrients={item.nutrientes} />
      </ExpandableDetails>
      {item.substitutos?.length ? (
        <Pressable
          style={({ pressed }) => [styles.swapActionBtn, pressed && styles.pressed]}
          onPress={onOpenSubstitutes}
          accessibilityRole="button"
          accessibilityLabel={`Ver substitutos de ${item.alimento.nome}`}
          testID={`meal-swap-button-${itemKey}`}
        >
          <View style={styles.swapActionContent}>
            <Feather name="repeat" size={14} color={colors.brandDeep} aria-hidden />
            <Text style={styles.swapActionText}>Ver substitutos</Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

function MealNutrition({ meal }: { meal: Meal }) {
  const [expanded, setExpanded] = useState(false);
  const nutritionId = `meal-nutrition-${meal.id}`;
  const summary = [
    `${Math.round(meal.totais.kcal)} kcal`,
    `${Math.round(meal.totais.proteinas)} g proteínas`,
    `${Math.round(meal.totais.carboidratos)} g carboidratos`,
    `${Math.round(meal.totais.gorduras)} g gorduras`
  ].join(' · ');
  return (
    <View style={styles.mealNutrition}>
      <Text style={styles.mealNutritionSummary}>{summary}</Text>
      <Pressable
        style={({ pressed }) => [styles.nutritionDetailsBtn, pressed && styles.pressed]}
        onPress={() => setExpanded(current => !current)}
        accessibilityRole="button"
        accessibilityLabel={`Detalhes nutricionais de ${meal.nome}`}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        aria-controls={expanded ? nutritionId : undefined}
      >
        <Text style={styles.nutritionDetailsText}>Detalhes nutricionais</Text>
        <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.brandDeep} aria-hidden />
      </Pressable>
      <ExpandableDetails expanded={expanded} nativeID={nutritionId}>
        <FoodNutrition nutrients={meal.totais} />
      </ExpandableDetails>
    </View>
  );
}

export function MealPlanScreen({ navigation }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 640;
  const larguraMinimaDia = Platform.OS === 'android' ? 48 : 44;
  const recuoHorizontal = width < 420 ? spacing.sm : spacing.md;
  const larguraMinimaSemana = 7 * larguraMinimaDia + 6 * spacing.xxs + 2 * (recuoHorizontal + spacing.xs + 1);
  const diasEmDuasLinhas = width < larguraMinimaSemana || (fontScale >= 1.4 && width < 560);
  const [menuVisible, setMenuVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [diaExibido, setDiaExibido] = useState(dataIsoDaClinica);
  const diaClinica = useRef(diaExibido);
  const dataDaSemana = new Date(diaExibido + 'T12:00:00');
  const [selectedDay, setSelectedDay] = useState(() => dataDaSemana.getDay());
  const week = semanaAtual(dataDaSemana);
  const [swapSelection, setSwapSelection] = useState<{ mealId: number; foodId: number } | null>(null);
  const [swapSearch, setSwapSearch] = useState('');
  const swapTitleRef = useRef<ComponentRef<typeof Text>>(null);
  const [hydration, setHydration] = useState<HydrationProgress | null>(null);
  const [hydrationError, setHydrationError] = useState('');
  const [savingWater, setSavingWater] = useState(false);
  const [waterAmount, setWaterAmount] = useState('');
  const waterSending = useRef(false);
  const [waterEditorOpen, setWaterEditorOpen] = useState(false);
  const [waterError, setWaterError] = useState('');
  const waterInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { executar } = useCargaVigente();
  const revisaoAgua = useRef(0);

  const recarregarPlano = useCallback((refresh = false) => {
    const dia = dataIsoDaClinica();
    if (dia !== diaClinica.current) {
      diaClinica.current = dia;
      setDiaExibido(dia);
      setSelectedDay(new Date(dia + 'T12:00:00').getDay());
      setSwapSelection(null);
    }
    return executar(dia, async atual => {
      const versaoAgua = revisaoAgua.current;
      if (refresh) setRefreshing(true);
      else setLoading(true);
      const [plano, agua] = await carregarDieta();
      if (!atual()) return;
      if (plano.status === 'fulfilled') setPlan(plano.value);
      setError(plano.status === 'rejected' ? errorMessage(plano.reason) : '');
      if (versaoAgua === revisaoAgua.current) {
        if (agua.status === 'fulfilled') setHydration(agua.value);
        setHydrationError(agua.status === 'rejected' ? 'Não foi possível consultar a hidratação.' : '');
      }
      setLoading(false);
      setRefreshing(false);
    });
  }, [executar]);

  useAtualizacaoDieta(recarregarPlano);

  const registrarAgua = async () => {
    if (!hydration || waterSending.current) return;
    const quantidadeMl = Number(waterAmount.trim());
    if (!/^\d+$/.test(waterAmount.trim()) || quantidadeMl < 1 || quantidadeMl > 1000) {
      setWaterError('Informe uma quantidade inteira entre 1 e 1000 ml.');
      return;
    }
    waterSending.current = true;
    setSavingWater(true);
    setWaterError('');
    try {
      const agua = await addWater(quantidadeMl);
      revisaoAgua.current += 1;
      if (diaClinica.current === agua.data) setHydration(agua);
      setWaterAmount('');
      Keyboard.dismiss();
      setWaterEditorOpen(false);
      toast.sucesso('Consumo de água registrado.');
    } catch (failure) {
      setWaterError(failure instanceof ApiError ? failure.message : 'Não foi possível registrar a água.');
    } finally {
      waterSending.current = false;
      setSavingWater(false);
    }
  };

  const fecharRegistroAgua = () => {
    if (waterSending.current) return;
    Keyboard.dismiss();
    setWaterEditorOpen(false);
  };

  const signOut = async () => {
    await logout();
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Login' }] }));
  };

  const navigateFromMenu = async (destination: MenuDestination) => {
    setMenuVisible(false);
    switch (destination) {
      case 'home':
        navigation.navigate('Dashboard');
        return;
      case 'profile':
        navigation.navigate('DadosPessoais');
        return;
      case 'results':
        navigation.navigate('Evolucao');
        return;
      case 'appointments':
        navigation.navigate('Agenda');
        return;
      case 'diet':
        return;
      case 'shopping':
        navigation.navigate('Compras');
        return;
      case 'exams':
        navigation.navigate('Exames');
        return;
      case 'password':
        navigation.navigate('TrocarSenha');
        return;
      case 'logout':
        await signOut();
        return;
    }
  };

  const selectedDate = week[selectedDay].data;
  const mesSelecionado = selectedDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const dateKey = [
    selectedDate.getFullYear(),
    String(selectedDate.getMonth() + 1).padStart(2, '0'),
    String(selectedDate.getDate()).padStart(2, '0')
  ].join('-');
  const dentroDaVigencia = plan != null
    && (!plan.vigenciaInicio || dateKey >= plan.vigenciaInicio)
    && (!plan.vigenciaFim || dateKey <= plan.vigenciaFim);
  const visibleMeals = dentroDaVigencia
    ? plan.refeicoes.filter(meal => meal.diaSemana == null || meal.diaSemana === (selectedDay || 7))
    : [];
  const dailyTotals = totaisRefeicoes(visibleMeals);

  const swapItem = visibleMeals.find(meal => meal.id === swapSelection?.mealId)
    ?.itens.find(item => item.alimento.id === swapSelection?.foodId);
  const swapQuery = swapSearch.trim().toLocaleLowerCase('pt-BR');
  const swapOptions = swapItem?.substitutos?.filter(
    option => option.alimento.nome.toLocaleLowerCase('pt-BR').includes(swapQuery)
  ) ?? [];

  const waterProgressRatio = hydration && hydration.metaMl > 0
    ? Math.min(hydration.consumidoMl / hydration.metaMl, 1)
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <AppHeader onOpenMenu={() => setMenuVisible(true)} />
      <SideMenu
        visible={menuVisible}
        activeItem="diet"
        userName="Paciente"
        onClose={() => setMenuVisible(false)}
        onNavigate={(destination) => void navigateFromMenu(destination)}
      />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingHorizontal: recuoHorizontal, maxWidth: wide ? 760 : 560 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => recarregarPlano(true)}
            tintColor={colors.brand}
          />
        }
      >
        <View style={styles.pageHeading}>
          <Text style={styles.title} accessibilityRole="header" aria-level={1}>Dieta ativa</Text>
          <Text style={styles.subtitle}>Seu plano alimentar vigente e as refeições do dia.</Text>
        </View>

        <View style={styles.daySelectorSection} testID="meal-plan-day-selector">
          <View style={styles.daySelectorHeader}>
            <Feather name="calendar" size={18} color={colors.brand} aria-hidden />
            <Text style={styles.daySelectorMonthTitle}>
              {mesSelecionado.charAt(0).toLocaleUpperCase('pt-BR') + mesSelecionado.slice(1)}
            </Text>
          </View>
          <View style={styles.dayPillsRow}>
            {week.map((day, index) => {
              const isSelected = index === selectedDay;
              return (
                <Pressable
                  key={day.key}
                  style={({ pressed }) => [
                    styles.dayPill,
                    { minWidth: larguraMinimaDia },
                    diasEmDuasLinhas && styles.dayPillWrapped,
                    isSelected && styles.dayPillActive,
                    pressed && styles.pressed
                  ]}
                  onPress={() => {
                    setSelectedDay(index);
                    setSwapSelection(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  {...(Platform.OS === 'web' && { 'aria-pressed': isSelected })}
                  accessibilityLabel={day.data.toLocaleDateString('pt-BR', { weekday: 'long' }) + ', ' + formatDateFromDate(day.data)}
                  testID={`day-selector-pill-${day.key}`}
                >
                  <Text style={[styles.dayPillLabel, isSelected && styles.dayPillTextActive]}>{day.label}</Text>
                  <Text style={[styles.dayPillNumber, isSelected && styles.dayPillTextActive]}>{day.data.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox} accessibilityRole="alert">
            <Text style={styles.errorTitle}>Não foi possível atualizar a dieta</Text>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              onPress={() => recarregarPlano()}
              accessibilityRole="button"
              accessibilityLabel="Tentar carregar a dieta novamente"
            >
              <Text style={styles.primaryButtonText}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && !plan ? (
          <View style={styles.stateCard} testID="meal-plan-loading" aria-live="polite">
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.bodyText}>Carregando sua dieta...</Text>
          </View>
        ) : error && !plan ? null : !plan ? (
          <View style={styles.stateCard} testID="meal-plan-empty">
            <View style={styles.sectionIcon}><Feather name="file-text" size={20} color={colors.brand} aria-hidden /></View>
            <Text style={styles.stateTitle} accessibilityRole="header">Aguardando nova prescrição</Text>
            <Text style={[styles.bodyText, styles.centered]}>
              Você está sem dieta ativa. A nova prescrição aparecerá aqui quando seu nutricionista publicar um plano vigente.
            </Text>
          </View>
        ) : (
          <View style={styles.sections}>
            {loading ? (
              <View style={styles.refreshingHint}>
                <ActivityIndicator size="small" color={colors.brand} />
                <Text style={styles.bodyText}>Atualizando...</Text>
              </View>
            ) : null}

            <View style={styles.planCard}>
              <View style={styles.planHeader}>
                <View style={styles.planText}>
                  <Text style={styles.planTitle} accessibilityRole="header" aria-level={2}>
                    {plan.titulo}
                  </Text>
                  <Text style={styles.planNutritionist}>Prescrito por {plan.nutricionistaNome}</Text>
                </View>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusText}>Ativo</Text>
                </View>
              </View>
              <View style={styles.validityRow}>
                <Feather name="calendar" size={15} color={colors.brand} aria-hidden />
                <Text style={styles.validityText}>
                  Vigência: {formatDate(plan.vigenciaInicio)} a {formatDate(plan.vigenciaFim)}
                </Text>
              </View>
              {plan.orientacoes?.trim() ? (
                <View style={styles.guidance}>
                  <Text style={styles.guidanceTitle}>Orientações</Text>
                  <Text style={styles.bodyText}>{plan.orientacoes}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <View style={styles.sectionIcon}><Feather name="list" size={20} color={colors.brand} aria-hidden /></View>
                <Text style={styles.sectionTitle} accessibilityRole="header" aria-level={2}>Refeições do dia</Text>
              </View>
              {visibleMeals.length === 0 ? (
                <View style={styles.stateCard}>
                  <Text style={[styles.bodyText, styles.centered]}>{dentroDaVigencia ? 'Nenhuma refeição prevista para este dia.' : 'Data fora da vigência do plano.'}</Text>
                </View>
              ) : (
                <View style={styles.mealCardsList}>
                  {visibleMeals.map((meal) => {
                    return (
                      <View
                        key={meal.id}
                        style={styles.mealCard}
                        testID={`meal-card-${meal.id}`}
                      >
                        <View style={styles.mealCardTopRow}>
                          <View style={styles.mealIconBox}>
                            <MealCategoryIcon mealName={meal.nome} />
                          </View>

                          <View style={styles.mealCardHeaderCenter}>
                            <View style={styles.mealCategoryRow}>
                              <Text style={styles.mealTitle} accessibilityRole="header" aria-level={3}>
                                {meal.nome}
                              </Text>
                              <Text style={styles.mealTime}>{formatTime(meal.horario)}</Text>
                            </View>
                          </View>
                        </View>

                        <MealNutrition meal={meal} />
                        <View style={styles.mealItemsDivider} />

                        {meal.itens.map((item) => (
                          <PrescribedFood
                            key={item.alimento.id}
                            item={item}
                            itemKey={`${meal.id}-${item.alimento.id}`}
                            onOpenSubstitutes={() => {
                              setSwapSearch('');
                              setSwapSelection({ mealId: meal.id, foodId: item.alimento.id });
                            }}
                          />
                        ))}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {dentroDaVigencia ? (
              <View style={[styles.summaryGrid, wide && styles.summaryGridWide]}>
                {plan.metas ? (
                  <View style={wide && styles.summaryColumnWide}>
                    <NutrientSummaryCard
                      title="Metas diárias"
                      subtitle="Metas nutricionais de referência diária"
                      nutrients={plan.metas}
                      distribution={plan.percentuais}
                      mode="goals"
                    />
                  </View>
                ) : (
                  <View style={[styles.missingGoal, wide && styles.summaryColumnWide]}>
                    <Text style={styles.sectionTitle} accessibilityRole="header" aria-level={2}>Metas diárias</Text>
                    <Text style={styles.bodyText}>A nutricionista não informou metas para este plano.</Text>
                  </View>
                )}
                <View style={wide && styles.summaryColumnWide}>
                  <NutrientSummaryCard
                    title="Resumo nutricional do dia"
                    subtitle="Totais dos alimentos prescritos para este dia."
                    nutrients={dailyTotals}
                  />
                </View>
              </View>
            ) : null}

          </View>
        )}

            <View style={styles.hydrationCard} testID="hydration-tracker-card">
              <View style={styles.hydrationTopRow}>
                <View style={styles.hydrationIconCircle}>
                  <Feather name="droplet" size={20} color={colors.brand} aria-hidden />
                </View>
                <View style={styles.hydrationHeaderCopy}>
                  <Text style={styles.hydrationTitle} accessibilityRole="header" aria-level={2}>Hidratação</Text>
                  <Text style={styles.hydrationSubtitle}>
                    {hydration
                      ? `${formatLiters(hydration.consumidoMl)} registrados${hydration.metaMl > 0 ? ` de ${formatLiters(hydration.metaMl)} estimados` : ''}`
                      : 'Registro de hidratação indisponível'}
                  </Text>
                </View>
              </View>
              {hydration && <Text style={styles.hydrationSubtitle}>
                {hydration.metaMl > 0
                  ? 'Meta estimada: 35 ml/kg, com base no último peso avaliado. Confirme a orientação com seu nutricionista.'
                  : 'Sem peso avaliado para estimar a meta. Você pode registrar seu consumo normalmente.'}
              </Text>}
              {hydrationError ? (
                <Text style={styles.errorText} accessibilityRole="alert">{hydrationError}</Text>
              ) : null}
              <View
                style={styles.hydrationProgressTrack}
                accessibilityRole="progressbar"
                accessibilityLabel="Hidratação"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(waterProgressRatio * 100)}
              >
                <View
                  style={[
                    styles.hydrationProgressFill,
                    { width: `${Math.round(waterProgressRatio * 100)}%` }
                  ]}
                />
              </View>
              <Pressable
                style={({ pressed }) => [
                  styles.primaryButton, styles.hydrationButton,
                  (!hydration || savingWater) && styles.hydrationButtonDisabled, pressed && styles.pressed
                ]}
                onPress={() => { setWaterError(''); setWaterEditorOpen(true); }}
                disabled={!hydration || savingWater}
                accessibilityRole="button"
                accessibilityState={{ disabled: !hydration || savingWater }}
                accessibilityLabel="Adicionar água"
                testID="hydration-open-button"
              >
                <Text style={styles.primaryButtonText}>Adicionar água</Text>
              </Pressable>
            </View>
      </ScrollView>

      {waterEditorOpen ? <Modal
        visible
        transparent
        presentationStyle="overFullScreen"
        animationType="none"
        supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}
        onRequestClose={fecharRegistroAgua}
        onShow={() => waterInputRef.current?.focus()}
        aria-labelledby="hydration-entry-title"
        testID="hydration-entry-modal"
      >
        <SafeAreaView style={styles.waterEditorBackdrop}>
          <KeyboardAvoidingView style={styles.waterEditorLayout} enabled={Platform.OS === 'ios'} behavior="padding">
            <View style={styles.waterEditorCard} accessibilityViewIsModal testID="hydration-entry-card">
            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.waterEditorContent} keyboardShouldPersistTaps="handled">
              <View style={styles.modalHeader}>
                <Text nativeID="hydration-entry-title" style={styles.modalTitle} accessibilityRole="header">Registrar água</Text>
                <Pressable
                  style={styles.modalCloseBtn}
                  onPress={fecharRegistroAgua}
                  disabled={savingWater}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar registro de água"
                  testID="hydration-close-button"
                >
                  <Feather name="x" size={22} color={colors.brandDeep} aria-hidden />
                </Pressable>
              </View>
              <Text style={styles.hydrationSubtitle}>Quanto de água você tomou? (ml)</Text>
              <TextInput
                ref={waterInputRef}
                style={styles.hydrationInput}
                value={waterAmount}
                onChangeText={setWaterAmount}
                keyboardType="number-pad"
                inputMode="numeric"
                placeholder="Ex.: 300"
                placeholderTextColor={colors.textSecondary}
                editable={!savingWater}
                accessibilityLabel="Quantidade de água em mililitros"
                testID="hydration-amount-input"
              />
              {waterError ? <Text style={styles.errorText} accessibilityRole="alert">{waterError}</Text> : null}
              <Pressable
                style={({ pressed }) => [styles.primaryButton, savingWater && styles.hydrationButtonDisabled, pressed && styles.pressed]}
                onPress={() => void registrarAgua()}
                disabled={savingWater}
                accessibilityRole="button"
                accessibilityState={{ disabled: savingWater, busy: savingWater }}
                accessibilityLabel="Registrar água"
                testID="hydration-add-button"
              >
                {savingWater ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>Registrar água</Text>}
              </Pressable>
            </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal> : null}

      {swapItem?.substitutos?.length ? <Modal
        visible
        transparent
        animationType="fade"
        aria-labelledby="meal-swap-title"
        aria-describedby="meal-swap-food"
        onRequestClose={() => setSwapSelection(null)}
        onShow={() => {
          if (Platform.OS !== 'web' && swapTitleRef.current) {
            AccessibilityInfo.sendAccessibilityEvent(swapTitleRef.current, 'focus');
          }
        }}
      >
        <SafeAreaView style={styles.modalBackdrop} testID="meal-swap-modal">
          <View style={styles.modalCard} accessibilityViewIsModal>
            <View style={styles.modalHeader}>
              <Text
                ref={swapTitleRef}
                nativeID="meal-swap-title"
                style={styles.modalTitle}
                accessibilityRole="header"
              >
                Substitutos informativos
              </Text>
              <Pressable
                style={({ pressed }) => [styles.modalCloseBtn, pressed && styles.pressed]}
                onPress={() => setSwapSelection(null)}
                accessibilityRole="button"
                accessibilityLabel="Fechar substitutos informativos"
                testID="meal-swap-close-button"
              >
                <Feather name="x" size={22} color={colors.brandDeep} aria-hidden />
              </Pressable>
            </View>

            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalOptionsList} keyboardShouldPersistTaps="handled">
              <Text nativeID="meal-swap-food" style={styles.foodMeta}>
                Para substituir {swapItem.alimento.nome}
              </Text>
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Buscar substituto..."
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel="Buscar substituto"
                value={swapSearch}
                onChangeText={setSwapSearch}
                testID="meal-swap-search-input"
              />
              {swapOptions.map((option) => (
                <View key={option.alimento.id} style={styles.modalOptionCard}>
                  <FoodPortion food={option} />
                  <FoodNutrition nutrients={option.nutrientes} />
                </View>
              ))}
              {!swapOptions.length ? <Text style={styles.foodMeta}>Nenhum substituto encontrado.</Text> : null}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  scroll: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  pageHeading: { paddingTop: spacing.xs, gap: spacing.xxs },
  title: { color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 30, lineHeight: 38 },
  subtitle: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 23 },
  daySelectorSection: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing.xs, gap: spacing.xs
  },
  daySelectorHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xxs, paddingTop: spacing.xxs
  },
  daySelectorMonthTitle: {
    flex: 1, color: colors.brandDeep, fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 22
  },
  dayPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xxs },
  dayPill: {
    flexBasis: 0, flexGrow: 1, minHeight: 56, paddingVertical: spacing.xxs, borderRadius: radius.md,
    backgroundColor: colors.page, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center'
  },
  dayPillWrapped: { flexBasis: '22%', flexGrow: 0 },
  dayPillActive: { borderColor: colors.brandDark, backgroundColor: colors.brandDark },
  dayPillLabel: { color: colors.textSecondary, fontFamily: fontFamily.bold, fontSize: 12, lineHeight: 17 },
  dayPillNumber: { color: colors.text, fontFamily: fontFamily.extrabold, fontSize: 18, lineHeight: 25, fontVariant: ['tabular-nums'] },
  dayPillTextActive: { color: colors.white },
  pressed: { opacity: 0.8 },
  sections: { gap: spacing.lg },
  planCard: {
    backgroundColor: colors.card, borderRadius: radius.xl, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, gap: spacing.sm, ...shadows.card
  },
  planHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.xs },
  planText: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: spacing.xxs },
  planTitle: { color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 23, lineHeight: 30 },
  planNutritionist: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21 },
  statusBadge: {
    backgroundColor: colors.confirmedBackground, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs
  },
  statusText: { color: colors.brandDeep, fontFamily: fontFamily.bold, fontSize: 13 },
  validityRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.pageAlt,
    borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs
  },
  validityText: { flex: 1, color: colors.text, fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  guidance: { gap: spacing.xxs },
  guidanceTitle: { color: colors.text, fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 22 },
  summaryGrid: { gap: spacing.md },
  summaryGridWide: { flexDirection: 'row' },
  summaryColumnWide: { flex: 1, minWidth: 0 },
  missingGoal: {
    backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, gap: spacing.xs
  },
  section: { gap: spacing.sm },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  sectionIcon: {
    width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.confirmedBackground,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0
  },
  sectionTitle: { flexShrink: 1, color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 20, lineHeight: 27 },
  mealCardsList: { gap: spacing.sm },
  mealCard: {
    backgroundColor: colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, gap: spacing.sm, ...shadows.card
  },
  mealCardTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  mealIconBox: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.confirmedBackground,
    alignItems: 'center', justifyContent: 'center'
  },
  mealCardHeaderCenter: { flex: 1, minWidth: 0, gap: spacing.xxs },
  mealCategoryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  mealTitle: { flexShrink: 1, color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 17, lineHeight: 23 },
  mealTime: {
    color: colors.brandDeep, backgroundColor: colors.confirmedBackground, borderRadius: radius.sm,
    paddingHorizontal: spacing.xs, paddingVertical: 2, fontFamily: fontFamily.bold, fontSize: 12, fontVariant: ['tabular-nums']
  },
  mealNutrition: { gap: spacing.xxs },
  mealNutritionSummary: { color: colors.brandDeep, fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 21 },
  nutritionDetailsBtn: { alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  nutritionDetailsText: { color: colors.brandDeep, fontFamily: fontFamily.bold, fontSize: 12, lineHeight: 18 },
  mealItemsDivider: { height: 1, backgroundColor: colors.border },
  foodItem: { gap: spacing.xxs, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: spacing.xs },
  foodRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.xs },
  foodName: { flexGrow: 1, flexShrink: 1, flexBasis: 140, color: colors.text, fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 22 },
  foodMeta: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19 },
  foodQuantity: { flexShrink: 1, color: colors.brandDeep, fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 22, fontVariant: ['tabular-nums'] },
  foodDetailsBtn: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radius.sm },
  foodPortion: { flex: 1, minWidth: 0 },
  swapActionBtn: { alignSelf: 'flex-end', maxWidth: '100%', minHeight: 44, justifyContent: 'center' },
  swapActionContent: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, minHeight: 32,
    backgroundColor: colors.confirmedBackground, borderRadius: radius.sm, paddingHorizontal: spacing.xs, paddingVertical: spacing.xxs
  },
  swapActionText: { flexShrink: 1, color: colors.brandDeep, fontFamily: fontFamily.bold, fontSize: 12, lineHeight: 18 },
  hydrationCard: {
    backgroundColor: colors.card, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, gap: spacing.md, ...shadows.card
  },
  hydrationTopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hydrationIconCircle: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.confirmedBackground,
    alignItems: 'center', justifyContent: 'center'
  },
  hydrationHeaderCopy: { flex: 1, gap: spacing.xxs },
  hydrationTitle: { color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 20, lineHeight: 27 },
  hydrationSubtitle: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21 },
  hydrationProgressTrack: { height: 8, backgroundColor: colors.border, borderRadius: radius.pill, overflow: 'hidden' },
  hydrationProgressFill: { height: '100%', backgroundColor: colors.brand, borderRadius: radius.pill },
  hydrationButton: { alignSelf: 'stretch' },
  waterEditorBackdrop: { flex: 1, backgroundColor: colors.overlay },
  waterEditorLayout: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  waterEditorCard: {
    width: '100%', maxWidth: 420, maxHeight: '100%', flexShrink: 1,
    backgroundColor: colors.card, borderRadius: radius.xl,
    borderWidth: 1, borderColor: colors.border, ...shadows.card
  },
  waterEditorContent: {
    padding: spacing.md, gap: spacing.sm
  },
  hydrationInput: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm,
    padding: spacing.sm, minHeight: 48, color: colors.text, fontFamily: fontFamily.regular
  },
  hydrationButtonDisabled: { opacity: 0.56 },
  modalBackdrop: {
    flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.md
  },
  modalCard: {
    width: '100%', maxWidth: 460, maxHeight: '80%', flexShrink: 1, backgroundColor: colors.card,
    borderRadius: radius.xl, padding: spacing.md, gap: spacing.sm, ...shadows.card
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  modalTitle: { flex: 1, color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 20, lineHeight: 27 },
  modalCloseBtn: {
    width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.pageAlt,
    alignItems: 'center', justifyContent: 'center'
  },
  modalSearchInput: {
    minHeight: 48, backgroundColor: colors.page, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, color: colors.text, fontFamily: fontFamily.regular, fontSize: 16
  },
  modalScroll: { flexGrow: 0, flexShrink: 1 },
  modalOptionsList: { gap: spacing.xs },
  modalOptionCard: {
    gap: spacing.xxs, padding: spacing.sm, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.page
  },
  stateCard: {
    backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, alignItems: 'center', gap: spacing.xs
  },
  stateTitle: { color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 18, lineHeight: 25, textAlign: 'center' },
  bodyText: { color: colors.textSecondary, fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 23 },
  centered: { textAlign: 'center' },
  errorBox: {
    backgroundColor: colors.dangerButtonBackground, borderColor: colors.dangerBackground,
    borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs
  },
  errorTitle: { color: colors.dangerText, fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 22 },
  errorText: { color: colors.dangerText, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21 },
  primaryButton: {
    minHeight: 48, backgroundColor: colors.brand, borderRadius: radius.md, paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs, alignItems: 'center', justifyContent: 'center'
  },
  primaryButtonText: { color: colors.white, fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  refreshingHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs }
});
