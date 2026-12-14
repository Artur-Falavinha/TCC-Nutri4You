import { ExamesComponent } from '../exames/exames.component';
import { Routes } from '@angular/router';

import { PacientesListaComponent } from './pages/lista/pacientes-lista.component';
import { DadosComponent } from '../clinico/dados/dados.component';
import { HistoricoComponent } from '../clinico/historico/historico.component';
import { ConsultasComponent, consultaPendenteGuard } from '../clinico/consultas/consultas.component';
import { DietaComponent, dietaPendenteGuard } from '../dieta/dieta.component';
import { AnamneseComponent } from '../anamnese/anamnese.component';
import { anamneseGuard } from '../anamnese/anamnese.guard';
import { resolverPacienteDaFicha } from './ficha-paciente.routes';
import { FichaPacienteComponent } from './pages/ficha/ficha-paciente.component';

export const PACIENTES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: PacientesListaComponent,
    title: 'Gestão de Pacientes — Nutri4You'
  },
  {
    path: ':id',
    component: FichaPacienteComponent,
    resolve: { pacienteDaFicha: resolverPacienteDaFicha },
    children: [
      { path: '', redirectTo: 'dados', pathMatch: 'full' },
      { path: 'plano-alimentar', redirectTo: 'dieta', pathMatch: 'full' },
      { path: 'medidas', redirectTo: 'consultas', pathMatch: 'full' },
      { path: 'exames', component: ExamesComponent, title: 'Exames — Nutri4You' },
      { path: 'dados', component: DadosComponent, title: 'Dados do paciente — Nutri4You' },
      { path: 'historico', component: HistoricoComponent, title: 'Histórico — Nutri4You' },
      { path: 'consultas', component: ConsultasComponent, title: 'Consultas — Nutri4You' },
      { path: 'consultas/nova', redirectTo: 'consultas', pathMatch: 'full' },
      {
        path: 'consultas/:consultaId',
        component: ConsultasComponent,
        data: { editor: true },
        canDeactivate: [consultaPendenteGuard],
        title: 'Consulta — Nutri4You'
      },
      { path: 'dieta', component: DietaComponent, canDeactivate: [dietaPendenteGuard], title: 'Dieta — Nutri4You' },
      { path: 'anamnese', component: AnamneseComponent, canDeactivate: [anamneseGuard], title: 'Anamnese | Nutri4You' }
    ]
  }
];
