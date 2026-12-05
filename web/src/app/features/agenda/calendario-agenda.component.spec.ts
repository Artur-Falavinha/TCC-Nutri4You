import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { CalendarioAgendaComponent } from './calendario-agenda.component';

describe('Auditoria de atualização da agenda', () => {
  function montar() {
    const api = jasmine.createSpyObj('ApiService', ['get']);
    api.get.and.returnValue(of({ inicio: '2026-11-30', hoje: '2026-12-02', duracaoMinutos: 45,
      dias: [{ data: '2026-12-02', temDisponibilidade: true, horariosLivres: ['10:00:00'], consultas: [] }] }));
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    const fixture = TestBed.createComponent(CalendarioAgendaComponent);
    fixture.componentInstance.ngOnInit();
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

});
