import { inject } from '@angular/core';
import { ActivatedRoute, ActivatedRouteSnapshot, BaseRouteReuseStrategy, ResolveFn } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Paciente } from '../../core/models/paciente.models';
import { PacientesService } from '../../core/services/pacientes.service';

const chaveFicha = 'pacienteDaFicha';

export const resolverPacienteDaFicha: ResolveFn<Paciente | null> = rota =>
  inject(PacientesService).buscarPorId(Number(rota.paramMap.get('id'))).pipe(catchError(() => of(null)));

export function rotaDaFicha(rota: ActivatedRoute): ActivatedRoute {
  return rota.parent?.routeConfig?.resolve?.[chaveFicha] ? rota.parent : rota;
}

export function pacienteDaFicha(rota: ActivatedRoute): Paciente | null {
  return rotaDaFicha(rota).snapshot.data?.[chaveFicha] ?? null;
}

export class ReutilizacaoFichaPaciente extends BaseRouteReuseStrategy {
  override shouldReuseRoute(futura: ActivatedRouteSnapshot, atual: ActivatedRouteSnapshot): boolean {
    if (!super.shouldReuseRoute(futura, atual)) return false;

    const idDaFicha = (rota: ActivatedRouteSnapshot) => rota.pathFromRoot
      .find(trecho => trecho.routeConfig?.resolve?.[chaveFicha])?.paramMap.get('id');
    return idDaFicha(futura) === idDaFicha(atual);
  }
}
