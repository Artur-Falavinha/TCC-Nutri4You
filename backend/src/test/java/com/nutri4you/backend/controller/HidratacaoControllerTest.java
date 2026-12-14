package com.nutri4you.backend.controller;

import com.nutri4you.backend.service.PrivacidadeService;
import com.nutri4you.backend.model.ConsumoDiario;
import com.nutri4you.backend.model.Paciente;
import com.nutri4you.backend.model.AvaliacaoAntropometrica;
import com.nutri4you.backend.repository.AvaliacaoAntropometricaRepository;
import com.nutri4you.backend.repository.ConsumoDiarioRepository;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import com.nutri4you.backend.repository.PacienteRepository;
import com.nutri4you.backend.security.TokenService;
import com.nutri4you.backend.support.TestDataFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class HidratacaoControllerTest {
    @Autowired PrivacidadeService privacidade;
    @Autowired MockMvc mvc;
    @Autowired PacienteRepository pacientes;
    @Autowired PasswordEncoder encoder;
    @Autowired TokenService tokens;
    @Autowired ConsumoDiarioRepository consumos;
    @Autowired EntityManager entityManager;
    @Autowired Clock clock;
    @Autowired AvaliacaoAntropometricaRepository avaliacoes;
    private Paciente paciente;

    private String token;

    @BeforeEach
    void preparar() {
        paciente = pacientes.save(TestDataFactory.pacienteConfirmado(encoder));
        TestDataFactory.registrarAceite(privacidade, paciente);
        token = tokens.gerarToken(paciente);
    }

    @Test
    void hidratacaoComecaZeradaEPersisteAdicoesDoDia() throws Exception {
        mvc.perform(get("/api/v1/usuarios/me/hidratacao").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.consumidoMl").value(0))
                .andExpect(jsonPath("$.data.metaMl").value(0));
        mvc.perform(post("/api/v1/usuarios/me/hidratacao")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"quantidadeMl\":250}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.consumidoMl").value(250));
        mvc.perform(get("/api/v1/usuarios/me/hidratacao").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.consumidoMl").value(250));
    }

    @Test
    void adicionaAguaQuandoSaldoLegadoENulo() throws Exception {
        var registro = consumos.saveAndFlush(new ConsumoDiario(paciente, LocalDate.now(clock), BigDecimal.ZERO, 0));
        entityManager.createNativeQuery("update consumo_diario set agua_ml_consumida = null where id_consumo = :id")
                .setParameter("id", registro.getId()).executeUpdate();
        entityManager.clear();

        mvc.perform(post("/api/v1/usuarios/me/hidratacao")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"quantidadeMl\":250}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.consumidoMl").value(250));
    }

    @Test
    void rejeitaQuantidadeInvalida() throws Exception {
        mvc.perform(post("/api/v1/usuarios/me/hidratacao")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"quantidadeMl\":0}"))
                .andExpect(status().isBadRequest());
    }

    private void peso(Paciente titular, String peso, LocalDateTime data) {
        var avaliacao = new AvaliacaoAntropometrica(titular, data);
        avaliacao.setPeso(peso == null ? null : new BigDecimal(peso));
        avaliacoes.saveAndFlush(avaliacao);
    }

    @Test
    void metaUsaUltimoPesoValidoDoTitularEPostAceitaQuantidadeLivre() throws Exception {
        var agora = LocalDateTime.now(clock);
        peso(paciente, "70", agora.minusDays(3));
        peso(paciente, "80.50", agora.minusDays(2));
        peso(paciente, null, agora.minusDays(1));
        peso(paciente, "100", agora.plusDays(1));
        peso(pacientes.save(TestDataFactory.outroPaciente(encoder)), "120", agora);
        mvc.perform(get("/api/v1/usuarios/me/hidratacao").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.metaMl").value(2818));
        mvc.perform(post("/api/v1/usuarios/me/hidratacao").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"quantidadeMl\":375}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.consumidoMl").value(375))
                .andExpect(jsonPath("$.data.metaMl").value(2818));
    }

    @Test
    void permiteConsumoSemPesoMasNaoInventaMeta() throws Exception {
        peso(paciente, "0", LocalDateTime.now(clock).minusDays(1));
        mvc.perform(post("/api/v1/usuarios/me/hidratacao").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"quantidadeMl\":600}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.consumidoMl").value(600))
                .andExpect(jsonPath("$.data.metaMl").value(0));
    }

    @Test
    void mantemLimitePorLancamento() throws Exception {
        mvc.perform(post("/api/v1/usuarios/me/hidratacao").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"quantidadeMl\":1001}"))
                .andExpect(status().isBadRequest());
    }
}
