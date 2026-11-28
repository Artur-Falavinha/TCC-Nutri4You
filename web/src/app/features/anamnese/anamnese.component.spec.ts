import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { PacientesService } from '../../core/services/pacientes.service';
import { AnamneseComponent } from './anamnese.component';
import { AnamneseService } from './anamnese.service';
import { Anamnese, AnamneseField } from './anamnese.models';

describe('AnamneseComponent', () => {
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<AnamneseComponent>;
  let component: AnamneseComponent;
  let api: jasmine.SpyObj<AnamneseService>;
  const auth = {
    authenticated: false,
    logout: jasmine.createSpy('logout'),
    fetchMe: () => of({ nome: 'Nutri Teste', perfil: 'NUTRICIONISTA' })
  };
  const patient = { id: 10, nome: 'Paciente Teste', email: 'test@example.test', sexo: 'Feminino', dataNascimento: '1995-03-12', telefone: null };
  const empty: Anamnese = { paciente: patient, versao: null, status: 'NAO_INICIADA', respostas: {}, preenchimentoAnterior: null, observacoesNutricionista: null, finalizadaEm: null, atualizadaEm: null };
  const field = (key: string, extra: Partial<AnamneseField> = {}): AnamneseField => ({
    key, label: key, section: 'Teste', type: 'text', required: true, maxLength: 80,
    min: null, max: null, step: null, pattern: null, options: null, exclusive: null,
    when: null, image: null, imageAlt: null, ...extra
  });

  beforeEach(async () => {
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['sucesso', 'erro']);
    auth.authenticated = false;
    api = jasmine.createSpyObj('AnamneseService', ['fields', 'patients', 'user', 'get', 'save']);
    await TestBed.configureTestingModule({
      imports: [AnamneseComponent],
      providers: [
        { provide: ToastService, useValue: toast },
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: AnamneseService, useValue: api },
        { provide: PacientesService, useValue: { carregarFoto: () => of(null) } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(AnamneseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    auth.authenticated = true;
    component.data = structuredClone(empty);
    component.patients = [patient];
    component.patientId = patient.id;
    component.fields = [field('profession')];
    component.sections = ['Teste'];
    api.save.and.returnValue(of({ ...empty, versao: 0, status: 'FINALIZADA' }));
    fixture.detectChanges();
  });

  function form(): HTMLFormElement {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.anamnese-form') as HTMLFormElement;
  }

  it('keeps clinical fields hidden until creation starts and identification disabled', () => {
    expect(fixture.nativeElement.querySelector('.anamnese-form')).toBeNull();
    component.startEditing();
    expect(form().querySelector('input[readonly]')).not.toBeNull();
    expect(form().querySelector('#profession')).not.toBeNull();
  });

  it('cancels local edits without overwriting the saved draft', async () => {
    component.data = { ...empty, versao: 2, preenchimentoAnterior: { profession: 'Professor' } };
    component.startEditing();
    component.change(component.fields[0], 'Outra profissão');
    const primeira = component.cancel();
    component.responderConfirmacao(false);
    await primeira;
    expect(component.editing).toBeTrue();
    const segunda = component.cancel();
    component.responderConfirmacao(true);
    await segunda;
    expect(component.editing).toBeFalse();
    expect(component.data.preenchimentoAnterior?.['profession']).toBe('Professor');
    expect(api.save).not.toHaveBeenCalled();
    component.startEditing();
    expect(component.answers['profession']).toBe('Professor');
  });

  it('salva uma anamnese incompleta com uma única ação explícita', async () => {
    component.startEditing();
    component.change(component.fields[0], 'Professor');
    expect(api.save).not.toHaveBeenCalled();
    const formulario = form();
    expect(formulario.textContent).toContain('Salvar anamnese');
    expect(formulario.textContent).not.toContain('Salvar rascunho');
    await component.save(formulario);
    expect(api.save).toHaveBeenCalledOnceWith(patient.id, null, { profession: 'Professor' }, undefined);
    expect(component.editing).toBeFalse();
  });

  for (const { campo, valorSalvo, rotulo } of [
    { campo: 'urineColor', valorSalvo: '6 - Severamente Desidratado', rotulo: '6 - Âmbar escuro' },
    { campo: 'bristol', valorSalvo: 'Tipo 5 - Pedaços suaves com bordas bem definidas', rotulo: 'Tipo 5 - Pedaços macios' }
  ]) {
    it(`exibe o novo rótulo de ${campo} e salva o valor legado do rascunho`, async () => {
      component.fields = [field(campo, { type: 'select', options: [valorSalvo] })];
      const respostas = { [campo]: valorSalvo };
      const legado: Anamnese = { ...empty, versao: 2, preenchimentoAnterior: respostas };
      component.data = legado;

      component.startEditing();
      const formulario = form();
      await fixture.whenStable();
      fixture.detectChanges();
      const select = formulario.querySelector<HTMLSelectElement>(`#${campo}`)!;

      expect(select.value).toBe(valorSalvo);
      expect(select.selectedOptions[0]?.textContent?.trim()).toBe(rotulo);
      expect(component.dirty).toBeFalse();
      await component.save(formulario);
      expect(api.save).toHaveBeenCalledWith(patient.id, 2, {}, undefined);
    });
  }

  it('envia null para uma resposta apagada e omite as respostas intactas', async () => {
    component.data = { ...empty, versao: 5, respostas: { profession: 'Professor', height: 1.8 } };
    component.startEditing();
    component.change(component.fields[0], '   ');
    await component.save(form());
    expect(api.save).toHaveBeenCalledWith(patient.id, 5, { profession: null }, undefined);
  });

  it('clears nested inactive answers and their validation errors', () => {
    component.fields = [
      field('recentExams', { type: 'select', options: ['Sim', 'Não'] }),
      field('exam', { when: { key: 'recentExams', values: ['Sim'] } }),
      field('examOther', { when: { key: 'exam', values: ['Outro'] } })
    ];
    component.answers = { recentExams: 'Sim', exam: 'Outro', examOther: 'Exame anterior' };
    component.errors['examOther'] = 'Campo obrigatório.';
    component.change(component.fields[0], 'Não');
    expect(component.answers).toEqual({ recentExams: 'Não' });
    expect(component.visible(component.fields[2])).toBeFalse();
    expect(component.errors['examOther']).toBeUndefined();
  });

  it('keeps edits available after network failure and shows the error', async () => {
    api.save.and.returnValue(throwError(() => ({ status: 0 })));
    component.startEditing();
    component.answers['profession'] = 'Analista';
    await component.save(form());
    expect(component.editing).toBeTrue();
    expect(component.answers['profession']).toBe('Analista');
    expect(component.saving).toBeFalse();
    expect(toast.erro).toHaveBeenCalledWith(jasmine.stringContaining('conectar'));
  });

  it('stops further saves on a version conflict', async () => {
    api.save.and.returnValue(throwError(() => ({ status: 409, message: 'Conflito' })));
    component.startEditing();
    await component.save(form());
    await component.save(form());
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(component.conflict).toBeTrue();
    expect(component.editing).toBeTrue();
  });

  it('does not silently answer a scale before the user selects its value', async () => {
    component.fields = [field('emotionalHunger', { type: 'range', min: 1, max: 10, step: 1 })];
    component.startEditing();
    expect(component.answers['emotionalHunger']).toBeUndefined();
    await component.save(form());
    expect(component.errors['emotionalHunger']).toBeUndefined();
    expect(api.save).toHaveBeenCalledWith(patient.id, null, {}, undefined);
  });

  it('records a scale only after the user moves it', async () => {
    const scale = field('emotionalHunger', { type: 'range', min: 1, max: 10, step: 1 });
    component.fields = [scale];
    component.startEditing();
    component.selectScale(scale, 7);
    expect(component.answers['emotionalHunger']).toBe(7);
    await component.save(form());
    expect(component.errors['emotionalHunger']).toBeUndefined();
    expect(api.save).toHaveBeenCalled();
  });

  it('normaliza a opção recuperada e salva seleções válidas pelo checkbox real', async () => {
    const objetivo = 'Melhorar saúde geral / disposição e hábitos alimentares';
    component.fields = [field('objectives', {
      type: 'checkbox', options: ['Perder peso', 'Ganhar massa muscular', objetivo]
    })];
    component.data = { ...empty, versao: 2, preenchimentoAnterior: {
      objectives: [objetivo.normalize('NFD') + ' ']
    } };
    component.startEditing();
    const formulario = form();
    await fixture.whenStable();
    fixture.detectChanges();
    const checkboxes = formulario.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes[2].checked).toBeTrue();

    checkboxes[0].click();
    checkboxes[1].click();
    checkboxes[1].click();
    checkboxes[1].click();
    expect(component.answers['objectives']).toEqual([objetivo, 'Perder peso', 'Ganhar massa muscular']);

    await component.save(formulario);
    expect(api.save).toHaveBeenCalledWith(patient.id, 2,
      { objectives: [objetivo, 'Perder peso', 'Ganhar massa muscular'] }, undefined);
  });

  it('bloqueia caracteres e colagem inválida em refeições, aceita inteiro e mantém decimais no peso', async () => {
    component.fields = [
      field('mealsPerDay', { type: 'number', min: 1, max: 20, step: 1 }),
      field('weight', { type: 'number', min: 1, max: 500, step: 0.01 })
    ];
    component.startEditing();
    const formulario = form();
    const refeicoes = formulario.querySelector<HTMLInputElement>('#mealsPerDay')!;
    const peso = formulario.querySelector<HTMLInputElement>('#weight')!;
    expect(refeicoes.type).toBe('text');
    expect(peso.type).toBe('number');

    const letra = new InputEvent('beforeinput', { data: 'e', cancelable: true });
    refeicoes.dispatchEvent(letra);
    expect(letra.defaultPrevented).toBeTrue();
    const texto = new DataTransfer();
    texto.setData('text', '1e1');
    const colagem = new ClipboardEvent('paste', { clipboardData: texto, cancelable: true });
    refeicoes.dispatchEvent(colagem);
    expect(colagem.defaultPrevented).toBeTrue();
    expect(refeicoes.value).toBe('');

    await component.save(formulario);
    expect(api.save).not.toHaveBeenCalled();
    expect(component.errors['mealsPerDay']).toContain('Digite apenas números inteiros');

    refeicoes.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    expect(component.errors['mealsPerDay']).toBeUndefined();

    refeicoes.value = '1';
    refeicoes.dispatchEvent(new Event('input'));
    refeicoes.setSelectionRange(1, 1);
    refeicoes.dispatchEvent(new InputEvent('beforeinput', { data: 'e', cancelable: true }));
    const segundoDigito = new InputEvent('beforeinput', { data: '1', cancelable: true });
    refeicoes.dispatchEvent(segundoDigito);
    expect(segundoDigito.defaultPrevented).toBeTrue();

    refeicoes.value = '21';
    refeicoes.dispatchEvent(new Event('input'));
    await component.save(formulario);
    expect(api.save).not.toHaveBeenCalled();
    expect(component.errors['mealsPerDay']).toContain('1 e 20');

    refeicoes.value = '4';
    refeicoes.dispatchEvent(new Event('input'));
    await component.save(formulario);
    expect(api.save).toHaveBeenCalledOnceWith(patient.id, null, { mealsPerDay: 4 }, undefined);
  });

  it('considera observações no descarte e salva quebras de linha junto com as respostas', async () => {
    const texto = 'Primeira linha\nSegunda linha';
    const salvo: Anamnese = { ...empty, status: 'FINALIZADA', finalizadaEm: '2026-11-28T12:00:00Z',
      observacoesNutricionista: texto };
    api.save.and.returnValue(of(salvo));
    component.startEditing();
    component.alterarObservacoes(texto);
    const cancelar = component.cancel();
    expect(component.confirmacao).not.toBeNull();
    component.responderConfirmacao(false);
    await cancelar;
    expect(component.observacoes).toBe(texto);
    expect(api.save).not.toHaveBeenCalled();

    await component.save(form());
    expect(api.save).toHaveBeenCalledOnceWith(patient.id, null, {}, texto);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.observacoes-texto').textContent).toBe(texto);
  });

  it('makes the none diagnosis option exclusive', () => {
    const diagnosis = field('diagnoses', { type: 'checkbox', options: ['Nenhum', 'Diabetes'], exclusive: 'Nenhum' });
    component.answers['diagnoses'] = ['Diabetes'];
    component.toggleValue(diagnosis, 'Nenhum', true);
    expect(component.answers['diagnoses']).toEqual(['Nenhum']);
    component.toggleValue(diagnosis, 'Diabetes', true);
    expect(component.answers['diagnoses']).toEqual(['Diabetes']);
  });
});
