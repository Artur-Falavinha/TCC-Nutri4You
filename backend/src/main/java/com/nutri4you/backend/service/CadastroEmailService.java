package com.nutri4you.backend.service;

import com.nutri4you.backend.config.EmailProperties;
import com.nutri4you.backend.model.CadastroPendente;
import com.nutri4you.backend.model.TipoCadastro;
import com.nutri4you.backend.repository.CadastroPendenteRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

@Service
public class CadastroEmailService {

    static final String LINK_INVALIDO = "Código de cadastro inválido, expirado ou já utilizado.";
    private static final Duration INTERVALO_REENVIO = Duration.ofMinutes(1);
    private static final Duration PRAZO_CONCLUSAO = Duration.ofMinutes(30);

    private final CadastroPendenteRepository cadastros;
    private final ContasEmail contasEmail;
    private final EmailNotificationService notificacoes;
    private final EmailProperties emailProperties;
    private final Clock relogio;

    @PersistenceContext
    private EntityManager entidades;

    CadastroEmailService(CadastroPendenteRepository cadastros, ContasEmail contasEmail,
            EmailNotificationService notificacoes, EmailProperties emailProperties,
            Clock relogio) {
        this.cadastros = cadastros;
        this.contasEmail = contasEmail;
        this.notificacoes = notificacoes;
        this.emailProperties = emailProperties;
        this.relogio = relogio;
    }

    @Transactional
    public Inicio iniciar(String endereco, TipoCadastro tipoUsuario, boolean acompanharNoApp) {
        if (tipoUsuario == null) {
            throw new IllegalArgumentException("Informe o tipo de cadastro.");
        }
        String email = ContasEmail.normalizar(endereco);
        Instant agora = relogio.instant();
        cadastros.removerExpirados(agora);
        var existente = cadastros.findByEmail(email);
        if (contasEmail.emUso(email)) {
            return new Inicio(true, null);
        }
        if (existente.filter(cadastro -> !cadastro.podeEnviar(agora, INTERVALO_REENVIO)).isPresent()) {
            return new Inicio(false, null);
        }
        UUID token = UUID.randomUUID();
        UUID acompanhamento = acompanharNoApp && tipoUsuario == TipoCadastro.PACIENTE ? UUID.randomUUID() : null;
        CadastroPendente cadastro = existente.orElseGet(() -> new CadastroPendente(email));
        cadastro.prepararEnvio(tipoUsuario, hash(token), acompanhamento == null ? null : hash(acompanhamento), agora,
                agora.plus(Duration.ofHours(emailProperties.getConfirmacaoTtlHoras())));
        if (existente.isEmpty()) {
            entidades.persist(cadastro);
        }
        cadastros.flush();
        notificacoes.agendarInicioCadastro(email, tipoUsuario, token);
        return new Inicio(false, acompanhamento);
    }

    @Transactional
    public Confirmacao confirmar(UUID token, TipoCadastro tipoEsperado) {
        CadastroPendente cadastro = exigirValido(cadastros.findByTokenHash(hashObrigatorio(token)), tipoEsperado);
        cadastro.confirmar(relogio.instant().truncatedTo(ChronoUnit.MICROS), PRAZO_CONCLUSAO);
        return confirmacao(cadastro);
    }

    @Transactional
    public Optional<Confirmacao> acompanhar(UUID acompanhamento) {
        CadastroPendente cadastro = exigirValido(
                cadastros.findByAcompanhamentoHash(hashObrigatorio(acompanhamento)), TipoCadastro.PACIENTE);
        return cadastro.isConfirmado() ? Optional.of(confirmacao(cadastro)) : Optional.empty();
    }

    @Transactional
    public String consumir(UUID token, TipoCadastro tipo, String endereco) {
        String tokenHash = hashObrigatorio(token);
        var pendente = cadastros.findByTokenHash(tokenHash);
        if (pendente.isEmpty() && tipo == TipoCadastro.PACIENTE) {
            pendente = cadastros.findByAcompanhamentoHash(tokenHash);
        }
        CadastroPendente cadastro = exigirValido(pendente, tipo);
        if (!cadastro.isConfirmado() || !cadastro.getEmail().equals(ContasEmail.normalizar(endereco))) {
            throw new IllegalArgumentException(LINK_INVALIDO);
        }
        String email = cadastro.getEmail();
        contasEmail.bloquearEscritas();
        if (contasEmail.emUso(email)) {
            throw new IllegalArgumentException("E-mail já está em uso no sistema.");
        }
        cadastros.delete(cadastro);
        return email;
    }

    private CadastroPendente exigirValido(Optional<CadastroPendente> pendente, TipoCadastro tipoEsperado) {
        return pendente.filter(cadastro -> !cadastro.expirou(relogio.instant()))
                .filter(cadastro -> tipoEsperado == null || tipoEsperado == cadastro.getTipoUsuario())
                .orElseThrow(() -> new IllegalArgumentException(LINK_INVALIDO));
    }

    private static String hashObrigatorio(UUID token) {
        if (token == null) {
            throw new IllegalArgumentException(LINK_INVALIDO);
        }
        return hash(token);
    }

    private static Confirmacao confirmacao(CadastroPendente cadastro) {
        return new Confirmacao(cadastro.getEmail(), cadastro.getTipoUsuario(), cadastro.getExpiraEm(),
                cadastro.temAcompanhamento());
    }

    static String hash(UUID token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.toString().getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 indisponível.", exception);
        }
    }

    public record Inicio(boolean emailEmUso, UUID acompanhamento) {}

    public record Confirmacao(String email, TipoCadastro tipoUsuario, Instant expiraEm, boolean continuarNoApp) {}
}
