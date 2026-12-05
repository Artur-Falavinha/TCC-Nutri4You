import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { NotificacoesService } from './notificacoes.service';

describe('NotificacoesService — falhas por categoria', () => {
  let falhaExames: boolean;
  let falhaTotal: boolean;
  let service: NotificacoesService;
  beforeEach(() => {
    falhaExames = true;
    falhaTotal = false;
    TestBed.configureTestingModule({providers:[{provide:ApiService,useValue:{get:(rota:string) => {
      if (falhaTotal || (falhaExames && rota.endsWith('/exames'))) return throwError(() => new Error('Falha temporária'));
      return of(rota.endsWith('/notificacoes') ? [{id:1}] : []);
    }}}]});
    service = TestBed.inject(NotificacoesService);
  });

  it('mostra consultas mesmo se exames falharem e preserva os exames anteriores', () => {
    const anterior = {consultas:[],vinculos:[],respostasVinculos:[],resultados:[{
      id:2,pacienteId:1,pacienteNome:'Paciente',atendimentoId:null,exameNome:'Hemograma',criadaEm:'2026-12-02T10:00:00Z'
    }]};
    service.listarPendentes(anterior).subscribe(dados => {
      expect(dados.consultas.length).toBe(1);
      expect(dados.resultados).toEqual(anterior.resultados);
      expect(dados.falhas).toEqual(['exames']);
    });
  });

  it('avisa sobre falha total na primeira carga', () => {
    falhaTotal = true;
    service.listarPendentes().subscribe({next:()=>fail('A carga deveria falhar'),error:erro=>expect(erro.message).toBe('Falha temporária')});
  });

  it('retira o aviso quando a categoria volta a responder', () => {
    falhaExames = false;
    service.listarPendentes().subscribe(dados => expect(dados.falhas).toEqual([]));
  });
});
