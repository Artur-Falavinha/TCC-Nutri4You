package com.nutri4you.backend.service;

import com.nutri4you.backend.dto.PrescricaoDTO.*;
import com.nutri4you.backend.exception.PlanoNaoEncontradoException;
import com.nutri4you.backend.model.*;
import com.nutri4you.backend.repository.ConsumoDiarioRepository;
import com.nutri4you.backend.support.ClinicalServiceTestSupport;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import static org.assertj.core.api.Assertions.*;

class ConsumoRefeicaoServiceTest extends ClinicalServiceTestSupport {
    @Autowired PrescricaoService planosService;
    @Autowired ConsumoRefeicaoService service;
    @Autowired ClinicoService clinico;
    @Autowired ConsumoDiarioRepository diarios;
    @Autowired EntityManager em;
    private int publicar(Integer dia) {
        var a = alimentos.saveAndFlush(new Alimento("Arroz", BigDecimal.valueOf(100), BigDecimal.TEN, BigDecimal.valueOf(20), BigDecimal.ONE));
        var p = planosService.criar(nutri, paciente.getId(), null, new PlanoRequest("Consumo", null, hoje(), hoje().plusDays(10),
                new Nutrientes(BigDecimal.valueOf(2000), BigDecimal.valueOf(100), BigDecimal.valueOf(200), BigDecimal.valueOf(50)), null,
                List.of(new RefeicaoRequest("Almoço", LocalTime.NOON, dia, List.of(new ItemRequest(a.getId(), BigDecimal.valueOf(250)))))));
        return planosService.publicar(nutri, paciente.getId(), null, p.id(), p.versao()).refeicoes().getFirst().id();
    }
    @Test void marcaDesmarcaPersisteEAtualizaProgressoSemDuplicar() {
        int id = publicar(hoje().getDayOfWeek().getValue());
        var request = new ConsumoRefeicaoService.Marcacao(hoje(), true);
        assertThat(service.marcar(paciente, id, request).totais().kcal()).isEqualByComparingTo("250");
        service.marcar(paciente, id, request); em.flush(); em.clear();
        assertThat(service.consultar(paciente, hoje()).refeicoes().getFirst().consumida()).isTrue();
        assertThat(clinico.consumoDiarioProgresso(paciente).caloriasConsumidas()).isEqualTo(250);
        assertThat(service.marcar(paciente, id, new ConsumoRefeicaoService.Marcacao(hoje(), false)).totais().kcal()).isEqualByComparingTo("0");
        assertThat(service.consultar(paciente, hoje()).refeicoes().getFirst().consumida()).isFalse();
    }

    @Test void dashboardConsideraApenasRefeicoesPrevistasHojeNoPlanoVigente() {
        LocalDate dia = hoje();
        var alimento = alimentos.save(new Alimento("Arroz", BigDecimal.valueOf(100), BigDecimal.TEN,
                BigDecimal.valueOf(20), BigDecimal.ONE));
        var anterior = rascunho(dia.minusDays(2), dia.minusDays(1));
        var antiga = adicionarRefeicao(anterior, alimento, "Refeição antiga", LocalTime.NOON, null, 900);
        anterior.publicar();
        planos.saveAndFlush(anterior);
        var vigente = rascunho(dia, dia.plusDays(5));
        vigente.editar("Dieta da semana", null, dia, dia.plusDays(5),
                new Nutrientes(BigDecimal.valueOf(2000), BigDecimal.valueOf(100), BigDecimal.valueOf(220), BigDecimal.TEN));
        var cafe = adicionarRefeicao(vigente, alimento, "Café", LocalTime.of(8, 0), null, 100);
        var almoco = adicionarRefeicao(vigente, alimento, "Almoço", LocalTime.NOON, dia.getDayOfWeek().getValue(), 300);
        var amanha = adicionarRefeicao(vigente, alimento, "Outro dia", LocalTime.NOON,
                dia.plusDays(1).getDayOfWeek().getValue(), 1000);
        vigente.publicar();
        planos.saveAndFlush(vigente);
        var futuro = rascunho(dia.plusDays(6), dia.plusDays(10));
        adicionarRefeicao(futuro, alimento, "Dieta futura", LocalTime.NOON, null, 800);
        futuro.publicar();
        planos.saveAndFlush(futuro);
        registrarConsumo(antiga, dia);
        registrarConsumo(amanha, dia);
        registrarConsumo(cafe, dia.minusDays(1));
        diarios.saveAndFlush(new ConsumoDiario(paciente, dia, BigDecimal.valueOf(1850),
                BigDecimal.valueOf(140), BigDecimal.valueOf(210), BigDecimal.TEN, 1500));

        var inicial = clinico.dashboardPaciente(paciente);
        assertThat(inicial.dietaAtiva().idPlano()).isEqualTo(vigente.getId());
        assertThat(inicial.totalPrescrito().kcal()).isEqualByComparingTo("400");
        assertThat(inicial.totalPrescrito().proteinas()).isEqualByComparingTo("40");
        assertThat(inicial.totalPrescrito().carboidratos()).isEqualByComparingTo("80");
        assertThat(inicial.consumo().metaCalorias()).isEqualTo(2000);
        assertThat(inicial.consumo().caloriasConsumidas()).isZero();
        assertThat(inicial.consumo().proteinas()).isZero();
        assertThat(inicial.consumo().carboidratos()).isZero();

        service.marcar(paciente, cafe.getId(), new ConsumoRefeicaoService.Marcacao(dia, true));
        var parcial = clinico.dashboardPaciente(paciente).consumo();
        assertThat(parcial.caloriasConsumidas()).isEqualTo(100);
        assertThat(parcial.proteinas()).isEqualTo(10);
        assertThat(parcial.carboidratos()).isEqualTo(20);

        service.marcar(paciente, almoco.getId(), new ConsumoRefeicaoService.Marcacao(dia, true));
        var completo = clinico.dashboardPaciente(paciente).consumo();
        assertThat(completo.caloriasConsumidas()).isEqualTo(400);
        assertThat(completo.proteinas()).isEqualTo(40);
        assertThat(completo.carboidratos()).isEqualTo(80);

        service.marcar(paciente, cafe.getId(), new ConsumoRefeicaoService.Marcacao(dia, false));
        assertThat(clinico.dashboardPaciente(paciente).consumo().caloriasConsumidas()).isEqualTo(300);
    }

    @Test void dashboardPreservaNutrientesDesconhecidosETotalZero() {
        LocalDate dia = hoje();
        var alimento = alimentos.save(new Alimento("Alimento legado", BigDecimal.valueOf(100), null,
                BigDecimal.ZERO, BigDecimal.ONE));
        var plano = rascunho(dia, dia.plusDays(1));
        var refeicao = adicionarRefeicao(plano, alimento, "Café", LocalTime.of(8, 0), null, 100);
        plano.publicar();
        planos.saveAndFlush(plano);
        registrarConsumo(refeicao, dia);

        var dashboard = clinico.dashboardPaciente(paciente);
        assertThat(dashboard.totalPrescrito().proteinas()).isNull();
        assertThat(dashboard.consumo().proteinas()).isNull();
        assertThat(dashboard.totalPrescrito().carboidratos()).isEqualByComparingTo("0");
        assertThat(dashboard.consumo().carboidratos()).isZero();
        assertThat(dashboard.consumo().caloriasConsumidas()).isEqualTo(100);
    }

    private Refeicao adicionarRefeicao(PlanoAlimentar plano, Alimento alimento, String nome, LocalTime horario,
            Integer diaSemana, int gramas) {
        var refeicao = new Refeicao(plano, nome, horario);
        refeicao.definirDiaSemana(diaSemana);
        refeicao.adicionar(alimento, BigDecimal.valueOf(gramas));
        plano.getRefeicoes().add(refeicao);
        em.persist(refeicao);
        return refeicao;
    }

    private void registrarConsumo(Refeicao refeicao, LocalDate dia) {
        var registro = new ConsumoRefeicao(paciente, refeicao, dia);
        registro.marcar(true);
        em.persist(registro);
    }
    @Test void historicoEFuturoSomenteLeitura() {
        int id = publicar(null);
        var plano = planos.sobrepostos(paciente.getId(), hoje(), hoje()).getFirst();
        plano.editar(plano.getTitulo(), null, hoje().minusDays(1), plano.getVigenciaFim(), null);
        planos.flush();
        assertThat(service.consultar(paciente, hoje().minusDays(1)).refeicoes()).hasSize(1);
        assertThat(service.consultar(paciente, hoje().minusDays(1)).editavel()).isFalse();
        for (var data : List.of(hoje().minusDays(1), hoje().plusDays(1)))
            assertThatThrownBy(() -> service.marcar(paciente, id, new ConsumoRefeicaoService.Marcacao(data, true))).isInstanceOf(IllegalArgumentException.class);
        var futuro = service.consultar(paciente, hoje().plusDays(1));
        assertThat(futuro.data()).isEqualTo(hoje().plusDays(1));
        assertThat(futuro.editavel()).isFalse();
        assertThat(futuro.refeicoes()).hasSize(1);
        assertThat(futuro.refeicoes().getFirst().consumida()).isFalse();
        assertThat(service.consultar(paciente, hoje().plusDays(11)).refeicoes()).isEmpty();
    }
    @Test void naoPermiteRefeicaoDeOutroDiaOuOutroPaciente() {
        int id = publicar(hoje().plusDays(1).getDayOfWeek().getValue());
        assertThatThrownBy(() -> service.marcar(paciente, id, new ConsumoRefeicaoService.Marcacao(hoje(), true))).isInstanceOf(PlanoNaoEncontradoException.class);
        var outro = pacientes.save(com.nutri4you.backend.support.TestDataFactory.outroPaciente(encoder));
        assertThatThrownBy(() -> service.marcar(outro, id, new ConsumoRefeicaoService.Marcacao(hoje(), true))).isInstanceOf(PlanoNaoEncontradoException.class);
    }

    @Test void consultaUsaConsumoEMetasDoDiaSelecionado() {
        int id = publicar(null);
        service.marcar(paciente, id, new ConsumoRefeicaoService.Marcacao(hoje(), true));
        assertThat(service.consultar(paciente, hoje()).totais().kcal()).isEqualByComparingTo("250");
        var amanha = service.consultar(paciente, hoje().plusDays(1));
        assertThat(amanha.totais().kcal()).isZero();
        assertThat(amanha.metas().kcal()).isEqualByComparingTo("2000");

        var inicioFuturo = hoje().plusDays(11);
        var futuro = rascunho(inicioFuturo, inicioFuturo.plusDays(1));
        futuro.editar("Próximo plano", null, inicioFuturo, inicioFuturo.plusDays(1),
                new Nutrientes(BigDecimal.valueOf(1800), BigDecimal.valueOf(90), BigDecimal.valueOf(180), BigDecimal.valueOf(60)));
        futuro.publicar();
        planos.saveAndFlush(futuro);
        assertThat(service.consultar(paciente, inicioFuturo).metas().kcal()).isEqualByComparingTo("1800");
        assertThat(service.consultar(paciente, inicioFuturo.plusDays(2)).metas()).isNull();
    }
}
