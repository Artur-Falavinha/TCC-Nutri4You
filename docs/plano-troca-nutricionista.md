# Encerramento de dietas ao aceitar novo vínculo

## Regra

Ao ativar um vínculo, encerrar dietas publicadas vigentes ou futuras de outros
nutricionistas. A solicitação ou a recusa não alteram dietas. A regra de um vínculo
ativo por paciente continua válida; o anterior precisa ser encerrado primeiro.
Revincular ao mesmo profissional não encerra as prescrições dele.

## Implementação

- Não alterar o esquema, atributos de domínio, status permitidos ou contratos da API.
- Reutilizar o status SUBSTITUIDO e o campo substituida_em já existentes.
- Preservar autoria, conteúdo, datas planejadas e registros de consumo.
- Registrar em substituida_em o último dia de vigência efetiva: o dia anterior à
  troca, no fuso da clínica. O plano deixa de ser vigente no dia da troca, liberando
  publicação do novo profissional nesse mesmo dia. As datas planejadas ficam intactas.
- Manter o plano disponível para consultas históricas anteriores ao encerramento;
  consumos já registrados no dia da troca continuam disponíveis no diário.
- Compartilhar a operação entre aceite de convite, aceite de pedido do paciente e
  confirmação de primeiro agendamento, dentro da transação e do bloqueio do paciente.
- Avisar nas confirmações de vínculo/agendamento e exibir ausência de prescrição no mobile.

## Validação

Testar dietas vigentes, futuras, expiradas, legadas sem fim, consumos do dia,
publicação imediata pelo novo profissional, recusa, rollback e revínculo ao mesmo
profissional. Executar testes direcionados de backend/mobile e build do web.
