import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Switch, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { toast } from '../../../components/feedback/toast';
import {
  atualizarPerfil,
  carregarPerfil,
  carregarLembretesConsulta,
  listarNutricionistas,
  salvarLembretesConsulta
} from '../../../core/perfil/perfil.service';
import { HomeScreen } from '../HomeScreen';

jest.mock('@react-navigation/native', () => ({
  CommonActions: { reset: jest.fn() },
  useFocusEffect: jest.fn((callback) => jest.requireActual('react').useEffect(callback, [callback]))
}));

jest.mock('../../../core/perfil/perfil.service', () => ({
  atualizarPerfil: jest.fn(),
  carregarPerfil: jest.fn(),
  carregarLembretesConsulta: jest.fn(),
  desvincularNutricionista: jest.fn(),
  listarNutricionistas: jest.fn(),
  salvarLembretesConsulta: jest.fn(),
  listarSolicitacoesVinculo: jest.fn().mockResolvedValue([])
}));

jest.mock('../../../core/auth/auth.service', () => ({ logout: jest.fn() }));
jest.mock('../../../components/feedback/toast', () => ({
  toast: { sucesso: jest.fn(), erro: jest.fn(), aviso: jest.fn(), informacao: jest.fn() }
}));
jest.mock('../../../components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('../../../components/navigation/SideMenu', () => ({ SideMenu: () => null }));

describe('HomeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (carregarPerfil as jest.Mock).mockResolvedValue({
      id: 1,
      nome: 'Paciente',
      email: 'paciente@example.com',
      telefone: null,
      sexo: null,
      dataNascimento: null
    });
    (listarNutricionistas as jest.Mock).mockResolvedValue([]);
    (atualizarPerfil as jest.Mock).mockResolvedValue({ nome: 'Paciente Atualizado' });
    jest.mocked(carregarLembretesConsulta).mockResolvedValue({ ativa: true });
  });

  it('atualiza o vínculo ao retornar após aceite em outra tela sem apagar o formulário', async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never}
        route={{key:'DadosPessoais',name:'DadosPessoais',params:undefined}} />);
    });
    await act(async () => tree.root.findByProps({accessibilityLabel:'Nome'}).props.onChangeText('Edição não salva'));
    jest.mocked(listarNutricionistas).mockResolvedValue([{id:99,nome:'Nutri revinculado',email:'teste@example.invalid'}]);
    const focos = jest.mocked(useFocusEffect).mock.calls.map(([callback]) => callback);
    expect(focos.length).toBeGreaterThan(0);
    await act(async () => { focos.forEach(foco => foco()); });
    expect(JSON.stringify(tree.toJSON())).toContain('Nutri revinculado');
    expect(tree.root.findByProps({accessibilityLabel:'Nome'}).props.value).toBe('Edição não salva');
    await act(async () => tree.unmount());
  });

  it('desativa os lembretes e mantém a preferência quando uma tentativa de reativar falha', async () => {
    jest.mocked(salvarLembretesConsulta)
      .mockResolvedValueOnce({ ativa: false })
      .mockRejectedValueOnce(new Error('Falha de rede'));
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <HomeScreen navigation={{ navigate: jest.fn() } as never}
          route={{ key: 'DadosPessoais', name: 'DadosPessoais', params: undefined }} />
      );
    });
    const controle = () => tree.root.findByType(Switch);
    expect(controle().props.value).toBe(true);
    await act(async () => { controle().props.onValueChange(false); });
    expect(salvarLembretesConsulta).toHaveBeenCalledWith(false);
    expect(controle().props.value).toBe(false);
    await act(async () => { controle().props.onValueChange(true); });
    expect(controle().props.value).toBe(false);
    expect(toast.erro).toHaveBeenCalledWith('Não foi possível salvar a preferência. Tente novamente.');
    await act(async () => tree.unmount());
  });

  it('abre a tela existente de troca de senha a partir dos dados pessoais', async () => {
    const navigation = { navigate: jest.fn(), dispatch: jest.fn() };
    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <HomeScreen navigation={navigation as never}
          route={{ key: 'DadosPessoais', name: 'DadosPessoais', params: undefined } as never} />
      );
    });
    const botao = tree!.root.findAll(item => typeof item.props.onPress === 'function'
      && item.findAllByType(Text).some(label => label.props.children === 'Trocar senha'))[0];
    await act(async () => { botao.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('TrocarSenha');
  }, 120000);

  it('limpa a confirmação anterior quando a validação seguinte falha', async () => {
    const navigation = { navigate: jest.fn(), dispatch: jest.fn() };
    let tree: renderer.ReactTestRenderer;
    const salvar = () =>
      tree!.root.findAll((item) =>
        typeof item.props.onPress === 'function' &&
        item.findAllByType(Text).some((label) => label.props.children === 'Salvar dados')
      )[0];

    await act(async () => {
      tree = renderer.create(
        <HomeScreen
          navigation={navigation as never}
          route={{ key: 'DadosPessoais', name: 'DadosPessoais', params: undefined } as never}
        />
      );
    });

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      tree!.root.findByProps({ accessibilityLabel: 'Nome' }).props.onChangeText('Paciente Atualizado');
    });

    await act(async () => {
      salvar().props.onPress();
    });

    expect(toast.sucesso).toHaveBeenCalledWith('Dados pessoais atualizados.');

    await act(async () => {
      tree!.root.findByProps({ accessibilityLabel: 'Nome' }).props.onChangeText('   ');
    });

    await act(async () => {
      salvar().props.onPress();
    });

    const renderedText = tree!.root.findAllByType(Text).map((item) => item.props.children).join(' ');
    expect(renderedText).toContain('Informe o nome.');
    expect(renderedText).not.toContain('Dados pessoais atualizados.');
    expect(toast.sucesso).toHaveBeenCalledTimes(1);
  }, 120000);
  it('atualiza campos limpos, foto e preferência ao retornar sem apagar o nome editado', async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'DadosPessoais',name:'DadosPessoais'} as never} />); });
    await act(async () => tree.root.findByProps({accessibilityLabel:'Nome'}).props.onChangeText('Nome não salvo'));
    jest.mocked(carregarPerfil).mockResolvedValue({id:1,nome:'Nome no servidor',email:'novo@example.invalid',telefone:'41999998888',sexo:null,dataNascimento:null});
    jest.mocked(carregarLembretesConsulta).mockResolvedValue({ativa:false});
    const focos = jest.mocked(useFocusEffect).mock.calls.map(([callback]) => callback);
    const limpezas: (() => void)[] = [];
    await act(async () => { focos.forEach(foco => {const limpar=foco();if(limpar)limpezas.push(limpar);}); });
    expect(tree.root.findByProps({accessibilityLabel:'Nome'}).props.value).toBe('Nome não salvo');
    expect(JSON.stringify(tree.toJSON())).toContain('novo@example.invalid');
    expect(JSON.stringify(tree.toJSON())).toContain('(41) 99999-8888');
    expect(tree.root.findByType(Switch).props.value).toBe(false);
    await act(async () => {limpezas.forEach(limpar=>limpar());tree.unmount();});
  });  it('não deixa uma leitura antiga sobrescrever o perfil salvo', async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'DadosPessoais',name:'DadosPessoais'} as never} />); });
    let concluir!: (perfil: Awaited<ReturnType<typeof carregarPerfil>>) => void;
    jest.mocked(carregarPerfil).mockReturnValueOnce(new Promise(resolve => {concluir=resolve;}));
    const focos = jest.mocked(useFocusEffect).mock.calls.map(([callback])=>callback);
    await act(async () => {focos.forEach(foco=>foco());});
    await act(async () => tree.root.findByProps({accessibilityLabel:'Nome'}).props.onChangeText('Paciente Atualizado'));
    const salvar = tree.root.findAll(item => typeof item.props.onPress === 'function' && item.findAllByType(Text).some(label=>label.props.children==='Salvar dados'))[0];
    await act(async () => salvar.props.onPress());
    await act(async () => concluir({id:1,nome:'Nome antigo',email:'antigo@example.invalid',telefone:null,sexo:null,dataNascimento:null}));
    expect(tree.root.findByProps({accessibilityLabel:'Nome'}).props.value).toBe('Paciente Atualizado');
    await act(async () => tree.unmount());
  });});
