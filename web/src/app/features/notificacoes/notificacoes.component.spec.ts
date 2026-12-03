import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { NotificacoesService } from './notificacoes.service';
import { NotificacoesComponent } from './notificacoes.component';

describe('NotificacoesComponent — atualização automática', () => {
  let service: jasmine.SpyObj<NotificacoesService>;
  let visivel: boolean;
  const vazias = { consultas: [], vinculos: [], respostasVinculos: [], resultados: [] };

  beforeEach(() => {
    visivel = true;
    spyOnProperty(document, 'visibilityState', 'get').and.callFake(() => visivel ? 'visible' : 'hidden');
    service = jasmine.createSpyObj('NotificacoesService', ['listarPendentes', 'marcarComoVistas']);
    service.listarPendentes.and.returnValue(of(vazias));
    TestBed.configureTestingModule({ providers: [
      { provide: NotificacoesService, useValue: service },
      { provide: AuthService, useValue: { fetchMe: () => of({ id: 1 }) } },
      { provide: ToastService, useValue: {} }
    ] });
  });

  it('busca na abertura e a cada cinco segundos, sem interromper a lista', fakeAsync(() => {
    const fixture = TestBed.createComponent(NotificacoesComponent);
    fixture.componentInstance.ngOnInit();
    expect(service.listarPendentes).toHaveBeenCalledTimes(1);
    tick(4999);
    expect(service.listarPendentes).toHaveBeenCalledTimes(1);
    tick(1);
    expect(service.listarPendentes).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.carregando).toBeFalse();
    fixture.destroy();
    tick(5000);
    expect(service.listarPendentes).toHaveBeenCalledTimes(2);
  }));

  it('aguarda a consulta terminar antes de iniciar outra', fakeAsync(() => {
    const resposta = new Subject<typeof vazias>();
    service.listarPendentes.and.returnValue(resposta);
    const fixture = TestBed.createComponent(NotificacoesComponent);
    fixture.componentInstance.ngOnInit();
    tick(15000);
    expect(service.listarPendentes).toHaveBeenCalledTimes(1);
    resposta.next(vazias);
    resposta.complete();
    service.listarPendentes.and.returnValue(of(vazias));
    tick(5000);
    expect(service.listarPendentes).toHaveBeenCalledTimes(2);
    fixture.destroy();
  }));

  it('suspende as buscas periódicas na aba oculta', fakeAsync(() => {
    const fixture = TestBed.createComponent(NotificacoesComponent);
    fixture.componentInstance.ngOnInit();
    visivel = false;
    tick(10000);
    expect(service.listarPendentes).toHaveBeenCalledTimes(1);
    visivel = true;
    tick(5000);
    expect(service.listarPendentes).toHaveBeenCalledTimes(2);
    fixture.destroy();
  }));

  it('volta a consultar após uma falha', fakeAsync(() => {
    service.listarPendentes.and.returnValues(throwError(() => ({ message: 'Falha temporária' })), of(vazias));
    const fixture = TestBed.createComponent(NotificacoesComponent);
    fixture.componentInstance.ngOnInit();
    expect(fixture.componentInstance.erro).toBe('Falha temporária');
    tick(5000);
    expect(service.listarPendentes).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.erro).toBe('');
    fixture.destroy();
  }));
});
