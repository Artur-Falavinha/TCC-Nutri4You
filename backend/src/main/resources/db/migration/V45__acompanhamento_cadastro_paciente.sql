ALTER TABLE cadastro_pendente ADD COLUMN acompanhamento_hash VARCHAR(64);
ALTER TABLE cadastro_pendente ADD CONSTRAINT uq_cadastro_acompanhamento_hash UNIQUE (acompanhamento_hash);
