# Portal e aplicativo

## Portal web

O portal atende o nutricionista. As telas ficam em [web/src/app/features](../web/src/app/features/), e os serviços HTTP em [web/src/app/core/services](../web/src/app/core/services/).

`npm start` na pasta `web` usa o ambiente de desenvolvimento. A base `/api/v1` é encaminhada pelo [proxy](../web/proxy.conf.cjs) ao backend; `NUTRI_API_URL` altera o destino. No Docker Compose, o destino é o serviço `backend:8080`.

`npm run build` usa o [ambiente de produção](../web/src/environments/environment.ts), cuja URL deve corresponder ao backend implantado. Gerar o build não comprova disponibilidade desse serviço.

## Aplicativo

O aplicativo atende o paciente. As telas ficam em [mobile/src/screens](../mobile/src/screens/), as funcionalidades em [mobile/src/features](../mobile/src/features/) e a navegação em [mobile/src/navigation](../mobile/src/navigation/).

A [configuração de ambiente](../mobile/src/core/config/env.ts) prioriza `EXPO_PUBLIC_API_BASE_URL`; sem ela, utiliza o host do Expo e a porta 8080. Em builds de produção, confira também `mobile/.env.production`.

O JWT fica no armazenamento de autenticação do cliente. As requisições usam o cliente HTTP compartilhado, que trata respostas não autorizadas. Telas e serviços devem manter as permissões definidas pela API.

O cartão de refeições da tela inicial permite navegar com Anterior, Hoje e Próximo. Datas futuras exibem as refeições previstas; datas passadas exibem o histórico. A marcação de consumo é permitida apenas no dia atual. O resumo de consumo acompanha a mesma data, comparando os valores atingidos nas refeições marcadas com os totais prescritos. As setas do resumo alternam entre proteínas/carboidratos e gorduras/fibras. Durante a carga ou em caso de falha, o resumo não reutiliza os valores da data anterior.

## Interface

O [arquivo Figma](https://www.figma.com/design/56pR0RpOtcJSxEphHUA1Z1/TCC-I-need-a-Nutri?node-id=189-522) registra o projeto visual. Os estilos executáveis estão em [web/src/styles.css](../web/src/styles.css) e [mobile/src/theme/tokens.ts](../mobile/src/theme/tokens.ts).

O botão Google Agenda pertence às consultas confirmadas, futuras e não iniciadas. As centrais de notificações distinguem solicitações que exigem decisão dos avisos informativos.

A central de notificações busca os dados ao abrir e a cada 5 segundos enquanto estiver visível e ativa. Fora da central, o sino mantém o intervalo de 30 segundos. Buscas periódicas da central aguardam a consulta anterior terminar.

Exames e Resultados do aplicativo recarregam ao retornar à tela. Dados pessoais atualizam os campos sem edição pendente, a foto e a preferência de lembretes. Horários vencidos saem da disponibilidade; após uma rejeição de agendamento, a lista é buscada novamente. Falhas em uma categoria de notificações preservam os dados anteriores dessa categoria e permitem exibir as demais, com aviso de atualização parcial.
