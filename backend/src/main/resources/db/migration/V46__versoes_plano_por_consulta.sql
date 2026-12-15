SET LOCAL lock_timeout = '5s';

-- A consulta admite um plano inicial. A V41 limita cada versão a um sucessor direto.
CREATE UNIQUE INDEX uq_plano_inicial_consulta ON plano_alimentar (id_consulta)
    WHERE id_consulta IS NOT NULL AND id_plano_anterior IS NULL AND status <> 'EXCLUIDO';

DROP INDEX uq_plano_visivel_consulta;
