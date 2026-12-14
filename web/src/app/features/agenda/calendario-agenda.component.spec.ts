import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { CalendarioAgendaComponent } from './calendario-agenda.component';

describe('Auditoria de atualização da agenda', () => {
  function montar(iniciarManualmente = true) {
    const api = jasmine.createSpyObj('ApiService', ['get', 'post']);
    api.get.and.returnValue(of({ inicio: '2026-11-30', hoje: '2026-12-02', duracaoMinutos: 45,
      dias: [{ data: '2026-12-02', temDisponibilidade: true, horariosLivres: ['10:00:00'], consultas: [] }] }));
    const toast = jasmine.createSpyObj('ToastService', ['sucesso', 'aviso']);
    TestBed.configureTestingModule({ providers: [
      { provide: ApiService, useValue: api }, { provide: ToastService, useValue: toast }
    ] });
    const fixture = TestBed.createComponent(CalendarioAgendaComponent);
    if (iniciarManualmente) fixture.componentInstance.ngOnInit();
    const componente = fixture.componentInstance as unknown as { dias: () => { itens: unknown[] }[] };
    return { api, fixture, componente };
  }

  it('retira um horário disponível depois que ele vence com a tela aberta', fakeAsync(() => {
    let agora = Date.parse('2026-12-02T09:59:00-03:00');
    spyOn(Date, 'now').and.callFake(() => agora);
    const { fixture, componente } = montar();
    expect(componente.dias()[0].itens.length).toBe(1);
    agora += 120000;
    tick(120000);
    const quantidade = componente.dias()[0].itens.length;
    fixture.destroy();
    expect(quantidade).toBe(0);
  }));

  it('confirma uma solicitação futura com a versão do cartão e atualiza a semana', fakeAsync(() => {
    spyOn(Date, 'now').and.returnValue(Date.parse('2026-12-02T09:00:00-03:00'));
    const { api, fixture } = montar(false);
    const consulta = { id: 17, dataHora: '2026-12-09T10:00:00', status: 'AGUARDANDO_CONFIRMACAO',
      pacienteNome: 'Paciente Defesa', versao: 2, avulsa: true, emAtendimento: false };
    const semana = (status: string) => ({ inicio: '2026-12-07', hoje: '2026-12-02', duracaoMinutos: 45,
      dias: [{ data: '2026-12-09', temDisponibilidade: true, horariosLivres: [], consultas: [
        { ...consulta, status },
        { ...consulta, id: 18, pacienteNome: null, dataHora: '2026-12-09T11:00:00' }
      ] }] });
    api.get.and.returnValues(
      of({ inicio: '2026-11-30', hoje: '2026-12-02', duracaoMinutos: 45, dias: [] }),
      of(semana('AGUARDANDO_CONFIRMACAO')), of(semana('CONFIRMADA'))
    );
    api.post.and.returnValue(of(undefined));

    const tela: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    tela.querySelector<HTMLButtonElement>('button[aria-label="Próxima semana"]')?.click();
    fixture.detectChanges();
    const confirmacoes = tela.querySelectorAll<HTMLButtonElement>('button.compromisso__confirmar');
    expect(confirmacoes.length).toBe(1);
    expect(confirmacoes[0].querySelector('.ph-check')).not.toBeNull();
    expect(confirmacoes[0].nextElementSibling?.querySelector('.ph-x')).not.toBeNull();
    confirmacoes[0].click();
    fixture.detectChanges();
    const dialogo = tela.querySelector('dialog')!;
    expect(dialogo.textContent).toContain('ativa o vínculo');
    expect(api.post).not.toHaveBeenCalled();
    Array.from(dialogo.querySelectorAll('button')).find(botao => botao.textContent?.trim() === 'Confirmar horário')!.click();
    fixture.detectChanges();

    expect(api.post).toHaveBeenCalledOnceWith('/agenda-nutricionista/notificacoes/17/decisao', { aceitar: true, versao: 2 });
    expect(api.get.calls.mostRecent().args).toEqual(['/agenda-nutricionista/calendario', { params: { inicio: '2026-12-07' } }]);
    expect(tela.querySelector('[data-estado="confirmada"]')?.textContent).toContain('Confirmada');
    expect(tela.querySelector('button.compromisso__confirmar')).toBeNull();
    expect(tela.querySelector('a.compromisso__google')).not.toBeNull();
    fixture.destroy();
  }));

  it('recusa pelo X somente depois de confirmar no diálogo', fakeAsync(() => {
    spyOn(Date, 'now').and.returnValue(Date.parse('2026-12-02T09:00:00-03:00'));
    const { api, fixture } = montar(false);
    const consulta = { id: 17, dataHora: '2026-12-02T10:00:00', status: 'AGUARDANDO_CONFIRMACAO',
      pacienteNome: 'Paciente Defesa', versao: 1, avulsa: false, emAtendimento: false };
    const semana = { inicio: '2026-11-30', hoje: '2026-12-02', duracaoMinutos: 45,
      dias: [{ data: '2026-12-02', temDisponibilidade: true, horariosLivres: [], consultas: [consulta] }] };
    api.get.and.returnValues(of(semana), of({ ...semana, dias: [{ ...semana.dias[0],
      horariosLivres: ['10:00:00'], consultas: [{ ...consulta, status: 'RECUSADA' }]
    }] }));
    api.post.and.returnValue(of(undefined));

    const tela: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const botaoRecusar = tela.querySelector<HTMLButtonElement>('button.compromisso__recusar')!;
    expect(botaoRecusar.querySelector('.ph-x')).not.toBeNull();
    expect(botaoRecusar.getAttribute('aria-label')).toContain('Paciente Defesa');
    botaoRecusar.click();
    fixture.detectChanges();
    let dialogo = tela.querySelector('dialog')!;
    expect(dialogo.textContent).toContain('Recusar solicitação de consulta?');
    expect(dialogo.textContent).toContain('02/12/2026 10:00');
    Array.from(dialogo.querySelectorAll('button')).find(botao => botao.textContent?.trim() === 'Cancelar')!.click();
    fixture.detectChanges();
    expect(api.post).not.toHaveBeenCalled();

    botaoRecusar.click();
    fixture.detectChanges();
    dialogo = tela.querySelector('dialog')!;
    Array.from(dialogo.querySelectorAll('button')).find(botao => botao.textContent?.trim() === 'Recusar solicitação')!.click();
    fixture.detectChanges();

    expect(api.post).toHaveBeenCalledOnceWith('/agenda-nutricionista/notificacoes/17/decisao', { aceitar: false, versao: 1 });
    expect(tela.querySelector('[data-estado="encerrada"]')?.textContent).toContain('Recusada');
    expect(tela.querySelector('[data-estado="livre"]')?.textContent).toContain('10:00');
    expect(tela.querySelector('button.compromisso__recusar')).toBeNull();
    fixture.destroy();
  }));

  it('oferece um link direto para o evento preenchido no Google Agenda em outra aba', fakeAsync(() => {
    spyOn(Date, 'now').and.returnValue(Date.parse('2026-12-02T09:00:00-03:00'));
    const { api, fixture } = montar(false);
    const consulta = { id: 17, dataHora: '2026-12-02T10:00:00', status: 'CONFIRMADA',
      pacienteNome: 'Paciente Defesa', versao: null, avulsa: null, emAtendimento: false };
    api.get.and.returnValue(of({ inicio: '2026-11-30', hoje: '2026-12-02', duracaoMinutos: 45,
      dias: [{ data: '2026-12-02', temDisponibilidade: true, horariosLivres: [], consultas: [consulta] }] }));

    const tela: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const link = tela.querySelector<HTMLAnchorElement>('a.compromisso__google')!;
    expect(link.querySelector('img')?.getAttribute('src')).toBe('icons/google-agenda.svg');
    expect(link.textContent).toContain('Criar evento no Google Agenda');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    const evento = new URL(link.href);
    expect(evento.origin + evento.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(evento.searchParams.get('action')).toBe('TEMPLATE');
    expect(evento.searchParams.get('dates')).toBe('20261202T100000/20261202T104500');
    expect(evento.searchParams.get('text')).toContain('Paciente Defesa');
    expect(tela.querySelector('dialog')).toBeNull();
    fixture.destroy();
  }));

});
