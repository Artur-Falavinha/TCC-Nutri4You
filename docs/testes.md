# Testes e verificações

## Backend

Os testes automatizados usam H2 isolado e não devem apontar para o banco da apresentação.

Com JDK 21, execute na pasta `backend`:

```bash
./mvnw -B test
```

No Windows, também é possível executar `scripts/run-backend-tests.ps1` a partir da raiz.

Se usar o contêiner de desenvolvimento já iniciado, remova somente do processo de teste as variáveis de conexão herdadas:

```bash
docker compose exec -T backend env -u SPRING_DATASOURCE_URL -u SPRING_DATASOURCE_USERNAME -u SPRING_DATASOURCE_PASSWORD -u SPRING_JPA_HIBERNATE_DDL_AUTO -u SPRING_PROFILES_ACTIVE -u EMAIL_PROVIDER ./mvnw -B test
```

As migrações precisam também ser verificadas em PostgreSQL: H2 não reproduz todas as restrições e particularidades do banco. A CI executa essa verificação conforme [.github/workflows/ci.yml](../.github/workflows/ci.yml).

Na raiz, execute `pwsh -File scripts/test-migrations.ps1` com Docker disponível. A verificação da V46 parte de uma consulta com um plano excluído e outro em rascunho. Ela permite duas edições sucessivas e rejeita tanto um segundo plano inicial quanto duas edições diretas da mesma versão.

### Edição de dieta vinculada a consulta

1. Em uma base de teste, crie pela API um plano com `consultaId` de uma consulta longitudinal e publique-o com vigência que inclua hoje e amanhã.
2. Registre o consumo de uma refeição e marque um item de compras. No portal, abra a dieta vigente, escolha **Editar dieta** e salve o rascunho.
3. Confira pela API que o rascunho mantém `consultaId` e aponta para o original em `planoAnteriorId`. Descarte-o e crie outra edição.
4. Publique a edição com início amanhã. Confira o histórico e os registros de hoje. O paciente deve continuar vendo o plano original até a meia-noite de São Paulo.
5. O teste `EdicaoDietaPublicadaTest` simula a virada do dia com e sem consulta. Ele também verifica concorrência na publicação, notificações, compras e consumo histórico.

## Portal

Na pasta `web`, com Chrome ou Chromium instalado:

```bash
npm ci
npm run lint
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

Se o navegador não for localizado automaticamente, configure `CHROME_BIN` com o caminho do executável.

## Aplicativo

Na pasta `mobile`:

```bash
npm ci
npm run lint
npm run typecheck
npm test -- --runInBand
```

## Ensaio da apresentação

Verifique também com as interfaces abertas:

1. Cadastro, confirmação de e-mail, aceite dos termos e login.
2. Solicitação de vínculo ou primeira consulta, com acesso bloqueado antes do aceite.
3. Configuração da agenda e confirmação, reagendamento ou cancelamento.
4. Registro de anamnese, medidas e conclusão da consulta.
5. Publicação da dieta, consulta no aplicativo, compras, consumo e água.
6. Solicitação de exame, envio do resultado e parecer.
7. Encerramento, recebimento do aviso e novo vínculo com o mesmo profissional.
8. Google Agenda apenas em consulta confirmada, futura e não iniciada.

Testes automatizados e exportação do pacote não comprovam funcionamento no aparelho físico, conexão Wi-Fi, permissões do Android ou entrega SMTP. Esses pontos devem ser exercitados no ambiente da apresentação.
