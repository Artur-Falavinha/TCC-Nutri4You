# Anamnese: cadastro único por paciente

## Fluxo

- Sem respostas salvas, a tela oferece **Nova anamnese**. O formulário é aberto por uma ação explícita do nutricionista.
- **Salvar anamnese** registra as respostas informadas e as observações do nutricionista e volta ao modo de leitura. Todas as perguntas são opcionais, inclusive os detalhes de respostas condicionais.
- **Cancelar** e navegar com alterações locais pedem confirmação. A gravação ocorre somente ao selecionar **Salvar anamnese**.
- Um conflito de versão retorna HTTP 409. A tela preserva os valores locais e oferece recarregar os dados.
- Um preenchimento legado fica disponível ao editar. Até um novo salvamento explícito, a última anamnese salva continua sendo a referência clínica.
- A recuperação combina as respostas salvas com as respostas presentes no preenchimento legado. Como o formato antigo também omitia as respostas apagadas, a ausência de um campo no preenchimento recuperado mantém a resposta já salva.
- A ficha do paciente distingue uma resposta ausente de um **Sim** sem detalhes. Para um GET sem fator de atividade sugerido pela anamnese, o nutricionista escolhe o fator no formulário de dieta.

## Persistência

A modelagem de perguntas e respostas do `database/init.sql` foi mantida:

- `Pergunta_Anamnese.codigo`: identificador estável de cada campo do formulário.
- `Resposta_Anamnese`: respostas finalizadas, com unicidade em `(id_paciente, id_pergunta)`. Cada `texto_resposta` de pergunta codificada contém um valor JSON: texto, número ou lista.
- `Anamnese`: uma linha por paciente (chave primária `id_paciente`), versão, preenchimento legado JSON em TEXT, observações do nutricionista em coluna própria, horários UTC e nutricionista responsável pela última alteração. `id_nutricionista` é auditoria da última edição, não propriedade exclusiva do prontuário.
- Perguntas/respostas legadas sem código não são removidas nem reinterpretadas automaticamente.
- Não são criadas anamneses por consulta nem versões históricas de respostas. A anamnese acompanha o paciente ao longo do atendimento; `Pergunta_Anamnese` e `Resposta_Anamnese` armazenam o catálogo e a versão finalizada, portanto não duplicam o papel de `Anamnese`.

Gravações são transacionais. O bloqueio pessimista da linha de Paciente serializa inclusive a primeira criação, e a versão otimista impede que uma edição antiga sobrescreva outra. Ao salvar, campos omitidos mantêm a resposta existente, enquanto campos enviados com null, texto em branco ou lista vazia limpam a resposta. O mesmo salvamento remove respostas condicionais que deixaram de se aplicar e consolida o preenchimento legado.

O catálogo em `backend/src/main/resources/anamnese-fields.json` define os 55 campos, suas opções, tipos, limites e dependências. A API serve o mesmo catálogo usado pela tela. Alterações em códigos ou novas perguntas exigem uma nova migração correspondente.

## API

Todos os endpoints abaixo exigem JWT de nutricionista. O acesso ao paciente segue a política já existente no projeto: relação clínica ativa ou consulta associada ao nutricionista.

| Método | Caminho relativo a /api/v1 | Operação |
| --- | --- | --- |
| GET | /gestao-pacientes/anamnese/campos | Catálogo do formulário |
| GET | /gestao-pacientes/{id}/anamnese | Identificação, respostas salvas, preenchimento legado, observações profissionais e versão |
| PUT | /gestao-pacientes/{id}/anamnese | Salvar ou atualizar a anamnese |

Exemplo de uma atualização parcial:

```json
{
  "versao": 2,
  "respostas": {
    "allergy": "Sim",
    "allergyDetails": null,
    "mealsPerDay": 4
  },
  "observacoesNutricionista": "Primeira linha\nSegunda linha"
}
```

Envie a versão retornada pela API a cada gravação, ou null na primeira criação. A API informa valores inválidos com HTTP 422 e um mapa `fields` com as mensagens por campo. Sem autenticação, retorna 401. Sem permissão, retorna 403. Paciente inexistente retorna 404. Versão desatualizada retorna 409.

- Refeições aceitam números inteiros de 1 a 20. Altura e peso aceitam os decimais do catálogo.
- As opções dos checkboxes são validadas pelo catálogo. Grafias equivalentes por normalização Unicode e espaços nas bordas são convertidas ao valor do catálogo. A opção exclusiva continua incompatível com outras.
- As observações são opcionais, aceitam até 5.000 caracteres e preservam quebras de linha. Omitir `observacoesNutricionista` mantém seu valor. Enviar null ou texto em branco limpa o campo. As observações ficam disponíveis por esta API clínica restrita a nutricionistas autorizados.

## Migrações

O backend aplica migrações Flyway na inicialização, conforme o [suporte oficial do Spring Boot](https://docs.spring.io/spring-boot/4.0/appendix/auto-configuration-classes/spring-boot-flyway.html).

- V1: modelo inicial para banco vazio.
- V1.1: compatibilidade com bancos anteriores à autenticação. Cria tabelas ausentes e copia vínculos antigos sem excluir a tabela original.
- V2: estrutura da anamnese e catálogo de perguntas.
- V3: converte horários UTC sem fuso para `TIMESTAMPTZ`; preserva colunas que já têm fuso, inclusive as criadas por `database/init.sql`.
- V4: permite tokens de paciente ou nutricionista, com chaves estrangeiras e exatamente um titular. Atualiza também bancos que já executaram V1/V1.1.
- V42: adiciona a coluna opcional de observações do nutricionista na anamnese.

Em bancos existentes sem histórico Flyway, a configuração faz baseline em V1 e aplica as migrações seguintes. Não usar `docker compose down -v`: não é necessário recriar o volume.

A V3 foi corrigida durante a revisão da PR. Bancos de desenvolvimento que já executaram a versão anterior terão divergência de checksum no Flyway. Antes de atualizar esses ambientes, fazer backup, verificar os horários existentes e executar `repair` com a mesma conexão e localização de migrations da aplicação, após revisar que a única divergência é a V3. Não desabilitar a validação nem recriar o volume. O `repair` atualiza o histórico; não corrige horários que tenham sido deslocados anteriormente. Uma eventual correção desses dados exige identificar o fuso utilizado na execução original. V1 e V1.1 permanecem inalteradas.

Se um banco legado tiver respostas duplicadas para paciente/pergunta, o índice único interromperá a migração. Revisar essas duplicidades antes de tentar novamente; não há exclusão automática de dados clínicos.

## Executar e testar localmente

Na raiz:

```powershell
docker compose up -d --build postgres-db backend
cd web
npm start -- --port 4200
```

A API usa <http://localhost:8080/api/v1> e o frontend <http://localhost:4200/anamnese>.

## Verificações

Backend:

```powershell
cd backend
./mvnw.cmd test
```

Frontend:

```powershell
cd web
npm run build
npm run lint
npm test -- --watch=false --browsers=ChromeHeadless
```

Os testes cobrem permissões, salvamento parcial, opções e tipos inválidos, respostas condicionais, conflitos, recuperação de preenchimento legado, observações profissionais e cancelamento local. Os testes Java usam H2.

Para testar o SQL das migrations em um PostgreSQL 16 descartável no Docker:

```powershell
./scripts/test-migrations.ps1
```

O script cria um container isolado, sem portas publicadas nem volumes da aplicação, e o remove ao terminar. Usa schemas temporários em transações revertidas. Cobre banco novo, legado sem tabela de tokens, banco criado pelo `init.sql` e colunas com tipos mistos, nos fusos UTC e America/Sao_Paulo. Verifica preservação dos instantes e valores nulos, repetição de V3/V4, tokens dos dois tipos de titular e rejeição de titulares inválidos. Esse teste de SQL complementa os testes H2; não executa o mecanismo de baseline/validação do Flyway.
