import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, CanDeactivateFn } from '@angular/router';
import { EMPTY, Observable, Subject, catchError, forkJoin, of, switchMap, take } from 'rxjs';

import { ToastService } from '../../core/services/toast.service';
import { ApiErrorResponse } from '../../core/models/api-response.model';
import { Paciente } from '../../core/models/paciente.models';
import { PacientesService } from '../../core/services/pacientes.service';
import { EstadoVazioComponent } from '../../shared/components/estado-vazio/estado-vazio.component';
import { FormAlertComponent } from '../../shared/components/form-alert/form-alert.component';
import { UiButtonComponent } from '../../shared/components/ui-button/ui-button.component';
import { UiInputComponent } from '../../shared/components/ui-input/ui-input.component';
import { UiSelectComponent } from '../../shared/components/ui-select/ui-select.component';
import { dataIsoValida, formatarDataBr } from '../../shared/utils/data-br.util';
import { DialogoConfirmacaoComponent } from '../../shared/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { BuscaAlimentosComponent } from './busca-alimentos.component';
import {
  Alimento,
  CampoNumericoEdicao,
  DistribuicaoMacros,
  ItemEdicao,
  MetasEdicao,
  MetasNutricionais,
  Nutrientes,
  PaginaAlimentos,
  Plano,
  PlanoEdicao,
  PlanoRequest,
  RefeicaoEdicao,
  SubstitutoEdicao
} from './dieta.models';
import { Avaliacao, ClinicoService } from '../clinico/clinico.service';
import { Anamnese, Answers } from '../anamnese/anamnese.models';
import { AnamneseService } from '../anamnese/anamnese.service';
import { DietaService } from './dieta.service';
import { pacienteDaFicha, rotaDaFicha } from '../pacientes/ficha-paciente.routes';

type TelaDieta = 'lista' | 'detalhe' | 'editor';
type FiltrosBuscaAlimentos = { nome: string; categoria: string; pagina: number } | null;
type MacroPercentual = 'percentualProteinas' | 'percentualCarboidratos' | 'percentualGorduras';

interface ReferenciaEnergetica {
  peso: number;
  alturaCm: number;
  idade: number;
  tmb: number;
  faSugerido: number | null;
  get: number | null;
  origemMedidas: 'avaliação' | 'anamnese';
}

const NUTRIENTES_VAZIOS: Nutrientes = { kcal: 0, proteinas: 0, carboidratos: 0, gorduras: 0, fibras: 0 };
const MAXIMO_SUBSTITUTOS = 10;
const FORMATO_DATA_CLINICA = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
});

@Component({
  selector: 'app-dieta',
  imports: [DatePipe, NgTemplateOutlet, FormsModule, FormAlertComponent,
    EstadoVazioComponent, UiButtonComponent, UiInputComponent, UiSelectComponent, BuscaAlimentosComponent, DialogoConfirmacaoComponent],
  templateUrl: './dieta.component.html',
  styleUrl: './dieta.component.css'
})
export class DietaComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly pacientes = inject(PacientesService);
  private readonly dieta = inject(DietaService);
  private readonly clinico = inject(ClinicoService);
  private readonly anamneses = inject(AnamneseService);
  private readonly destroyRef = inject(DestroyRef);
  readonly patientId = Number(rotaDaFicha(this.route).snapshot.paramMap.get('id'));

  paciente: Pick<Paciente, 'nome'> & { dataNascimento?: string; sexo?: string } | null = null;
  anamnese: Anamnese | null = null;
  avaliacaoAtual: Avaliacao | null = null;
  fatorAtividade: number | null = null;
  readonly fatoresAtividade = [
    { valor: 1.2, rotulo: '1,20 · muito baixo' },
    { valor: 1.375, rotulo: '1,375 · leve' },
    { valor: 1.55, rotulo: '1,55 · moderado' },
    { valor: 1.725, rotulo: '1,725 · elevado' },
    { valor: 1.9, rotulo: '1,90 · muito elevado' }
  ];
  planos: Plano[] = [];
  planoSelecionado: Plano | null = null;
  planoEmEdicaoId: number | null = null;
  tela: TelaDieta = 'lista';
  readonly dias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  readonly formatarData = formatarDataBr;
  dia = 1;
  get refeicoesEdicao(): RefeicaoEdicao[] {
    return this.form.refeicoes.filter(r => r.diaSemana == null || r.diaSemana === this.dia);
  }
  get refeicoesDetalhe() {
    return this.planoSelecionado?.refeicoes.filter(r => r.diaSemana == null || r.diaSemana === this.dia) ?? [];
  }
  get indicadores() {
    const totais = this.tela === 'editor' ? this.totaisPrevistos : this.totaisDetalhe;
    const metas = this.tela === 'editor' ? this.metasCalculadas : this.planoSelecionado?.metas;
    return ([['kcal', 'Energia', 'kcal'], ['proteinas', 'Proteínas', 'g'], ['carboidratos', 'Carboidratos', 'g'], ['gorduras', 'Gorduras', 'g']] as const)
      .map(([chave, nome, unidade]) => {
        const meta = metas ? this.numero(metas[chave]) : null;
        const valor = totais[chave];
        const percentual = meta && meta > 0 ? Math.round(valor / meta * 100) : null;
        return { nome, unidade, valor, meta, percentual, barra: Math.min(percentual ?? 0, 100), excesso: meta !== null && valor > meta };
      });
  }
  get metasCalculadas() {
    const kcal = this.numero(this.form.metas.kcal);
    if (kcal === null || kcal <= 0) return null;
    if (this.form.metas.metodo === 'G_POR_KG') {
      const peso = this.referenciaEnergetica?.peso;
      const proteinasGKg = this.numero(this.form.metas.proteinasGKg);
      const carboidratosGKg = this.numero(this.form.metas.carboidratosGKg);
      if (!peso || proteinasGKg === null || carboidratosGKg === null) return null;
      const proteinas = peso * proteinasGKg;
      const carboidratos = peso * carboidratosGKg;
      const gorduras = (kcal - (proteinas + carboidratos) * 4) / 9;
      if (!Number.isFinite(gorduras) || gorduras < 0) return null;
      return { kcal, proteinas, carboidratos, gorduras };
    }
    const proteinas = this.numero(this.form.metas.percentualProteinas);
    const carboidratos = this.numero(this.form.metas.percentualCarboidratos);
    const gorduras = this.numero(this.form.metas.percentualGorduras);
    if (proteinas === null || carboidratos === null || gorduras === null) return null;
    return {
      kcal,
      proteinas: kcal * proteinas / 100 / 4,
      carboidratos: kcal * carboidratos / 100 / 4,
      gorduras: kcal * gorduras / 100 / 9
    };
  }
  get percentuaisCalculados() {
    const metas = this.metasCalculadas;
    if (!metas || metas.kcal <= 0) return null;
    const proteinas = Number((metas.proteinas * 4 / metas.kcal * 100).toFixed(2));
    const gorduras = Number((metas.gorduras * 9 / metas.kcal * 100).toFixed(2));
    return {
      proteinas,
      carboidratos: Number((100 - proteinas - gorduras).toFixed(2)),
      gorduras
    };
  }
  get referenciaEnergetica(): ReferenciaEnergetica | null {
    const respostas = this.anamnese?.respostas ?? {};
    const pesoAvaliacao = this.numero(this.avaliacaoAtual?.peso ?? null);
    const alturaAvaliacao = this.numero(this.avaliacaoAtual?.altura ?? null);
    const pesoResposta = respostas['weight'];
    const alturaResposta = respostas['height'];
    const pesoAnamnese = this.numero(typeof pesoResposta === 'string' || typeof pesoResposta === 'number' ? pesoResposta : null);
    const alturaAnamnese = this.numero(typeof alturaResposta === 'string' || typeof alturaResposta === 'number' ? alturaResposta : null);
    const peso = pesoAvaliacao ?? pesoAnamnese;
    const alturaMetros = alturaAvaliacao ?? alturaAnamnese;
    const idade = this.idadeAtual(this.paciente?.dataNascimento);
    const sexo = (this.paciente?.sexo ?? '').toLocaleLowerCase('pt-BR');
    if (!peso || !alturaMetros || idade === null || idade < 18
      || !(sexo.startsWith('m') || sexo.startsWith('f'))) return null;
    const tmb = 10 * peso + 6.25 * alturaMetros * 100 - 5 * idade
      + (sexo.startsWith('m') ? 5 : -161);
    if (!Number.isFinite(tmb) || tmb <= 0) return null;
    return {
      peso,
      alturaCm: alturaMetros * 100,
      idade,
      tmb: Math.round(tmb),
      faSugerido: this.fatorAtividadeSugerido(respostas),
      get: this.fatorAtividade === null ? null : Math.round(tmb * this.fatorAtividade),
      origemMedidas: pesoAvaliacao !== null && alturaAvaliacao !== null ? 'avaliação' : 'anamnese'
    };
  }
  get totaisDetalhe(): Nutrientes {
    return this.refeicoesDetalhe.reduce((total, r) => this.somar(total, r.totais), { ...NUTRIENTES_VAZIOS });
  }
  form = this.novoFormulario();
  carregando = true;
  carregado = false;
  salvando = false;
  publicando = false;
  planoParaPublicar: Plano | null = null;
  origemEdicao: Plano | null = null;
  excluindo = false;
  erro = '';
  errors: Record<string, string> = {};
  readonly categorias: string[] = [];
  categoriaErro = '';
  categoriasCarregando = false;
  modalAlimentos = false;
  alimentosCarregando = false;
  alimentosErro = '';
  paginaAlimentos: PaginaAlimentos | null = null;
  buscaAlimento = '';
  categoriaSelecionada = '';
  refeicaoSelecionada: number | null = null;
  modoBuscaSubstituto = false;
  private original = this.assinatura();
  private chaveAtual = 0;
  private refeicaoCopiada: {
    nome: string;
    horario: string;
    itens: {
      alimento: Alimento | null;
      quantidadeGramas: CampoNumericoEdicao;
      substitutos: { alimento: Alimento | null; quantidadeGramas: CampoNumericoEdicao }[];
    }[];
  } | null = null;
  private readonly buscasAlimentos$ = new Subject<FiltrosBuscaAlimentos>();
  private elementoAtivoAntesDaBusca: HTMLElement | null = null;
  private substitutoSelecionado: { refeicaoChave: number; itemChave: number } | null = null;
  private macroAutopreenchido: MacroPercentual | null = null;
  modalDescartarAlteracoes = false;
  private confirmacaoSaida: Subject<boolean> | null = null;
  private acaoAposDescarte: (() => void) | null = null;
  confirmacaoDestrutiva: { titulo: string; descricao: string; confirmar: string; acao: () => void } | null = null;

  get podeColarRefeicao(): boolean {
    return this.refeicaoCopiada !== null && this.form.refeicoes.length < 140;
  }

  ngOnInit(): void {
    this.configurarBuscaAlimentos();
    this.carregar();
  }

  carregar(): void {
    if (!Number.isSafeInteger(this.patientId) || this.patientId <= 0) {
      this.erro = 'Identificador do paciente inválido.';
      this.carregando = false;
      return;
    }
    this.carregando = true;
    this.erro = '';
    const perfil = pacienteDaFicha(this.route);
    forkJoin({
      paciente: perfil ? of(perfil) : this.pacientes.buscarPorId(this.patientId),
      planos: this.dieta.listarPlanos(this.patientId),
      anamnese: this.anamneses.get(this.patientId).pipe(catchError(() => of(null))),
      historico: this.clinico.historico(this.patientId).pipe(catchError(() => of(null)))
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ paciente, planos, anamnese, historico }) => {
        this.paciente = paciente;
        this.anamnese = anamnese;
        this.avaliacaoAtual = historico?.avaliacoes[0] ?? null;
        this.fatorAtividade = this.fatorAtividadeSugerido(anamnese?.respostas ?? {});
        this.planos = [...planos].sort((a, b) => b.id - a.id);
        this.carregado = true;
        this.carregando = false;
      },
      error: (error: ApiErrorResponse) => {
        this.erro = error.message || 'Não foi possível carregar os planos alimentares.';
        this.carregado = false;
        this.carregando = false;
      }
    });
  }

  atualizarFatorAtividade(valor: string | number): void {
    const fator = Number(valor);
    if (this.fatoresAtividade.some(item => item.valor === fator)) this.fatorAtividade = fator;
  }

  get opcoesFatorAtividade() {
    return this.fatoresAtividade.map(item => ({ value: String(item.valor), label: item.rotulo }));
  }

  usarGetComoMeta(): void {
    const referencia = this.referenciaEnergetica;
    if (referencia?.get != null) this.form.metas.kcal = referencia.get;
  }

  alterarMetodoMacros(metodo: 'PERCENTUAL' | 'G_POR_KG'): void {
    if (this.form.metas.metodo === metodo) return;
    const calculadas = this.metasCalculadas;
    const peso = this.referenciaEnergetica?.peso;
    if (metodo === 'G_POR_KG' && calculadas && peso) {
      this.form.metas.proteinasGKg = Number((calculadas.proteinas / peso).toFixed(2));
      this.form.metas.carboidratosGKg = Number((calculadas.carboidratos / peso).toFixed(2));
    } else if (metodo === 'PERCENTUAL' && calculadas) {
      this.form.metas.percentualProteinas = Number((calculadas.proteinas * 4 / calculadas.kcal * 100).toFixed(2));
      this.form.metas.percentualCarboidratos = Number((calculadas.carboidratos * 4 / calculadas.kcal * 100).toFixed(2));
      this.form.metas.percentualGorduras = Number((calculadas.gorduras * 9 / calculadas.kcal * 100).toFixed(2));
    }
    this.form.metas.metodo = metodo;
    this.macroAutopreenchido = null;
    delete this.errors['metas'];
  }

  atualizarPercentual(chave: MacroPercentual, valor: CampoNumericoEdicao): void {
    this.form.metas[chave] = valor;
    const chaves: MacroPercentual[] = ['percentualProteinas', 'percentualCarboidratos', 'percentualGorduras'];
    if (this.textoNumerico(valor).trim() === '') {
      if (this.macroAutopreenchido && this.macroAutopreenchido !== chave) {
        this.form.metas[this.macroAutopreenchido] = '';
      }
      return;
    }
    let destino = this.macroAutopreenchido === chave ? null : this.macroAutopreenchido;
    if (!destino) {
      const outros = chaves.filter(item => item !== chave);
      const vazios = outros.filter(item => this.textoNumerico(this.form.metas[item]).trim() === '');
      if (vazios.length === 1) destino = vazios[0];
      else if (vazios.length === 0) destino = outros.at(-1)!;
    }
    if (!destino) return;
    this.macroAutopreenchido = destino;
    const campos = chaves.filter(item => item !== destino);
    const outros = campos.map(item => this.numero(this.form.metas[item]));
    const validos = outros.every((item, indice) => item !== null && Number.isFinite(item)
      && item >= 0 && item <= 100 && this.temNoMaximoDuasCasas(this.form.metas[campos[indice]]));
    const restante = validos ? Number((100 - (outros[0]! + outros[1]!)).toFixed(2)) : -1;
    this.form.metas[destino] = restante >= 0 && restante <= 100 ? restante : '';
    delete this.errors['metas'];
  }

  abrirNovoRascunho(): void {
    this.executarComDescarte(() => {
      this.tela = 'editor';
      this.origemEdicao = null;
      this.planoEmEdicaoId = null;
      this.planoSelecionado = null;
      this.form = this.novoFormulario();
      this.original = this.assinatura();
      this.limparMensagens();
    });
  }

  abrirDetalhe(plano: Plano): void {
    this.executarComDescarte(() => {
      this.erro = '';
      this.dieta.buscarPlano(this.patientId, plano.id)
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: detalhe => {
            this.planoSelecionado = detalhe;
            this.tela = 'detalhe';
          },
          error: (error: ApiErrorResponse) => {
            this.toast.erro(error.message || 'Não foi possível abrir este plano.');
          }
        });
    });
  }

  abrirEdicao(): void {
    const plano = this.planoSelecionado;
    if (!plano || plano.status !== 'RASCUNHO') return;
    this.origemEdicao = null;
    this.planoEmEdicaoId = plano.id;
    this.form = this.formularioDoPlano(plano);
    if (plano.planoAnteriorId && plano.inicioEdicao) this.form.vigenciaInicio = plano.inicioEdicao;
    this.original = this.assinatura();
    this.tela = 'editor';
    this.limparMensagens();
  }

  editarDieta(): void {
    const plano = this.planoSelecionado;
    if (!plano?.inicioEdicao || this.salvando) return;
    this.salvando = true;
    this.dieta.buscarPlano(this.patientId, plano.id)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: original => {
          this.salvando = false;
          this.planoSelecionado = original;
          if (original.rascunhoEdicaoId) {
            const rascunho = this.planos.find(item => item.id === original.rascunhoEdicaoId);
            if (rascunho) this.abrirDetalhe(rascunho);
            else this.recarregarListaDePlanos();
            return;
          }
          if (!original.inicioEdicao) {
            this.toast.aviso('A dieta vigente mudou. Confira a edição agendada no histórico.');
            this.recarregarListaDePlanos();
            return;
          }
          this.origemEdicao = original;
          this.planoEmEdicaoId = null;
          this.form = this.formularioDoPlano(original);
          this.form.vigenciaInicio = original.inicioEdicao;
          if (this.form.vigenciaFim < original.inicioEdicao) this.form.vigenciaFim = '';
          this.original = this.assinatura();
          this.tela = 'editor';
          this.limparMensagens();
        },
        error: (error: ApiErrorResponse) => {
          this.salvando = false;
          this.toast.erro(error.message || 'Não foi possível abrir a edição da dieta.');
        }
      });
  }

  duplicarPlano(): void {
    const plano = this.planoSelecionado;
    if (!plano || plano.status === 'RASCUNHO') return;
    this.executarComDescarte(() => {
      this.origemEdicao = null;
      this.planoEmEdicaoId = null;
      this.form = this.formularioDoPlano(plano);
      this.planoSelecionado = null;
      this.form.titulo = `Cópia de ${plano.titulo}`.slice(0, 150);
      this.form.vigenciaInicio = this.vigenciaInicioMinima;
      this.form.vigenciaFim = '';
      this.original = this.assinatura();
      this.tela = 'editor';
      this.limparMensagens();
    });
  }

  reabrirSecao(): void { this.voltarParaLista(); }

  voltarParaLista(): void {
    this.executarComDescarte(() => {
      this.tela = 'lista';
      this.planoSelecionado = null;
      this.limparMensagens();
    });
  }

  cancelarEdicao(): void {
    this.executarComDescarte(() => {
      this.tela = this.planoSelecionado && (this.planoEmEdicaoId !== null || this.origemEdicao) ? 'detalhe' : 'lista';
      this.origemEdicao = null;
      this.limparMensagens();
    });
  }

  adicionarRefeicao(): void {
    if (this.form.refeicoes.length >= 140) {
      this.toast.aviso('Um plano pode conter até 140 refeições.');
      return;
    }
    this.form.refeicoes.push({ chave: this.proximaChave(), nome: '', horario: '', diaSemana: this.dia, itens: [] });
    this.erro = '';
  }

  copiarRefeicao(refeicao: RefeicaoEdicao): void {
    this.refeicaoCopiada = {
      nome: refeicao.nome,
      horario: refeicao.horario,
      itens: refeicao.itens.map(item => ({
        alimento: item.alimento ? { ...item.alimento } : null,
        quantidadeGramas: item.quantidadeGramas,
        substitutos: item.substitutos.map(substituto => ({
          alimento: substituto.alimento ? { ...substituto.alimento } : null,
          quantidadeGramas: substituto.quantidadeGramas
        }))
      }))
    };
    this.toast.sucesso('Refeição copiada.');
  }

  colarRefeicao(): void {
    if (!this.refeicaoCopiada) return;
    if (this.form.refeicoes.length >= 140) {
      this.toast.aviso('Um plano pode conter até 140 refeições.');
      return;
    }

    this.form.refeicoes.push({
      chave: this.proximaChave(),
      diaSemana: this.dia,
      nome: this.refeicaoCopiada.nome,
      horario: this.refeicaoCopiada.horario,
      itens: this.refeicaoCopiada.itens.map(item => ({
        chave: this.proximaChave(),
        alimento: item.alimento ? { ...item.alimento } : null,
        quantidadeGramas: item.quantidadeGramas,
        substitutos: item.substitutos.map(substituto => ({
          chave: this.proximaChave(),
          alimento: substituto.alimento ? { ...substituto.alimento } : null,
          quantidadeGramas: substituto.quantidadeGramas
        }))
      }))
    });
    this.erro = '';
    this.toast.sucesso('Refeição adicionada ao plano.');
  }

  removerRefeicao(refeicao: RefeicaoEdicao): void {
    this.pedirConfirmacaoDestrutiva(
      'Excluir refeição?',
      `A refeição “${refeicao.nome || 'sem nome'}” e seus alimentos serão removidos do rascunho.`,
      'Excluir refeição',
      () => this.form.refeicoes = this.form.refeicoes.filter(item => item.chave !== refeicao.chave));
  }

  abrirBuscaAlimentos(refeicao: RefeicaoEdicao): void {
    this.abrirBuscaCatalogo(refeicao, null);
  }

  abrirBuscaSubstitutos(refeicao: RefeicaoEdicao, item: ItemEdicao): void {
    if (!item.alimento || item.substitutos.length >= MAXIMO_SUBSTITUTOS) return;
    this.abrirBuscaCatalogo(refeicao, item);
  }

  private abrirBuscaCatalogo(refeicao: RefeicaoEdicao, itemSubstituido: ItemEdicao | null): void {
    this.elementoAtivoAntesDaBusca = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.refeicaoSelecionada = refeicao.chave;
    this.substitutoSelecionado = itemSubstituido
      ? { refeicaoChave: refeicao.chave, itemChave: itemSubstituido.chave }
      : null;
    this.modoBuscaSubstituto = itemSubstituido !== null;
    this.modalAlimentos = true;
    this.buscaAlimento = '';
    this.categoriaSelecionada = '';
    this.paginaAlimentos = null;
    this.alimentosErro = '';
    this.carregarCategorias();
    this.buscarAlimentos(0);
    setTimeout(() => document.getElementById('busca-alimento')?.focus());
  }

  fecharBuscaAlimentos(): void {
    this.modalAlimentos = false;
    this.refeicaoSelecionada = null;
    this.substitutoSelecionado = null;
    this.modoBuscaSubstituto = false;
    this.alimentosCarregando = false;
    this.buscasAlimentos$.next(null);
    this.elementoAtivoAntesDaBusca?.focus();
    this.elementoAtivoAntesDaBusca = null;
  }

  buscarAlimentos(pagina: number): void {
    this.alimentosCarregando = true;
    this.alimentosErro = '';
    this.buscasAlimentos$.next({
      nome: this.buscaAlimento,
      categoria: this.categoriaSelecionada,
      pagina
    });
  }

  adicionarAlimento(alimento: Alimento): void {
    if (!alimento.disponivelParaPrescricao || this.refeicaoSelecionada === null) return;
    const refeicao = this.form.refeicoes.find(item => item.chave === this.refeicaoSelecionada);
    if (!refeicao) return;
    if (this.substitutoSelecionado) {
      this.adicionarSubstituto(refeicao, this.substitutoSelecionado.itemChave, alimento);
      return;
    }
    if (refeicao.itens.some(item => item.alimento?.id === alimento.id)) {
      this.toast.aviso('Este alimento já está nesta refeição. Ajuste a quantidade no editor.');
      return;
    }
    if (refeicao.itens.length >= 100) {
      this.toast.aviso('Uma refeição pode conter até 100 alimentos.');
      return;
    }
    refeicao.itens.push({ chave: this.proximaChave(), alimento, quantidadeGramas: '', substitutos: [] });
    this.toast.sucesso(`${alimento.nome} adicionado à refeição.`);
  }

  removerSubstituto(item: ItemEdicao, substituto: SubstitutoEdicao): void {
    item.substitutos = item.substitutos.filter(itemAtual => itemAtual.chave !== substituto.chave);
  }

  removerAlimento(refeicao: RefeicaoEdicao, item: ItemEdicao): void {
    refeicao.itens = refeicao.itens.filter(alimento => alimento.chave !== item.chave);
  }

  salvar(): void {
    if (this.salvando || this.carregando || !this.carregado) return;
    this.errors = this.validarFormulario();
    this.erro = '';
    if (Object.keys(this.errors).length > 0) {
      this.erro = 'Confira os campos destacados antes de salvar.';
      setTimeout(() => document.getElementById(Object.keys(this.errors)[0])?.focus());
      return;
    }
    const request = this.payload();
    this.salvando = true;
    const operacao = this.planoEmEdicaoId === null
      ? (this.origemEdicao
          ? this.dieta.criarEdicao(this.patientId, this.origemEdicao, request)
          : this.dieta.criarPlano(this.patientId, request))
      : this.dieta.atualizarPlano(this.patientId, this.planoEmEdicaoId, request);
    operacao.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: plano => {
        this.planoSelecionado = plano;
        this.planoEmEdicaoId = plano.id;
        this.tela = 'detalhe';
        this.salvando = false;
        this.atualizarPlanoNaLista(plano);
        this.origemEdicao = null;
        if (plano.planoAnteriorId) this.recarregarListaDePlanos();
        this.toast.sucesso('Rascunho salvo com sucesso.');
        this.original = this.assinatura();
        this.errors = {};
      },
      error: (error: ApiErrorResponse) => {
        this.toast.erro(error.message || 'Não foi possível salvar o plano. Os campos foram mantidos.');
        this.salvando = false;
      }
    });
  }

  publicar(): void {
    const plano = this.planoSelecionado;
    if (!plano || plano.status !== 'RASCUNHO' || this.publicando || this.planoParaPublicar) return;
    if (plano.planoAnteriorId) {
      this.publicando = true;
      this.dieta.buscarPlano(this.patientId, plano.id)
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: atual => {
            this.publicando = false;
            this.planoSelecionado = atual;
            if (atual.status !== 'RASCUNHO') {
              this.toast.aviso('Esta edição já foi publicada. Confira o histórico de dietas.');
              this.recarregarListaDePlanos();
              return;
            }
            this.prepararPublicacao(atual);
          },
          error: (error: ApiErrorResponse) => {
            this.publicando = false;
            this.toast.erro(error.message || 'Não foi possível conferir a vigência.');
          }
        });
      return;
    }
    this.prepararPublicacao(plano);
  }

  private prepararPublicacao(plano: Plano): void {
    const problema = this.validarPublicacao(plano);
    if (problema) {
      this.erro = problema;
      return;
    }
    this.planoParaPublicar = plano;
  }

  cancelarPublicacao(): void {
    if (!this.publicando) this.planoParaPublicar = null;
  }

  confirmarPublicacao(): void {
    const plano = this.planoParaPublicar;
    if (!plano || this.publicando) return;
    this.publicando = true;
    this.erro = '';
    const publicacao = plano.planoAnteriorId && plano.inicioEdicao
      ? this.dieta.publicarPlano(this.patientId, plano.id, plano.versao, plano.inicioEdicao)
      : this.dieta.publicarPlano(this.patientId, plano.id, plano.versao);
    publicacao
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: publicado => {
          this.planoSelecionado = publicado;
          this.atualizarPlanoNaLista(publicado);
          if (publicado.planoAnteriorId) this.recarregarListaDePlanos();
          this.toast.sucesso(publicado.planoAnteriorId ? 'Edição da dieta agendada.' : 'Plano publicado com sucesso.');
          this.publicando = false;
          this.planoParaPublicar = null;
        },
        error: (error: ApiErrorResponse) => {
          this.toast.erro(error.message || 'Não foi possível publicar o plano.');
          this.publicando = false;
          this.planoParaPublicar = null;
        }
      });
  }

  excluir(): void {
    const plano = this.planoSelecionado;
    if (!plano || this.excluindo || this.publicando) return;
    const rascunho = plano.status === 'RASCUNHO';
    this.pedirConfirmacaoDestrutiva(
      'Excluir plano alimentar?',
      rascunho
        ? `O rascunho “${plano.titulo}” será excluído permanentemente.`
        : `O plano “${plano.titulo}” será retirado da Dieta. Os registros de consumo serão preservados.`,
      'Excluir plano',
      () => this.excluirPlano(plano));
  }

  private excluirPlano(plano: Plano): void {
    if (this.excluindo) return;
    this.excluindo = true;
    this.erro = '';
    this.dieta.excluirPlano(this.patientId, plano.id, plano.versao)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.planos = this.planos.filter(item => item.id !== plano.id);
          if (plano.planoAnteriorId) this.recarregarListaDePlanos();
          this.planoSelecionado = null;
          this.tela = 'lista';
          this.excluindo = false;
          this.confirmacaoDestrutiva = null;
          this.toast.sucesso('Plano alimentar excluído.');
        },
        error: (error: ApiErrorResponse) => {
          this.toast.erro(error.message || 'Não foi possível excluir o plano alimentar.');
          this.excluindo = false;
          this.confirmacaoDestrutiva = null;
        }
      });
  }

  get alterado(): boolean {
    return this.tela === 'editor' && this.carregado && this.assinatura() !== this.original;
  }

  podeSair(): boolean | Observable<boolean> {
    if (this.salvando || this.publicando || this.excluindo) return false;
    if (!this.alterado) return true;
    if (!this.confirmacaoSaida) this.confirmacaoSaida = new Subject<boolean>();
    this.modalDescartarAlteracoes = true;
    return this.confirmacaoSaida.asObservable().pipe(take(1));
  }

  cancelarDescarte(): void {
    this.modalDescartarAlteracoes = false;
    this.acaoAposDescarte = null;
    this.confirmacaoSaida?.next(false);
    this.confirmacaoSaida?.complete();
    this.confirmacaoSaida = null;
  }

  confirmarDescarte(): void {
    this.modalDescartarAlteracoes = false;
    const acao = this.acaoAposDescarte;
    this.acaoAposDescarte = null;
    if (acao) {
      this.original = this.assinatura();
      acao();
    } else {
      this.confirmacaoSaida?.next(true);
      this.confirmacaoSaida?.complete();
      this.confirmacaoSaida = null;
    }
  }

  cancelarConfirmacaoDestrutiva(): void {
    if (!this.excluindo) this.confirmacaoDestrutiva = null;
  }

  confirmarAcaoDestrutiva(): void {
    if (this.excluindo) return;
    this.confirmacaoDestrutiva?.acao();
    this.cancelarConfirmacaoDestrutiva();
  }

  get totaisPrevistos(): Nutrientes {
    return this.refeicoesEdicao.reduce((total, refeicao) => this.somar(total, this.totaisRefeicaoPrevistos(refeicao)), { ...NUTRIENTES_VAZIOS });
  }

  totaisRefeicaoPrevistos(refeicao: RefeicaoEdicao): Nutrientes {
    return refeicao.itens.reduce((total, item) => this.somar(total, this.nutrientesPrevistos(item)), { ...NUTRIENTES_VAZIOS });
  }

  nutrientesPrevistos(item: ItemEdicao): Nutrientes {
    const alimento = item.alimento;
    const gramas = this.numero(item.quantidadeGramas);
    if (!alimento?.disponivelParaPrescricao || gramas === null || gramas <= 0) return { ...NUTRIENTES_VAZIOS };
    const fator = gramas / 100;
    return {
      kcal: (alimento.kcal100g ?? 0) * fator,
      proteinas: (alimento.proteina100g ?? 0) * fator,
      carboidratos: (alimento.carboidratos100g ?? 0) * fator,
      gorduras: (alimento.gordura100g ?? 0) * fator,
      fibras: alimento.fibra100g === null ? null : alimento.fibra100g * fator
    };
  }

  nutrientesSubstitutoPrevistos(substituto: SubstitutoEdicao): Nutrientes {
    const item: ItemEdicao = {
      chave: substituto.chave,
      alimento: substituto.alimento,
      quantidadeGramas: substituto.quantidadeGramas,
      substitutos: []
    };
    return this.nutrientesPrevistos(item);
  }

  /** Metas diárias com o percentual energético como valor principal e as gramas como apoio. */
  resumoMetas(metas: MetasNutricionais, percentuais?: DistribuicaoMacros | null): {
    energia: number;
    macros: { nome: string; percentual: number; gramas: number }[];
  } {
    const percentual = (gramas: number, fator: number, informado?: number) =>
      informado ?? this.percentualDaMeta(gramas, metas.kcal, fator);
    return {
      energia: metas.kcal,
      macros: [
        { nome: 'Carboidratos', gramas: metas.carboidratos, percentual: percentual(metas.carboidratos, 4, percentuais?.carboidratos) },
        { nome: 'Proteínas', gramas: metas.proteinas, percentual: percentual(metas.proteinas, 4, percentuais?.proteinas) },
        { nome: 'Gorduras', gramas: metas.gorduras, percentual: percentual(metas.gorduras, 9, percentuais?.gorduras) }
      ]
    };
  }

  formatarNutriente(valor: number | null | undefined): string {
    if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) return '—';
    return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor));
  }

  formatarFibra(valor: number | null | undefined): string {
    return valor === null || valor === undefined ? 'Não informado' : this.formatarNutriente(valor);
  }

  statusLabel(plano: Plano): string {
    if (plano.status === 'RASCUNHO') return plano.planoAnteriorId ? 'Rascunho de edição' : 'Rascunho';
    const hoje = this.dataAtualNaClinica();
    if (plano.status === 'SUBSTITUIDO') {
      if (plano.substituidaEm && plano.substituidaEm >= hoje
          && (!plano.vigenciaInicio || plano.vigenciaInicio <= hoje)
          && (!plano.vigenciaFim || plano.vigenciaFim >= hoje)) return 'Vigente';
      return plano.substituidaEm && !plano.planoSubstitutoId && !plano.rascunhoEdicaoId ? 'Encerrada' : 'Substituída';
    }
    if (plano.vigenciaInicio && plano.vigenciaInicio > hoje) return 'Início futuro';
    if (plano.vigenciaFim && plano.vigenciaFim < hoje) return 'Vigência encerrada';
    return 'Vigente';
  }

  get inicioEdicaoFixo(): boolean {
    return this.origemEdicao !== null || !!this.planoSelecionado?.planoAnteriorId;
  }

  mensagemPublicacao(plano: Plano): string {
    if (plano.planoAnteriorId && plano.inicioEdicao) {
      return `As alterações entrarão em vigor em ${formatarDataBr(plano.inicioEdicao)}. A dieta atual continuará disponível até o fim de hoje.`;
    }
    return `O plano “${plano.titulo}” ficará disponível ao paciente no período de ${this.formatarPeriodo(plano)}.`;
  }

  private recarregarListaDePlanos(): void {
    this.dieta.listarPlanos(this.patientId)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: planos => { this.planos = planos; },
        error: () => this.toast.aviso('Não foi possível atualizar o histórico de dietas.')
      });
  }

  formatarHorario(horario: string): string {
    return horario.slice(0, 5);
  }

  recarregarCategorias(): void {
    this.categorias.splice(0, this.categorias.length);
    this.carregarCategorias();
  }

  formatarPeriodo(plano: Plano): string {
    const inicio = formatarDataBr(plano.vigenciaInicio);
    const fim = formatarDataBr(plano.vigenciaFim);
    if (inicio && fim) return `${inicio} a ${fim}`;
    if (fim) return `Até ${fim}`;
    return inicio ? `A partir de ${inicio}` : 'Não definida';
  }

  @HostListener('window:beforeunload', ['$event'])
  antesDeFechar(event: BeforeUnloadEvent): void {
    if (this.alterado || this.salvando) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  @HostListener('document:keydown.escape')
  fecharModalComEscape(): void {
    if (this.modalAlimentos) this.fecharBuscaAlimentos();
  }

  private carregarCategorias(): void {
    if (this.categorias.length > 0 || this.categoriasCarregando) return;
    this.categoriasCarregando = true;
    this.categoriaErro = '';
    this.dieta.listarCategorias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: categorias => {
        this.categorias.splice(0, this.categorias.length, ...categorias);
        this.categoriasCarregando = false;
      },
      error: (error: ApiErrorResponse) => {
        this.categoriaErro = error.message || 'Não foi possível carregar as categorias.';
        this.categoriasCarregando = false;
      }
    });
  }

  private configurarBuscaAlimentos(): void {
    this.buscasAlimentos$.pipe(
      switchMap(filtros => {
        if (filtros === null) return EMPTY;
        return this.dieta.listarAlimentos(filtros).pipe(
          catchError((error: ApiErrorResponse) => {
            this.alimentosErro = error.message || 'Não foi possível pesquisar o catálogo.';
            this.alimentosCarregando = false;
            return EMPTY;
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(resultado => {
      this.paginaAlimentos = resultado;
      this.alimentosCarregando = false;
    });
  }

  private adicionarSubstituto(refeicao: RefeicaoEdicao, itemChave: number, alimento: Alimento): void {
    const item = refeicao.itens.find(itemAtual => itemAtual.chave === itemChave);
    if (!item?.alimento) return;
    if (item.substitutos.length >= MAXIMO_SUBSTITUTOS) {
      this.toast.aviso(`Um alimento pode ter até ${MAXIMO_SUBSTITUTOS} substitutos.`);
      return;
    }
    if (item.alimento.id === alimento.id) {
      this.toast.aviso('O substituto deve ser diferente do alimento principal.');
      return;
    }
    if (item.substitutos.some(substituto => substituto.alimento?.id === alimento.id)) {
      this.toast.aviso('Este substituto já foi adicionado para este alimento.');
      return;
    }
    item.substitutos.push({ chave: this.proximaChave(), alimento, quantidadeGramas: '' });
    this.toast.sucesso(`${alimento.nome} adicionado como substituto informativo.`);
  }

  get vigenciaInicioMinima(): string {
    const minima = this.dataMinimaVigencia(this.form.vigenciaInicio, this.planoSelecionado?.vigenciaInicio);
    const aposVigente = !this.inicioEdicaoFixo ? this.inicioAposDietaVigente : null;
    return aposVigente && aposVigente > minima ? aposVigente : minima;
  }

  get inicioAposDietaVigente(): string | null {
    const hoje = this.dataAtualNaClinica();
    const fim = [...this.planos, ...(this.planoSelecionado ? [this.planoSelecionado] : [])]
      .filter(plano => plano.id !== this.planoEmEdicaoId
        && (plano.status === 'PUBLICADO' || (plano.status === 'SUBSTITUIDO' && !!plano.substituidaEm))
        && (!plano.substituidaEm || plano.substituidaEm >= hoje)
        && !!plano.vigenciaInicio && plano.vigenciaInicio <= hoje
        && !!plano.vigenciaFim && plano.vigenciaFim >= hoje)
      .map(plano => plano.substituidaEm && plano.substituidaEm < plano.vigenciaFim!
        ? plano.substituidaEm : plano.vigenciaFim!).sort().at(-1);
    if (!fim || !dataIsoValida(fim)) return null;
    const data = new Date(`${fim}T12:00:00Z`);
    data.setUTCDate(data.getUTCDate() + 1);
    return data.toISOString().slice(0, 10);
  }

  get vigenciaFimMinima(): string {
    const minima = this.dataMinimaVigencia(this.form.vigenciaFim, this.planoSelecionado?.vigenciaFim);
    const inicio = this.form.vigenciaInicio;
    const limiteInicio = dataIsoValida(inicio) ? inicio : this.vigenciaInicioMinima;
    return limiteInicio > minima ? limiteInicio : minima;
  }

  private dataMinimaVigencia(data: string, original?: string | null): string {
    const hoje = this.dataAtualNaClinica();
    return this.planoEmEdicaoId !== null && data === original && data < hoje ? data : hoje;
  }

  private dataAtualNaClinica(): string {
    return FORMATO_DATA_CLINICA.format(new Date());
  }

  private validarVigencia(errors: Record<string, string>): void {
    const { vigenciaInicio, vigenciaFim } = this.form;
    const inicioValido = dataIsoValida(vigenciaInicio);
    const formatoInvalido = 'Informe uma data válida no formato DD/MM/AAAA.';
    if (vigenciaInicio && !inicioValido) {
      errors['vigenciaInicio'] = formatoInvalido;
    } else if (vigenciaInicio && vigenciaInicio < this.vigenciaInicioMinima) {
      errors['vigenciaInicio'] = this.inicioAposDietaVigente && !this.inicioEdicaoFixo
        ? `O início deve ser em ${formatarDataBr(this.vigenciaInicioMinima)} ou depois, após o fim da dieta vigente.`
        : 'Escolha hoje ou uma data futura.';
    }
    if (vigenciaFim && !dataIsoValida(vigenciaFim)) {
      errors['vigenciaFim'] = formatoInvalido;
    } else if (vigenciaFim && vigenciaFim < this.vigenciaFimMinima) {
      errors['vigenciaFim'] = inicioValido && vigenciaFim < vigenciaInicio
        ? 'O fim deve ser igual ou posterior ao início.'
        : 'Escolha hoje ou uma data futura.';
    }
  }

  private validarFormulario(): Record<string, string> {
    const errors: Record<string, string> = {};
    const titulo = this.form.titulo.trim();
    if (!titulo) errors['titulo'] = 'Informe o título do plano.';
    else if (titulo.length > 150) errors['titulo'] = 'Use até 150 caracteres.';
    if (this.form.orientacoes.length > 4000) errors['orientacoes'] = 'Use até 4.000 caracteres.';
    this.validarVigencia(errors);
    this.validarMetas(errors);
    if (this.form.refeicoes.length > 140) errors['refeicoes'] = 'Um plano pode conter até 140 refeições.';
    for (const [indice, refeicao] of this.form.refeicoes.entries()) {
      const prefixo = `refeicao-${refeicao.chave}`;
      const nome = refeicao.nome.trim();
      if (!nome) errors[`${prefixo}-nome`] = 'Informe o nome da refeição.';
      else if (nome.length > 100) errors[`${prefixo}-nome`] = 'Use até 100 caracteres.';
      if (!/^\d{2}:\d{2}$/.test(refeicao.horario)) errors[`${prefixo}-horario`] = 'Informe o horário.';
      if (refeicao.itens.length > 100) errors[`${prefixo}-itens`] = 'Uma refeição pode conter até 100 alimentos.';
      const ids = new Set<number>();
      for (const item of refeicao.itens) {
        const itemPrefixo = `${prefixo}-item-${item.chave}`;
        const gramas = this.numero(item.quantidadeGramas);
        if (!item.alimento) errors[`${itemPrefixo}-alimento`] = 'Selecione um alimento do catálogo.';
        else {
          if (!item.alimento.disponivelParaPrescricao) errors[`${itemPrefixo}-alimento`] = 'Este alimento não tem dados calculáveis.';
          if (ids.has(item.alimento.id)) errors[`${itemPrefixo}-alimento`] = 'Remova alimentos repetidos nesta refeição.';
          ids.add(item.alimento.id);
        }
        if (gramas === null || gramas <= 0 || gramas > 10000 || !this.temNoMaximoDuasCasas(item.quantidadeGramas)) {
          errors[`${itemPrefixo}-gramas`] = 'Informe uma quantidade maior que zero, até 10.000 g e com no máximo duas casas decimais.';
        }
        if (item.substitutos.length > MAXIMO_SUBSTITUTOS) {
          errors[`${itemPrefixo}-substitutos`] = `Um alimento pode ter até ${MAXIMO_SUBSTITUTOS} substitutos.`;
        }
        for (const substituto of item.substitutos) {
          const substitutoPrefixo = `${itemPrefixo}-substituto-${substituto.chave}`;
          const gramasSubstituto = this.numero(substituto.quantidadeGramas);
          if (!substituto.alimento) {
            errors[`${substitutoPrefixo}-alimento`] = 'Selecione um substituto do catálogo.';
          } else {
            if (!substituto.alimento.disponivelParaPrescricao) {
              errors[`${substitutoPrefixo}-alimento`] = 'Este substituto não tem dados calculáveis.';
            }
            if (substituto.alimento.id === item.alimento?.id) {
              errors[`${substitutoPrefixo}-alimento`] = 'O substituto deve ser diferente do alimento principal.';
            }
            if (item.substitutos.some(outro => outro.chave !== substituto.chave
              && outro.alimento?.id === substituto.alimento?.id)) {
              errors[`${substitutoPrefixo}-alimento`] = 'Remova substitutos repetidos para este alimento.';
            }
          }
          if (gramasSubstituto === null || gramasSubstituto <= 0 || gramasSubstituto > 10000
            || !this.temNoMaximoDuasCasas(substituto.quantidadeGramas)) {
            errors[`${substitutoPrefixo}-gramas`] = 'Informe uma quantidade maior que zero, até 10.000 g e com no máximo duas casas decimais.';
          }
        }
      }
      if (indice >= 140) break;
    }
    return errors;
  }

  private validarMetas(errors: Record<string, string>): void {
    const chaves: (keyof MetasEdicao)[] = this.form.metas.metodo === 'PERCENTUAL'
      ? ['kcal', 'percentualProteinas', 'percentualCarboidratos', 'percentualGorduras']
      : ['kcal', 'proteinasGKg', 'carboidratosGKg'];
    const preenchidos = chaves.filter(chave => this.textoNumerico(this.form.metas[chave]).trim() !== '');
    if (preenchidos.length === 0) return;
    if (preenchidos.length !== chaves.length) {
      errors['metas'] = this.form.metas.metodo === 'PERCENTUAL'
        ? 'Preencha as calorias e os três percentuais ou deixe todos vazios.'
        : 'Preencha as calorias, proteínas e carboidratos em g/kg ou deixe todos vazios.';
      return;
    }
    if (this.form.metas.metodo === 'G_POR_KG' && !this.referenciaEnergetica) {
      errors['metas'] = 'Para usar g/kg, informe peso, altura, sexo e data de nascimento do paciente.';
      return;
    }
    for (const chave of chaves) {
      const valor = this.numero(this.form.metas[chave]);
      const percentual = chave.toString().startsWith('percentual');
      const minimoValido = chave === 'kcal' ? valor !== null && valor > 0 : valor !== null && valor >= 0;
      const maximo = chave === 'kcal' ? 999999.99 : percentual ? 100 : 20;
      if (!minimoValido || valor! > maximo || !this.temNoMaximoDuasCasas(this.form.metas[chave])) {
        errors[`meta-${chave}`] = chave === 'kcal'
          ? 'Informe calorias maiores que zero, até 999.999,99 e com no máximo duas casas.'
          : percentual ? 'Informe um percentual entre zero e 100, com no máximo duas casas.'
            : 'Informe um valor entre zero e 20 g/kg, com no máximo duas casas.';
      }
    }
    if (this.form.metas.metodo === 'PERCENTUAL') {
      const soma = (this.numero(this.form.metas.percentualProteinas) ?? 0)
        + (this.numero(this.form.metas.percentualCarboidratos) ?? 0)
        + (this.numero(this.form.metas.percentualGorduras) ?? 0);
      if (!Object.keys(errors).some(chave => chave.startsWith('meta-')) && Math.abs(soma - 100) > 0.001) {
        errors['metas'] = `A distribuição dos macronutrientes deve somar 100% (atual: ${soma.toLocaleString('pt-BR')}%).`;
      }
    } else if (!Object.keys(errors).some(chave => chave.startsWith('meta-')) && !this.metasCalculadas) {
      errors['metas'] = 'Proteínas e carboidratos ultrapassam a meta energética; reduza os valores em g/kg.';
    }
  }

  private validarPublicacao(plano: Plano): string {
    const inicio = plano.planoAnteriorId ? plano.inicioEdicao : plano.vigenciaInicio;
    if (plano.planoAnteriorId && inicio && (!plano.vigenciaFim || plano.vigenciaFim < inicio)) return 'Edite o rascunho e informe uma data final válida para a nova vigência.';
    if (!inicio || !plano.vigenciaFim) return 'Informe as datas de início e fim da vigência antes de publicar.';
    if (plano.vigenciaFim < inicio) return 'O fim da vigência deve ser igual ou posterior ao início.';
    if (inicio < this.dataAtualNaClinica()) return 'Defina o início da vigência para hoje ou uma data futura.';
    if (plano.refeicoes.length === 0 || plano.refeicoes.some(refeicao => refeicao.itens.length === 0)) {
      return 'A publicação exige ao menos uma refeição, e todas as refeições precisam ter alimentos.';
    }
    if (plano.refeicoes.some(refeicao => refeicao.itens.some(item => !item.alimento.disponivelParaPrescricao))) {
      return 'A publicação exige alimentos com dados nutricionais calculáveis.';
    }
    return '';
  }

  private payload(): PlanoRequest {
    const metas = this.form.metas;
    const camposMeta = metas.metodo === 'PERCENTUAL'
      ? [metas.kcal, metas.percentualProteinas, metas.percentualCarboidratos, metas.percentualGorduras]
      : [metas.kcal, metas.proteinasGKg, metas.carboidratosGKg];
    const metasPreenchidas = camposMeta
      .every(valor => this.textoNumerico(valor).trim() !== '');
    const calculadas = this.metasCalculadas;
    const percentuais = this.percentuaisCalculados;
    return {
      titulo: this.form.titulo.trim(),
      orientacoes: this.form.orientacoes.trim() || null,
      vigenciaInicio: this.form.vigenciaInicio || null,
      vigenciaFim: this.form.vigenciaFim || null,
      metas: metasPreenchidas && calculadas ? calculadas : null,
      percentuais: metasPreenchidas && percentuais ? percentuais : null,
      ...(this.planoEmEdicaoId === null ? {} : { versao: this.planoSelecionado?.versao }),
      refeicoes: this.form.refeicoes.map(refeicao => ({
        diaSemana: refeicao.diaSemana ?? null,
        nome: refeicao.nome.trim(),
        horario: refeicao.horario,
        itens: refeicao.itens.map(item => ({
          alimentoId: item.alimento!.id,
          quantidadeGramas: this.numero(item.quantidadeGramas) ?? 0,
          substitutos: item.substitutos.map(substituto => ({
            alimentoId: substituto.alimento!.id,
            quantidadeGramas: this.numero(substituto.quantidadeGramas) ?? 0
          }))
        }))
      }))
    };
  }

  private novoFormulario(): PlanoEdicao {
    return {
      titulo: '', orientacoes: '', vigenciaInicio: '', vigenciaFim: '',
      metas: { metodo: 'PERCENTUAL', kcal: '', percentualProteinas: '', percentualCarboidratos: '',
        percentualGorduras: '', proteinasGKg: '', carboidratosGKg: '' },
      refeicoes: []
    };
  }

  private formularioDoPlano(plano: Plano): PlanoEdicao {
    return {
      titulo: plano.titulo,
      orientacoes: plano.orientacoes ?? '',
      vigenciaInicio: plano.vigenciaInicio ?? '',
      vigenciaFim: plano.vigenciaFim ?? '',
      metas: plano.metas ? {
        metodo: 'PERCENTUAL',
        kcal: String(plano.metas.kcal),
        percentualProteinas: String(plano.percentuais?.proteinas ?? this.percentualDaMeta(plano.metas.proteinas, plano.metas.kcal, 4)),
        percentualCarboidratos: String(plano.percentuais?.carboidratos ?? this.percentualDaMeta(plano.metas.carboidratos, plano.metas.kcal, 4)),
        percentualGorduras: String(plano.percentuais?.gorduras ?? this.percentualDaMeta(plano.metas.gorduras, plano.metas.kcal, 9)),
        proteinasGKg: '', carboidratosGKg: ''
      } : { metodo: 'PERCENTUAL', kcal: '', percentualProteinas: '', percentualCarboidratos: '',
        percentualGorduras: '', proteinasGKg: '', carboidratosGKg: '' },
      refeicoes: plano.refeicoes.map(refeicao => ({
        chave: this.proximaChave(),
        diaSemana: refeicao.diaSemana ?? null,
        nome: refeicao.nome,
        horario: refeicao.horario.slice(0, 5),
        itens: refeicao.itens.map(item => ({
          chave: this.proximaChave(),
          alimento: { ...item.alimento },
          quantidadeGramas: String(item.quantidadeGramas),
          substitutos: (item.substitutos ?? []).map(substituto => ({
            chave: this.proximaChave(),
            alimento: substituto.alimento ? { ...substituto.alimento } : null,
            quantidadeGramas: String(substituto.quantidadeGramas)
          }))
        }))
      }))
    };
  }

  private percentualDaMeta(gramas: number, kcal: number, fator: number): number {
    return kcal > 0 ? Number((gramas * fator / kcal * 100).toFixed(2)) : 0;
  }

  private fatorAtividadeSugerido(respostas: Answers): number | null {
    if (respostas['physicalActivity'] === 'Não') return 1.2;
    if (respostas['physicalActivity'] !== 'Sim') return null;
    const frequencia = String(respostas['weeklyFrequency'] ?? '').trim();
    const intensidade = String(respostas['intensity'] ?? '').trim();
    if (!frequencia || !intensidade) return null;
    if (frequencia === 'Diariamente' && ['Intensa', 'Muito intensa'].includes(intensidade)) return 1.9;
    if (frequencia === 'Diariamente' || frequencia === '4 a 5 vezes por semana') return 1.725;
    if (frequencia === '3 vezes por semana' || intensidade === 'Moderada') return 1.55;
    return 1.375;
  }

  private idadeAtual(dataNascimento: string | undefined): number | null {
    if (!dataNascimento || !/^\d{4}-\d{2}-\d{2}/.test(dataNascimento)) return null;
    const nascimento = dataNascimento.slice(0, 10).split('-').map(Number);
    const hoje = new Date();
    let idade = hoje.getFullYear() - nascimento[0];
    if (hoje.getMonth() + 1 < nascimento[1]
      || (hoje.getMonth() + 1 === nascimento[1] && hoje.getDate() < nascimento[2])) idade--;
    return idade;
  }

  private assinatura(): string {
    return JSON.stringify(this.form);
  }

  private executarComDescarte(acao: () => void): void {
    if (this.salvando) return;
    if (!this.alterado) {
      acao();
      return;
    }
    this.acaoAposDescarte = acao;
    this.modalDescartarAlteracoes = true;
  }

  private pedirConfirmacaoDestrutiva(
      titulo: string, descricao: string, confirmar: string, acao: () => void): void {
    this.confirmacaoDestrutiva = { titulo, descricao, confirmar, acao };
  }

  private atualizarPlanoNaLista(plano: Plano): void {
    this.planos = [plano, ...this.planos.filter(item => item.id !== plano.id)].sort((a, b) => b.id - a.id);
  }

  private somar(a: Nutrientes, b: Nutrientes): Nutrientes {
    return {
      kcal: a.kcal + b.kcal,
      proteinas: a.proteinas + b.proteinas,
      carboidratos: a.carboidratos + b.carboidratos,
      gorduras: a.gorduras + b.gorduras,
      fibras: a.fibras === null || b.fibras === null ? null : a.fibras + b.fibras
    };
  }

  private numero(valor: CampoNumericoEdicao): number | null {
    const texto = this.textoNumerico(valor).trim().replace(',', '.');
    if (!texto) return null;
    const numero = Number(texto);
    return Number.isFinite(numero) ? numero : null;
  }

  private temNoMaximoDuasCasas(valor: CampoNumericoEdicao): boolean {
    const texto = this.textoNumerico(valor).trim().replace(',', '.');
    return /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(texto);
  }

  private textoNumerico(valor: CampoNumericoEdicao): string {
    return valor === null ? '' : String(valor);
  }

  private proximaChave(): number {
    this.chaveAtual += 1;
    return this.chaveAtual;
  }

  private limparMensagens(): void {
    this.erro = '';
    this.errors = {};
    this.macroAutopreenchido = null;
  }
}

export const dietaPendenteGuard: CanDeactivateFn<DietaComponent> = component => component.podeSair();
