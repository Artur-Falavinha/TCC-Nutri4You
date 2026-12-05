import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from './api.service';
import { PacientesService } from './pacientes.service';
import { Paciente } from '../models/paciente.models';
import { RelacaoPacienteModalComponent } from '../../features/pacientes/components/relacao-paciente-modal/relacao-paciente-modal.component';

describe('Resultado da solicitação de vínculo', () => {
  for (const mensagem of [
    'Já existe vínculo ativo com este paciente.',
    'Solicitação enviada. Aguarde o aceite do paciente.'
  ]) {
    it(`preserva o resultado da API até o evento do modal: ${mensagem}`, () => {
      const api = jasmine.createSpyObj<ApiService>('ApiService', ['post']);
      api.post.and.returnValue(of({mensagem}));
      TestBed.configureTestingModule({providers:[PacientesService,{provide:ApiService,useValue:api}]});
      const modal = TestBed.runInInjectionContext(()=>new RelacaoPacienteModalComponent());
      modal.paciente = {id:7,nome:'Paciente fictício'} as Paciente;
      modal.acao = 'vincular';
      const emitido = jasmine.createSpy('concluido');
      modal.concluido.subscribe(emitido);
      modal.onConfirmar();
      expect(emitido).toHaveBeenCalledOnceWith(mensagem);
      expect(api.post).toHaveBeenCalledOnceWith('/gestao-pacientes/7/vincular', {});
      expect(modal.loading).toBeFalse();
    });
  }
});
