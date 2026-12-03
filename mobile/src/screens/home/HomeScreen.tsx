import { DialogoConfirmacao } from '../../components/feedback/DialogoConfirmacao';
import { toast } from '../../components/feedback/toast';
import { Feather } from '@expo/vector-icons';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '../../core/api/api-response.types';
import { logout } from '../../core/auth/auth.service';
import { CampoSexo } from '../../components/forms/CampoSexo';
import { AlterarEmailPerfil } from './AlterarEmailPerfil';
import {
  atualizarPerfil,
  carregarPerfil,
  desvincularNutricionista,
  listarNutricionistas,
  listarSolicitacoesVinculo,
  SolicitacaoVinculo,
  NutricionistaVinculo
} from '../../core/perfil/perfil.service';
import { dataNascimentoParaIso, formatarDataCivil, formatDateDisplay } from '../../core/utils/date-mask.util';
import { formatPhoneDisplay, normalizePhone } from '../../core/utils/phone-mask.util';
import { RootStackParamList } from '../../navigation/types';
import { AppHeader } from '../../components/layout/AppHeader';
import { SectionCardHeader, sectionCardStyles } from '../../components/layout/SectionCardHeader';
import { MenuDestination, SideMenu } from '../../components/navigation/SideMenu';
import { SolicitacoesVinculo } from './SolicitacoesVinculo';
import { Privacidade } from './Privacidade';
import { FotoPerfil } from './FotoPerfil';
import { AvatarNutricionista } from './AvatarNutricionista';
import { LembretesConsulta } from './LembretesConsulta';
import { colors, fontFamily, radius, spacing } from '../../theme/tokens';
import { perfilStyles } from './perfil.styles';

type Props = NativeStackScreenProps<RootStackParamList, 'DadosPessoais'>;

function mensagemErro(erro: unknown, fallback: string): string {
  return erro instanceof ApiError ? erro.message : fallback;
}

export function HomeScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [sexo, setSexo] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [vinculos, setVinculos] = useState<NutricionistaVinculo[]>([]);
  const [pendente, setPendente] = useState<NutricionistaVinculo | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [convites, setConvites] = useState<SolicitacaoVinculo[]>([]);
  const camposAlterados = useRef(new Set<string>());
  const revisaoPerfil = useRef(0);
  const revisaoVinculos = useRef(0);
  const atualizarVinculos = useCallback(async () => {
    const revisao = ++revisaoVinculos.current;
    try {
      const [nutricionistas, solicitacoes] = await Promise.all([listarNutricionistas(), listarSolicitacoesVinculo()]);
      if (revisao !== revisaoVinculos.current) return;
      setVinculos(nutricionistas ?? []);
      setConvites(solicitacoes ?? []);
    } catch (falha) {
      if (revisao === revisaoVinculos.current) setErro(mensagemErro(falha, 'Não foi possível atualizar seus vínculos.'));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void atualizarVinculos();
    return () => { revisaoVinculos.current++; };
  }, [atualizarVinculos]));

  useFocusEffect(useCallback(() => {
    const revisao = ++revisaoPerfil.current;
    void carregarPerfil()
      .then(perfil => {
        if (revisao !== revisaoPerfil.current) return;
        if (!camposAlterados.current.has('nome')) setNome(perfil.nome ?? '');
        setEmail(perfil.email ?? '');
        if (!camposAlterados.current.has('telefone')) setTelefone(formatPhoneDisplay(perfil.telefone ?? ''));
        if (!camposAlterados.current.has('sexo')) setSexo(perfil.sexo ?? '');
        if (!camposAlterados.current.has('nascimento')) setDataNascimento(formatarDataCivil(perfil.dataNascimento));
      })
      .catch(falha => {
        if (revisao === revisaoPerfil.current) setErro(mensagemErro(falha, 'Não foi possível carregar seus dados.'));
      })
      .finally(() => {
        if (revisao === revisaoPerfil.current) setCarregando(false);
      });
    return () => { revisaoPerfil.current++; };
  }, []));

  const salvar = async () => {
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) {
      setErro('Informe o nome.');
      return;
    }
    const nascimento = dataNascimentoParaIso(dataNascimento);
    if (dataNascimento.trim() && !nascimento) {
      setErro('Data de nascimento inválida. Use DD/MM/AAAA.');
      return;
    }
    setSalvando(true);
    revisaoPerfil.current++;
    setErro('');
    try {
      const perfil = await atualizarPerfil({
        nome: nomeLimpo,
        telefone: normalizePhone(telefone),
        sexo: sexo.trim() || undefined,
        dataNascimento: nascimento
      });
      setNome(perfil.nome ?? nomeLimpo);
      camposAlterados.current.clear();
      toast.sucesso('Dados pessoais atualizados.');
    } catch (falha) {
      toast.erro(mensagemErro(falha, 'Não foi possível salvar os dados.'));
    } finally {
      setSalvando(false);
    }
  };

  const executarDesvinculo = async (vinculo: NutricionistaVinculo) => {
    setErro('');
    try {
      await desvincularNutricionista(vinculo.id);
      setVinculos((atual) => atual.filter((item) => item.id !== vinculo.id));
      setPendente(null);
      toast.sucesso(`Relação com ${vinculo.nome} encerrada.`);
    } catch (falha) {
      setPendente(null);
      toast.erro(mensagemErro(falha, 'Não foi possível desvincular.'));
    }
  };

  const sair = async () => {
    await logout();
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Login' }]
      })
    );
  };

  const navegarPeloMenu = async (destino: MenuDestination) => {
    setMenuVisible(false);
    if (destino === 'home') {
      navigation.navigate('Dashboard');
      return;
    }
    if (destino === 'results') {
      navigation.navigate('Evolucao');
      return;
    }
    if (destino === 'appointments') {
      navigation.navigate('Agenda');
      return;
    }
    if (destino === 'diet') {
      navigation.navigate('Dieta');
      return;
    }
    if (destino === 'shopping') {
      navigation.navigate('Compras');
      return;
    }
    if (destino === 'exams') {
      navigation.navigate('Exames');
      return;
    }
    if (destino === 'password') {
      navigation.navigate('TrocarSenha');
      return;
    }
    if (destino === 'logout') {
      await sair();
      return;
    }
    if (destino !== 'profile') {
      toast.informacao('Este módulo ainda não está disponível nesta etapa.');
    }
  };

  const formularioOcupado = carregando || salvando;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <AppHeader onOpenMenu={() => setMenuVisible(true)} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            width < 420 && styles.contentCompacto,
            { maxWidth: width >= 640 ? 760 : 560 }
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.titulo} accessibilityRole="header" aria-level={1}>Dados pessoais</Text>
          <FotoPerfil />

          <View style={sectionCardStyles.superficie}>
            <View style={styles.introducao}>
              <SectionCardHeader titulo="Informações pessoais" icone="user" />
              <Text style={perfilStyles.descricao}>Altere nome, telefone, sexo e data de nascimento.</Text>
            </View>

            {carregando ? <ActivityIndicator color={colors.brand} accessibilityLabel="Carregando dados pessoais" /> : null}
            {erro ? <Text style={perfilStyles.erro} accessibilityRole="alert">{erro}</Text> : null}

            <View style={styles.grupoCampo}>
              <Text style={styles.rotulo}>Nome</Text>
              <TextInput
                style={styles.campo}
                value={nome}
                onChangeText={valor => { camposAlterados.current.add('nome'); setNome(valor); }}
                editable={!formularioOcupado}
                accessibilityLabel="Nome"
              />
            </View>

            <View style={styles.grupoCampo}>
              <Text style={styles.rotulo}>E-mail</Text>
              <TextInput
                style={styles.campo}
                value={email}
                editable={false}
                accessibilityLabel="E-mail"
              />
              {email ? <AlterarEmailPerfil emailAtual={email} aoAtualizar={setEmail} /> : null}
            </View>

            <View style={styles.camposContato}>
              <View style={styles.campoContato}>
                <Text style={styles.rotulo}>Telefone</Text>
                <TextInput
                  style={styles.campo}
                  value={telefone}
                  onChangeText={valor => { camposAlterados.current.add('telefone'); setTelefone(formatPhoneDisplay(valor)); }}
                  keyboardType="phone-pad"
                  editable={!formularioOcupado}
                  accessibilityLabel="Telefone"
                />
              </View>

              <View style={styles.campoContato}>
                <Text style={styles.rotulo}>Data de nascimento</Text>
                <TextInput
                  style={styles.campo}
                  value={dataNascimento}
                  onChangeText={valor => { camposAlterados.current.add('nascimento'); setDataNascimento(formatDateDisplay(valor)); }}
                  placeholder="DD/MM/AAAA"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="number-pad"
                  maxLength={10}
                  editable={!formularioOcupado}
                  accessibilityLabel="Data de nascimento"
                />
              </View>
            </View>

            <CampoSexo
              valor={sexo === 'Prefiro não informar' ? '' : sexo || null}
              aoSelecionar={valor => { camposAlterados.current.add('sexo'); setSexo(valor || 'Prefiro não informar'); }}
              desabilitado={formularioOcupado}
            />

            <Pressable
              style={({ pressed }) => [
                perfilStyles.botao, perfilStyles.primario,
                (pressed || formularioOcupado) && perfilStyles.pressionado
              ]}
              onPress={() => void salvar()}
              disabled={formularioOcupado}
              accessibilityRole="button"
              accessibilityState={{ busy: salvando, disabled: formularioOcupado }}
            >
              {salvando
                ? <ActivityIndicator size="small" color={colors.white} />
                : <Feather name="save" size={18} color={colors.white} aria-hidden />}
              <Text style={perfilStyles.rotuloPrimario}>{salvando ? 'Salvando...' : 'Salvar dados'}</Text>
            </Pressable>
          </View>

          {!carregando && (
            <SolicitacoesVinculo
              pedidos={convites}
              onDecidido={atualizarVinculos}
              onAceito={(novoVinculo) => setVinculos((atuais) => [
                ...atuais.filter((vinculo) => vinculo.id !== novoVinculo.id),
                novoVinculo
              ])}
            />
          )}

          <View style={sectionCardStyles.superficie}>
            <SectionCardHeader titulo="Nutricionista vinculado(a)" icone="users" />
            {vinculos.length === 0 ? (
              <Text style={perfilStyles.estadoVazio}>Nenhum nutricionista vinculado.</Text>
            ) : (
              vinculos.map((vinculo) => (
                <View key={vinculo.id} style={styles.vinculo}>
                  <View style={styles.identidadeVinculo}>
                    <AvatarNutricionista id={vinculo.id} />
                    <View style={styles.vinculoTexto}>
                      <Text style={styles.vinculoNome}>{vinculo.nome}</Text>
                      <Text style={perfilStyles.descricao}>{vinculo.email}</Text>
                    </View>
                  </View>
                  <Pressable
                    style={({ pressed }) => [
                      perfilStyles.botao, perfilStyles.perigoSuave, pressed && perfilStyles.pressionado
                    ]}
                    onPress={() => setPendente(vinculo)}
                    accessibilityRole="button"
                    accessibilityLabel={'Desvincular ' + vinculo.nome}
                  >
                    <Text style={perfilStyles.rotuloPerigo}>Desvincular</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          <View style={sectionCardStyles.superficie}>
            <SectionCardHeader titulo="Segurança" icone="shield" />
            <Pressable
              style={({ pressed }) => [perfilStyles.botao, perfilStyles.secundario, pressed && perfilStyles.pressionado]}
              accessibilityRole="button"
              onPress={() => navigation.navigate('TrocarSenha')}
            >
              <Feather name="key" size={18} color={colors.brandDark} aria-hidden />
              <Text style={perfilStyles.rotuloBotao}>Trocar senha</Text>
            </Pressable>
          </View>

          <LembretesConsulta />
          <Privacidade />

          <Pressable
            style={({ pressed }) => [perfilStyles.botao, styles.sair, pressed && perfilStyles.pressionado]}
            onPress={() => void sair()}
            accessibilityRole="button"
          >
            <Feather name="log-out" size={18} color={colors.dangerText} aria-hidden />
            <Text style={perfilStyles.rotuloPerigo}>Sair</Text>
          </Pressable>
        </ScrollView>

        {pendente && (
          <DialogoConfirmacao
            titulo="Encerrar vínculo?"
            descricao={`${pendente.nome} deixará de acessar sua ficha clínica. Consultas em aberto com esse profissional serão canceladas e sua conta continuará ativa.`}
            icone="user-x"
            fechar={() => setPendente(null)}
            acoes={[
              { rotulo: 'Manter vínculo', variante: 'secundaria', executar: () => setPendente(null) },
              {
                rotulo: 'Encerrar vínculo',
                variante: 'perigo',
                executar: () => executarDesvinculo(pendente),
                rotuloOcupado: 'Encerrando…'
              }
            ]}
          />
        )}
      </KeyboardAvoidingView>
      <SideMenu
        visible={menuVisible}
        activeItem="profile"
        userName={nome || 'Paciente'}
        onClose={() => setMenuVisible(false)}
        onNavigate={(destino) => void navegarPeloMenu(destino)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.pageAlt },
  flex: { flex: 1 },
  content: {
    width: '100%', alignSelf: 'center', paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md
  },
  contentCompacto: { paddingHorizontal: spacing.sm },
  titulo: { color: colors.brandDeep, fontFamily: fontFamily.extrabold, fontSize: 30, lineHeight: 38 },
  introducao: { gap: spacing.xs },
  grupoCampo: { gap: spacing.xxs },
  rotulo: { color: colors.text, fontFamily: fontFamily.bold, fontSize: 14 },
  campo: {
    minHeight: 48,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs,
    backgroundColor: colors.white, color: colors.text, fontFamily: fontFamily.regular, fontSize: 16
  },
  camposContato: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  campoContato: { flexGrow: 1, flexBasis: 160, gap: spacing.xxs },
  vinculo: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    gap: spacing.sm, padding: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.page
  },
  identidadeVinculo: { flex: 1, minWidth: 156, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  vinculoTexto: { flex: 1, minWidth: 0, gap: spacing.xxs },
  vinculoNome: { color: colors.text, fontFamily: fontFamily.bold, fontSize: 15 },
  sair: { backgroundColor: colors.card, borderColor: colors.border },

});
