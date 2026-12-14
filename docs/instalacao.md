# Instalação e configuração

## Requisitos

- Git e Docker Desktop com suporte a contêineres Linux.
- Node.js 22 e npm para o aplicativo e para executar o portal fora do Docker.
- Expo Go compatível com o SDK indicado em [mobile/package.json](../mobile/package.json).
- JDK 21 somente para executar o backend ou seus testes fora do Docker; o Maven Wrapper acompanha o projeto.

## Banco, API e portal

```bash
git clone https://github.com/Artur-Falavinha/TCC-Nutri4You.git
cd TCC-Nutri4You
docker compose up -d --build
```

| Serviço | Endereço |
| --- | --- |
| Portal | [localhost:4200/login](http://localhost:4200/login) |
| API | [localhost:8080/api/v1](http://localhost:8080/api/v1) |
| Health check | [localhost:8080/api/v1/health](http://localhost:8080/api/v1/health) |
| PostgreSQL | localhost:5432 |

O health check deve retornar um envelope JSON com `data.status` igual a `UP`. A configuração de desenvolvimento do banco é `nutri4you_db`, usuário `springuser` e senha `password`, conforme [docker-compose.yaml](../docker-compose.yaml).

```bash
docker compose ps
docker compose logs -f backend web
```

As migrações Flyway são executadas na inicialização do backend. Para parar os serviços preservando o volume do banco:

```bash
docker compose down
```

## Contas e e-mail

No portal, faça o autocadastro de nutricionista; no aplicativo, faça o de paciente. Confirme o e-mail e conclua o cadastro com o aceite dos termos. O nutricionista também declara a validade do CRN. Não há uma conta de demonstração universal garantida pelo repositório.

Por padrão, `EMAIL_PROVIDER=console` registra os códigos e links nos logs do backend, sem entrega de e-mail externa.

Para ativar SMTP:

1. Copie `.env.example` para `.env` na raiz.
2. Configure `EMAIL_PROVIDER=smtp`, `EMAIL_FROM`, `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME` e `SPRING_MAIL_PASSWORD` para o provedor utilizado.
3. Defina `APP_EMAIL_WEB_BASE_URL` com a URL usada para abrir o portal.
4. Recrie apenas o backend para carregar o ambiente.

```bash
docker compose up -d --no-deps --force-recreate backend
```

O arquivo `.env` não deve ser versionado. Variáveis exportadas no terminal podem prevalecer sobre esse arquivo.

## Aplicativo Android

```bash
cd mobile
npm ci
npm start
```

Abra o QR Code pelo Expo Go. O celular e o computador devem estar na mesma rede local, com acesso entre os dispositivos. No navegador do celular, confira `http://IP_DO_COMPUTADOR:8080/api/v1/health`.

O aplicativo usa o endereço do Metro para detectar o computador. Se necessário, configure `EXPO_PUBLIC_API_BASE_URL=http://IP_DO_COMPUTADOR:8080/api/v1` em `mobile/.env.local` e reinicie o Expo. No celular, `localhost` aponta para o próprio aparelho.

## Problemas frequentes

| Sintoma | Verificação |
| --- | --- |
| API não inicia | Consulte os logs do backend e o estado do PostgreSQL |
| Porta ocupada | Confira os serviços já iniciados antes de executar outra instância |
| Celular sem conexão | Confira IP, VPN, rede, firewall e a URL pública do Metro |
| Confirmação não chega por e-mail | Confira o modo console ou a configuração SMTP |
| Erro do Expo Go | Confira a compatibilidade com o SDK do projeto |
| Portal não acessa a API | Confira o proxy e `NUTRI_API_URL`, descritos em [Clientes](clientes.md) |
| Erro de migração | Confira o log do Flyway; preserve os dados antes de qualquer intervenção |
