package com.nutri4you.backend.controller;

import com.nutri4you.backend.model.*;
import com.nutri4you.backend.repository.*;
import com.nutri4you.backend.service.*;
import com.nutri4you.backend.security.TokenService;
import com.nutri4you.backend.support.TestDataFactory;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TrocaNutricionistaDietaTest {
    @Autowired EntityManager em;
    @Autowired NutricionistaRepository nutricionistas;
    @Autowired PacienteRepository pacientes;
    @Autowired RelacaoClinicaRepository relacoes;
    @Autowired PlanoAlimentarRepository planos;
    @Autowired ConsultaRepository consultas;
    @Autowired ConsumoRefeicaoRepository consumos;
    @Autowired GestaoPacienteService gestao;
    @Autowired SolicitacaoVinculoService vinculos;
    @Autowired ConsultaService atendimentos;
    @Autowired ConsumoRefeicaoService diario;
    @Autowired EncerramentoDietaService encerramento;
    @Autowired PasswordEncoder encoder;
    @Autowired TokenService tokens;
    @Autowired Clock clock;
    @Autowired MockMvc mvc;
    @Autowired PrivacidadeService privacidade;
    Nutricionista antigo, novo;
    Paciente paciente;
    LocalDate hoje;

    @BeforeEach
    void preparar() {
        hoje = LocalDate.now(clock);
        antigo = nutricionistas.save(TestDataFactory.nutricionista(encoder));
        novo = nutricionistas.save(TestDataFactory.nutricionistaConfirmado(
                "Novo Nutri", "novo@teste.com", encoder.encode("senha123"), "CRN-NOVO"));
        paciente = pacientes.save(TestDataFactory.pacienteConfirmado(encoder));
        TestDataFactory.registrarAceite(privacidade, antigo, novo, paciente);
        relacoes.saveAndFlush(RelacaoClinica.criar(paciente, antigo));
        em.createNativeQuery("""
            insert into alimento (id_alimento, codigo_taco, nome, nome_busca, categoria,
                kcal_100g, proteina_100g, carboidratos_100g, gordura_100g,
                disponivel_prescricao, catalogo_ativo, fonte, versao_fonte)
            values (1001,1001,'Arroz','arroz','Cereais',100,2,20,1,true,true,'TESTE','1')
            """).executeUpdate();
    }

    PlanoAlimentar plano(Nutricionista autor, LocalDate inicio, LocalDate fim) {
        PlanoAlimentar p = new PlanoAlimentar(paciente, autor);
        p.editar("Dieta teste", null, inicio, fim, null);
        Refeicao r = new Refeicao(p, "Almoço", java.time.LocalTime.NOON);
        r.adicionar(em.find(Alimento.class, 1001), new java.math.BigDecimal("100"));
        p.getRefeicoes().add(r);
        p.publicar();
        return planos.saveAndFlush(p);
    }

    RelacaoClinica convite() {
        gestao.desvincularPaciente(paciente, antigo.getId());
        gestao.vincular(novo, paciente.getId());
        return relacoes.findByPaciente_IdAndNutricionista_Id(paciente.getId(), novo.getId()).orElseThrow();
    }

    @Test
    void aceiteEncerraVigenteEFuturoPreservaConsumosELiberaPublicacaoHoje() throws Exception {
        PlanoAlimentar vigente = plano(antigo, hoje.minusDays(2), hoje.plusDays(2));
        PlanoAlimentar futuro = plano(antigo, hoje.plusDays(3), hoje.plusDays(10));
        PlanoAlimentar expirado = plano(antigo, hoje.minusDays(10), hoje.minusDays(3));
        Refeicao refeicao = vigente.getRefeicoes().getFirst();
        diario.marcar(paciente, refeicao.getId(), new ConsumoRefeicaoService.Marcacao(hoje, true));
        RelacaoClinica convite = convite();
        assertThat(vigente.getStatus()).isEqualTo("PUBLICADO"); // Encerrar vínculo/solicitar não encerra dieta.
        vinculos.decidir(paciente, convite.getId(), convite.getVersao(), true);
        assertThat(vigente.getStatus()).isEqualTo("SUBSTITUIDO");
        assertThat(vigente.getSubstituidaEm()).isEqualTo(hoje.minusDays(1));
        assertThat(vigente.getVigenciaFim()).isEqualTo(hoje.plusDays(2));
        assertThat(futuro.getStatus()).isEqualTo("SUBSTITUIDO");
        assertThat(expirado.getStatus()).isEqualTo("PUBLICADO");
        assertThat(planos.sobrepostos(paciente.getId(), hoje, hoje)).isEmpty();
        assertThat(planos.sobrepostos(paciente.getId(), hoje.minusDays(1), hoje.minusDays(1)))
                .extracting(PlanoAlimentar::getId).containsExactly(vigente.getId());
        assertThat(diario.consultar(paciente, hoje).refeicoes()).singleElement()
                .satisfies(r -> assertThat(r.consumida()).isTrue());
        mvc.perform(get("/api/v1/me/plano-alimentar").header("Authorization", "Bearer " + tokens.gerarToken(paciente)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty());
        String url = "/api/v1/gestao-pacientes/" + paciente.getId() + "/planos-alimentares";
        String corpo = """
            {"titulo":"Nova dieta","vigenciaInicio":"%s","vigenciaFim":"%s",
             "refeicoes":[{"nome":"Almoço","horario":"12:00","itens":[{"alimentoId":1001,"quantidadeGramas":100}]}]}
            """.formatted(hoje, hoje.plusDays(5));
        var criada = mvc.perform(post(url).header("Authorization", "Bearer " + tokens.gerarToken(novo))
                .contentType(MediaType.APPLICATION_JSON).content(corpo)).andExpect(status().isCreated()).andReturn();
        Number id = com.jayway.jsonpath.JsonPath.read(criada.getResponse().getContentAsString(), "$.data.id");
        mvc.perform(post(url + "/" + id + "/publicacao").header("Authorization", "Bearer " + tokens.gerarToken(novo))
                .contentType(MediaType.APPLICATION_JSON).content("{\"versao\":0}"))
                .andExpect(status().isOk());
        assertThat(consumos.findByPaciente_IdAndData(paciente.getId(), hoje)).hasSize(1);
        assertThatThrownBy(() -> vinculos.decidir(paciente, convite.getId(), 0L, true))
                .isInstanceOf(org.springframework.orm.ObjectOptimisticLockingFailureException.class);
    }

    @Test
    void recusarNaoEncerraDieta() {
        PlanoAlimentar p = plano(antigo, hoje, hoje.plusDays(10));
        var c = convite();
        vinculos.decidir(paciente, c.getId(), c.getVersao(), false);
        assertThat(p.getStatus()).isEqualTo("PUBLICADO");
        assertThat(p.getSubstituidaEm()).isNull();
    }

    @Test
    void aceitarPedidoDoPacienteTambemEncerraLegadoSemFim() {
        PlanoAlimentar legado = plano(antigo, null, null);
        gestao.desvincularPaciente(paciente, antigo.getId());
        vinculos.solicitar(paciente, novo.getId());
        var c = relacoes.findByPaciente_IdAndNutricionista_Id(paciente.getId(), novo.getId()).orElseThrow();
        vinculos.decidirComoNutricionista(novo, c.getId(), c.getVersao(), true);
        assertThat(legado.getStatus()).isEqualTo("SUBSTITUIDO");
        assertThat(planos.sobrepostos(paciente.getId(), hoje.plusYears(1), hoje.plusYears(1))).isEmpty();
    }

    @Test
    void confirmarPrimeiraConsultaEncerraOutrasDietasMasRevinculoMesmoAutorPreserva() {
        PlanoAlimentar anterior = plano(antigo, hoje, hoje.plusDays(2));
        PlanoAlimentar doNovo = plano(novo, hoje.plusDays(3), hoje.plusDays(4));
        gestao.desvincularPaciente(paciente, antigo.getId());
        Consulta c = consultas.saveAndFlush(new Consulta(paciente, novo, LocalDateTime.now(clock).plusDays(1), true));
        atendimentos.decidirNotificacao(novo, c.getId(), new com.nutri4you.backend.dto.DecisaoConsultaRequest(true, c.getVersao()));
        assertThat(anterior.getStatus()).isEqualTo("SUBSTITUIDO");
        assertThat(doNovo.getStatus()).isEqualTo("PUBLICADO");
        assertThat(relacoes.findByPaciente_IdAndNutricionista_IdAndStatus(paciente.getId(), novo.getId(), StatusRelacaoClinica.ATIVA)).isPresent();
    }

    @Test
    void revincularMesmoNutricionistaNaoEncerraPrescricao() {
        PlanoAlimentar p = plano(antigo, hoje, hoje.plusDays(2));
        gestao.desvincularPaciente(paciente, antigo.getId());
        gestao.vincular(antigo, paciente.getId());
        var c = relacoes.findByPaciente_IdAndNutricionista_Id(paciente.getId(), antigo.getId()).orElseThrow();
        vinculos.decidir(paciente, c.getId(), c.getVersao(), true);
        assertThat(p.getStatus()).isEqualTo("PUBLICADO");
    }

    @Test
    void consumoDesmarcadoNaoMantemRefeicaoEncerradaDisponivelParaNovoConsumo() {
        var p = plano(antigo, hoje, hoje.plusDays(2));
        var r = p.getRefeicoes().getFirst();
        diario.marcar(paciente, r.getId(), new ConsumoRefeicaoService.Marcacao(hoje, true));
        diario.marcar(paciente, r.getId(), new ConsumoRefeicaoService.Marcacao(hoje, false));
        var c = convite();
        vinculos.decidir(paciente, c.getId(), c.getVersao(), true);
        assertThat(diario.consultar(paciente, hoje).refeicoes()).isEmpty();
        assertThatThrownBy(() -> diario.marcar(paciente, r.getId(), new ConsumoRefeicaoService.Marcacao(hoje, true)))
                .isInstanceOf(com.nutri4you.backend.exception.PlanoNaoEncontradoException.class);
    }
}
