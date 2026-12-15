# Arquitetura e regras centrais

## Componentes

O Nutri4You tem duas interfaces que consomem uma API REST comum:

| Componente | Tecnologia | Código |
| --- | --- | --- |
| Portal do nutricionista | Angular 19 e TypeScript | [web](../web/) |
| Aplicativo do paciente | Expo SDK 58 e React Native 0.88 | [mobile](../mobile/) |
| API | Java 21, Spring Boot 4, Spring Security e JPA | [backend](../backend/) |
| Persistência | PostgreSQL 16 e Flyway | [Migrações](../backend/src/main/resources/db/migration/) |
| Infraestrutura local | Docker Compose | [Configuração](../docker-compose.yaml) |

Controllers recebem as requisições, services aplicam regras de negócio e repositories acessam o banco. DTOs definem os dados trocados com os clientes. A API concentra autenticação, autorização e validações clínicas.

## Persistência

O SQL de [inicialização](../database/init.sql) cria a base inicial em um volume novo. As migrações Flyway evoluem o esquema de bases novas ou existentes. O Hibernate não gera o esquema de produção. Não altere uma migração já aplicada: crie outra versão para modificar o banco.

Os domínios principais são contas, termos, relações clínicas, agenda, consultas, anamnese, avaliação antropométrica, prescrição, alimentos, compras, consumo, exames e notificações. Os modelos relacionais da entrega acadêmica estão na especificação técnica; a definição executável atual é a sequência de migrações.

## Regras centrais

- O paciente mantém somente um vínculo clínico ativo. Ambos os perfis podem solicitar vínculo; o destinatário aceita ou recusa.
- Não há ação de cancelamento de solicitação pendente pelo solicitante.
- O paciente sem vínculo pode solicitar uma consulta normal. A solicitação não concede acesso clínico: o aceite do nutricionista confirma a consulta e ativa o vínculo.
- O encerramento revoga o acesso clínico do nutricionista e preserva os registros. Consultas confirmadas do par e solicitações futuras pendentes são canceladas segundo as regras do serviço.
- Um novo convite após o encerramento exige novo aceite. Os avisos de decisões e encerramento são destinados ao outro participante e identificam cada ciclo de vínculo.
- Consultas duram 45 minutos. O estado de atendimento em andamento corresponde a `CONFIRMADA` com `iniciadaEm` preenchido; a conclusão usa `REALIZADA`.
- O plano alimentar é elaborado pelo nutricionista. Rascunhos admitem preenchimento incompleto; publicar exige vigência válida, refeições com alimentos e nutrientes calculáveis e ausência de sobreposição indevida.
- Um plano publicado não é editado diretamente. A edição vinculada cria um rascunho e, quando publicada, substitui o anterior com início no dia seguinte em São Paulo.
- Uma consulta pode reunir várias versões do mesmo plano. A [V46](../backend/src/main/resources/db/migration/V46__versoes_plano_por_consulta.sql) limita a um o número de planos iniciais não excluídos por consulta. Cada edição preserva o paciente, o nutricionista e a consulta de origem. A [V41](../backend/src/main/resources/db/migration/V41__edicao_dieta_publicada.sql) permite um único sucessor direto por versão. Planos sem consulta continuam permitidos.
- Substitutos alimentares são alternativas informativas; não alteram automaticamente consumo ou compras.
- Exames passam por `PENDENTE`, `ENVIADO` e `ANALISADO`. O paciente não pode substituir ou remover o anexo depois da análise.

## Integrações

O envio de e-mail usa console ou SMTP. Google Agenda é um atalho para criar um evento: o usuário decide salvá-lo, e alterações posteriores exigem atualização manual no calendário externo. Não existe sincronização automática com a conta Google.

Os avisos do aplicativo aparecem no sino e na central, com atualização periódica e na retomada do app. Não são notificações push do sistema operacional.
