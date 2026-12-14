# Portal do nutricionista

Aplicação Angular 19. A execução recomendada usa Docker Compose na raiz do repositório.

Para desenvolver o portal separadamente, com o backend ativo:

```bash
npm ci
npm start
```

O portal abre em [localhost:4200](http://localhost:4200). O proxy encaminha `/api/v1` para a API.

- [Instalação e configuração](../docs/instalacao.md)
- [Ambientes e organização dos clientes](../docs/clientes.md)
- [Testes e build](../docs/testes.md)
