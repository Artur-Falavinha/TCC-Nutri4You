import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { getToken } from '../../core/auth/token-storage';
import { carregarPerfil, listarSolicitacoesVinculo, type SolicitacaoVinculo } from '../../core/perfil/perfil.service';
import type { RootStackParamList } from '../../navigation/types';
import type { Appointment } from '../appointments/appointments.models';
import { listAppointments } from '../appointments/appointments.service';
import { chaveLembrete, selecionarLembretes } from './lembretes';
import { gravarVistas, lerVistas } from './leitura-storage';
import { chaveAviso, listarAvisosConsulta, listarAvisosExames, listarAvisosPlanos, listarAvisosVinculos, type AvisoPaciente, type AvisoConsulta, type AvisoExame, type AvisoPlanoAlimentar, type AvisoVinculo } from './notificacoes.service';

interface Sessao {
  token: string;
  id: number;
  nome: string;
  vistas: Set<string>;
}

interface DadosNotificacoes {
  avisos: AvisoPaciente[];
  solicitacoesVinculo: SolicitacaoVinculo[];
  lembretes: Appointment[];
  quantidade: number;
  nome: string;
}

type Modo = 'abertura' | 'gesto' | 'silencioso';

interface EstadoNotificacoes extends DadosNotificacoes {
  aviso: string;
  carregando: boolean;
  atualizando: boolean;
  erro: string;
  carregar: (modo: Modo) => Promise<void>;
}

const inicial: DadosNotificacoes = { avisos: [], solicitacoesVinculo: [], lembretes: [], quantidade: 0, nome: '' };
const mensagemErro = 'Não foi possível carregar suas notificações. Tente novamente.';
const rotasPublicas = new Set<keyof RootStackParamList>(['Login', 'CriarConta', 'Health']);
const ContextoNotificacoes = createContext<EstadoNotificacoes | null>(null);

function fontesVazias() {
  return { consultas: [] as Appointment[], avisosConsultas: [] as AvisoConsulta[],
    avisosPlanos: [] as AvisoPlanoAlimentar[], avisosExames: [] as AvisoExame[],
    avisosVinculos: [] as AvisoVinculo[], solicitacoesVinculo: [] as SolicitacaoVinculo[] };
}

function resultadoOuAnterior<T>(resultado: PromiseSettledResult<T>, anterior: T): T {
  return resultado.status === 'fulfilled' ? resultado.value : anterior;
}

export function NotificacoesProvider({ children, rota }: PropsWithChildren<{ rota?: keyof RootStackParamList }>) {
  const [dados, setDados] = useState(inicial);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const fontes = useRef(fontesVazias());
  const houveCarga = useRef(false);
  const sessaoAtual = useRef<Sessao | null>(null);
  const revisao = useRef(0);
  const requisicaoEmAndamento = useRef<number | null>(null);
  const rotaAtiva = rota !== undefined && !rotasPublicas.has(rota);
  const telaAberta = rota === 'Notificacoes';
  const invalidar = useCallback(() => { revisao.current++; }, []);

  const carregar = useCallback(async (modo: Modo) => {
    if (requisicaoEmAndamento.current === revisao.current) return;
    const requisicao = ++revisao.current;
    requisicaoEmAndamento.current = requisicao;
    const vigente = () => revisao.current === requisicao;
    if (modo !== 'silencioso') {
      setCarregando(modo === 'abertura');
      setAtualizando(modo === 'gesto');
      setErro('');
    }

    try {
      const token = await (rotaAtiva ? getToken() : null);
      if (!vigente()) return;
      if (!token) {
        sessaoAtual.current = null;
        fontes.current = fontesVazias();
        houveCarga.current = false;
        setAviso('');
        setDados(inicial);
        if (telaAberta) setErro(mensagemErro);
        return;
      }

      let sessao = sessaoAtual.current;
      if (sessao?.token !== token) {
        setDados(inicial);
        fontes.current = fontesVazias();
        houveCarga.current = false;
        setAviso('');
        const { id, nome } = await carregarPerfil();
        const vistas = await lerVistas(id);
        if (!vigente()) return;
        sessao = { token, id, nome, vistas };
        sessaoAtual.current = sessao;
      }

      const resultados = await Promise.allSettled([
        listAppointments(), listarAvisosConsulta(), listarAvisosPlanos(), listarAvisosExames(), listarAvisosVinculos(), listarSolicitacoesVinculo()
      ]);
      if (!vigente()) return;
      const categorias = ['agenda', 'avisos de consultas', 'planos', 'exames', 'vínculos', 'convites'];
      const falhas = categorias.filter((_, indice) => resultados[indice].status === 'rejected');
      if (falhas.length === categorias.length && !houveCarga.current) throw new Error(mensagemErro);
      fontes.current = {
        consultas: resultadoOuAnterior(resultados[0], fontes.current.consultas),
        avisosConsultas: resultadoOuAnterior(resultados[1], fontes.current.avisosConsultas),
        avisosPlanos: resultadoOuAnterior(resultados[2], fontes.current.avisosPlanos),
        avisosExames: resultadoOuAnterior(resultados[3], fontes.current.avisosExames),
        avisosVinculos: resultadoOuAnterior(resultados[4], fontes.current.avisosVinculos),
        solicitacoesVinculo: resultadoOuAnterior(resultados[5], fontes.current.solicitacoesVinculo)
      };
      houveCarga.current = true;
      setAviso(falhas.length ? `Não foi possível atualizar: ${falhas.join(', ')}. Uma nova tentativa será feita automaticamente.` : '');
      const { consultas, avisosConsultas, avisosPlanos, avisosExames, avisosVinculos, solicitacoesVinculo } = fontes.current;
      const avisos = [...avisosConsultas, ...avisosPlanos, ...avisosExames, ...avisosVinculos]
        .sort((a, b) => Date.parse(b.criadaEm) - Date.parse(a.criadaEm))
        .slice(0, 50);
      const statusNotificados = new Set(avisosConsultas.map(({ consultaId, tipo }) =>
        consultaId + ':' + (tipo === 'REAGENDADA' ? 'CONFIRMADA' : tipo)
      ));
      const lembretes = selecionarLembretes(consultas ?? [], new Date(Date.now()))
        .filter(({ id, status }) => !statusNotificados.has(id + ':' + status));
      const chaves = new Set([...avisos.map(chaveAviso), ...lembretes.map(chaveLembrete),
        ...solicitacoesVinculo.map(({ id, versao }) => `vinculo:${id}:${versao}`)]);
      const quantidade = [...chaves].filter(chave => !sessao.vistas.has(chave)).length;
      if (telaAberta && (quantidade > 0 || chaves.size !== sessao.vistas.size)) {
        sessao.vistas = chaves;
        gravarVistas(sessao.id, chaves);
      }
      setDados({ avisos, solicitacoesVinculo, lembretes, quantidade: telaAberta ? 0 : quantidade, nome: sessao.nome });
      setErro('');
    } catch {
      if (vigente() && modo !== 'silencioso') setErro(mensagemErro);
    } finally {
      if (requisicaoEmAndamento.current === requisicao) requisicaoEmAndamento.current = null;
      if (vigente()) {
        setCarregando(false);
        setAtualizando(false);
      }
    }
  }, [rotaAtiva, telaAberta]);

  useEffect(() => {
    const consultar = () => void carregar(telaAberta ? 'abertura' : 'silencioso');
    consultar();
    if (!rotaAtiva) return invalidar;

    const retomada = AppState.addEventListener('change', estado => {
      if (estado === 'active') consultar();
    });
    const intervalo = setInterval(() => {
      if (AppState.currentState === 'active') void carregar('silencioso');
    }, telaAberta ? 5_000 : 30_000);
    return () => {
      invalidar();
      retomada.remove();
      clearInterval(intervalo);
    };
  }, [rota, rotaAtiva, telaAberta, carregar, invalidar]);

  const valor = useMemo(() => ({
    ...(rotaAtiva ? dados : inicial), carregando, atualizando, erro, aviso, carregar
  }), [rotaAtiva, dados, carregando, atualizando, erro, aviso, carregar]);

  return <ContextoNotificacoes.Provider value={valor}>{children}</ContextoNotificacoes.Provider>;
}

export function useNotificacoes() {
  const contexto = useContext(ContextoNotificacoes);
  if (!contexto) throw new Error('NotificacoesProvider ausente.');
  return contexto;
}
