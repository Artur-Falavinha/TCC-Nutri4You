package com.nutri4you.backend.repository;

import com.nutri4you.backend.dto.NotificacaoRespostaVinculoDTO;
import com.nutri4you.backend.model.NotificacaoRespostaVinculo;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface NotificacaoRespostaVinculoRepository extends JpaRepository<NotificacaoRespostaVinculo, Long> {
    @Query("""
            select new com.nutri4you.backend.dto.NotificacaoRespostaVinculoDTO(
                n.id, p.id, p.nome, n.tipo, n.criadaEm)
            from NotificacaoRespostaVinculo n join n.relacao r join r.paciente p
            where r.nutricionista.id = :nutricionistaId
            order by n.id desc
            """)
    List<NotificacaoRespostaVinculoDTO> listarParaNutricionista(Integer nutricionistaId, Pageable pagina);
}
