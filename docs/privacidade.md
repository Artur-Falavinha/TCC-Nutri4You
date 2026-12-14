# Controles de privacidade

O sistema utiliza JWT, separação entre os perfis de paciente e nutricionista e autorização clínica vinculada a uma relação ativa. Pedir um vínculo ou uma consulta não concede, por si só, acesso à ficha.

O paciente consulta seus próprios dados. O nutricionista depende do vínculo ativo para acessar e modificar a ficha clínica. Encerrar a relação revoga esse acesso e preserva os registros armazenados; refazer o vínculo exige novo aceite.

## Termos e titular

O cadastro registra o aceite da versão dos termos e sua data. O PDF e o aceite podem ser consultados pela área de privacidade. A declaração de validade do CRN também integra o fluxo do nutricionista.

A interface encaminha pedidos relativos aos dados pessoais aos canais externos informados no aviso. O aplicativo não implementa acompanhamento de protocolos, exclusão automática ou anonimização programada.

## Conservação e implantação

Encerrar um vínculo não exclui a conta, o prontuário ou os planos armazenados. A política de guarda, descarte e atendimento aos titulares depende dos responsáveis pela implantação.

Os arquivos de termos publicados ficam em [backend/src/main/resources/privacidade](../backend/src/main/resources/privacidade/). A implementação do aceite está em [PrivacidadeService](../backend/src/main/java/com/nutri4you/backend/service/PrivacidadeService.java).

Nas demonstrações e testes, utilize dados fictícios. Segredos SMTP, JWTs de sessões e arquivos de configuração local não pertencem à documentação pública.
