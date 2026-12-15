# API REST

Base local: `http://localhost:8080/api/v1`. Rotas protegidas recebem `Authorization: Bearer TOKEN`.

As respostas bem-sucedidas usam `data`, `message` e `timestamp`. Erros usam `status`, `error`, `message` e, quando disponíveis, `path` e detalhes de validação. Os clientes desembrulham `data`.

Use os [controllers](../backend/src/main/java/com/nutri4you/backend/controller/) e [DTOs](../backend/src/main/java/com/nutri4you/backend/dto/) para conferir parâmetros e estruturas completas. Esta referência apresenta as rotas principais sem duplicar todos os contratos do código.

## Contas e acesso

| Método | Rota sem o prefixo da API | Uso |
| --- | --- | --- |
| GET | `/health` | Estado do serviço |
| POST | `/cadastros/iniciar` | Enviar confirmação de cadastro |
| POST | `/cadastros/confirmar` | Confirmar o código de cadastro |
| POST | `/nutricionistas/autocadastro` | Concluir cadastro de nutricionista |
| POST | `/pacientes/autocadastro` | Concluir cadastro de paciente |
| POST | `/auth/login` | Autenticar e obter JWT |
| POST | `/auth/recuperar-senha` | Solicitar recuperação |
| POST | `/auth/redefinir-senha` | Redefinir com código válido |
| GET / PUT | `/usuarios/me` | Consultar ou atualizar o paciente autenticado |
| POST | `/usuarios/me/email/iniciar` e `/usuarios/me/email/confirmar` | Iniciar ou confirmar troca de e-mail |
| GET | `/privacidade/termos` | Abrir termos em PDF |
| GET | `/privacidade/me/termos` | Consultar aceite registrado |

## Vínculos e agenda

| Método | Rota sem o prefixo da API | Uso |
| --- | --- | --- |
| GET | `/gestao-pacientes` | Listar pacientes com vínculo ativo, sem CPF. O portal filtra a lista por nome, e-mail ou telefone. |
| GET | `/gestao-pacientes/busca` | Informar e-mail ou CPF exato para convidar. O objeto `data` contém apenas `id` e `nome`. |
| GET | `/gestao-pacientes/{id}` | Consultar a ficha, incluindo o CPF, somente com vínculo ativo. |
| POST | `/gestao-pacientes/{id}/vincular` | Convidar paciente |
| DELETE | `/gestao-pacientes/{id}/relacao` | Encerrar pelo nutricionista |
| DELETE | `/usuarios/me/nutricionistas/{id}/relacao` | Encerrar pelo paciente |
| GET | `/usuarios/me/solicitacoes-vinculo` | Convites recebidos pelo paciente |
| POST | `/usuarios/me/solicitacoes-vinculo/{id}/decisao` | Paciente responde ao convite |
| POST | `/usuarios/me/solicitacoes-vinculo/nutricionistas/{id}` | Paciente solicita vínculo |
| GET | `/agenda-nutricionista/notificacoes/vinculos` | Pedidos recebidos pelo nutricionista |
| POST | `/agenda-nutricionista/notificacoes/vinculos/{id}/decisao` | Nutricionista responde |
| GET / PUT | `/agenda-nutricionista/horarios` | Disponibilidade semanal |
| GET | `/agenda/disponibilidade` | Horários para o paciente |
| GET / POST | `/agenda/consultas` | Consultar ou solicitar agendamento |
| PUT | `/agenda/consultas/{id}/reagendamento` | Solicitar mudança de horário |
| POST | `/agenda/consultas/{id}/cancelamento` | Cancelar pelo paciente |
| GET / POST | `/gestao-pacientes/{id}/consultas` | Listar ou registrar consultas |
| POST | `/gestao-pacientes/{id}/consultas/{consultaId}/inicio` | Iniciar consulta confirmada a partir do horário agendado em São Paulo |
| PUT | `/gestao-pacientes/{id}/consultas/{consultaId}` | Salvar ou concluir atendimento |

Decisões e alterações que exigem `versao` devem enviar o valor atual retornado pela API. HTTP 409 indica conflito de versão ou de regra de negócio. “Em atendimento” não é outro status de consulta.

## Prescrição, acompanhamento e exames

- `/gestao-pacientes/{id}/anamnese`: leitura e gravação da anamnese.
- `/gestao-pacientes/{id}/avaliacoes`: avaliações antropométricas.
- `/alimentos`: busca paginada na base de alimentos.
- `/gestao-pacientes/{pacienteId}/planos-alimentares`: criação e listagem dos planos.
- `/gestao-pacientes/{pacienteId}/planos-alimentares/{id}`: detalhe, atualização e exclusão.
- `POST .../{id}/edicao`: envia `versao` do original e objeto `plano` com os dados da edição.
- `POST .../{id}/publicacao`: envia `versao`; uma edição vinculada também exige `inicioConfirmado`, correspondente ao dia seguinte em São Paulo.
- `.../{planoId}/refeicoes`: criação, alteração, exclusão e replicação de refeições, conforme [RefeicaoController](../backend/src/main/java/com/nutri4you/backend/controller/RefeicaoController.java).
- `/me/plano-alimentar`: plano disponível ao paciente.
- `/me/lista-compras`: lista por período; `dias` de 1 a 30, padrão 7.
- `/me/consumo` e `/me/consumo/refeicoes/{id}`: consumo das refeições.
- `/usuarios/me/hidratacao`: registro de água.
- `/gestao-pacientes/{pacienteId}/exames`: solicitações do nutricionista.
- `/usuarios/me/exames`: exames do paciente; o subrecurso `/{id}/arquivo` recebe o anexo.
- `/gestao-pacientes/{pacienteId}/exames/{id}/analise`: parecer do nutricionista.

Na criação do plano, `consultaId` é opcional e deve identificar uma consulta longitudinal do paciente com o nutricionista autenticado. Cada consulta admite um único plano inicial não excluído. Tentar criar outro retorna HTTP 409.

Em `POST .../{id}/edicao`, a nova versão herda a consulta do plano anterior mesmo quando o cliente omite `plano.consultaId`. Informar uma consulta diferente na edição ou na atualização do rascunho retorna HTTP 400. Se já houver uma edição direta, a API retorna HTTP 409. Para retomar o rascunho, use o `rascunhoEdicaoId` informado no plano original.

Rascunhos podem ser removidos fisicamente. Planos publicados envolvidos em edições ou já substituídos têm exclusão bloqueada para preservar o histórico. O parâmetro legado `atendimentoId` deve ser omitido nos contratos de prescrição e exames.

## Notificações

O paciente consulta `/agenda/notificacoes`, `/usuarios/me/notificacoes-planos`, `/usuarios/me/notificacoes-exames` e `/usuarios/me/notificacoes-vinculos`.

O nutricionista consulta `/agenda-nutricionista/notificacoes` e seus subrecursos `/vinculos`, `/vinculos/respostas` e `/exames`. A leitura dos avisos é controlada pelos clientes. Preferências de lembrete e e-mail ficam em `/usuarios/me/lembretes-consulta` e `/agenda-nutricionista/preferencias/notificacoes-email`.
