# Nutri4You

Sistema de gerenciamento nutricional desenvolvido como TCC de Tecnologia em Análise e Desenvolvimento de Sistemas da UFPR.

O nutricionista utiliza o portal web para gerenciar vínculos, agenda, consultas, anamnese, avaliações, planos alimentares e exames. O paciente utiliza o aplicativo para solicitar consultas, acompanhar a dieta, organizar compras, registrar consumo e hidratação e enviar resultados de exames.

## Executar localmente

Com Docker Desktop em execução, na raiz do projeto:

```bash
docker compose up -d --build
```

- Portal do nutricionista: [localhost:4200/login](http://localhost:4200/login).
- Verificação da API: [localhost:8080/api/v1/health](http://localhost:8080/api/v1/health).

Para o aplicativo, com Node.js 22 e Expo Go compatível com o SDK do projeto:

```bash
cd mobile
npm ci
npm start
```

O celular precisa alcançar o computador pela rede local. Cadastre as contas pelos fluxos do portal e do aplicativo; os dados iniciais do banco não substituem a confirmação de e-mail e o aceite dos termos.

O envio de e-mail usa `console` por padrão: códigos e links aparecem nos logs do backend. Para entrega em caixa de entrada, configure SMTP conforme o [guia de instalação](docs/instalacao.md).

## Documentação

| Conteúdo | Local |
| --- | --- |
| Instalação, configuração e solução de problemas | [Guia de instalação](docs/instalacao.md) |
| Arquitetura e regras centrais | [Arquitetura](docs/arquitetura.md) |
| API e contratos principais | [API](docs/api.md) |
| Configuração dos clientes | [Web e aplicativo](docs/clientes.md) |
| Execução dos testes | [Testes](docs/testes.md) |
| Controles de privacidade | [Privacidade](docs/privacidade.md) |
| Artigo e especificação técnica revisados | [Documentos acadêmicos](Outras%20Documenta%C3%A7%C3%B5es/README.md) |

## Estrutura

- `backend/`: API Java 21 e Spring Boot 4, testes e migrações Flyway.
- `web/`: portal Angular 19.
- `mobile/`: aplicativo React Native com Expo SDK 58.
- `database/`: SQL de inicialização do PostgreSQL.
- `docs/`: documentação de execução e manutenção.
- `Outras Documentações/`: PDFs revisados após a defesa.
- `scripts/`: verificações e ferramentas auxiliares.

## Licenciamento

O código está sob GPLv3, conforme [LICENSE](LICENSE). A parte escrita do trabalho está sob CC-BY-NC-SA, conforme a Resolução 01/25-TADS. Dependências e materiais de terceiros mantêm suas próprias licenças.
