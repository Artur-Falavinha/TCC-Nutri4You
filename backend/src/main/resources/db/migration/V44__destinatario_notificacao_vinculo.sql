ALTER TABLE notificacao_resposta_vinculo
    ADD COLUMN destinatario VARCHAR(16) NOT NULL DEFAULT 'NUTRICIONISTA';

CREATE INDEX idx_notificacao_vinculo_destinatario
    ON notificacao_resposta_vinculo (destinatario, id DESC);
