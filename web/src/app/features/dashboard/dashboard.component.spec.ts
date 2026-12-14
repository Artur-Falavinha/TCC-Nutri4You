import { Type } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { Agenda, ClinicoService } from '../clinico/clinico.service';
import { NotificacoesComponent } from '../notificacoes/notificacoes.component';
import { NotificacaoConsulta, NotificacaoRespostaVinculo, NotificacaoResultadoExame,
  NotificacaoVinculo } from '../notificacoes/notificacoes.service';
import { DashboardComponent } from './dashboard.component';

const agendaVazia: Agenda = {
  hoje: [], semana: [], totalSemana: 0, sexo: [], faixaEtaria: [], ultimos12Meses: [], totalConsultas12Meses: 0
};
const consulta: NotificacaoConsulta = {
  id: 1, pacienteId: 1, pacienteNome: 'Paciente de teste', dataHora: '2026-11-20T09:00:00', versao: 0,
  avulsa: true, tipo: 'PRIMEIRA_CONSULTA', duracaoMinutos: 45
};
const vinculo: NotificacaoVinculo = { id: 1, pacienteNome: 'Outro paciente', versao: 0 };

describe('Badge de notificações do nutricionista', () => {
  let usuarioId: number;
  let consultas: NotificacaoConsulta[];
  let vinculos: NotificacaoVinculo[];
  let respostasVinculos: NotificacaoRespostaVinculo[];
  let resultados: NotificacaoResultadoExame[];
  let indisponivel: boolean;
  let agenda: Agenda;

  beforeEach(() => {
    usuarioId = 910761;
    consultas = [consulta];
    vinculos = [vinculo];
    respostasVinculos = [];
    resultados = [];
    indisponivel = false;
    agenda = agendaVazia;
    TestBed.configureTestingModule({
      imports: [DashboardComponent, NotificacoesComponent],
      providers: [
        provideRouter([]),
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['sucesso', 'erro']) },
        { provide: ClinicoService, useValue: { agenda: () => of(agenda) } },
        { provide: AuthService, useValue: { fetchMe: () => of({ id: usuarioId }) } },
        { provide: ApiService, useValue: {
          get: (rota: string) => {
            if (indisponivel) return throwError(() => ({ message: 'Notificações indisponíveis' }));
            if (rota.endsWith('/vinculos/respostas')) return of(respostasVinculos);
            if (rota.endsWith('/vinculos')) return of(vinculos);
            return of(rota.endsWith('/exames') ? resultados : consultas);
          }
        } }
      ]
    });
  });

  afterEach(() => {
    for (const id of [910761, 910762]) {
      localStorage.removeItem(`nutri4you.notificacoes.vistas.${id}`);
    }
  });

  function abrir<T>(componente: Type<T>) {
    const tela = TestBed.createComponent(componente);
    tela.detectChanges();
    tick(0);
    tela.detectChanges();
    return tela;
  }

  it('concentra o aviso no sino com a contagem de consultas e vínculos não vistos', fakeAsync(() => {
    const tela = abrir(DashboardComponent);
    const sino: HTMLAnchorElement = tela.nativeElement.querySelector('app-notification-bell a');
    expect(tela.nativeElement.querySelector('[data-testid="solicitacoes-pendentes"]')).toBeNull();
    expect(sino.getAttribute('href')).toBe('/notificacoes');
    expect(sino.getAttribute('aria-label')).toBe('Notificações, 2 não lidas');
    expect(sino.querySelector('.badge')?.textContent?.trim()).toBe('2');
    tela.destroy();
  }));

  it('desenha as três categorias de sexo e posiciona a fatia não informada após as demais', fakeAsync(() => {
    agenda = { ...agendaVazia, sexo: [
      { rotulo: 'Masculino', quantidade: 8 },
      { rotulo: 'Feminino', quantidade: 10 },
      { rotulo: 'Não informado', quantidade: 6 }
    ] };
    const tela = abrir(DashboardComponent);
    const grafico: HTMLElement = tela.nativeElement.querySelector('.donut');
    expect(grafico.querySelector('.donut__total')?.textContent).toBe('24');
    expect(grafico.querySelectorAll('circle').length).toBe(4);
    expect(grafico.querySelector('.legenda')?.textContent).toContain('Não informado · 6 (25%)');
    const neutro = grafico.querySelector('.donut__nao-informado');
    expect(Number(neutro?.getAttribute('stroke-dashoffset'))).toBeCloseTo(-tela.componentInstance.circunferencia * 0.75);
    tela.destroy();
  }));

  it('limpa o badge após carregar a lista e indica uma nova versão de consulta', fakeAsync(() => {
    const notificacoes = abrir(NotificacoesComponent);
    expect(notificacoes.nativeElement.textContent).toContain('Paciente de teste solicitou uma consulta');
    expect(notificacoes.nativeElement.textContent).toContain('Outro paciente solicitou um vínculo');
    notificacoes.destroy();

    const tela = abrir(DashboardComponent);
    const sino: HTMLAnchorElement = tela.nativeElement.querySelector('app-notification-bell a');
    expect(sino.querySelector('.badge')).toBeNull();
    consultas = [{ ...consulta, versao: 1 }];
    tick(30_000);
    tela.detectChanges();
    expect(sino.querySelector('.badge')?.textContent?.trim()).toBe('1');
    expect(sino.getAttribute('aria-label')).toBe('Notificações, 1 não lida');
    tela.destroy();

    usuarioId = 910762;
    const outraConta = abrir(DashboardComponent);
    expect(outraConta.nativeElement.querySelector('.badge')?.textContent?.trim()).toBe('2');
    outraConta.destroy();
  }));

  it('preserva o aviso quando a página de notificações falha ao carregar', fakeAsync(() => {
    indisponivel = true;
    const notificacoes = abrir(NotificacoesComponent);
    expect(notificacoes.nativeElement.textContent).toContain('Notificações indisponíveis');
    notificacoes.destroy();

    indisponivel = false;
    const tela = abrir(DashboardComponent);
    expect(tela.nativeElement.querySelector('.badge')?.textContent?.trim()).toBe('2');
    tela.destroy();
  }));

  it('conta o resultado no sino e abre os exames do atendimento', fakeAsync(() => {
    consultas = [];
    vinculos = [];
    resultados = [{ id: 1, pacienteId: 7, pacienteNome: 'Paciente de teste', atendimentoId: 12,
      exameNome: 'Hemograma', criadaEm: '2026-11-20T12:00:00Z' }];
    const inicio = abrir(DashboardComponent);
    expect(inicio.nativeElement.querySelector('app-notification-bell a').getAttribute('aria-label'))
      .toBe('Notificações, 1 não lida');
    inicio.destroy();

    const notificacoes = abrir(NotificacoesComponent);
    const painel: HTMLElement = notificacoes.nativeElement;
    expect(painel.textContent).toContain('Hemograma');
    expect(painel.querySelector('.link-resultado')?.getAttribute('href')).toBe('/pacientes/7/exames?atendimentoId=12');
    notificacoes.destroy();

    const lido = abrir(DashboardComponent);
    expect(lido.nativeElement.querySelector('app-notification-bell .badge')).toBeNull();
    lido.destroy();
  }));

  it('avisa no sino e na central quando o paciente aceita ou recusa um convite', fakeAsync(() => {
    consultas = [];
    vinculos = [];
    respostasVinculos = [
      { id: 10, pacienteId: 3, pacienteNome: 'Arthur Teste', tipo: 'ACEITO', criadaEm: '2026-11-30T12:00:00Z' },
      { id: 11, pacienteId: 4, pacienteNome: 'Ana Paula', tipo: 'RECUSADO', criadaEm: '2026-11-30T13:00:00Z' }
    ];

    const inicio = abrir(DashboardComponent);
    expect(inicio.nativeElement.querySelector('app-notification-bell .badge')?.textContent?.trim()).toBe('2');
    inicio.destroy();

    const notificacoes = abrir(NotificacoesComponent);
    const painel: HTMLElement = notificacoes.nativeElement;
    expect(painel.textContent).toContain('Arthur Teste aceitou seu convite de vínculo');
    expect(painel.textContent).toContain('Ana Paula recusou seu convite de vínculo');
    expect(painel.textContent).not.toContain('Nenhuma solicitação pendente');
    respostasVinculos = [...respostasVinculos,
      { id: 12, pacienteId: 5, pacienteNome: 'Carlos', tipo: 'ACEITO', criadaEm: '2026-11-30T14:00:00Z' }];
    tick(30_000);
    notificacoes.detectChanges();
    expect(painel.textContent).toContain('Carlos aceitou seu convite de vínculo');
    notificacoes.destroy();

    const lido = abrir(DashboardComponent);
    expect(lido.nativeElement.querySelector('app-notification-bell .badge')).toBeNull();
    lido.destroy();
  }));

  it('distingue as consultas e avisa sobre o vínculo antes do aceite', fakeAsync(() => {
    consultas = [
      consulta,
      { ...consulta, id: 2, avulsa: false, tipo: 'ACOMPANHAMENTO' },
      { ...consulta, id: 3, avulsa: false, tipo: 'REAGENDAMENTO' },
      { ...consulta, id: 4, avulsa: false, tipo: 'CONSULTA' }
    ];
    const tela = abrir(NotificacoesComponent);
    const painel: HTMLElement = tela.nativeElement;
    const rotulos = [...painel.querySelectorAll('.tipo-solicitacao')].map(item => item.textContent?.trim());
    expect(rotulos).toEqual([
      'Acompanhamento nutricional', 'Primeira consulta', 'Consulta de acompanhamento', 'Reagendamento', 'Solicitação de consulta'
    ]);
    expect(painel.querySelector('.horario-consulta')?.textContent).toContain('45 min');
    expect(painel.querySelectorAll('.aviso-vinculo').length).toBe(1);
    expect(painel.querySelector('.aviso-vinculo')?.textContent).toContain('ativa o vínculo com o paciente');
    expect(painel.querySelector('.acoes[aria-describedby]')?.getAttribute('aria-describedby')).toBe('aviso-vinculo-1');
    tela.destroy();
  }));
});
