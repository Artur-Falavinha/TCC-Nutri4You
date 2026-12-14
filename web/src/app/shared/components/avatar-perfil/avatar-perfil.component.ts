import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-avatar-perfil',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    @if (url(); as imagem) {
      <img [src]="imagem" alt="" />
    } @else {
      <i class="ph ph-user"></i>
    }
  `,
  styles: `
    :host {
      display: grid;
      width: var(--tamanho-avatar, 2rem);
      height: var(--tamanho-avatar, 2rem);
      flex: none;
      place-items: center;
      overflow: hidden;
      border-radius: 50%;
      background: var(--fundo-avatar, var(--color-surface-page));
      color: var(--color-brand-primary);
      font-size: calc(var(--tamanho-avatar, 2rem) / 2);
    }
    img { width: 100%; height: 100%; object-fit: cover; }
  `
})
export class AvatarPerfilComponent {
  readonly url = input<string | null>(null);
}
