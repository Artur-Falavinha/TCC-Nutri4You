package com.nutri4you.backend.service;

import com.nutri4you.backend.repository.PlanoAlimentarRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.LocalDate;

@Service
public class EncerramentoDietaService {
    private final PlanoAlimentarRepository planos;
    private final Clock clock;

    public EncerramentoDietaService(PlanoAlimentarRepository planos, Clock clock) {
        this.planos = planos;
        this.clock = clock;
    }

    // O chamador já bloqueou o paciente, o mesmo recurso usado na publicação.
    @Transactional(propagation = Propagation.MANDATORY)
    public void aoAtivarVinculo(Integer pacienteId, Integer novoNutricionistaId) {
        LocalDate hoje = LocalDate.now(clock);
        planos.findByPaciente_IdOrderByIdDesc(pacienteId).stream()
                .filter(p -> !p.getNutricionista().getId().equals(novoNutricionistaId))
                .filter(p -> "PUBLICADO".equals(p.getStatus())
                        || ("SUBSTITUIDO".equals(p.getStatus()) && p.getSubstituidaEm() != null))
                .filter(p -> p.getVigenciaFim() == null || !p.getVigenciaFim().isBefore(hoje))
                .filter(p -> p.getSubstituidaEm() == null || !p.getSubstituidaEm().isBefore(hoje))
                .forEach(p -> p.encerrarPorNovoVinculo(hoje));
        planos.flush();
    }
}
