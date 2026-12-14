import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { ApiErrorResponse } from '../../core/models/api-response.model';
import { EstadoVazioComponent } from '../../shared/components/estado-vazio/estado-vazio.component';
import { UiButtonComponent } from '../../shared/components/ui-button/ui-button.component';
import { UiCheckboxComponent } from '../../shared/components/ui-checkbox/ui-checkbox.component';
import { UiSelectComponent, UiSelectOption } from '../../shared/components/ui-select/ui-select.component';
import { TituloPacienteComponent } from '../../shared/components/avatar-paciente/titulo-paciente.component';
import { AnamneseService } from './anamnese.service';
import { Anamnese, AnamneseField, Answers, Answer, Patient } from './anamnese.models';
import { rotuloOpcaoAnamnese } from './anamnese-rotulos';
import { DialogoConfirmacaoComponent } from '../../shared/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { rotaDaFicha } from '../pacientes/ficha-paciente.routes';

const ERRO_ENTRADA_REFEICOES = 'Digite apenas números inteiros. Corrija ou limpe o campo.';

@Component({
  selector: 'app-anamnese',
  standalone: true,
  imports: [FormsModule, DatePipe, EstadoVazioComponent, UiButtonComponent, UiCheckboxComponent, UiSelectComponent,
    TituloPacienteComponent, DialogoConfirmacaoComponent],
  templateUrl: './anamnese.component.html',
  styleUrl: './anamnese.component.css'
})
export class AnamneseComponent implements OnInit {
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);
  private readonly api = inject(AnamneseService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  fields: AnamneseField[] = [];
  sections: string[] = [];
  patients: Patient[] = [];
  data: Anamnese | null = null;
  answers: Answers = {};
  errors: Record<string, string> = {};
  patientId: number | null = null;
  hasRoutePatient = false;
  loading = false;
  saving = false;
  editing = false;
  error = '';
  conflict = false;
  private original: Answers = {};
  private entradaRefeicoesRejeitada = false;
  observacoes = '';
  private observacoesOriginais = '';
  readonly limiteObservacoes = 5000;
  confirmacao: { titulo: string; descricao: string; confirmar: string } | null = null;
  private resolverConfirmacao: ((valor: boolean) => void) | null = null;

  ngOnInit(): void {
    if (this.auth.authenticated) void this.initialize();
    rotaDaFicha(this.route).paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('id'));
      this.hasRoutePatient = Number.isSafeInteger(id) && id > 0;
      if (this.fields.length && this.auth.authenticated && id > 0 && id !== this.patientId) {
        void this.loadPatient(id);
      }
    });
  }

  async initialize(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const result = await firstValueFrom(forkJoin({
        fields: this.api.fields(), patients: this.api.patients()
      }));
      this.fields = result.fields;
      this.sections = [...new Set(this.fields.map(f => f.section))];
      this.patients = result.patients;
      const routeId = rotaDaFicha(this.route).snapshot.paramMap.get('id') ?? this.route.snapshot.queryParamMap.get('pacienteId');
      if (routeId) {
        const id = Number(routeId);
        if (!Number.isSafeInteger(id) || id < 1) throw new Error('Paciente inválido.');
        await this.loadPatient(id);
      }
    } catch (error) { this.handleError(error); }
    finally { this.loading = false; }
  }

  async selectPatient(id: number): Promise<void> {
    if (!await this.canLeave()) return;
    if (id > 0) {
      await this.loadPatient(id);
      await this.router.navigate(['/pacientes', id, 'anamnese'], { replaceUrl: true });
    }
  }

  async loadPatient(id: number): Promise<void> {
    this.loading = true;
    this.error = '';
    this.data = null;
    this.editing = false;
    this.patientId = id;
    try { this.data = await firstValueFrom(this.api.get(id)); this.conflict = false; }
    catch (error) { this.handleError(error); }
    finally { this.loading = false; }
  }

  startEditing(): void {
    if (!this.data) return;
    this.answers = structuredClone({ ...this.data.respostas, ...this.data.preenchimentoAnterior });
    for (const field of this.fields) {
      const valor = this.answers[field.key];
      if (field.type === 'checkbox' && Array.isArray(valor)) {
        const options = field.options ?? [];
        this.answers[field.key] = [...new Set(valor.map(item =>
          options.find(option => option.trim().normalize() === item.trim().normalize()) ?? item))];
      }
    }
    this.original = structuredClone(this.answers);
    this.observacoes = this.data.observacoesNutricionista ?? '';
    this.observacoesOriginais = this.observacoes;
    this.errors = {};
    this.error = '';
    this.entradaRefeicoesRejeitada = false;
    this.editing = true;
  }

  reabrirSecao(): Promise<void> { return this.cancel(); }

  async cancel(): Promise<void> {
    if (!await this.canLeave()) return;
    this.answers = {};
    this.observacoes = '';
    this.editing = false;
    this.errors = {};
    this.error = '';
    this.conflict = false;
  }

  get dirty(): boolean {
    return this.editing && (this.observacoes !== this.observacoesOriginais
      || Object.keys(this.alteracoesRespostas()).length > 0);
  }

  private alteracoesRespostas(): Answers {
    const alteracoes: Answers = {};
    const campos = new Set([...Object.keys(this.original), ...Object.keys(this.answers)]);
    for (const campo of campos) {
      const valor = this.respostaOuNulo(this.answers[campo]);
      if (JSON.stringify(valor) !== JSON.stringify(this.respostaOuNulo(this.original[campo]))) {
        alteracoes[campo] = valor;
      }
    }
    return alteracoes;
  }

  private respostaOuNulo(valor: Answer | undefined): Answer {
    if (typeof valor === 'string' && !valor.trim() || Array.isArray(valor) && !valor.length) return null;
    return valor ?? null;
  }
  canLeave(): boolean | Promise<boolean> {
    if (this.saving) return false;
    if (!this.dirty) return true;
    return this.confirmar('Descartar alterações?', 'As alterações não salvas da anamnese serão descartadas.', 'Descartar alterações');
  }

  private confirmar(titulo: string, descricao: string, confirmar: string): Promise<boolean> {
    if (this.resolverConfirmacao) return Promise.resolve(false);
    this.confirmacao = { titulo, descricao, confirmar };
    return new Promise(resolve => { this.resolverConfirmacao = resolve; });
  }

  responderConfirmacao(valor: boolean): void {
    const resolver = this.resolverConfirmacao;
    this.resolverConfirmacao = null;
    this.confirmacao = null;
    resolver?.(valor);
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty || this.saving) { event.preventDefault(); event.returnValue = ''; }
  }

  fieldsFor(section: string): AnamneseField[] { return this.fields.filter(f => f.section === section); }

  selectOptions(field: AnamneseField): UiSelectOption[] {
    return [{ label: 'Não informado', value: '' },
      ...(field.options ?? []).map(valor => ({ label: rotuloOpcaoAnamnese(field.key, valor), value: valor }))];
  }

  get patientOptions(): UiSelectOption[] {
    return this.patients.map(patient => ({ label: patient.nome, value: String(patient.id) }));
  }

  visible(field: AnamneseField, answers: Answers = this.answers): boolean {
    if (!field.when) return true;
    const parent = this.fields.find(f => f.key === field.when?.key);
    if (!parent || !this.visible(parent, answers)) return false;
    const answer = answers[parent.key];
    return Array.isArray(answer)
      ? answer.some(value => field.when?.values.includes(value))
      : field.when.values.includes(String(answer ?? ''));
  }

  change(field: AnamneseField, value: Answer): void {
    this.answers[field.key] = value;
    delete this.errors[field.key];
    for (const dependent of this.fields) {
      if (!this.visible(dependent)) {
        delete this.answers[dependent.key];
        delete this.errors[dependent.key];
      }
    }
  }

  checked(key: string, option: string): boolean {
    const value = this.answers[key];
    return Array.isArray(value) && value.includes(option);
  }

  checkboxOptions(field: AnamneseField): string[] {
    const respostas = this.answers[field.key];
    return [...new Set([...(field.options ?? []), ...(Array.isArray(respostas) ? respostas : [])])];
  }

  toggleValue(field: AnamneseField, option: string, checked: boolean): void {
    const value = this.answers[field.key];
    let options = Array.isArray(value) ? [...new Set(value)] : [];
    if (!checked) options = options.filter(item => item !== option);
    else if (option === field.exclusive) options = [option];
    else options = [...options.filter(item => item !== field.exclusive && item !== option), option];
    this.change(field, options);
  }

  filtrarEntradaRefeicoes(campo: AnamneseField, evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const texto = evento instanceof ClipboardEvent ? evento.clipboardData?.getData('text')
      : evento instanceof InputEvent ? evento.data : null;
    const substituiValor = input.selectionStart === 0 && input.selectionEnd === input.value.length;
    if (texto && (/[^0-9]/.test(texto) || (this.entradaRefeicoesRejeitada && !substituiValor))) {
      evento.preventDefault();
      this.entradaRefeicoesRejeitada = true;
      this.errors[campo.key] = ERRO_ENTRADA_REFEICOES;
    }
  }

  limparErroRefeicoesSeVazio(campo: AnamneseField, evento: Event): void {
    if (!this.entradaRefeicoesRejeitada || (evento.target as HTMLInputElement).value !== '') return;
    this.entradaRefeicoesRejeitada = false;
    this.change(campo, null);
  }

  atualizarRefeicoes(campo: AnamneseField, evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const texto = input.value;
    if (/[^0-9]/.test(texto)) {
      input.value = String(this.answers[campo.key] ?? '');
      this.entradaRefeicoesRejeitada = true;
      this.errors[campo.key] = ERRO_ENTRADA_REFEICOES;
      return;
    }
    this.entradaRefeicoesRejeitada = false;
    this.change(campo, texto === '' ? null : Number(texto));
  }

  alterarObservacoes(valor: string): void {
    this.observacoes = valor;
    delete this.errors['observacoesNutricionista'];
  }

  phoneInput(field: AnamneseField, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 11);
    const localLength = digits.length > 10 ? 5 : 4;
    let formatted = digits.length > 2 ? `(${digits.slice(0, 2)}) ${digits.slice(2)}` : digits;
    if (digits.length > 2 + localLength)
      formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 2 + localLength)}-${digits.slice(2 + localLength)}`;
    input.value = formatted;
    this.change(field, formatted);
  }

  scaleSteps(field: AnamneseField): number[] {
    const min = Number(field.min ?? 1);
    const max = Number(field.max ?? 10);
    const step = Number(field.step ?? 1) || 1;
    const values: number[] = [];
    for (let value = min; value <= max; value += step) values.push(value);
    return values;
  }

  selectScale(field: AnamneseField, value: number): void {
    this.change(field, this.answers[field.key] === value ? null : value);
  }

  display(campo: string, valor: Answer | undefined): string {
    if (Array.isArray(valor)) return valor.length ? valor.join(', ') : 'Não informado';
    if (typeof valor === 'number') return new Intl.NumberFormat('pt-BR').format(valor);
    return valor ? rotuloOpcaoAnamnese(campo, valor) : 'Não informado';
  }

  async save(form: HTMLFormElement): Promise<void> {
    if (!this.data || this.saving || this.conflict) return;
    this.errors = {};
    this.error = '';
    const campo = this.fields.find(field => field.key === 'mealsPerDay');
    const refeicoes = this.respostaOuNulo(this.answers['mealsPerDay']);
    if (campo && this.entradaRefeicoesRejeitada) {
      this.errors[campo.key] = ERRO_ENTRADA_REFEICOES;
    } else if (campo && refeicoes !== null
      && (typeof refeicoes !== 'number' || !Number.isInteger(refeicoes)
        || (campo.min !== null && refeicoes < campo.min) || (campo.max !== null && refeicoes > campo.max))) {
      this.errors[campo.key] = `Informe um número inteiro entre ${campo.min} e ${campo.max}.`;
    }
    if (this.observacoes.length > this.limiteObservacoes) {
      this.errors['observacoesNutricionista'] = `Use até ${this.limiteObservacoes} caracteres.`;
    }
    if (Object.keys(this.errors).length) {
      this.focusError();
      return;
    }
    if (!form.reportValidity()) return;
    this.saving = true;
    try {
      const observacoes = this.observacoes === this.observacoesOriginais
        ? undefined : this.observacoes.trim() ? this.observacoes : null;
      this.data = await firstValueFrom(this.api.save(
        this.data.paciente.id, this.data.versao, this.alteracoesRespostas(), observacoes));
      this.editing = false;
      this.toast.sucesso('Anamnese salva.');
    } catch (error) {
      this.handleError(error, true);
      if (this.error) this.focusError();
    }
    finally { this.saving = false; }
  }

  async reload(): Promise<void> {
    if (this.patientId && await this.canLeave()) await this.loadPatient(this.patientId);
  }

  private focusError(): void {
    const key = Object.keys(this.errors)[0] ?? 'anamnese-error';
    setTimeout(() => document.getElementById(key)?.focus());
  }

  private handleError(error: unknown, temporario = false): void {
    const apiError = error as ApiErrorResponse;
    const mensagem = apiError.status === 0
      ? 'Não foi possível conectar à API. Tente novamente.'
      : apiError.message || 'Não foi possível concluir a operação.';
    this.errors = apiError.fields ?? {};
    this.conflict = apiError.status === 409;
    if (apiError.status === 401) {
      this.auth.logout();
      this.error = 'Sua sessão expirou. Entre novamente para continuar.';
    } else if (temporario && !this.conflict && !Object.keys(this.errors).length) {
      this.toast.erro(mensagem);
    } else {
      this.error = mensagem;
    }
  }
}
