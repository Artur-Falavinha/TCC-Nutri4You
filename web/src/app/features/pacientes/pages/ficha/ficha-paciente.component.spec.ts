import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { RouteReuseStrategy, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import { PacientesService } from '../../../../core/services/pacientes.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AnamneseService } from '../../../anamnese/anamnese.service';
import { ClinicoService } from '../../../clinico/clinico.service';
import { ConsultasService } from '../../../clinico/consultas/consultas.service';
import { DietaService } from '../../../dieta/dieta.service';
import { DietaComponent } from '../../../dieta/dieta.component';
import { ExamesService } from '../../../exames/exames.service';
import { ReutilizacaoFichaPaciente } from '../../ficha-paciente.routes';
import { PACIENTES_ROUTES } from '../../pacientes.routes';

describe('Navegação da ficha do paciente', () => {
  const historicoVazio = { consultas: [], avaliacoes: [] };
  const paginaVazia = { itens: [], pagina: 0, totalPaginas: 0, total: 0 };
  let pacientes: jasmine.SpyObj<PacientesService>;

  beforeEach(() => {
    pacientes = jasmine.createSpyObj<PacientesService>('PacientesService', ['buscarPorId', 'carregarFoto']);
    pacientes.buscarPorId.and.callFake(id => of({
      id, nome: `Paciente ${id}`, email: 'paciente@example.test', dataNascimento: '1990-01-01', sexo: 'Masculino'
    }));
    pacientes.carregarFoto.and.returnValue(of(null));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pacientes', children: PACIENTES_ROUTES }]),
        { provide: RouteReuseStrategy, useClass: ReutilizacaoFichaPaciente },
        { provide: PacientesService, useValue: pacientes },
        { provide: AuthService, useValue: { authenticated: true, fetchMe: () => of(null) } },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['sucesso', 'erro', 'aviso']) },
        { provide: ClinicoService, useValue: { historico: () => of(historicoVazio) } },
        { provide: ConsultasService, useValue: { listar: () => of(paginaVazia) } },
        { provide: AnamneseService, useValue: { fields: () => of([]), patients: () => of([]),
          get: (id: number) => of({ paciente: { id, nome: `Paciente ${id}` }, respostas: {}, status: 'NAO_INICIADA' }) } },
        { provide: DietaService, useValue: {
          listarCategorias: () => of([]), listarPlanos: () => of([]), listarAlimentos: () => of(paginaVazia)
        } },
        { provide: ExamesService, useValue: { listar: () => of(paginaVazia) } }
      ]
    });
  });

  it('mantém o cabeçalho, a foto e os links ao trocar todas as seções de um paciente', async () => {
    const harness = await RouterTestingHarness.create('/pacientes/34/dados');
    await harness.fixture.whenStable();
    const ficha = harness.routeNativeElement!;
    const cabecalho = ficha.querySelector('header.page-header');
    const navegacao = ficha.querySelector('app-patient-tabs');
    const avatar = ficha.querySelector('app-avatar-paciente');
    expect(cabecalho).not.toBeNull();
    expect(avatar).not.toBeNull();
    expect(navegacao).not.toBeNull();

    for (const [aba, conteudo] of [
      ['anamnese', 'app-anamnese'], ['historico', 'app-historico-paciente'], ['consultas', 'app-consultas'],
      ['dieta', 'app-dieta'], ['exames', 'app-exames'], ['dados', 'app-dados-paciente']
    ]) {
      await harness.navigateByUrl(`/pacientes/34/${aba}`);
      harness.detectChanges();

      expect(harness.routeNativeElement).toBe(ficha);
      expect(ficha.querySelector('header.page-header')).toBe(cabecalho);
      expect(ficha.querySelectorAll('header.page-header').length).toBe(1);
      expect(ficha.querySelector('app-patient-tabs')).toBe(navegacao);
      expect(ficha.querySelector('app-avatar-paciente')).toBe(avatar);
      expect(ficha.querySelector(conteudo)).not.toBeNull();
      expect(navegacao!.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe(`/pacientes/34/${aba}`);
    }
    expect(pacientes.buscarPorId.calls.allArgs()).toEqual([[34]]);
    expect(pacientes.carregarFoto.calls.allArgs()).toEqual([[34]]);
  });

  it('carrega outra ficha ao mudar de paciente na mesma seção', async () => {
    const harness = await RouterTestingHarness.create('/pacientes/34/historico');
    const primeiraFicha = harness.routeNativeElement;
    await harness.navigateByUrl('/pacientes/35/historico');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement).not.toBe(primeiraFicha);
    expect(harness.routeNativeElement!.querySelector('h1')?.textContent).toBe('Paciente 35');
    expect(pacientes.buscarPorId.calls.allArgs()).toEqual([[34], [35]]);
    expect(pacientes.carregarFoto.calls.allArgs()).toEqual([[34], [35]]);
  });

  it('encaminha o clique na aba atual sem recriar a ficha', async () => {
    const harness = await RouterTestingHarness.create('/pacientes/34/dieta');
    const ficha = harness.routeNativeElement!;
    const dieta = harness.fixture.debugElement.query(By.directive(DietaComponent)).componentInstance as DietaComponent;
    const reabrir = spyOn(dieta, 'reabrirSecao');
    ficha.querySelector<HTMLAnchorElement>('a[aria-current="page"]')!.click();
    await harness.fixture.whenStable();

    expect(reabrir).toHaveBeenCalledTimes(1);
    expect(harness.routeNativeElement).toBe(ficha);
  });

  it('preserva os redirecionamentos antigos da ficha', async () => {
    const harness = await RouterTestingHarness.create('/pacientes/34/plano-alimentar');
    const rota = TestBed.inject(Router);
    expect(rota.url).toBe('/pacientes/34/dieta');
    await harness.navigateByUrl('/pacientes/34/consultas/nova');
    expect(rota.url).toBe('/pacientes/34/consultas');
    await harness.navigateByUrl('/pacientes/34/medidas');
    expect(rota.url).toBe('/pacientes/34/consultas');
  });
});
