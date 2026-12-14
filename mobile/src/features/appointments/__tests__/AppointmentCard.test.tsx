import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AppointmentCard } from '../components/AppointmentCard';
import { Appointment } from '../appointments.models';

jest.mock('../../../core/perfil/foto-perfil.service', () => ({
  carregarFotoNutricionistaNaAgenda: jest.fn().mockResolvedValue(null)
}));

jest.mock('../../../assets/appointments/calendar-date.svg', () => 'CalendarDateIcon');
jest.mock('../../../assets/appointments/clock.svg', () => 'ClockIcon');

describe('Ações do agendamento', () => {
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
  const base: Appointment = { id: 1, nutricionistaId: 1, nutricionistaNome: 'Nutri',
    dataHora: '2030-01-07T12:00:00', status: 'CONFIRMADA', versao: 0 };

  it('retira ações ao chegar ao horário, mesmo com a tela aberta e em outro fuso', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2030-01-07T14:59:59Z'));
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<AppointmentCard appointment={base}
        onAddToCalendar={jest.fn()} onReschedule={jest.fn()} onCancel={jest.fn()} />);
    });
    expect(JSON.stringify(tree.toJSON())).toContain('Reagendar');
    await act(async () => { jest.advanceTimersByTime(1000); });
    const json = JSON.stringify(tree.toJSON());
    for (const acao of ['Reagendar', 'Cancelar', 'Adicionar ao Google Agenda']) expect(json).not.toContain(acao);
    await act(async () => tree.unmount());
  });

  it('não oferece ações para consulta confirmada passada ou com data inválida', async () => {
    for (const dataHora of ['2020-01-01T12:00:00', 'data-invalida']) {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<AppointmentCard appointment={{...base, dataHora}}
          onAddToCalendar={jest.fn()} onReschedule={jest.fn()} onCancel={jest.fn()} />);
      });
      expect(JSON.stringify(tree.toJSON())).not.toContain('Reagendar');
      expect(JSON.stringify(tree.toJSON())).not.toContain('Adicionar ao Google Agenda');
      await act(async () => tree.unmount());
    }
  });

  it.each([
    ['AGUARDANDO_CONFIRMACAO', null, false, 'AGUARDANDO CONFIRMAÇÃO'],
    ['CONFIRMADA', null, true, 'CONFIRMADO'],
    ['CONFIRMADA', '2030-01-07T11:55:00', false, 'EM ATENDIMENTO']
  ] as const)('apresenta ações coerentes para %s iniciado=%s', async (status, iniciadaEm, permiteAcoes, texto) => {
    let tree: renderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = renderer.create(<AppointmentCard appointment={{ ...base, status, iniciadaEm }}
        onAddToCalendar={jest.fn()} onReschedule={jest.fn()} onCancel={jest.fn()} />);
    });
    const json = JSON.stringify(tree?.toJSON());
    expect(json).toContain(texto);
    for (const acao of ['Reagendar', 'Cancelar', 'Adicionar ao Google Agenda']) {
      expect(json.includes(acao)).toBe(permiteAcoes);
    }
    await act(async () => { tree?.unmount(); });
  });
});
