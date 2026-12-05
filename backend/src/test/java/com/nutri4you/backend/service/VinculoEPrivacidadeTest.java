package com.nutri4you.backend.service;

import com.nutri4you.backend.exception.AcessoNegadoException;
import com.nutri4you.backend.model.NotificacaoRespostaVinculo.Tipo;
import com.nutri4you.backend.model.Nutricionista;
import com.nutri4you.backend.support.ClinicalServiceTestSupport;
import com.nutri4you.backend.support.TestDataFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import static org.assertj.core.api.Assertions.*;

class VinculoEPrivacidadeTest extends ClinicalServiceTestSupport {
    @Autowired SolicitacaoVinculoService vinculos;
    @Autowired GestaoPacienteService gestao;
    @Autowired PrivacidadeService privacidade;

    @Test void avisaNutricionistaSobreAceiteERecusaDoPaciente() {
        gestao.desvincularPaciente(paciente, nutri.getId());
        gestao.vincular(nutri, paciente.getId());
        var primeiroConvite = vinculos.listar(paciente).getFirst();
        vinculos.decidir(paciente, primeiroConvite.id(), primeiroConvite.versao(), true);
        assertThat(vinculos.listarRespostas(nutri)).extracting(resposta -> resposta.tipo())
                .containsExactly(Tipo.ACEITO, Tipo.ENCERRADO);

        gestao.desvincularPaciente(paciente, nutri.getId());
        gestao.vincular(nutri, paciente.getId());
        var segundoConvite = vinculos.listar(paciente).getFirst();
        vinculos.decidir(paciente, segundoConvite.id(), segundoConvite.versao(), false);
        assertThat(vinculos.listarRespostas(nutri)).extracting(resposta -> resposta.tipo())
                .containsExactly(Tipo.RECUSADO, Tipo.ENCERRADO, Tipo.ACEITO, Tipo.ENCERRADO);
        assertThat(vinculos.listarRespostas(nutri)).extracting(resposta -> resposta.pacienteId())
                .containsExactly(paciente.getId(), paciente.getId(), paciente.getId(), paciente.getId());

        var outro = nutricionistas.save(new Nutricionista("Outro", "outro-vinculo@example.test",
                encoder.encode("senha-teste"), "CRN8-98766"));
        assertThat(vinculos.listarRespostas(outro)).isEmpty();
    }

    @Test void vinculoEncerradoPermiteBuscaENovoConviteSemAcessoAteAceite() {
        var relacaoOriginal = relacoes.findByPaciente_IdAndNutricionista_Id(paciente.getId(), nutri.getId()).orElseThrow();
        gestao.desvincularPaciente(paciente, nutri.getId());

        assertThat(gestao.buscarPaciente(nutri, paciente.getEmail(), null).id()).isEqualTo(paciente.getId());
        assertThat(gestao.buscarPaciente(nutri, null, paciente.getCpf()).id()).isEqualTo(paciente.getId());
        assertThatThrownBy(() -> gestao.exigirAcesso(nutri, paciente.getId())).isInstanceOf(AcessoNegadoException.class);

        gestao.vincular(nutri, paciente.getId());
        assertThatThrownBy(() -> gestao.exigirAcesso(nutri, paciente.getId())).isInstanceOf(AcessoNegadoException.class);
        var convite = vinculos.listar(paciente).getFirst();
        assertThat(convite.id()).isEqualTo(relacaoOriginal.getId());
        vinculos.decidir(paciente, convite.id(), convite.versao(), true);
        assertThat(gestao.exigirAcesso(nutri, paciente.getId()).getId()).isEqualTo(paciente.getId());
    }

    @Test void pacienteSolicitaENutricionistaAceitaSemAtivarSegundoVinculo() {
        var titular = pacientes.save(TestDataFactory.outroPaciente(encoder));
        var outro = nutricionistas.save(new Nutricionista("Profissional extra", "extra@example.test",
                encoder.encode("senha-teste"), "CRN8-98765"));
        assertThat(vinculos.pesquisar("profissional")).contains(new SolicitacaoVinculoService.Profissional(outro.getId(), outro.getNome()));
        vinculos.solicitar(titular, nutri.getId());
        vinculos.solicitar(titular, outro.getId());
        assertThat(vinculos.listar(titular)).isEmpty();
        var primeiro = vinculos.listarRecebidas(nutri).getFirst();
        var segundo = vinculos.listarRecebidas(outro).getFirst();
        assertThatThrownBy(() -> vinculos.decidir(titular, primeiro.id(), primeiro.versao(), true))
                .isInstanceOf(AcessoNegadoException.class);
        vinculos.decidirComoNutricionista(nutri, primeiro.id(), primeiro.versao(), true);
        assertThat(gestao.exigirAcesso(nutri, titular.getId()).getId()).isEqualTo(titular.getId());
        assertThatThrownBy(() -> vinculos.decidirComoNutricionista(outro, segundo.id(), segundo.versao(), true))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("apenas um vínculo ativo");
    }

    @Test void aceiteDosTermosELimitadoAoTitular() {
        var outro = pacientes.save(TestDataFactory.outroPaciente(encoder));
        assertThat(privacidade.aceitou(paciente)).isFalse();
        assertThatThrownBy(() -> privacidade.aceitar(paciente, "invalida")).isInstanceOf(IllegalArgumentException.class);
        privacidade.aceitar(paciente, PrivacidadeService.VERSAO);
        var aceiteOriginal = privacidade.consultarAceite(paciente);
        assertThat(aceiteOriginal.versao()).isEqualTo(PrivacidadeService.VERSAO);
        assertThat(aceiteOriginal.aceitoEm()).isNotNull();
        privacidade.aceitar(paciente, PrivacidadeService.VERSAO);
        assertThat(privacidade.consultarAceite(paciente)).isEqualTo(aceiteOriginal);
        assertThat(privacidade.aceitou(paciente)).isTrue();
        assertThat(privacidade.aceitou(outro)).isFalse();
        assertThat(privacidade.consultarAceite(outro)).isNull();
    }

    @Test void encerramentoPeloProfissionalAvisaPacienteMesmoSemConsultas() {
        gestao.desvincularNutricionista(nutri, paciente.getId());
        assertThat(vinculos.listarRespostasPaciente(paciente)).extracting(aviso -> aviso.tipo())
                .containsExactly(Tipo.ENCERRADO);
        assertThat(vinculos.listarRespostasPaciente(paciente).getFirst().nutricionistaId()).isEqualTo(nutri.getId());
        assertThat(vinculos.listarRespostas(nutri)).isEmpty();
        assertThatThrownBy(() -> gestao.desvincularNutricionista(nutri, paciente.getId()))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(vinculos.listarRespostasPaciente(paciente)).hasSize(1);
        assertThat(vinculos.listarRespostasPaciente(pacientes.save(TestDataFactory.outroPaciente(encoder)))).isEmpty();
    }

    @Test void respostasAoPedidoDoPacienteGeramAvisosDistintosEmCadaRevinculo() {
        gestao.desvincularNutricionista(nutri, paciente.getId());
        vinculos.solicitar(paciente, nutri.getId());
        var primeiro = vinculos.listarRecebidas(nutri).getFirst();
        vinculos.decidirComoNutricionista(nutri, primeiro.id(), primeiro.versao(), true);
        assertThatThrownBy(() -> vinculos.decidirComoNutricionista(nutri, primeiro.id(), primeiro.versao(), true))
                .isInstanceOf(org.springframework.orm.ObjectOptimisticLockingFailureException.class);
        gestao.desvincularNutricionista(nutri, paciente.getId());
        vinculos.solicitar(paciente, nutri.getId());
        var segundo = vinculos.listarRecebidas(nutri).getFirst();
        assertThat(segundo.id()).isEqualTo(primeiro.id());
        vinculos.decidirComoNutricionista(nutri, segundo.id(), segundo.versao(), false);
        var avisos = vinculos.listarRespostasPaciente(paciente);
        assertThat(avisos).extracting(aviso -> aviso.tipo())
                .containsExactly(Tipo.RECUSADO, Tipo.ENCERRADO, Tipo.ACEITO, Tipo.ENCERRADO);
        assertThat(avisos).extracting(aviso -> aviso.id()).doesNotHaveDuplicates();
        assertThat(vinculos.listarRespostas(nutri)).isEmpty();
    }
}
