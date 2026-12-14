package com.nutri4you.backend.service;

import com.nutri4you.backend.dto.AvaliacaoRequest;
import com.nutri4you.backend.dto.ConsultaRequest;
import com.nutri4you.backend.exception.ConsultaConflitoException;
import com.nutri4you.backend.model.Anamnese;
import com.nutri4you.backend.model.PerguntaAnamnese;
import com.nutri4you.backend.model.RespostaAnamnese;
import com.nutri4you.backend.repository.AnamneseRepository;
import com.nutri4you.backend.repository.PerguntaAnamneseRepository;
import com.nutri4you.backend.repository.RespostaAnamneseRepository;
import com.nutri4you.backend.support.ClinicalServiceTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import java.math.BigDecimal;
import java.time.Instant;
import static org.assertj.core.api.Assertions.*;

class ConsultaServiceTest extends ClinicalServiceTestSupport {
    @Autowired ConsultaService service;
    @Autowired AnamneseRepository anamneses;
    @Autowired PerguntaAnamneseRepository perguntas;
    @Autowired RespostaAnamneseRepository respostas;

    @Test void listagemPaginaApenasSolicitacoesPendentesConsultasConfirmadasERealizadas() {
        var horario = agora();
        var emAtendimento = consulta(horario.minusDays(1), "CONFIRMADA");
        service.iniciar(nutri, paciente.getId(), emAtendimento.getId(), emAtendimento.getVersao());
        consulta(horario.plusHours(1), "CONFIRMADA");
        consulta(horario.plusHours(2), "AGUARDANDO_CONFIRMACAO");
        for (int dias = 2; dias <= 9; dias++) {
            consulta(horario.minusDays(dias), "REALIZADA");
            consulta(horario.plusDays(dias), "RECUSADA");
            consulta(horario.plusDays(dias).plusHours(1), "CANCELADA");
        }

        var primeiraPagina = service.listar(nutri, paciente.getId(), 0);
        var segundaPagina = service.listar(nutri, paciente.getId(), 1);

        assertThat(primeiraPagina.total()).isEqualTo(11);
        assertThat(primeiraPagina.totalPaginas()).isEqualTo(2);
        assertThat(primeiraPagina.itens()).hasSize(10).extracting(item -> item.status())
                .containsOnly("AGUARDANDO_CONFIRMACAO", "CONFIRMADA", "REALIZADA");
        assertThat(primeiraPagina.itens()).anyMatch(item -> item.id().equals(emAtendimento.getId()) && item.iniciadaEm() != null);
        assertThat(segundaPagina.itens()).singleElement().satisfies(item -> assertThat(item.status()).isEqualTo("REALIZADA"));
    }

    @Test void confirmarExigeSolicitacaoFuturaEVersaoAtual() {
        var consulta = consulta(agora().plusDays(1), "AGUARDANDO_CONFIRMACAO");
        assertThatThrownBy(() -> service.confirmar(nutri, paciente.getId(), consulta.getId(), 99L)).isInstanceOf(ConsultaConflitoException.class);
        assertThat(service.confirmar(nutri, paciente.getId(), consulta.getId(), consulta.getVersao()).status()).isEqualTo("CONFIRMADA");
        assertThatThrownBy(() -> service.confirmar(nutri, paciente.getId(), consulta.getId(), consulta.getVersao())).isInstanceOf(IllegalArgumentException.class);
    }
    @Test void iniciarMarcaAtendimentoEImpedeReinicioECancelamento() {
        registrarMedidasLegadasDaAnamnese();
        var consulta = consulta(agora(), "CONFIRMADA");
        var resposta = service.iniciar(nutri, paciente.getId(), consulta.getId(), consulta.getVersao());
        assertThat(resposta.iniciadaEm()).isNotNull();
        assertThat(resposta.podeIniciar()).isFalse();
        assertThat(resposta.contextoClinico()).isNotNull();
        assertThat(resposta.contextoClinico().dataNascimento()).isEqualTo(paciente.getDataNascimento());
        assertThat(resposta.contextoClinico().sexo()).isEqualTo(paciente.getSexo());
        assertThat(resposta.contextoClinico().anamneseFinalizada())
                .containsEntry("height", 1.72).containsEntry("weight", 70.5);
        assertThatThrownBy(() -> service.iniciar(nutri, paciente.getId(), consulta.getId(), consulta.getVersao())).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.cancelar(nutri, paciente.getId(), consulta.getId(), consulta.getVersao())).isInstanceOf(IllegalArgumentException.class);
    }
    @Test void permiteIniciarNoHorarioOuDepoisERejeitaConsultaFuturaOuPendente() {
        var futura = consulta(agora().plusHours(1), "CONFIRMADA");
        var pontual = consulta(agora(), "CONFIRMADA");
        var passada = consulta(agora().minusHours(1), "CONFIRMADA");
        var pendente = consulta(agora().minusMinutes(5), "AGUARDANDO_CONFIRMACAO");
        assertThat(service.buscar(nutri, paciente.getId(), futura.getId()).podeIniciar()).isFalse();
        assertThatThrownBy(() -> service.iniciar(nutri, paciente.getId(), futura.getId(), futura.getVersao()))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("horário agendado");
        assertThat(futura.getIniciadaEm()).isNull();
        for (var confirmada : java.util.List.of(pontual, passada)) {
            assertThat(service.buscar(nutri, paciente.getId(), confirmada.getId()).podeIniciar()).isTrue();
            assertThat(service.iniciar(nutri, paciente.getId(), confirmada.getId(), confirmada.getVersao()).iniciadaEm()).isNotNull();
        }
        assertThatThrownBy(() -> service.iniciar(nutri, paciente.getId(), pendente.getId(), pendente.getVersao()))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(pendente.getIniciadaEm()).isNull();
    }
    @Test void consultaLegadaJaIniciadaPodeSerConcluidaAntesDoHorarioAgendado() {
        var consulta = consulta(agora().plusMinutes(10), "CONFIRMADA");
        consulta.iniciar(agora());
        consultas.flush();
        var avaliacao = new AvaliacaoRequest(
                new BigDecimal("75"), new BigDecimal("1.80"),
                null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
        var request = new ConsultaRequest(
                consulta.getDataHora(), "REALIZADA", "Consulta concluída", avaliacao, consulta.getVersao());

        var concluida = service.atualizar(nutri, paciente.getId(), consulta.getId(), request);
        assertThat(concluida.status()).isEqualTo("REALIZADA");
        assertThat(concluida.contextoClinico()).isNull();
    }
    @Test void consultaConcluidaPermaneceVisivelERejeitaAlteracaoOuReabertura() {
        var consulta = consulta(agora().minusHours(1), "CONFIRMADA");
        var iniciada = service.iniciar(nutri, paciente.getId(), consulta.getId(), consulta.getVersao());
        var avaliacao = new AvaliacaoRequest(
                new BigDecimal("75"), new BigDecimal("1.80"),
                null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
        var concluida = service.atualizar(nutri, paciente.getId(), consulta.getId(), new ConsultaRequest(
                consulta.getDataHora(), "REALIZADA", "Registro original", avaliacao, iniciada.versao()));

        for (String status : java.util.List.of("REALIZADA", "CONFIRMADA")) {
            assertThatThrownBy(() -> service.atualizar(nutri, paciente.getId(), consulta.getId(),
                    new ConsultaRequest(consulta.getDataHora(), status, "Alterada", avaliacao, concluida.versao())))
                    .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("somente para leitura");
        }
        var preservada = service.buscar(nutri, paciente.getId(), consulta.getId());
        assertThat(preservada.status()).isEqualTo("REALIZADA");
        assertThat(preservada.observacao()).isEqualTo("Registro original");
        assertThat(preservada.versao()).isEqualTo(concluida.versao());
        assertThat(preservada.avaliacao().peso()).isEqualByComparingTo("75");
    }
    @Test void criacaoLivrePermaneceBloqueada() {
        assertThatThrownBy(() -> service.criar(nutri, paciente.getId(), null)).isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("agendamento");
        assertThat(consultas.count()).isZero();
    }

    private void registrarMedidasLegadasDaAnamnese() {
        var anamnese = new Anamnese();
        anamnese.pacienteId = paciente.getId();
        anamnese.nutricionistaId = nutri.getId();
        anamnese.finalizadaEm = Instant.now();
        anamnese.atualizadaEm = anamnese.finalizadaEm;
        anamneses.save(anamnese);
        publicarMedidaLegada("height", "1.72");
        publicarMedidaLegada("weight", "70.5");
    }

    private void publicarMedidaLegada(String codigo, String valor) {
        var pergunta = new PerguntaAnamnese();
        pergunta.codigo = codigo;
        pergunta.texto = codigo;
        pergunta.categoria = "Medidas corporais";
        pergunta.tipo = "number";
        pergunta.ativo = false;
        var resposta = new RespostaAnamnese();
        resposta.pergunta = perguntas.save(pergunta);
        resposta.pacienteId = paciente.getId();
        resposta.texto = valor;
        resposta.atualizadaEm = agora();
        respostas.save(resposta);
    }
}
