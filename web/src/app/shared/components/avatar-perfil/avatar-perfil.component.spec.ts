import { TestBed } from '@angular/core/testing';
import { AvatarPerfilComponent } from './avatar-perfil.component';

describe('AvatarPerfilComponent', () => {
  it('mostra o ícone padrão sem foto e exibe a imagem quando ela é adicionada', () => {
    const fixture = TestBed.createComponent(AvatarPerfilComponent);
    const avatar: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();

    expect(avatar.querySelector('.ph-user')).not.toBeNull();
    expect(avatar.querySelector('img')).toBeNull();

    const foto = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
    fixture.componentRef.setInput('url', foto);
    fixture.detectChanges();

    expect(avatar.querySelector('img')?.getAttribute('src')).toBe(foto);
    expect(avatar.querySelector('.ph-user')).toBeNull();

    fixture.componentRef.setInput('url', null);
    fixture.detectChanges();

    expect(avatar.querySelector('.ph-user')).not.toBeNull();
    expect(avatar.querySelector('img')).toBeNull();
  });
});
