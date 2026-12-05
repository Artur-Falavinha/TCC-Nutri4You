import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { DashboardScreen } from '../DashboardScreen';
import { DailyIntakeCard } from '../components/DailyIntakeCard';
import { dataIsoDaClinica } from '../../../core/utils/date-mask.util';
import { getConsumption, markMeal, type DailyConsumption } from '../../../features/dieta/consumo.service';
import { carregarDashboardPaciente } from '../../../core/evolucao/evolucao.service';

jest.mock('../../../assets/appointments/nav-diet.svg', () => () => null);
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback])
}));
jest.mock('../../../features/dieta/consumo.service', () => ({ getConsumption: jest.fn(), markMeal: jest.fn() }));
jest.mock('../../../core/evolucao/evolucao.service', () => ({
  carregarDashboardPaciente: jest.fn(), extrairPrimeiroNome: () => 'Paciente'
}));
jest.mock('../../../components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('../../../components/navigation/SideMenu', () => ({ SideMenu: () => null }));
jest.mock('../../../components/feedback/AppAlertProvider', () => ({ useAppAlert: () => ({ showAlert: jest.fn() }) }));
jest.mock('../components/NextAppointmentCard', () => ({ NextAppointmentCard: () => null }));
jest.mock('../components/PersonalDietCard', () => ({ PersonalDietCard: () => null }));

const hoje = dataIsoDaClinica();
function dia(offset: number) {
  const data = new Date(`${hoje}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + offset);
  return data.toISOString().slice(0, 10);
}
function registro(data: string, consumida: boolean): DailyConsumption {
  const totais = { kcal: 400, proteinas: 40, carboidratos: 80, gorduras: 10, fibras: 5 };
  return {
    data, editavel: data === hoje,
    refeicoes: [{ id: 1, nome: 'Almoço', horario: '12:00', consumida, totais }],
    totais: consumida ? totais : { kcal: 0, proteinas: 0, carboidratos: 0, gorduras: 0, fibras: 0 },
    metas: { ...totais, kcal: data === hoje ? 2000 : 1800 }
  };
}

describe('Data compartilhada entre refeições e consumo diário', () => {
  let tree: renderer.ReactTestRenderer;
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.mocked(carregarDashboardPaciente).mockResolvedValue({ nomePaciente: 'Paciente', consumo: {
      caloriasConsumidas: 400, proteinas: 40, carboidratos: 80
    }, totalPrescrito: { kcal: 400, proteinas: 40, carboidratos: 80 }, dietaAtiva: null, proximaConsulta: null });
    jest.mocked(getConsumption).mockImplementation(async data => registro(data ?? hoje, !data || data === hoje));
    await act(async () => {
      tree = renderer.create(<DashboardScreen navigation={{ navigate: jest.fn() } as never} route={{ name: 'Dashboard', key: 'dashboard' }} />);
    });
  });
  afterEach(() => { act(() => tree.unmount()); });
  const percent = () => tree.root.findByProps({ testID: 'dashboard-kcal-percent' }).props.children;
  async function clicar(accessibilityLabel: string) {
    await act(async () => { tree.root.findByProps({ accessibilityLabel }).props.onPress(); });
  }

  it('não reutiliza os 100% de hoje ao navegar por dias sem refeições marcadas', async () => {
    expect(percent()).toBe('100%');
    await clicar('Consumo do próximo dia');
    expect(percent()).toBe('0%');
    expect(tree.root.findByType(DailyIntakeCard).props).toMatchObject({
      data: dia(1), calorias: { consumido: 0, prescrito: 400, meta: 1800 },
      gorduras: { consumido: 0, prescrito: 10 }, fibras: { consumido: 0, prescrito: 5 }
    });
    await clicar('Voltar ao consumo de hoje');
    expect(percent()).toBe('100%');
    await clicar('Consumo do dia anterior');
    expect(percent()).toBe('0%');
    expect(tree.root.findByType(DailyIntakeCard).props.data).toBe(dia(-1));
  });

  it('remove o progresso anterior durante a carga e em caso de falha', async () => {
    let rejeitar!: (erro: Error) => void;
    jest.mocked(getConsumption).mockReturnValueOnce(new Promise((_, reject) => { rejeitar = reject; }));
    await clicar('Consumo do próximo dia');
    expect(percent()).toBe('—');
    await act(async () => { rejeitar(new Error('Falha de rede')); });
    expect(percent()).toBe('—');
    await clicar('Voltar ao consumo de hoje');
    expect(percent()).toBe('100%');
  });

  it('atualiza o percentual ao desmarcar uma refeição', async () => {
    jest.mocked(markMeal).mockResolvedValue(registro(hoje, false));
    await act(async () => { await tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.onPress(); });
    expect(percent()).toBe('0%');
  });
});
