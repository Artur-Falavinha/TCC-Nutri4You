package com.nutri4you.backend.controller;

import com.nutri4you.backend.model.TipoCadastro;
import com.nutri4you.backend.repository.NutricionistaRepository;
import com.nutri4you.backend.repository.PacienteRepository;
import com.nutri4you.backend.service.EmailNotificationService;
import com.nutri4you.backend.service.PrivacidadeService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CadastroEmailControllerTest {

    private static final String SENHA = "SenhaTeste123";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private NutricionistaRepository nutricionistas;
    @Autowired
    private PacienteRepository pacientes;
    @MockitoSpyBean
    private EmailNotificationService notificacoes;

    @ParameterizedTest
    @EnumSource(TipoCadastro.class)
    void soCriaContaDepoisDaConfirmacaoEDaSenha(TipoCadastro perfil) throws Exception {
        String email = "cadastro+" + perfil.name().toLowerCase(Locale.ROOT) + "@example.test";
        UUID token = iniciar(email, perfil);
        verificarContaInexistente(email);

        confirmar(token, perfil)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.email").value(email))
                .andExpect(jsonPath("$.data.tipoUsuario").value(perfil.name()))
                .andExpect(jsonPath("$.data.expiraEm").isNotEmpty());
        verificarContaInexistente(email);

        concluir(perfil, email, token, true).andExpect(status().isCreated());
        enviar("/api/v1/auth/login", """
                {"email":"%s","senha":"%s"}
                """.formatted(email, SENHA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tipoUsuario").value(perfil.name()));

        confirmar(token, perfil).andExpect(status().isBadRequest());
    }

    @ParameterizedTest
    @EnumSource(TipoCadastro.class)
    void cadastroMobileRecusaEmailDeQualquerContaExistente(TipoCadastro perfilExistente) throws Exception {
        String email = "email-em-uso-" + perfilExistente.name().toLowerCase(Locale.ROOT) + "@example.test";
        UUID token = iniciar(email, perfilExistente);
        confirmar(token, perfilExistente).andExpect(status().isOk());
        concluir(perfilExistente, email, token, true).andExpect(status().isCreated());

        solicitarInicio(email.toUpperCase(Locale.ROOT), TipoCadastro.PACIENTE)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("EMAIL_EM_USO"))
                .andExpect(jsonPath("$.message").value("Já existe uma conta com esse e-mail."));
        solicitarInicio(email, TipoCadastro.NUTRICIONISTA)
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.data.token").doesNotExist());

        verify(notificacoes, times(1)).agendarInicioCadastro(eq(email), any(TipoCadastro.class), any(UUID.class));
    }

    @Test
    void cadastroDeNutricionistaExigeConfirmacaoPrevia() throws Exception {
        String email = "sem-confirmacao@example.test";
        UUID token = iniciar(email, TipoCadastro.NUTRICIONISTA);
        concluir(TipoCadastro.NUTRICIONISTA, email, token, true).andExpect(status().isBadRequest());
        verificarContaInexistente(email);
    }

    @Test
    void pacienteConfirmaNoComputadorEConcluiNoAppSemDigitarCodigo() throws Exception {
        String email = "cadastro-do-app@example.test";
        var inicio = enviar("/api/v1/cadastros/iniciar", """
                {"email":"%s","tipoUsuario":"PACIENTE","acompanharNoApp":true}
                """.formatted(email))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.data.token").doesNotExist())
                .andReturn();
        var objeto = new tools.jackson.databind.ObjectMapper().readTree(inicio.getResponse().getContentAsByteArray());
        UUID acompanhamento = UUID.fromString(objeto.path("data").path("acompanhamento").asText());
        var captura = ArgumentCaptor.forClass(UUID.class);
        verify(notificacoes).agendarInicioCadastro(eq(email), eq(TipoCadastro.PACIENTE), captura.capture());
        UUID codigoDoEmail = captura.getValue();
        assertThat(acompanhamento).isNotEqualTo(codigoDoEmail);

        acompanhar(acompanhamento).andExpect(status().isNoContent());
        confirmar(acompanhamento, TipoCadastro.PACIENTE).andExpect(status().isBadRequest());
        concluir(TipoCadastro.PACIENTE, email, acompanhamento, true).andExpect(status().isBadRequest());
        confirmar(codigoDoEmail, TipoCadastro.PACIENTE)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.continuarNoApp").value(true));
        acompanhar(codigoDoEmail).andExpect(status().isBadRequest());
        acompanhar(acompanhamento).andExpect(status().isOk()).andExpect(jsonPath("$.data.email").value(email));
        concluir(TipoCadastro.PACIENTE, email, acompanhamento, true).andExpect(status().isCreated());
        acompanhar(acompanhamento).andExpect(status().isBadRequest());
    }

    @Test
    void comprovanteNaoAutorizaOutroPerfilOuEmail() throws Exception {
        String email = "vinculo-comprovante@example.test";
        UUID token = iniciar(email, TipoCadastro.PACIENTE);
        confirmar(token, TipoCadastro.PACIENTE).andExpect(status().isOk());

        concluir(TipoCadastro.NUTRICIONISTA, email, token, true).andExpect(status().isBadRequest());
        concluir(TipoCadastro.PACIENTE, "outro@example.test", token, true).andExpect(status().isBadRequest());
        verificarContaInexistente(email);
        verificarContaInexistente("outro@example.test");
    }

    @Test
    void exigeDeclaracaoDoCrnAntesDeCriarNutricionista() throws Exception {
        String email = "sem-declaracao@example.test";
        UUID token = iniciar(email, TipoCadastro.NUTRICIONISTA);
        confirmar(token, TipoCadastro.NUTRICIONISTA).andExpect(status().isOk());
        concluir(TipoCadastro.NUTRICIONISTA, email, token, false).andExpect(status().isBadRequest());
        verificarContaInexistente(email);
    }

    @ParameterizedTest
    @EnumSource(TipoCadastro.class)
    void exigeAceiteDaVersaoAtualNosDoisCadastros(TipoCadastro perfil) throws Exception {
        String email = "termos-" + perfil.name().toLowerCase(Locale.ROOT) + "@example.test";
        UUID token = iniciar(email, perfil);
        confirmar(token, perfil).andExpect(status().isOk());

        String caminho = perfil == TipoCadastro.PACIENTE
                ? "/api/v1/pacientes/autocadastro" : "/api/v1/nutricionistas/autocadastro";
        enviar(caminho, """
                {"nome":"Cadastro Teste","email":"%s","tokenCadastro":"%s","senha":"%s",
                "crn":"CRN8-70290","crnDeclarado":true}
                """.formatted(email, token, SENHA))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Leia e aceite a versão atual dos termos de uso."));
        verificarContaInexistente(email);
        concluir(perfil, email, token, true).andExpect(status().isCreated());
    }

    private UUID iniciar(String email, TipoCadastro perfil) throws Exception {
        solicitarInicio(email, perfil)
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.data.token").doesNotExist());

        var captura = ArgumentCaptor.forClass(UUID.class);
        verify(notificacoes).agendarInicioCadastro(eq(email), eq(perfil), captura.capture());
        return captura.getValue();
    }

    private ResultActions solicitarInicio(String email, TipoCadastro perfil) throws Exception {
        return enviar("/api/v1/cadastros/iniciar", """
                {"email":"%s","tipoUsuario":"%s"}
                """.formatted(email, perfil));
    }

    private ResultActions confirmar(UUID token, TipoCadastro perfil) throws Exception {
        return enviar("/api/v1/cadastros/confirmar", """
                {"token":"%s","tipoUsuario":"%s"}
                """.formatted(token, perfil));
    }

    private ResultActions acompanhar(UUID acompanhamento) throws Exception {
        return enviar("/api/v1/cadastros/acompanhar", """
                {"acompanhamento":"%s"}
                """.formatted(acompanhamento));
    }

    private ResultActions concluir(TipoCadastro perfil, String email, UUID token, boolean declarouCrn) throws Exception {
        if (perfil == TipoCadastro.PACIENTE) {
            return enviar("/api/v1/pacientes/autocadastro", """
                    {"nome":"Paciente Teste","email":"%s","tokenCadastro":"%s",
                     "cpf":"012.345.678-90","versaoTermos":"%s","senha":"%s"}
                    """.formatted(email, token, PrivacidadeService.VERSAO, SENHA));
        }
        return enviar("/api/v1/nutricionistas/autocadastro", """
                {"nome":"Nutricionista Teste","email":"%s","tokenCadastro":"%s",
                 "crn":"CRN8-70290","crnDeclarado":%s,"versaoTermos":"%s","senha":"%s"}
                """.formatted(email, token, declarouCrn, PrivacidadeService.VERSAO, SENHA));
    }

    private ResultActions enviar(String caminho, String corpo) throws Exception {
        return mvc.perform(post(caminho).contentType(MediaType.APPLICATION_JSON).content(corpo));
    }

    private void verificarContaInexistente(String email) {
        assertThat(nutricionistas.existsByEmail(email)).isFalse();
        assertThat(pacientes.existsByEmail(email)).isFalse();
    }
}
