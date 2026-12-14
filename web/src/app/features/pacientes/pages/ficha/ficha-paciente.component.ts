import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { Paciente } from '../../../../core/models/paciente.models';
import { TituloPacienteComponent } from '../../../../shared/components/avatar-paciente/titulo-paciente.component';
import { PatientTabsComponent } from '../../../../shared/components/patient-tabs/patient-tabs.component';

interface SecaoPaciente {
  vinculoEncerrado?: boolean;
  reabrirSecao?(): void | Promise<void>;
}

@Component({
  selector: 'app-ficha-paciente',
  imports: [RouterOutlet, TituloPacienteComponent, PatientTabsComponent],
  template: `
    @let paciente = secaoAtiva(conteudo)?.vinculoEncerrado ? null : pacienteAtual();
    <header class="page-header">
      <app-titulo-paciente [nome]="paciente?.nome ?? 'Paciente'" [pacienteId]="paciente?.id ?? null" />
      @if (paciente) {
        <app-patient-tabs [patientId]="paciente.id" (reabrir)="secaoAtiva(conteudo)?.reabrirSecao?.()" />
      }
    </header>
    <router-outlet #conteudo="outlet" />
  `,
  styles: `
    :host { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 100%; }
    .page-header { padding: var(--space-24) var(--space-40); border-bottom: var(--border-width-hairline) solid var(--color-border-default); }
    @media (max-width: 720px) {
      .page-header { padding-inline: var(--space-16); }
    }
  `
})
export class FichaPacienteComponent {
  protected readonly pacienteAtual = toSignal(inject(ActivatedRoute).data.pipe(
    map(dados => dados['pacienteDaFicha'] as Paciente | null)
  ), { initialValue: null });

  protected secaoAtiva(conteudo: RouterOutlet): SecaoPaciente | null {
    return conteudo.isActivated ? conteudo.component : null;
  }
}
