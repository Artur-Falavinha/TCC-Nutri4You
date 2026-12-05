# Aplicativo do paciente

Aplicação React Native com Expo SDK 58 e TypeScript. Requer backend ativo e Expo Go compatível com o SDK do projeto.

```bash
npm ci
npm start
```

O dispositivo deve alcançar o computador pela rede local. A variável `EXPO_PUBLIC_API_BASE_URL` permite informar a URL explicitamente. Sem ela, o aplicativo utiliza o host do Metro na porta 8080. Em aparelho físico, não use `localhost` como endereço do computador.

- [Instalação e conexão do Android](../docs/instalacao.md)
- [Ambientes e organização dos clientes](../docs/clientes.md)
- [Testes e verificação de tipos](../docs/testes.md)
