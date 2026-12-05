# Documentação do Nutri4You

Esta pasta descreve o funcionamento atual do repositório e as instruções necessárias para executá-lo e mantê-lo.

| Documento | Conteúdo |
| --- | --- |
| [Instalação](instalacao.md) | Docker, contas, e-mail, conexão do celular e problemas frequentes |
| [Arquitetura](arquitetura.md) | Componentes, persistência e regras centrais do sistema |
| [API](api.md) | Autenticação, convenções, rotas principais e edição de planos |
| [Clientes](clientes.md) | Configuração da API no portal e no aplicativo |
| [Testes](testes.md) | Comandos de verificação e limites da validação automática |
| [Privacidade](privacidade.md) | Acesso clínico, termos e conservação dos registros |

O [artigo e a especificação técnica entregues](../Outras%20Documenta%C3%A7%C3%B5es/README.md) ficam separados dos guias de manutenção. Os PDFs são registros da entrega; os arquivos desta pasta acompanham o código.

A evolução do projeto, os rascunhos e as decisões anteriores podem ser consultados no histórico Git. Para o esquema de dados executável, consulte as [migrações Flyway](../backend/src/main/resources/db/migration/).
