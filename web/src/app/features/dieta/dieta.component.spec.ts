import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';

import { ToastService } from '../../core/services/toast.service';
import { Paciente } from '../../core/models/paciente.models';
import { PacientesService } from '../../core/services/pacientes.service';
import { ClinicoService } from '../clinico/clinico.service';
import { AnamneseService } from '../anamnese/anamnese.service';
import { DietaComponent } from './dieta.component';
import { DietaService } from './dieta.service';
import { Alimento, ItemEdicao, Nutrientes, PaginaAlimentos, Plano } from './dieta.models';

describe('DietaComponent', () => {
  let fixture: ComponentFixture<DietaComponent>;
  let component: DietaComponent;
  let dieta: jasmine.SpyObj<DietaService>;
  let toast: jasmine.SpyObj<ToastService>;
  let pacientes: jasmine.SpyObj<PacientesService>;

  const paciente: Paciente = {
    id: 12,
    nome: 'Paciente de teste',
    email: 'paciente@example.test',
    dataNascimento: '2000-01-01',
    sexo: 'Masculino'
  };
  const alimento: Alimento = {
    id: 40,
    codigoTaco: 1001,
    nome: 'Arroz cozido',
    categoria: 'Cereais',
    kcal100g: 120,
    proteina100g: 2.5,
    carboidratos100g: 25,
    gordura100g: 0.5,
  fibra100g: 1.6,
    fonte: 'TACO',
    versaoFonte: '4ª edição',
    observacaoFonte: null,
    disponivelParaPrescricao: true
  };
  const nutrientes: Nutrientes = { kcal: 150.6, proteinas: 3.14, carboidratos: 31.38, gorduras: 0.63, fibras: 2.01 };
  const alimentoAlternativo: Alimento = {
    ...alimento,
    id: 41,
    nome: 'Arroz integral cozido',
    fibra100g: 2.7
  };
  const planoSalvo: Plano = {
    id: 76,
    pacienteId: paciente.id,
    nutricionistaId: 3,
    nutricionistaNome: 'Nutricionista de teste',
    titulo: 'Plano de teste',
    orientacoes: null,
    status: 'RASCUNHO',
    versao: 0,
    vigenciaInicio: null,
    vigenciaFim: null,
    publicadoEm: null,
    metas: null,
    totais: nutrientes,
    refeicoes: [{
      id: 1,
      nome: 'Café da manhã',
      horario: '08:00',
      itens: [{ alimento, quantidadeGramas: 125.5, nutrientes, substitutos: [] }],
      totais: nutrientes
    }]
  };

  function paginaAlimentos(alimentos: Alimento[]): PaginaAlimentos {
    return {
      alimentos,
      pagina: 0,
      tamanho: 20,
      totalElementos: alimentos.length,
      totalPaginas: 1
    };
  }

  async function preencherNumero(seletor: string, valor: number): Promise<void> {
    const input = fixture.nativeElement.querySelector(seletor) as HTMLInputElement;
    input.value = String(valor);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['sucesso', 'erro', 'aviso']);
    pacientes = jasmine.createSpyObj('PacientesService', ['buscarPorId', 'carregarFoto']);
    pacientes.buscarPorId.and.returnValue(of(paciente));
    pacientes.carregarFoto.and.returnValue(of(null));

    dieta = jasmine.createSpyObj('DietaService', [
      'listarAlimentos',
      'listarCategorias',
      'listarPlanos',
      'buscarPlano',
      'criarPlano',
      'atualizarPlano',
      'excluirPlano',
      'publicarPlano',
      'criarEdicao'
    ]);
    dieta.listarAlimentos.and.returnValue(of(paginaAlimentos([])));
    dieta.listarCategorias.and.returnValue(of(['Cereais']));
    dieta.listarPlanos.and.returnValue(of([]));
    dieta.criarPlano.and.returnValue(of(planoSalvo));

    await TestBed.configureTestingModule({
      imports: [DietaComponent],
      providers: [
        { provide: ToastService, useValue: toast },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: String(paciente.id) }), queryParamMap: convertToParamMap({}) } }
        },
        { provide: PacientesService, useValue: pacientes },
        { provide: ClinicoService, useValue: { historico: () => of({ consultas: [], avaliacoes: [] }) } },
        { provide: AnamneseService, useValue: { get: () => of({ paciente, versao: 1, status: 'FINALIZADA',
            respostas: { weight: 72.5, height: 1.75, physicalActivity: 'Sim', weeklyFrequency: '3 vezes por semana', intensity: 'Moderada' },
            preenchimentoAnterior: null, observacoesNutricionista: null, finalizadaEm: '2026-01-01T12:00:00Z', atualizadaEm: '2026-01-01T12:00:00Z' })
        } },
        { provide: DietaService, useValue: dieta }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DietaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('exibe a dieta substituída como vigente até o último dia da prescrição', () => {
    const relogioDaDieta = component as unknown as { dataAtualNaClinica(): string };
    const dataClinica = spyOn(relogioDaDieta, 'dataAtualNaClinica').and.returnValue('2026-12-08');
    const planoAnterior: Plano = {
      ...planoSalvo,
      status: 'SUBSTITUIDO',
      vigenciaInicio: '2026-11-18',
      vigenciaFim: '2026-12-08',
      substituidaEm: '2026-12-08',
      planoSubstitutoId: 77
    };
    const planoNovo: Plano = {
      ...planoSalvo,
      id: 77,
      status: 'PUBLICADO',
      vigenciaInicio: '2026-12-09',
      vigenciaFim: '2026-12-28',
      planoAnteriorId: planoAnterior.id
    };
    component.planos = [planoAnterior, planoNovo];
    fixture.detectChanges();

    const statusNaLista = () => fixture.debugElement.queryAll(By.css('.plan-card .status'));
    const statusAnterior = statusNaLista()[0].nativeElement as HTMLElement;
    expect(statusAnterior.textContent?.trim()).toBe('Vigente');
    expect(statusAnterior.classList.contains('status--published')).toBeTrue();
    expect(statusAnterior.classList.contains('status--replaced')).toBeFalse();
    expect(statusNaLista()[1].nativeElement.textContent.trim()).toBe('Início futuro');

    dataClinica.and.returnValue('2026-12-09');
    fixture.detectChanges();
    expect(statusNaLista()[0].nativeElement.textContent.trim()).toBe('Substituída');
    expect(statusNaLista()[1].nativeElement.textContent.trim()).toBe('Vigente');
  });

  it('considera a data de encerramento efetiva no selo do detalhe', () => {
    const relogioDaDieta = component as unknown as { dataAtualNaClinica(): string };
    spyOn(relogioDaDieta, 'dataAtualNaClinica').and.returnValue('2026-12-08');
    component.tela = 'detalhe';
    component.planoSelecionado = {
      ...planoSalvo,
      status: 'SUBSTITUIDO',
      vigenciaInicio: '2026-11-18',
      vigenciaFim: '2026-12-28',
      substituidaEm: '2026-12-07'
    };
    fixture.detectChanges();

    const status = fixture.debugElement.query(By.css('.detail-title .status')).nativeElement as HTMLElement;
    expect(status.textContent?.trim()).toBe('Encerrada');
    expect(status.classList.contains('status--replaced')).toBeTrue();
  });

  it('uses numeric NgModel values for previews, validation, and the saved plan', async () => {
    component.abrirNovoRascunho();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    component.form.titulo = 'Plano de teste';
    component.adicionarRefeicao();
    const refeicao = component.form.refeicoes[0];
    refeicao.nome = 'Café da manhã';
    refeicao.horario = '08:00';
    const item = {
      chave: 2,
      alimento,
      quantidadeGramas: '',
      substitutos: [{ chave: 3, alimento: alimentoAlternativo, quantidadeGramas: 90 }]
    };
    refeicao.itens.push(item);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    await preencherNumero('#meta-kcal', 1800);
    await preencherNumero('#meta-percentual-proteinas', 50);
    await preencherNumero('#meta-percentual-carboidratos', 30);
    await preencherNumero('#meta-percentual-gorduras', 20);
    await preencherNumero('#gramas-2', 125.5);

    expect(typeof component.form.metas.kcal).toBe('number');
    expect(typeof item.quantidadeGramas).toBe('number');
    expect(component.totaisPrevistos.kcal).toBeCloseTo(150.6);
    expect(fixture.nativeElement.querySelector('.preview-card').textContent).toContain('150,60 kcal');

    component.salvar();

    expect(dieta.criarPlano).toHaveBeenCalledWith(paciente.id, jasmine.objectContaining({
      vigenciaInicio: null,
      vigenciaFim: null,
      metas: { kcal: 1800, proteinas: 225, carboidratos: 135, gorduras: 40 },
      percentuais: { proteinas: 50, carboidratos: 30, gorduras: 20 },
      refeicoes: [{
        nome: 'Café da manhã',
        horario: '08:00',
        diaSemana: 1,
        itens: [{
          alimentoId: alimento.id,
          quantidadeGramas: 125.5,
          substitutos: [{ alimentoId: alimentoAlternativo.id, quantidadeGramas: 90 }]
        }]
      }]
    }));
    expect(toast.sucesso).toHaveBeenCalledWith('Rascunho salvo com sucesso.');
  });

  it('pastes an independent copy of a meal and enforces the weekly meal limit', () => {
    component.abrirNovoRascunho();
    component.adicionarRefeicao();
    const original = component.form.refeicoes[0];
    original.nome = 'Café da manhã';
    original.horario = '08:00';
    const alimentoOriginal = { ...alimento };
    const alimentoAlternativoOriginal = { ...alimentoAlternativo };
    const substitutoOriginal = { chave: 501, alimento: alimentoAlternativoOriginal, quantidadeGramas: 85 };
    const itemOriginal = {
      chave: 500,
      alimento: alimentoOriginal,
      quantidadeGramas: 125.5,
      substitutos: [substitutoOriginal]
    };
    original.itens.push(itemOriginal);

    component.copiarRefeicao(original);
    original.nome = 'Refeição alterada';
    original.horario = '10:00';
    alimentoOriginal.nome = 'Arroz alterado';
    itemOriginal.quantidadeGramas = 250;
    alimentoAlternativoOriginal.nome = 'Arroz integral alterado';
    substitutoOriginal.quantidadeGramas = 180;

    component.colarRefeicao();
    const primeiraCopia = component.form.refeicoes[1];
    const primeiroItemCopiado = primeiraCopia.itens[0];
    expect(primeiraCopia.nome).toBe('Café da manhã');
    expect(primeiraCopia.horario).toBe('08:00');
    expect(primeiraCopia.chave).not.toBe(original.chave);
    expect(primeiroItemCopiado.chave).not.toBe(itemOriginal.chave);
    expect(primeiroItemCopiado.quantidadeGramas).toBe(125.5);
    expect(primeiroItemCopiado.alimento?.nome).toBe('Arroz cozido');
    expect(primeiroItemCopiado.substitutos[0].alimento?.nome).toBe('Arroz integral cozido');
    expect(primeiroItemCopiado.substitutos[0].quantidadeGramas).toBe(85);
    expect(primeiraCopia).not.toBe(original);
    expect(primeiraCopia.itens).not.toBe(original.itens);
    expect(primeiroItemCopiado).not.toBe(itemOriginal);
    expect(primeiroItemCopiado.alimento).not.toBe(alimentoOriginal);
    expect(primeiroItemCopiado.substitutos).not.toBe(itemOriginal.substitutos);
    expect(primeiroItemCopiado.substitutos[0]).not.toBe(substitutoOriginal);
    expect(primeiroItemCopiado.substitutos[0].alimento).not.toBe(alimentoAlternativoOriginal);

    primeiroItemCopiado.alimento!.nome = 'Arroz editado na cópia';
    primeiroItemCopiado.quantidadeGramas = 300;
    primeiroItemCopiado.substitutos[0].alimento!.nome = 'Alternativa editada na cópia';
    primeiroItemCopiado.substitutos[0].quantidadeGramas = 300;
    component.colarRefeicao();
    const segundaCopia = component.form.refeicoes[2];
    expect(segundaCopia.itens[0].alimento?.nome).toBe('Arroz cozido');
    expect(segundaCopia.itens[0].quantidadeGramas).toBe(125.5);
    expect(segundaCopia.itens[0].substitutos[0].alimento?.nome).toBe('Arroz integral cozido');
    expect(segundaCopia.itens[0].substitutos[0].quantidadeGramas).toBe(85);
    expect(segundaCopia.itens[0].chave).not.toBe(primeiroItemCopiado.chave);
    expect(segundaCopia.itens[0].alimento).not.toBe(primeiroItemCopiado.alimento);
    expect(segundaCopia.itens[0].substitutos).not.toBe(primeiroItemCopiado.substitutos);
    expect(segundaCopia.itens[0].substitutos[0].alimento).not.toBe(primeiroItemCopiado.substitutos[0].alimento);

    while (component.form.refeicoes.length < 140) component.adicionarRefeicao();
    expect(component.podeColarRefeicao).toBeFalse();
    component.colarRefeicao();
    expect(component.form.refeicoes).toHaveSize(140);
    expect(toast.aviso).toHaveBeenCalledWith('Um plano pode conter até 140 refeições.');
  });

  it('loads stored alternatives into an independent editor model', () => {
    const alimentoSalvo = { ...alimentoAlternativo };
    const planoComSubstituto: Plano = {
      ...planoSalvo,
      refeicoes: [{
        ...planoSalvo.refeicoes[0],
        itens: [{
          ...planoSalvo.refeicoes[0].itens[0],
          substitutos: [{ alimento: alimentoSalvo, quantidadeGramas: 85, nutrientes }]
        }]
      }]
    };
    component.planoSelecionado = planoComSubstituto;
    component.abrirEdicao();
    const substitutoEditado = component.form.refeicoes[0].itens[0].substitutos[0];

    expect(substitutoEditado.alimento?.id).toBe(alimentoSalvo.id);
    expect(substitutoEditado.quantidadeGramas).toBe('85');
    expect(substitutoEditado.alimento).not.toBe(alimentoSalvo);
    substitutoEditado.alimento!.nome = 'Alternativa no editor';
    expect(alimentoSalvo.nome).toBe('Arroz integral cozido');
  });

  it('ignores an older food search after a newer search starts', () => {
    const buscaAntiga = new Subject<PaginaAlimentos>();
    const buscaAtual = new Subject<PaginaAlimentos>();
    dieta.listarAlimentos.and.returnValues(buscaAntiga.asObservable(), buscaAtual.asObservable());

    component.abrirNovoRascunho();
    component.adicionarRefeicao();
    component.abrirBuscaAlimentos(component.form.refeicoes[0]);
    component.buscaAlimento = 'arroz';
    component.buscarAlimentos(0);

    const alimentoAntigo = { ...alimento, id: 41, nome: 'Arroz cru' };
    const alimentoAtual = { ...alimento, id: 42, nome: 'Arroz integral' };
    buscaAntiga.next(paginaAlimentos([alimentoAntigo]));
    expect(component.paginaAlimentos).toBeNull();

    buscaAtual.next(paginaAlimentos([alimentoAtual]));
    buscaAntiga.next(paginaAlimentos([alimentoAntigo]));
    expect(component.paginaAlimentos?.alimentos[0].id).toBe(alimentoAtual.id);
  });

  it('adds informational alternatives without allowing the primary food or duplicate alternatives', () => {
    component.abrirNovoRascunho();
    component.adicionarRefeicao();
    const refeicao = component.form.refeicoes[0];
    const principal: ItemEdicao = { chave: 20, alimento, quantidadeGramas: 100, substitutos: [] };
    refeicao.itens.push(principal);

    component.abrirBuscaSubstitutos(refeicao, principal);
    component.adicionarAlimento(alimento);
    expect(principal.substitutos).toHaveSize(0);
    expect(toast.aviso).toHaveBeenCalledWith(jasmine.stringContaining('diferente do alimento principal'));

    component.adicionarAlimento(alimentoAlternativo);
    expect(principal.substitutos).toHaveSize(1);
    expect(principal.substitutos[0].alimento).toBe(alimentoAlternativo);
    component.adicionarAlimento(alimentoAlternativo);
    expect(principal.substitutos).toHaveSize(1);
    expect(toast.aviso).toHaveBeenCalledWith(jasmine.stringContaining('já foi adicionado'));

    principal.substitutos[0].quantidadeGramas = 50;
    expect(component.nutrientesPrevistos(principal).kcal).toBe(120);
    expect(component.nutrientesSubstitutoPrevistos(principal.substitutos[0]).kcal).toBe(60);
    expect(component.totaisRefeicaoPrevistos(refeicao).kcal).toBe(120);
  });

  it('requires a valid positive quantity for each alternative before saving', () => {
    component.abrirNovoRascunho();
    component.form.titulo = 'Plano com substituto';
    component.adicionarRefeicao();
    const refeicao = component.form.refeicoes[0];
    refeicao.nome = 'Almoço';
    refeicao.horario = '12:00';
    refeicao.itens.push({
      chave: 20,
      alimento,
      quantidadeGramas: 100,
      substitutos: [{ chave: 21, alimento: alimentoAlternativo, quantidadeGramas: '' }]
    });

    component.salvar();

    expect(dieta.criarPlano).not.toHaveBeenCalled();
    expect(component.errors['refeicao-1-item-20-substituto-21-gramas']).toBeDefined();
  });

  it('keeps unknown fiber unknown in food and daily previews', () => {
    component.abrirNovoRascunho();
    const alimentoSemFibra = { ...alimento, fibra100g: null };
    const item: ItemEdicao = { chave: 20, alimento: alimentoSemFibra, quantidadeGramas: 100, substitutos: [] };
    component.form.refeicoes.push({ chave: 19, nome: 'Almoço', horario: '12:00', itens: [item] });

    expect(component.nutrientesPrevistos(item).fibras).toBeNull();
    expect(component.totaisPrevistos.fibras).toBeNull();
    expect(component.formatarFibra(null)).toBe('Não informado');
    expect(component.formatarNutriente(null)).toBe('—');
  });

  it('mostra uma ação na lista vazia e posiciona o resumo antes dos dias da semana', () => {
    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.textContent).toContain('Criar primeiro plano');
    expect(raiz.textContent).not.toContain('Novo plano');
    expect(raiz.textContent).not.toContain('Voltar às consultas');

    component.planos = [planoSalvo];
    fixture.detectChanges();
    expect(raiz.textContent).toContain('Novo plano');

    component.planoSelecionado = planoSalvo;
    component.tela = 'detalhe';
    fixture.detectChanges();
    const resumo = raiz.querySelector('#plan-summary-title')!;
    const dias = raiz.querySelector('.week-days')!;
    expect(resumo.compareDocumentPosition(dias) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(raiz.textContent).not.toContain('Prévia de compras');
    raiz.querySelector<HTMLButtonElement>('.page-back-action')!.click();
    expect(component.tela).toBe('lista');
  });

  it('bloqueia vigência passada ao criar um plano', () => {
    component.abrirNovoRascunho();
    component.form.titulo = 'Plano';
    component.form.vigenciaInicio = '2020-01-01';
    component.form.vigenciaFim = '2020-01-02';
    component.salvar();
    expect(dieta.criarPlano).not.toHaveBeenCalled();
    expect(component.errors['vigenciaInicio']).toBeDefined();
    expect(component.errors['vigenciaFim']).toBeDefined();
  });

  it('exibe a vigência em dia/mês/ano e salva as datas em ISO', async () => {
    component.abrirNovoRascunho();
    component.form.titulo = 'Plano';
    const ano = Number(component.vigenciaInicioMinima.slice(0, 4)) + 1;
    fixture.detectChanges();
    await fixture.whenStable();

    const inicio = fixture.nativeElement.querySelector('#vigenciaInicio') as HTMLInputElement;
    const fim = fixture.nativeElement.querySelector('#vigenciaFim') as HTMLInputElement;
    expect(inicio.placeholder).toBe('DD/MM/AAAA');
    inicio.value = `0304${ano}`;
    inicio.dispatchEvent(new Event('input', { bubbles: true }));
    fim.value = `05/04/${ano}`;
    fim.dispatchEvent(new Event('input', { bubbles: true }));
    expect(inicio.value).toBe(`03/04/${ano}`);

    component.salvar();
    expect(dieta.criarPlano).toHaveBeenCalledOnceWith(paciente.id,
      jasmine.objectContaining({ vigenciaInicio: `${ano}-04-03`, vigenciaFim: `${ano}-04-05` }));
  });

  it('não trata vigência incompleta ou impossível como campo vazio', async () => {
    component.abrirNovoRascunho();
    component.form.titulo = 'Plano';
    fixture.detectChanges();
    await fixture.whenStable();

    const inicio = fixture.nativeElement.querySelector('#vigenciaInicio') as HTMLInputElement;
    const fim = fixture.nativeElement.querySelector('#vigenciaFim') as HTMLInputElement;
    inicio.value = '31/04/2099';
    inicio.dispatchEvent(new Event('input', { bubbles: true }));
    fim.value = '12/05';
    fim.dispatchEvent(new Event('input', { bubbles: true }));

    component.salvar();
    expect(dieta.criarPlano).not.toHaveBeenCalled();
    expect(component.errors['vigenciaInicio']).toContain('DD/MM/AAAA');
    expect(component.errors['vigenciaFim']).toContain('DD/MM/AAAA');
  });

  it('carrega e preserva a vigência anterior de um rascunho', async () => {
    const plano = { ...planoSalvo, vigenciaInicio: '2020-02-29', vigenciaFim: '2020-03-01' };
    dieta.atualizarPlano.and.returnValue(of(plano));
    component.planoSelecionado = plano;
    component.abrirEdicao();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const inicio = fixture.nativeElement.querySelector('#vigenciaInicio') as HTMLInputElement;
    const fim = fixture.nativeElement.querySelector('#vigenciaFim') as HTMLInputElement;
    expect(inicio.value).toBe('29/02/2020');
    expect(fim.value).toBe('01/03/2020');
    expect(component.vigenciaFimMinima).toBe('2020-03-01');
    expect(component.alterado).toBeFalse();

    component.salvar();
    expect(dieta.atualizarPlano).toHaveBeenCalledOnceWith(paciente.id, plano.id,
      jasmine.objectContaining({ vigenciaInicio: plano.vigenciaInicio, vigenciaFim: plano.vigenciaFim }));
  });

  it('exclui o plano publicado somente após confirmar', () => {
    const plano = { ...planoSalvo, status: 'PUBLICADO' as const };
    dieta.excluirPlano.and.returnValue(of(undefined));
    component.planos = [plano];
    component.planoSelecionado = plano;
    component.tela = 'detalhe';

    component.excluir();
    expect(component.confirmacaoDestrutiva?.descricao).toContain(plano.titulo);
    component.cancelarConfirmacaoDestrutiva();
    expect(dieta.excluirPlano).not.toHaveBeenCalled();

    component.excluir();
    component.confirmarAcaoDestrutiva();
    expect(dieta.excluirPlano).toHaveBeenCalledOnceWith(paciente.id, plano.id, plano.versao);
    expect(component.planos).toEqual([]);
    expect(component.tela).toBe('lista');
  });

  it('filtra os totais por dia e cola refeições com substitutos no dia escolhido', () => {
    component.abrirNovoRascunho(); component.adicionarRefeicao();
    const segunda = component.form.refeicoes[0];
    segunda.nome = 'Almoço'; segunda.horario = '12:00';
    segunda.itens.push({ chave: 100, alimento, quantidadeGramas: 100, substitutos: [] });
    component.copiarRefeicao(segunda); component.dia = 2;
    expect(component.totaisPrevistos.kcal).toBe(0);
    component.colarRefeicao();
    expect(component.refeicoesEdicao.length).toBe(1);
    expect(component.form.refeicoes[1].diaSemana).toBe(2);
    expect(component.totaisPrevistos.kcal).toBe(120);
    component.form.refeicoes[1].itens[0].quantidadeGramas = 200;
    expect(segunda.itens[0].quantidadeGramas).toBe(100);
  });
  it('publica somente após a confirmação no modal padrão', () => {
    const rascunho = { ...planoSalvo, vigenciaInicio: component.vigenciaInicioMinima, vigenciaFim: component.vigenciaInicioMinima };
    dieta.publicarPlano.and.returnValue(of({ ...rascunho, status: 'PUBLICADO', versao: 1 }));
    component.planoSelecionado = rascunho;
    component.tela = 'detalhe';
    fixture.detectChanges();

    const raiz = fixture.nativeElement as HTMLElement;
    const publicar = Array.from(raiz.querySelectorAll('button'))
      .find(botao => botao.textContent?.trim() === 'Publicar')!;
    publicar.click();
    fixture.detectChanges();

    const modal = raiz.querySelector('app-dialogo-confirmacao dialog[open]')!;
    expect(modal.textContent).toContain(rascunho.titulo);
    expect(dieta.publicarPlano).not.toHaveBeenCalled();

    modal.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(raiz.querySelector('app-dialogo-confirmacao')).toBeNull();
    expect(dieta.publicarPlano).not.toHaveBeenCalled();

    publicar.click();
    fixture.detectChanges();
    const confirmar = Array.from(raiz.querySelectorAll<HTMLButtonElement>('app-dialogo-confirmacao button'))
      .find(botao => botao.textContent?.trim() === 'Publicar plano')!;
    confirmar.click();
    fixture.detectChanges();

    expect(dieta.publicarPlano).toHaveBeenCalledOnceWith(paciente.id, rascunho.id, rascunho.versao);
    expect(raiz.querySelector('app-dialogo-confirmacao')).toBeNull();
  });

  it('abre a dieta vigente no editor sem gravar e solicita outra data final quando necessário', () => {
    const inicio = '2099-11-28';
    const original: Plano = {
      ...planoSalvo, status: 'PUBLICADO', inicioEdicao: inicio, vigenciaFim: '2099-11-27'
    };
    dieta.buscarPlano.and.returnValue(of(original));
    component.tela = 'detalhe';
    component.planoSelecionado = original;
    fixture.detectChanges();
    const botao = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(item => item.textContent?.trim() === 'Editar dieta')!;
    botao.click();
    expect(component.tela).toBe('editor');
    expect(component.form.titulo).toBe(original.titulo);
    expect(component.form.vigenciaInicio).toBe(inicio);
    expect(component.form.vigenciaFim).toBe('');
    expect(dieta.criarEdicao).not.toHaveBeenCalled();
    component.cancelarEdicao();
    expect(component.planoSelecionado).toEqual(original);
    expect(component.tela).toBe('detalhe');
  });

  it('confirma a data calculada pela API antes de publicar uma edição', () => {
    const inicio = '2099-11-28';
    const rascunho: Plano = {
      ...planoSalvo,
      planoAnteriorId: 1,
      inicioEdicao: inicio,
      vigenciaInicio: inicio,
      vigenciaFim: '2099-12-10'
    };
    dieta.buscarPlano.and.returnValue(of(rascunho));
    dieta.publicarPlano.and.returnValue(of({ ...rascunho, status: 'PUBLICADO' }));
    component.planoSelecionado = rascunho;
    component.tela = 'detalhe';
    component.publicar();
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.querySelector('app-dialogo-confirmacao')?.textContent)
      .toContain('As alterações entrarão em vigor em 28/11/2099. A dieta atual continuará disponível até o fim de hoje.');
    expect(dieta.publicarPlano).not.toHaveBeenCalled();
    component.confirmarPublicacao();
    expect(dieta.publicarPlano).toHaveBeenCalledOnceWith(paciente.id, rascunho.id, rascunho.versao, inicio);
  });

  it('exige confirmação para excluir refeições', () => {
    component.abrirNovoRascunho(); component.adicionarRefeicao();
    component.removerRefeicao(component.form.refeicoes[0]);
    expect(component.form.refeicoes.length).toBe(1);
    component.cancelarConfirmacaoDestrutiva();
    expect(component.form.refeicoes.length).toBe(1);
    component.removerRefeicao(component.form.refeicoes[0]);
    component.confirmarAcaoDestrutiva();
    expect(component.form.refeicoes.length).toBe(0);
  });

  it('completa e mantém inteligente o terceiro percentual de macronutrientes', () => {
    component.abrirNovoRascunho();
    component.atualizarPercentual('percentualProteinas', 40);
    component.atualizarPercentual('percentualCarboidratos', 40);
    expect(component.form.metas.percentualGorduras).toBe(20);

    component.atualizarPercentual('percentualProteinas', 35);
    expect(component.form.metas.percentualGorduras).toBe(25);
  });

  it('oferece editar e copiar a dieta vigente em ações independentes', async () => {
    const hoje = component.vigenciaInicioMinima;
    const fim = new Date(`${hoje}T12:00:00Z`);
    fim.setUTCDate(fim.getUTCDate() + 30);
    const vigente: Plano = { ...planoSalvo, status: 'PUBLICADO', vigenciaInicio: hoje,
      vigenciaFim: fim.toISOString().slice(0, 10), inicioEdicao: hoje };
    component.planos = [vigente];
    component.planoSelecionado = vigente;
    component.tela = 'detalhe';
    fixture.detectChanges();
    const botoes = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    expect(botoes.some(botao => botao.textContent!.includes('Editar dieta'))).toBeTrue();
    const copiar = botoes.find(botao => botao.textContent!.includes('Copiar como nova dieta'))!;
    expect(copiar).toBeDefined();
    copiar.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fim.setUTCDate(fim.getUTCDate() + 1);
    const inicio = fim.toISOString().slice(0, 10);
    expect(component.form.vigenciaInicio).toBe(inicio);
    expect(component.vigenciaInicioMinima).toBe(inicio);
    expect(component.inicioEdicaoFixo).toBeFalse();
    expect(component.origemEdicao).toBeNull();
    expect(component.planoEmEdicaoId).toBeNull();
    component.form.refeicoes[0].nome = 'Refeição da cópia';
    expect(vigente.refeicoes[0].nome).toBe('Café da manhã');

    component.form.vigenciaInicio = vigente.vigenciaFim!;
    component.salvar();
    expect(component.errors['vigenciaInicio']).toContain('após o fim');
    expect(dieta.criarPlano).not.toHaveBeenCalled();
    component.form.vigenciaInicio = inicio;
    component.salvar();
    expect(dieta.criarPlano).toHaveBeenCalledWith(paciente.id,
      jasmine.objectContaining({ vigenciaInicio: inicio }));
    expect(dieta.criarEdicao).not.toHaveBeenCalled();
  });

  it('volta à lista pela aba Dieta e protege alterações não salvas', () => {
    component.planoSelecionado = planoSalvo;
    component.tela = 'detalhe';
    fixture.detectChanges();
    component.reabrirSecao();
    expect(component.tela).toBe('lista');
    component.abrirNovoRascunho();
    component.form.titulo = 'Alteração não salva';
    component.reabrirSecao();
    expect(component.modalDescartarAlteracoes).toBeTrue();
    expect(component.tela).toBe('editor');
    component.confirmarDescarte();
    expect(component.tela).toBe('lista');
  });

  it('completa os percentuais ao digitar nos inputs e recalcula as gramas', async () => {
    component.abrirNovoRascunho();
    fixture.detectChanges();
    await fixture.whenStable();
    await preencherNumero('#meta-kcal', 2000);
    await preencherNumero('#meta-percentual-proteinas', 3);
    await preencherNumero('#meta-percentual-proteinas', 30);
    await preencherNumero('#meta-percentual-carboidratos', 5);
    await preencherNumero('#meta-percentual-carboidratos', 50);

    expect(fixture.nativeElement.querySelector('#meta-percentual-gorduras').value).toBe('20');
    expect(component.metasCalculadas).toEqual({ kcal: 2000, proteinas: 150, carboidratos: 250, gorduras: 400 / 9 });

    await preencherNumero('#meta-percentual-gorduras', 25);
    expect(fixture.nativeElement.querySelector('#meta-percentual-carboidratos').value).toBe('45');
    expect(component.percentuaisCalculados).toEqual({ proteinas: 30, carboidratos: 45, gorduras: 25 });
  });

  it('fecha 100% ao editar um plano com os três percentuais já preenchidos', async () => {
    component.planoSelecionado = { ...planoSalvo,
      metas: { kcal: 2000, proteinas: 150, carboidratos: 250, gorduras: 44.44 },
      percentuais: { proteinas: 30, carboidratos: 50, gorduras: 20 } };
    component.abrirEdicao();
    fixture.detectChanges();
    await fixture.whenStable();
    await preencherNumero('#meta-percentual-proteinas', 40);

    expect(fixture.nativeElement.querySelector('#meta-percentual-gorduras').value).toBe('10');
    expect(component.percentuaisCalculados).toEqual({ proteinas: 40, carboidratos: 50, gorduras: 10 });
  });

  it('limpa o resultado automático quando a soma dos outros dois excede 100%', async () => {
    component.abrirNovoRascunho();
    fixture.detectChanges();
    await fixture.whenStable();
    await preencherNumero('#meta-kcal', 2000);
    await preencherNumero('#meta-percentual-proteinas', 30);
    await preencherNumero('#meta-percentual-carboidratos', 50);
    await preencherNumero('#meta-percentual-proteinas', 60);

    expect(fixture.nativeElement.querySelector('#meta-percentual-gorduras').value).toBe('');
    expect(component.metasCalculadas).toBeNull();
    expect(component.form.metas.percentualProteinas).toBe(60);
    expect(component.form.metas.percentualCarboidratos).toBe(50);
  });

  it('permite apagar o campo automático sem apagar os percentuais informados', async () => {
    component.abrirNovoRascunho();
    fixture.detectChanges();
    await fixture.whenStable();
    await preencherNumero('#meta-percentual-proteinas', 30);
    await preencherNumero('#meta-percentual-carboidratos', 50);
    const gordura = fixture.nativeElement.querySelector('#meta-percentual-gorduras') as HTMLInputElement;
    gordura.value = '';
    gordura.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.form.metas.percentualProteinas).toBe(30);
    expect(component.form.metas.percentualCarboidratos).toBe(50);
    expect(gordura.value).toBe('');
    await preencherNumero('#meta-percentual-proteinas', 35);
    expect(gordura.value).toBe('15');
  });

  it('completa proteínas quando carboidratos e gorduras são informados primeiro', async () => {
    component.abrirNovoRascunho();
    fixture.detectChanges();
    await fixture.whenStable();
    await preencherNumero('#meta-kcal', 2000);
    await preencherNumero('#meta-percentual-carboidratos', 33.33);
    await preencherNumero('#meta-percentual-gorduras', 33.33);
    expect(fixture.nativeElement.querySelector('#meta-percentual-proteinas').value).toBe('33.34');
    expect(component.percentuaisCalculados).toEqual({ proteinas: 33.34, carboidratos: 33.33, gorduras: 33.33 });
  });

  it('calcula metas em g por kg e usa a gordura para completar as calorias', () => {
    component.abrirNovoRascunho();
    component.form.metas.kcal = 2000;
    component.alterarMetodoMacros('G_POR_KG');
    component.form.metas.proteinasGKg = 1.6;
    component.form.metas.carboidratosGKg = 3;

    expect(component.referenciaEnergetica?.peso).toBe(72.5);
    expect(component.referenciaEnergetica?.faSugerido).toBe(1.55);
    expect(component.metasCalculadas?.proteinas).toBeCloseTo(116);
    expect(component.metasCalculadas?.carboidratos).toBeCloseTo(217.5);
    expect(component.percentuaisCalculados?.proteinas).toBe(23.2);
    const percentuais = component.percentuaisCalculados!;
    expect(percentuais.proteinas + percentuais.carboidratos + percentuais.gorduras).toBe(100);
  });

  it('preserva a TMB e exige escolha do fator para calcular GET quando a anamnese é parcial', () => {
    if (!component.anamnese) throw new Error('Anamnese de teste não carregada.');
    component.anamnese.respostas = { weight: 72.5, height: 1.75 };
    component.fatorAtividade = null;
    component.abrirNovoRascunho();
    component.form.metas.kcal = 1800;

    expect(component.referenciaEnergetica?.tmb).toBeGreaterThan(0);
    expect(component.referenciaEnergetica?.faSugerido).toBeNull();
    expect(component.referenciaEnergetica?.get).toBeNull();
    component.usarGetComoMeta();
    expect(component.form.metas.kcal).toBe(1800);

    component.anamnese.respostas['physicalActivity'] = 'Sim';
    expect(component.referenciaEnergetica?.faSugerido).toBeNull();
    component.atualizarFatorAtividade('1.375');
    const get = component.referenciaEnergetica?.get;
    if (get == null) throw new Error('GET indisponível após escolher o fator.');
    expect(get).toBeGreaterThan(0);
    component.usarGetComoMeta();
    expect(component.form.metas.kcal).toBe(get);
  });

  it('exibe as metas diárias com o percentual em destaque e as gramas como valor secundário', () => {
    const resumo = component.resumoMetas({ kcal: 1700, proteinas: 213, carboidratos: 128, gorduras: 38 }, { proteinas: 50, carboidratos: 30, gorduras: 20 });
    expect(resumo.energia).toBe(1700);
    expect(resumo.macros.map(macro => [macro.nome, macro.percentual, macro.gramas]))
      .toEqual([['Carboidratos', 30, 128], ['Proteínas', 50, 213], ['Gorduras', 20, 38]]);

    component.abrirNovoRascunho();
    component.form.metas.kcal = 1700;
    component.atualizarPercentual('percentualProteinas', 50);
    component.atualizarPercentual('percentualCarboidratos', 30);
    fixture.detectChanges();

    const bloco = fixture.nativeElement.querySelector('[data-testid="metas-diarias-editor"]') as HTMLElement;
    const linhas = Array.from(bloco.querySelectorAll('.goal-row')) as HTMLElement[];
    expect(linhas[0].textContent).toContain('Calorias');
    expect(linhas[0].querySelector('.goal-main')?.textContent).toContain('1.700,00 kcal');
    const proteinas = linhas.find(linha => linha.textContent?.includes('Proteínas'))!;
    expect(proteinas.querySelector('.goal-main')?.textContent?.trim()).toBe('50,00%');
    expect(proteinas.querySelector('.goal-secondary')?.textContent).toContain('212,50 g');
  });

  it('usa o modal visual para confirmar a saída com alterações', () => {
    component.abrirNovoRascunho();
    component.form.titulo = 'Alterado';
    let resposta: boolean | undefined;
    (component.podeSair() as import('rxjs').Observable<boolean>).subscribe(valor => resposta = valor);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-dialogo-confirmacao dialog[open]')).not.toBeNull();
    component.confirmarDescarte();
    expect(resposta).toBeTrue();
  });

});
