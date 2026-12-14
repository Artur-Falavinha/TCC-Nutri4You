import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { getConsumption, markMeal } from '../../../../features/dieta/consumo.service';
import { dataIsoDaClinica } from '../../../../core/utils/date-mask.util';
import { DailyMealsCard } from '../DailyMealsCard';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]) }));
jest.mock('../../../../features/dieta/consumo.service', () => ({ getConsumption: jest.fn(), markMeal: jest.fn() }));
const daily = { data: dataIsoDaClinica(), editavel: true, refeicoes: [{ id: 1, nome: 'Almoço', horario: '12:00', consumida: false, totais: { kcal: 200 } }], totais: { kcal: 0 } };
describe('Consumo na home', () => {
  beforeEach(() => jest.clearAllMocks());
  it('navega para o futuro em consulta e permite voltar para hoje', async () => {
    const amanha = new Date(daily.data + 'T12:00:00Z');
    amanha.setUTCDate(amanha.getUTCDate() + 1);
    const proximoDia = amanha.toISOString().slice(0, 10);
    jest.mocked(getConsumption).mockImplementation(async data => ({
      ...daily, data: data ?? daily.data, editavel: !data || data === daily.data
    }));
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<DailyMealsCard onChanged={jest.fn()} />); });
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Consumo do próximo dia' }).props.onPress(); });
    expect(getConsumption).toHaveBeenLastCalledWith(proximoDia);
    expect(tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.disabled).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain('Refeições previstas · somente leitura');
    expect(JSON.stringify(tree.toJSON())).toContain('1 refeição prevista');
    expect(markMeal).not.toHaveBeenCalled();
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Voltar ao consumo de hoje' }).props.onPress(); });
    expect(getConsumption).toHaveBeenLastCalledWith(undefined);
    expect(tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.disabled).toBe(false);
    act(() => tree.unmount());
  });
  it('avança um dia por vez no histórico e permite navegar após uma data vazia ou com erro', async () => {
    jest.mocked(getConsumption).mockImplementation(async data => ({ ...daily, data: data ?? daily.data, refeicoes: [] }));
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<DailyMealsCard onChanged={jest.fn()} />); });
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Consumo do dia anterior' }).props.onPress(); });
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Consumo do próximo dia' }).props.onPress(); });
    expect(getConsumption).toHaveBeenLastCalledWith(daily.data);
    jest.mocked(getConsumption).mockRejectedValueOnce(new Error('Falha temporária'));
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Consumo do próximo dia' }).props.onPress(); });
    expect(JSON.stringify(tree.toJSON())).toContain('Falha temporária');
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Consumo do dia anterior' }).props.onPress(); });
    expect(getConsumption).toHaveBeenLastCalledWith(daily.data);
    act(() => tree.unmount());
  });
  it('persiste a marcação e atualiza o progresso após confirmação do servidor', async () => {
    (getConsumption as jest.Mock).mockResolvedValue(daily);
    (markMeal as jest.Mock).mockResolvedValue({ ...daily, refeicoes: [{ ...daily.refeicoes[0], consumida: true }] });
    const onChanged = jest.fn().mockResolvedValue(undefined);
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<DailyMealsCard onChanged={onChanged} />); });
    await act(async () => { await tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.onPress(); });
    expect(markMeal).toHaveBeenCalledWith(1, daily.data, true);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.accessibilityState.checked).toBe(true);
    act(() => tree.unmount());
  });
  it('mantém a marcação anterior quando a API falha e bloqueia edição do histórico', async () => {
    (getConsumption as jest.Mock).mockResolvedValue(daily);
    (markMeal as jest.Mock).mockRejectedValue(new Error('Falha ao salvar'));
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<DailyMealsCard onChanged={jest.fn()} />); });
    await act(async () => { await tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.onPress(); });
    expect(tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.accessibilityState.checked).toBe(false);
    const ontem = new Date(daily.data + 'T12:00:00Z');
    ontem.setUTCDate(ontem.getUTCDate() - 1);
    const diaAnterior = ontem.toISOString().slice(0, 10);
    (getConsumption as jest.Mock).mockResolvedValue({ ...daily, data: diaAnterior, editavel: false });
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Consumo do dia anterior' }).props.onPress(); });
    expect(getConsumption).toHaveBeenLastCalledWith(diaAnterior);
    expect(tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.disabled).toBe(true);
    act(() => tree.unmount());
  });
});
