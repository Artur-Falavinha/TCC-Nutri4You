package com.nutri4you.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

@Entity
@Table(name = "notificacao_resposta_vinculo", uniqueConstraints =
        @UniqueConstraint(name = "uq_notificacao_resposta_vinculo", columnNames = {"id_relacao", "versao_relacao"}))
public class NotificacaoRespostaVinculo {
    public enum Tipo { ACEITO, RECUSADO, ENCERRADO }
    public enum Destinatario { PACIENTE, NUTRICIONISTA }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_relacao", nullable = false)
    private RelacaoClinica relacao;

    @Column(name = "versao_relacao", nullable = false)
    private long versaoRelacao;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Tipo tipo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Destinatario destinatario = Destinatario.NUTRICIONISTA;

    @Column(name = "criada_em", nullable = false)
    private Instant criadaEm;

    protected NotificacaoRespostaVinculo() {
    }

    public NotificacaoRespostaVinculo(RelacaoClinica relacao, Tipo tipo, Instant criadaEm) {
        this(relacao, tipo, criadaEm, Destinatario.NUTRICIONISTA);
    }

    public NotificacaoRespostaVinculo(RelacaoClinica relacao, Tipo tipo, Instant criadaEm, Destinatario destinatario) {
        this.relacao = relacao;
        this.versaoRelacao = relacao.getVersao();
        this.tipo = tipo;
        this.criadaEm = criadaEm;
        this.destinatario = destinatario;
    }
}
