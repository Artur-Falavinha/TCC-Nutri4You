package com.nutri4you.backend.controller;

import com.nutri4you.backend.model.*;
import com.nutri4you.backend.repository.*;
import com.nutri4you.backend.service.*;
import com.nutri4you.backend.support.TestDataFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Clock;
import java.time.LocalDate;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:trocaRollback;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class TrocaNutricionistaRollbackTest {
    @Autowired PlatformTransactionManager manager;
    @Autowired PlanoAlimentarRepository planos;
    @Autowired NutricionistaRepository nutricionistas;
    @Autowired PacienteRepository pacientes;
    @Autowired RelacaoClinicaRepository relacoes;
    @Autowired GestaoPacienteService gestao;
    @Autowired SolicitacaoVinculoService vinculos;
    @Autowired PasswordEncoder encoder;
    @Autowired Clock clock;

    @Test
    void falhaNaTransacaoRestauraDietaEVinculoPendente() {
        var tx = new TransactionTemplate(manager);
        int[] ids = tx.execute(status -> {
            var antigo = nutricionistas.save(TestDataFactory.nutricionista(encoder));
            var novo = nutricionistas.save(TestDataFactory.nutricionistaConfirmado(
                    "Novo", "novo@teste.com", encoder.encode("senha123"), "CRN-NOVO"));
            var paciente = pacientes.save(TestDataFactory.pacienteConfirmado(encoder));
            var dieta = new PlanoAlimentar(paciente, antigo);
            dieta.editar("Plano anterior", null, LocalDate.now(clock), LocalDate.now(clock).plusDays(5), null);
            dieta.publicar();
            dieta = planos.saveAndFlush(dieta);
            gestao.vincular(novo, paciente.getId());
            var convite = relacoes.findByPaciente_IdAndNutricionista_Id(paciente.getId(), novo.getId()).orElseThrow();
            return new int[]{paciente.getId(), dieta.getId(), convite.getId()};
        });
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
            var convite = relacoes.findById(ids[2]).orElseThrow();
            vinculos.decidir(pacientes.findById(ids[0]).orElseThrow(), convite.getId(), convite.getVersao(), true);
            assertThat(planos.findById(ids[1]).orElseThrow().getStatus()).isEqualTo("SUBSTITUIDO");
            throw new IllegalStateException("Falha simulada após ativar vínculo");
        })).isInstanceOf(IllegalStateException.class);
        tx.executeWithoutResult(status -> {
            assertThat(planos.findById(ids[1]).orElseThrow().getStatus()).isEqualTo("PUBLICADO");
            assertThat(planos.findById(ids[1]).orElseThrow().getSubstituidaEm()).isNull();
            assertThat(relacoes.findById(ids[2]).orElseThrow().getStatus()).isEqualTo(StatusRelacaoClinica.PENDENTE);
        });
    }
}
