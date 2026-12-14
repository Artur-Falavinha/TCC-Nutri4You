import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DataHoraClinicaPipe } from '../../pipes/data-hora-clinica.pipe';
import { DialogoConfirmacaoComponent } from '../dialogo-confirmacao/dialogo-confirmacao.component';

@Component({
  selector: 'app-dialogo-decisao-consulta',
  imports: [DataHoraClinicaPipe, DialogoConfirmacaoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let consulta = pedido();
    @let horario = (consulta.dataHora | dataHoraClinica);
    <app-dialogo-confirmacao
      [titulo]="aceitar() ? 'Confirmar horário?' : 'Recusar solicitação de consulta?'"
      [descricao]="consulta.pacienteNome + ' solicitou o horário de ' + horario + '. ' + consequencia()"
      [confirmar]="aceitar() ? 'Confirmar horário' : 'Recusar solicitação'"
      [icone]="aceitar() ? 'calendar-check' : 'calendar-x'"
      [destrutivo]="!aceitar()"
      [ocupado]="ocupado()"
      [rotuloOcupado]="aceitar() ? 'Confirmando…' : 'Recusando…'"
      [erro]="erro()"
      (fechar)="fechar.emit()"
      (confirmado)="confirmado.emit()" />
  `
})
export class DialogoDecisaoConsultaComponent {
  readonly pedido = input.required<{ pacienteNome: string; dataHora: string; avulsa: boolean }>();
  readonly aceitar = input.required<boolean>();
  readonly ocupado = input(false);
  readonly erro = input('');
  readonly fechar = output<void>();
  readonly confirmado = output<void>();

  protected readonly consequencia = computed(() => {
    if (!this.aceitar()) return 'A solicitação será recusada e o paciente será notificado.';
    if (!this.pedido().avulsa) return 'O horário será confirmado na agenda.';
    return 'A confirmação também ativa o vínculo com o paciente e encerra as dietas vigentes e futuras de outros profissionais. O paciente aguardará uma nova prescrição.';
  });
}
