import { CommonActions } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '../../components/layout/AppHeader';
import { MenuDestination, SideMenu } from '../../components/navigation/SideMenu';
import { logout } from '../../core/auth/auth.service';
import { dataIsoDaClinica } from '../../core/utils/date-mask.util';
import { useAtualizacaoDieta, useCargaVigente } from '../../features/dieta/dieta.atualizacao';
import {
  carregarDashboardPaciente,
  DashboardPacienteDados,
  extrairPrimeiroNome
} from '../../core/evolucao/evolucao.service';
import { RootStackParamList } from '../../navigation/types';
import { colors, fontFamily, radius, spacing } from '../../theme/tokens';
import { DailyIntakeCard } from './components/DailyIntakeCard';
import { DailyMealsCard } from './components/DailyMealsCard';
import { DailyConsumption } from '../../features/dieta/consumo.service';
import { NextAppointmentCard } from './components/NextAppointmentCard';
import { PersonalDietCard } from './components/PersonalDietCard';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

export function DashboardScreen({ navigation }: Props) {
  const [menuVisible, setMenuVisible] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [dados, setDados] = useState<DashboardPacienteDados | null>(null);
  const [diario, setDiario] = useState<{ registro: DailyConsumption | null; data: string }>(() => ({
    registro: null, data: dataIsoDaClinica()
  }));
  const atualizarDiario = useCallback((registro: DailyConsumption | null, data: string) => {
    setDiario({ registro, data });
  }, []);

  const { executar, invalidar } = useCargaVigente();
  const [atualizacaoConsumo, setAtualizacaoConsumo] = useState(0);

  const carregar = useCallback((manual = false) => executar(dataIsoDaClinica(), async atual => {
    if (manual) setAtualizando(true);
    else setCarregando(true);
    setErro(null);
    try {
      const resposta = await carregarDashboardPaciente();
      if (atual()) setDados(resposta);
    } catch (e) {
      if (atual()) setErro(e instanceof Error ? e.message : 'Não foi possível carregar os dados da tela inicial.');
    } finally {
      if (atual()) {
        setCarregando(false);
        setAtualizando(false);
      }
    }
  }), [executar]);

  const recarregar = useCallback(() => carregar(), [carregar]);
  useAtualizacaoDieta(recarregar);

  const handleRefresh = useCallback(() => {
    setAtualizacaoConsumo(valor => valor + 1);
    return carregar(true);
  }, [carregar]);

  const atualizarAposConsumo = useCallback(() => {
    invalidar();
    return carregar(true);
  }, [carregar, invalidar]);

  const sair = async () => {
    await logout();
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Login' }]
      })
    );
  };

  const handleMenuNavigate = async (destination: MenuDestination) => {
    setMenuVisible(false);
    switch (destination) {
      case 'home':
        break;
      case 'profile':
        navigation.navigate('DadosPessoais');
        break;
      case 'results':
        navigation.navigate('Evolucao');
        break;
      case 'appointments':
        navigation.navigate('Agenda');
        break;
      case 'diet':
        navigation.navigate('Dieta');
        break;
      case 'shopping':
        navigation.navigate('Compras');
        break;
      case 'exams':
        navigation.navigate('Exames');
        break;
      case 'password':
        navigation.navigate('TrocarSenha');
        break;
      case 'logout':
        await sair();
        break;
    }
  };

  const primeiroNome = extrairPrimeiroNome(dados?.nomePaciente);
  const consumo = diario.registro?.totais;
  const metas = diario.registro?.metas;
  const prescrito = (nutriente: 'kcal' | 'proteinas' | 'carboidratos' | 'gorduras' | 'fibras'): number | null => {
    if (!diario.registro) return null;
    return diario.registro.refeicoes.reduce<number | null>((total, refeicao) => {
      const valor = refeicao.totais[nutriente];
      return total === null || valor == null ? null : total + valor;
    }, 0);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <AppHeader onOpenMenu={() => setMenuVisible(true)} />
      <SideMenu
        visible={menuVisible}
        activeItem="home"
        userName={dados?.nomePaciente || 'Paciente'}
        onClose={() => setMenuVisible(false)}
        onNavigate={(dest) => void handleMenuNavigate(dest)}
      />

      {carregando ? (
        <View style={styles.centerBox} testID="dashboard-loading">
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Carregando seu resumo diário...</Text>
        </View>
      ) : erro ? (
        <View style={styles.centerBox} testID="dashboard-erro">
          <Text style={styles.errorTitle}>Ops! Algo deu errado</Text>
          <Text style={styles.errorText}>{erro}</Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => void recarregar()}
            accessibilityRole="button"
          >
            <Text style={styles.retryButtonText}>Tentar novamente</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={atualizando}
              onRefresh={() => void handleRefresh()}
              colors={[colors.brand]}
              tintColor={colors.brand}
            />
          }
        >
          {/* Saudação */}
          <View style={styles.greetingSection}>
            <Text style={styles.greetingTitle} testID="dashboard-greeting">
              Olá, {primeiroNome}!
            </Text>
            <Text style={styles.greetingSubtitle}>
              Sua jornada de hoje começou bem.
            </Text>
          </View>

          <DailyMealsCard onChanged={atualizarAposConsumo} atualizacao={atualizacaoConsumo} onConsumptionLoaded={atualizarDiario} />
          <DailyIntakeCard
            data={diario.data}
            calorias={{ consumido: consumo?.kcal ?? null, prescrito: prescrito('kcal'), meta: metas?.kcal ?? null }}
            proteinas={{ consumido: consumo?.proteinas ?? null, prescrito: prescrito('proteinas'), meta: metas?.proteinas ?? null }}
            carboidratos={{ consumido: consumo?.carboidratos ?? null, prescrito: prescrito('carboidratos'), meta: metas?.carboidratos ?? null }}
            gorduras={{ consumido: consumo?.gorduras ?? null, prescrito: prescrito('gorduras'), meta: metas?.gorduras ?? null }}
            fibras={{ consumido: consumo?.fibras ?? null, prescrito: prescrito('fibras') }}
          />

          <NextAppointmentCard
            dataHora={dados?.proximaConsulta?.dataHora}
            abrirAgenda={() => navigation.navigate('Agenda')}
          />
          <PersonalDietCard aguardando={!dados?.dietaAtiva} abrirDieta={() => navigation.navigate('Dieta')} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.page
  },
  scroll: {
    flex: 1
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl
  },
  loadingText: {
    marginTop: spacing.sm,
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    fontSize: 14
  },
  errorTitle: {
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: 18,
    marginBottom: spacing.xs
  },
  errorText: {
    color: colors.textSecondary,
    fontFamily: fontFamily.regular,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: spacing.md
  },
  retryButton: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md
  },
  retryButtonText: {
    color: colors.white,
    fontFamily: fontFamily.bold,
    fontSize: 14
  },
  greetingSection: {
    marginBottom: spacing.xxs
  },
  greetingTitle: {
    color: '#1e293b',
    fontFamily: fontFamily.extrabold,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800'
  },
  greetingSubtitle: {
    color: '#475569',
    fontFamily: fontFamily.regular,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2
  }
});
