import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { AppAlertProvider } from '../../../../components/feedback/AppAlertProvider';
import { DailyIntakeCard } from '../DailyIntakeCard';

jest.mock('../../../../assets/appointments/nav-diet.svg', () => () => null);
jest.mock('@expo/vector-icons', () => ({ Feather: () => null }));

describe('Cumprimento da dieta na home', () => {
  let tree: renderer.ReactTestRenderer | undefined;

  function exibir(props: React.ComponentProps<typeof DailyIntakeCard>) {
    const card = <AppAlertProvider><DailyIntakeCard {...props} /></AppAlertProvider>;
    act(() => {
      if (tree) tree.update(card);
      else tree = renderer.create(card);
    });
  }

  function indicadores() {
    return tree!.root.findAllByType(Text).filter(item => item.props.accessibilityLabel?.startsWith('Cumprimento'))
      .map(item => item.props.children);
  }

  afterEach(() => {
    act(() => tree?.unmount());
    tree = undefined;
  });

  it('mostra zero, percentuais por nutriente, 100% e a desmarcação em relação ao prescrito', () => {
    const medidas = (kcal: number, proteina: number, carboidratos: number) => ({
      calorias: { consumido: kcal, prescrito: 400, meta: 2_000 },
      proteinas: { consumido: proteina, prescrito: 40, meta: 100 },
      carboidratos: { consumido: carboidratos, prescrito: 80, meta: 250 }
    });
    exibir(medidas(0, 0, 0));
    expect(indicadores()).toEqual(['0%', '0%', '0%']);
    exibir(medidas(100, 20, 60));
    expect(indicadores()).toEqual(['25%', '50%', '75%']);
    exibir(medidas(400, 40, 80));
    expect(indicadores()).toEqual(['100%', '100%', '100%']);
    exibir(medidas(300, 20, 20));
    expect(indicadores()).toEqual(['75%', '50%', '25%']);
  });

  it('navega entre proteínas/carboidratos e gorduras/fibras sem exibir metas duplicadas', () => {
    exibir({
      calorias: { consumido: 400, prescrito: 1000, meta: 2000 },
      proteinas: { consumido: 20, prescrito: 40 },
      carboidratos: { consumido: 50, prescrito: 100 },
      gorduras: { consumido: 15, prescrito: 60 },
      fibras: { consumido: null, prescrito: null }
    });
    const textos = () => tree!.root.findAllByType(Text).map(item => item.props.children);
    expect(textos()).toContain('Proteínas');
    expect(textos()).not.toContain('Gorduras');
    expect(JSON.stringify(tree!.toJSON())).not.toContain('Meta:');
    expect(JSON.stringify(tree!.toJSON())).toContain('Prescrito:');
    expect(JSON.stringify(tree!.toJSON())).toContain('Atingido:');
    expect(tree!.root.findByProps({ accessibilityLabel: 'Ver nutrientes anteriores' }).props.disabled).toBe(true);
    act(() => tree!.root.findByProps({ accessibilityLabel: 'Ver próximos nutrientes' }).props.onPress());
    expect(textos()).toContain('Gorduras');
    expect(textos()).toContain('Fibras');
    expect(textos()).not.toContain('Proteínas');
    expect(indicadores()).toEqual(['40%', '25%', '—']);
    expect(tree!.root.findByProps({ accessibilityLabel: 'Ver próximos nutrientes' }).props.disabled).toBe(true);
    act(() => tree!.root.findByProps({ accessibilityLabel: 'Ver nutrientes anteriores' }).props.onPress());
    expect(textos()).toContain('Proteínas');
    expect(textos()).not.toContain('Gorduras');
  });

  it('mostra nutrientes ausentes e total zero como indisponíveis e limita valores fora da faixa', () => {
    const ausente = { consumido: null, prescrito: null, meta: null };
    exibir({ calorias: ausente, proteinas: ausente, carboidratos: ausente });
    expect(indicadores()).toEqual(['—', '—', '—']);
    exibir({
      calorias: { consumido: 400, prescrito: 100, meta: null },
      proteinas: { consumido: 0, prescrito: 0, meta: 200 },
      carboidratos: { consumido: null, prescrito: 5, meta: 30 }
    });
    expect(indicadores()).toEqual(['100%', '—', '—']);
    exibir({ calorias: { consumido: -1, prescrito: 100, meta: null }, proteinas: ausente, carboidratos: ausente });
    expect(indicadores()).toEqual(['0%', '—', '—']);
  });

  it('abre a explicação ao acionar o botão com rótulo acessível', async () => {
    const ausente = { consumido: null, prescrito: null, meta: null };
    exibir({ calorias: ausente, proteinas: ausente, carboidratos: ausente });
    const botao = tree!.root.findByProps({
      accessibilityLabel: 'Entenda o percentual de consumo', accessibilityRole: 'button'
    });
    await act(async () => botao.props.onPress());
    expect(tree!.root.findAllByType(Text).some(item => typeof item.props.children === 'string'
      && item.props.children.includes('com o total prescrito para a data selecionada'))).toBe(true);
  });
});
