import React from 'react';
import renderer, { act } from 'react-test-renderer';
import * as RN from 'react-native';
import { Modal, ScrollView, Text } from 'react-native';
import { dataIsoDaClinica } from '../../../core/utils/date-mask.util';

import { addWater, getActiveMealPlan, getHydrationProgress } from '../../../features/dieta/dieta.service';
import { Food, MealPlan, MealPlanItem, Nutrients } from '../../../features/dieta/dieta.models';
import { MealPlanScreen } from '../MealPlanScreen';
import { buildGoalRows } from '../components/NutrientSummaryCard';
import { ExpandableDetails } from '../components/ExpandableDetails';

jest.mock('../../../features/dieta/dieta.service', () => ({
  getActiveMealPlan: jest.fn(),
  addWater: jest.fn().mockImplementation(async (ml: number) => ({ data: jest.requireActual('../../../core/utils/date-mask.util').dataIsoDaClinica(), consumidoMl: ml, metaMl: 2500 })),
  getHydrationProgress: jest.fn().mockResolvedValue({ data: '2026-11-05', consumidoMl: 0, metaMl: 2500 })
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback])
}));

jest.mock('../../../core/auth/auth.service', () => ({ logout: jest.fn() }));
jest.mock('../../../components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('../../../components/navigation/SideMenu', () => ({ SideMenu: () => null }));

function nutrients(fibras: number | null): Nutrients {
  return { kcal: 180, proteinas: 8, carboidratos: 25, gorduras: 4, fibras };
}

function food(id: number, nome: string): Food {
  return {
    id,
    codigoTaco: id + 100,
    nome,
    categoria: 'Cereais',
    kcal100g: 360,
    proteina100g: 13,
    carboidratos100g: 60,
    gordura100g: 7,
    fibra100g: 10,
    fonte: 'TACO',
    versaoFonte: '4ª edição',
    observacaoFonte: 'Observação do catálogo',
    disponivelParaPrescricao: true
  };
}

function mealPlan(): MealPlan {
  const item: MealPlanItem = {
    alimento: food(1, 'Aveia, em flocos, crua'),
    quantidadeGramas: 40,
    nutrientes: { kcal: 150, proteinas: 5, carboidratos: 24, gorduras: 3, fibras: 4.2 },
    substitutos: [
      {
        alimento: food(2, 'Granola'),
        quantidadeGramas: 75,
        nutrientes: { kcal: 85, proteinas: 3, carboidratos: 14, gorduras: 2, fibras: 1.1 }
      }
    ]
  };

  return {
    id: 12,
    pacienteId: 3,
    nutricionistaId: 4,
    nutricionistaNome: 'Nutricionista',
    titulo: 'Plano diário',
    orientacoes: null,
    status: 'PUBLICADO',
    versao: 1,
    vigenciaInicio: null,
    vigenciaFim: null,
    publicadoEm: null,
    metas: nutrients(30),
    totais: nutrients(28),
    refeicoes: [
      {
        id: 6,
        nome: 'Café da manhã',
        horario: '08:00',
        itens: [
          item,
          {
            alimento: food(3, 'Banana, prata, crua'),
            quantidadeGramas: 60.5,
            nutrientes: { kcal: 59, proteinas: 0.8, carboidratos: 15.7, gorduras: 0.1, fibras: null },
            substitutos: [{ alimento: food(4, 'Maçã com casca'), quantidadeGramas: 93, nutrientes: nutrients(null) }]
          },
          { alimento: food(5, 'Pera com casca'), quantidadeGramas: 100, nutrientes: nutrients(3), substitutos: [] }
        ],
        totais: { kcal: 300, proteinas: 10, carboidratos: 40, gorduras: 5, fibras: 7.5 }
      }
    ]
  };
}

const mountedTrees: renderer.ReactTestRenderer[] = [];

async function renderPlan(plan: MealPlan | null): Promise<renderer.ReactTestRenderer> {
  (getActiveMealPlan as jest.Mock).mockResolvedValueOnce(plan);
  const navigation = { navigate: jest.fn(), dispatch: jest.fn() };
  let tree!: renderer.ReactTestRenderer;

  await act(async () => {
    tree = renderer.create(
      <MealPlanScreen
        navigation={navigation as never}
        route={{ key: 'Dieta', name: 'Dieta', params: undefined } as never}
      />
    );
    mountedTrees.push(tree);
    await Promise.resolve();
  });

  return tree;
}

function renderedText(tree: renderer.ReactTestRenderer): string {
  return tree.root
    .findAllByType(Text)
    .map((node) => {
      const children = node.props.children;
      return Array.isArray(children) ? children.join('') : String(children ?? '');
    })
    .join('\n');
}

function abrirRegistroAgua(tree: renderer.ReactTestRenderer) {
  act(() => tree.root.findByProps({ testID: 'hydration-open-button' }).props.onPress());
}

describe('MealPlanScreen', () => {
  it.each(['android', 'ios', 'web'] as const)('abre a entrada de água separada da dieta em %s e permite cancelar sem registrar', async plataforma => {
    jest.replaceProperty(RN.Platform, 'OS', plataforma);
    const tree = await renderPlan(null);
    expect(tree.root.findAllByProps({ testID: 'hydration-amount-input' })).toHaveLength(0);
    abrirRegistroAgua(tree);
    const modal = tree.root.findByType(Modal);
    expect(modal.props.presentationStyle).toBe('overFullScreen');
    expect(modal.props.transparent).toBe(true);
    const ajuste = tree.root.findByType(RN.KeyboardAvoidingView);
    expect(ajuste.props.enabled).toBe(plataforma === 'ios');
    const campo = tree.root.findByProps({ testID: 'hydration-amount-input' });
    expect(campo.props.keyboardType).toBe('number-pad');
    expect(campo.props.inputMode).toBe('numeric');
    act(() => campo.props.onChangeText('350'));
    act(() => modal.props.onRequestClose());
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    expect(addWater).not.toHaveBeenCalled();
    abrirRegistroAgua(tree);
    expect(tree.root.findByProps({ testID: 'hydration-amount-input' }).props.value).toBe('350');
    act(() => tree.root.findByProps({ testID: 'hydration-close-button' }).props.onPress());
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
  });

  it('informa que o paciente aguarda nova prescrição quando não há dieta vigente', async () => {
    const tree = await renderPlan(null);
    expect(renderedText(tree)).toContain('Aguardando nova prescrição');
    expect(renderedText(tree)).toContain('Você está sem dieta ativa.');
    expect(tree.root.findAllByProps({ testID: 'meal-plan-empty' }).length).toBeGreaterThan(0);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(RN.AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  });

  afterEach(() => {
    act(() => {
      mountedTrees.splice(0).forEach(tree => tree.unmount());
    });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('expande a informação da porção de cada alimento e preserva os totais', async () => {
    const plan = mealPlan();
    const originalPlan = JSON.stringify(plan);
    const tree = await renderPlan(plan);
    const first = 'Informações nutricionais de Aveia, em flocos, crua';
    const second = 'Informações nutricionais de Banana, prata, crua';
    const button = (accessibilityLabel: string) => tree.root.findAllByProps({ accessibilityLabel })[0];

    expect(renderedText(tree)).toContain('Aveia, em flocos, crua');
    expect(renderedText(tree)).toContain('40 g');
    expect(renderedText(tree)).toContain('60,5 g');
    expect(renderedText(tree)).not.toMatch(/TACO|4ª edição|Observação do catálogo|Granola|4,20 g/);
    expect(button(first).props.accessibilityState.expanded).toBe(false);
    await act(async () => button(first).props.onPress());
    expect(button(first).props.accessibilityState.expanded).toBe(true);
    expect(button(second).props.accessibilityState.expanded).toBe(false);
    expect(renderedText(tree)).toContain('Energia: 150,00 kcal · Proteínas: 5,00 g · Carboidratos: 24,00 g · Gorduras: 3,00 g · Fibras: 4,20 g');
    await act(async () => button(second).props.onPress());
    expect(renderedText(tree)).toContain('Energia: 59,00 kcal · Proteínas: 0,80 g · Carboidratos: 15,70 g · Gorduras: 0,10 g · Fibras: —');
    await act(async () => button(first).props.onPress());
    expect(renderedText(tree)).not.toContain('4,20 g');
    expect(button(second).props.accessibilityState.expanded).toBe(true);
    expect(button('Detalhes nutricionais de Café da manhã').props.accessibilityState.expanded).toBe(false);
    await act(async () => button('Detalhes nutricionais de Café da manhã').props.onPress());
    expect(renderedText(tree)).toContain('7,50 g');
    expect(renderedText(tree)).toContain('30,00 g');
    expect(tree.root.findAllByProps({ testID: 'meal-swap-button-6-5' })).toHaveLength(0);
    expect(JSON.stringify(plan)).toBe(originalPlan);
  });

  it('anima abertura e fechamento, mantendo o conteúdo até terminar de recolher', async () => {
    jest.useFakeTimers();
    jest.mocked(RN.AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
    const animate = jest.spyOn(RN.Animated, 'timing');
    let tree!: renderer.ReactTestRenderer;
    const content = (expanded: boolean) => (
      <ExpandableDetails expanded={expanded} nativeID="animated-details">
        <Text>Nutrientes da porção</Text>
      </ExpandableDetails>
    );
    await act(async () => { tree = renderer.create(content(true)); mountedTrees.push(tree); });
    const measured = tree.root.findAll(node => node.type === RN.View && typeof node.props.onLayout === 'function')[0];
    await act(async () => { measured.props.onLayout({ nativeEvent: { layout: { height: 60 } } }); });
    expect(animate).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: 220 }));
    await act(async () => { jest.advanceTimersByTime(300); });
    await act(async () => { tree.update(content(false)); });
    expect(animate).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 0, duration: 220 }));
    expect(renderedText(tree)).toContain('Nutrientes da porção');
    await act(async () => { jest.advanceTimersByTime(300); });
    expect(renderedText(tree)).not.toContain('Nutrientes da porção');
  });

  it('mostra somente os substitutos do alimento escolhido e fecha pelo botão ou por Voltar', async () => {
    const plan = mealPlan();
    const originalPlan = JSON.stringify(plan);
    const tree = await renderPlan(plan);

    act(() => tree.root.findByProps({ testID: 'meal-swap-button-6-1' }).props.onPress());
    expect(renderedText(tree)).toContain('Para substituir Aveia, em flocos, crua');
    expect(renderedText(tree)).toContain('Granola');
    expect(renderedText(tree)).toContain('75 g');
    expect(renderedText(tree)).toContain('Energia: 85,00 kcal · Proteínas: 3,00 g · Carboidratos: 14,00 g · Gorduras: 2,00 g · Fibras: 1,10 g');
    expect(renderedText(tree)).not.toMatch(/Maçã com casca|TACO|4ª edição|Observação do catálogo/);
    act(() => tree.root.findByProps({ testID: 'meal-swap-close-button' }).props.onPress());
    expect(renderedText(tree)).not.toContain('Granola');

    act(() => tree.root.findByProps({ testID: 'meal-swap-button-6-3' }).props.onPress());
    expect(renderedText(tree)).toContain('Para substituir Banana, prata, crua');
    expect(renderedText(tree)).toContain('Maçã com casca');
    expect(renderedText(tree)).toContain('93 g');
    expect(renderedText(tree)).not.toContain('Granola');
    act(() => tree.root.findByType(Modal).props.onRequestClose());
    expect(renderedText(tree)).not.toContain('Maçã com casca');
    expect(JSON.stringify(plan)).toBe(originalPlan);
  });

  it('aceita planos antigos sem a lista de substitutos', async () => {
    const plan = mealPlan();
    const meal = plan.refeicoes[0];
    const item = meal.itens[0];
    const itemWithoutSubstitutes = {
      alimento: item.alimento,
      quantidadeGramas: item.quantidadeGramas,
      nutrientes: item.nutrientes
    } as unknown as MealPlanItem;
    const legacyPlan = {
      ...plan,
      refeicoes: [{ ...meal, itens: [itemWithoutSubstitutes] }]
    };
    const tree = await renderPlan(legacyPlan);
    const output = renderedText(tree);

    expect(output).toContain('Aveia');
    expect(tree.root.findAllByProps({ testID: 'meal-swap-button-6-1' })).toHaveLength(0);

    act(() => tree.unmount());
  });

  it('exibe as metas diárias com o percentual em destaque e as gramas como valor secundário', async () => {
    const plan = {
      ...mealPlan(),
      metas: { kcal: 1700, proteinas: 213, carboidratos: 128, gorduras: 38, fibras: null },
      percentuais: { proteinas: 50, carboidratos: 30, gorduras: 20 }
    };
    const tree = await renderPlan(plan);

    const primary = (key: string) => tree.root.findByProps({ testID: `nutrient-goal-primary-${key}` }).props.children;
    const secondary = (key: string) => tree.root.findByProps({ testID: `nutrient-goal-secondary-${key}` }).props.children;

    expect(primary('kcal')).toBe('1700 kcal');
    expect(primary('carboidratos')).toBe('30%');
    expect(secondary('carboidratos')).toBe(' 128 g');
    expect(primary('proteinas')).toBe('50%');
    expect(secondary('proteinas')).toBe(' 213 g');
    expect(primary('gorduras')).toBe('20%');
    expect(secondary('gorduras')).toBe(' 38 g');

    act(() => tree.unmount());
  });

  it('calcula o percentual a partir das gramas quando o plano não informa a distribuição', () => {
    const rows = buildGoalRows({ kcal: 2000, proteinas: 150, carboidratos: 200, gorduras: 66.67, fibras: null }, null);
    expect(rows.find((row) => row.key === 'proteinas')?.primary).toBe('30%');
    expect(rows.find((row) => row.key === 'carboidratos')?.primary).toBe('40%');
    expect(rows.find((row) => row.key === 'gorduras')?.primary).toBe('30%');
  });

  it('renderiza refeições, seletor de dias e resumo dos nutrientes prescritos sem progresso de consumo', async () => {
    const plan = mealPlan();
    const tree = await renderPlan(plan);
    const output = renderedText(tree);

    expect(tree.root.findByProps({ testID: 'meal-plan-day-selector' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'meal-card-6' })).toBeTruthy();
    const resumo = tree.root.findByProps({ testID: 'nutrient-summary-card' });
    expect(output).toContain('Resumo nutricional do dia');
    expect(output).toContain('Totais dos alimentos prescritos para este dia.');
    expect(resumo.findAllByProps({ accessibilityRole: 'progressbar' })).toHaveLength(0);
    const textoResumo = resumo.findAllByType(Text).map(node => node.props.children).join(' ');
    expect(textoResumo).toContain('300,00 kcal');
    expect(textoResumo).toContain('7,50 g');
    expect(textoResumo).not.toMatch(/%|Acima da meta|Progresso/);
    expect(output).toContain('300 kcal · 10 g proteínas · 40 g carboidratos · 5 g gorduras');
    expect(output).not.toContain('Total da refeição');
    const card = tree.root.findByProps({ testID: 'meal-card-6' });
    const nomes = card.findAllByType(Text).filter(node => node.props.children === 'Aveia, em flocos, crua');
    expect(nomes).toHaveLength(1);

    act(() => tree.unmount());
  });

  it.each(['2026-11-28T01:00:00Z', '2026-11-28T03:00:00Z'])(
    'não apresenta refeições nem totais fora da vigência em %s', async instante => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(instante));
    const data = dataIsoDaClinica();
    const tree = await renderPlan({ ...mealPlan(), vigenciaInicio: data, vigenciaFim: data });
    const diaSemana = new Date(data + 'T12:00:00Z').getUTCDay();
    const outroDia = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'][(diaSemana + 1) % 7];
    expect(renderedText(tree)).toContain('300 kcal · 10 g proteínas');

    act(() => tree.root.findByProps({ testID: 'day-selector-pill-' + outroDia }).props.onPress());

    expect(renderedText(tree)).toContain('Data fora da vigência do plano.');
    expect(renderedText(tree)).not.toContain('Resumo nutricional do dia');
    expect(tree.root.findAllByProps({ testID: 'meal-card-6' })).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('mostra a prescrição quando a consulta de hidratação falha', async () => {
    (getHydrationProgress as jest.Mock).mockRejectedValueOnce(new Error('Falha de hidratação'));
    const tree = await renderPlan(mealPlan());
    expect(renderedText(tree)).toContain('Aveia');
    expect(renderedText(tree)).toContain('Não foi possível consultar a hidratação.');
    act(() => tree.unmount());
  });

  it('filtra dias numéricos e apresenta a hidratação retornada pelo servidor', async () => {
    const plan = mealPlan();
    plan.refeicoes = [
      { ...plan.refeicoes[0], id: 6, diaSemana: 1 },
      { ...plan.refeicoes[0], id: 7, nome: 'Jantar', diaSemana: 2 }
    ];
    const tree = await renderPlan(plan);
    act(() => tree.root.findByProps({ testID: 'day-selector-pill-SEG' }).props.onPress());
    expect(tree.root.findByProps({ testID: 'meal-card-6' })).toBeTruthy();
    expect(tree.root.findAllByProps({ testID: 'meal-card-7' })).toHaveLength(0);
    act(() => tree.root.findByProps({ testID: 'day-selector-pill-TER' }).props.onPress());
    expect(tree.root.findAllByProps({ testID: 'meal-card-6' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'meal-card-7' })).toBeTruthy();

    abrirRegistroAgua(tree);
    act(() => tree.root.findByProps({ testID: 'hydration-amount-input' }).props.onChangeText('375'));
    await act(async () => {
      tree.root.findByProps({ testID: 'hydration-add-button' }).props.onPress();
      tree.root.findByProps({ testID: 'hydration-add-button' }).props.onPress();
    });
    expect(addWater).toHaveBeenCalledTimes(1);
    expect(addWater).toHaveBeenCalledWith(375);
    expect(renderedText(tree)).toContain('0,375 L registrados de 2,5 L estimados');
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    abrirRegistroAgua(tree);
    expect(tree.root.findByProps({ testID: 'hydration-amount-input' }).props.value).toBe('');
    expect(tree.root.findByProps({ testID: 'hydration-amount-input' }).props.keyboardType).toBe('number-pad');
    expect(tree.root.findByProps({ testID: 'hydration-amount-input' }).props.inputMode).toBe('numeric');
    act(() => tree.unmount());
  });

  it.each(['', '0', '-50', '1.5', '1001', 'abc'])('não envia quantidade inválida: %s', async valor => {
    const tree = await renderPlan(mealPlan());
    abrirRegistroAgua(tree);
    act(() => tree.root.findByProps({ testID: 'hydration-amount-input' }).props.onChangeText(valor));
    await act(async () => tree.root.findByProps({ testID: 'hydration-add-button' }).props.onPress());
    expect(addWater).not.toHaveBeenCalled();
    expect(renderedText(tree)).toContain('Informe uma quantidade inteira entre 1 e 1000 ml.');
  });

  it('mantém a quantidade digitada se o registro falhar', async () => {
    const tree = await renderPlan(mealPlan());
    abrirRegistroAgua(tree);
    (addWater as jest.Mock).mockRejectedValueOnce(new Error('Sem conexão'));
    act(() => tree.root.findByProps({ testID: 'hydration-amount-input' }).props.onChangeText('400'));
    await act(async () => tree.root.findByProps({ testID: 'hydration-add-button' }).props.onPress());
    expect(tree.root.findByProps({ testID: 'hydration-amount-input' }).props.value).toBe('400');
    expect(renderedText(tree)).toContain('Não foi possível registrar a água.');
    expect(tree.root.findByType(Modal)).toBeTruthy();
  });

  it('permite hidratação sem dieta e informa quando falta peso para a meta', async () => {
    (getHydrationProgress as jest.Mock).mockResolvedValueOnce({ data: dataIsoDaClinica(), consumidoMl: 0, metaMl: 0 });
    const tree = await renderPlan(null);
    expect(renderedText(tree)).toContain('Sem peso avaliado para estimar a meta.');
    abrirRegistroAgua(tree);
    act(() => tree.root.findByProps({ testID: 'hydration-amount-input' }).props.onChangeText('600'));
    await act(async () => tree.root.findByProps({ testID: 'hydration-add-button' }).props.onPress());
    expect(addWater).toHaveBeenCalledWith(600);
  });

  it('converte o resumo para litros com vírgula decimal', async () => {
    (getHydrationProgress as jest.Mock).mockResolvedValueOnce({ data: dataIsoDaClinica(), consumidoMl: 1400, metaMl: 2538 });
    const tree = await renderPlan(null);
    expect(renderedText(tree)).toContain('1,4 L registrados de 2,538 L estimados');
  });

  it('adapta o layout responsivamente entre telas compactas (390px) e largas (768px)', async () => {
    const spy = jest.spyOn(RN.Dimensions, 'get');

    spy.mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1 });
    const compactTree = await renderPlan(mealPlan());
    const compactScroll = compactTree.root.findAllByType(ScrollView)[0];
    expect(JSON.stringify(compactScroll.props.contentContainerStyle)).toContain('"maxWidth":560');
    act(() => compactTree.unmount());

    spy.mockReturnValue({ width: 768, height: 1024, scale: 2, fontScale: 1 });
    const wideTree = await renderPlan(mealPlan());
    const wideScroll = wideTree.root.findAllByType(ScrollView)[0];
    expect(JSON.stringify(wideScroll.props.contentContainerStyle)).toContain('"maxWidth":760');
    act(() => wideTree.unmount());

    spy.mockRestore();
  });
});
