# Projeto: Arquitetura de Microserviços (DSW 3)

Projeto desenvolvido para a disciplina **Desenvolvimento Web 3 (DSW 3) - 5º Semestre** do **Curso Superior de Tecnologia em Análise e Desenvolvimento de Sistemas** do **Instituto Federal de Educação, Ciência e Tecnologia (IFSP)**.

- **Professor**: Prof. Me. André Luís Bordignon
- **Tecnologias**: Node.js, Express, Sequelize, MySQL 8.0, Axios, React, Vite, Docker Compose, Swagger (OpenAPI 3.0), Postman.

---

## 🏛️ 1. Arquitetura da Solução (Microserviços + CQRS + Store-and-Forward)

O sistema adota **Microserviços** com desacoplamento de domínio, **Database-per-Service**, **Banco Redundante de Leitura (CQRS Query DB — `db_query`)**, **Fila Store-and-Forward para escrita offline** e **Sistema de Ranking & Conquistas Gamificado**:

```mermaid
graph TD
    subgraph Frontend ["Camada de Apresentação (Porta 3000)"]
        UI["Cliente Web (React + Vite)<br/>+ Cache Local & Auto-Sync"]
    end

    subgraph Backend ["Camada de Microserviços (Node.js + Express)"]
        MSP["ms-produtos (Porta 3001)<br/>Command + Replicação CQRS + Worker"]
        MSO["ms-pedidos (Porta 3002)<br/>Command + Snapshot + Ranking + Worker"]
        MSQ["ms-query (Porta 3003)<br/>Leitura Redundante CQRS & Fila Offline"]
    end

    subgraph Database ["Persistência Distribuída (MySQL 8.0)"]
        DBP[("db_produtos<br/>(Escrita Produtos)")]
        DBO[("db_pedidos<br/>(Escrita Pedidos)")]
        DBQ[("db_query (Redundante)<br/>produtos_query | pedidos_query | fila_sincronizacao")]
    end

    UI -->|"1. CRUD Produtos"| MSP
    UI -->|"2. Pedidos & Ranking"| MSO
    UI -.->|"Fallback Leitura & Fila Offline"| MSQ

    MSO -->|"Validação Síncrona & Estoque"| MSP
    MSP --> DBP
    MSO --> DBO

    MSP -->|"Replicação CQRS & Drain Fila"| DBQ
    MSO -->|"Replicação CQRS & Drain Fila"| DBQ
    MSQ -->|"Consultas Redundantes & Buffer"| DBQ
```

### 🛡️ Pilares de Resiliência e Novas Funcionalidades

1. **Listagem Resiliente via Banco Redundante (`db_query` — Padrão CQRS)**:
   - Toda escrita em `db_produtos` (`ms-produtos`) e `db_pedidos` (`ms-pedidos`) é replicada para o banco redundante **`db_query`** (`produtos_query` e `pedidos_query`).
   - Se `ms-produtos` cair, o catálogo de produtos continua sendo exibido normalmente consultando **`db_query`** (via `ms-query` ou fallback cruzado em `ms-pedidos`), exibindo um selo transparente de **Modo Resiliência**.
   - Se `ms-pedidos` cair, o histórico de pedidos e o ranking continuam funcionando normalmente consultando **`db_query`** (via `ms-query` ou fallback cruzado em `ms-produtos`).
   - Se ambos `ms-produtos` e `ms-pedidos` caírem, o **`ms-query`** (e, em última instância, o cache local do navegador) mantém o sistema totalmente navegável.
2. **Armazenamento Offline e Sincronização Automática (Store-and-Forward)**:
   - **Cadastro de Produtos com `ms-produtos` offline**: o produto é armazenado na tabela `db_query.fila_sincronizacao` (ou `localStorage` se todos os serviços caírem) e aparece imediatamente no catálogo como **⏳ Aguardando Sync**. Assim que o `ms-produtos` volta ao ar, o worker de inicialização/polling grava automaticamente o produto em `db_produtos` e atualiza `db_query`.
   - **Criação de Pedidos com `ms-pedidos` offline**: o pedido é salvo na fila `fila_sincronizacao` (com preview do snapshot) e gravado automaticamente em `db_pedidos` assim que o `ms-pedidos` volta ao ar.
   - **Criação de Pedidos com `ms-produtos` offline e `ms-pedidos` online**: o `ms-pedidos` consulta o banco redundante `db_query.produtos_query`, captura o snapshot, grava o pedido com status `PENDENTE_SYNC` e reconcilia o abate de estoque automaticamente assim que `ms-produtos` retorna!
3. **Isolamento Total por Rota (Bulkhead + Simulador de Falhas)**:
   - Caso **uma rota específica** fique fora do ar (`503`, `500`, timeout ou rota removida), **todas as outras rotas continuam operando normalmente**, sem efeito cascata.
   - No backend, erros de rota são isolados via middleware, workers respeitam a disponibilidade individual de cada rota e `ms-pedidos` não depende do startup de `ms-produtos`.
   - No frontend, cada seção possui seu próprio `ErrorBoundary` e carregamento independente (`Promise.allSettled`). Além disso, há um botão **Testar Rotas** na barra superior para derrubar/religar rotas individualmente ao vivo durante a apresentação!
4. **Gamificação — Arena de Produtos, Ranking & Conquistas**:
   - **Pódio Visual Top 3** (🥇 Ouro, 🥈 Prata, 🥉 Bronze) dos produtos mais pedidos.
   - **Sistema de XP e Patentes** por produto (`💎 Lendário`, `🏆 Ouro`, `🥈 Prata`, `🥉 Bronze`) e **Nível Global da Loja** com barra de progresso.
   - **Medalhas no Catálogo**: os 3 produtos líderes recebem selos `Top #1`, `Top #2` e `Top #3` diretamente nos cards da loja.
   - **6 Conquistas Desbloqueáveis (Achievements)**, incluindo **`🛡️ Mestre da Resiliência`** (desbloqueada ao sincronizar dados criados em modo offline!).
   - O ranking também funciona em modo resiliência usando `db_query` caso `ms-pedidos` fique fora do ar.

---

## 📋 2. Estrutura do Repositório

- [`/ms-produtos`](./ms-produtos): Microserviço de Catálogo de Produtos (Porta `3001`).
- [`/ms-pedidos`](./ms-pedidos): Microserviço de Pedidos, Snapshot Pattern e Ranking Gamificado (Porta `3002`).
- [`/ms-query`](./ms-query): Microserviço CQRS de Leitura Redundante e Fila Store-and-Forward (Porta `3003`).
- [`/frontend`](./frontend): Aplicação React + Vite com resiliência multi-camada, painel de sincronização e Arena Gamificada (Porta `3000`).
- [`/database`](./database): Scripts SQL para MySQL Workbench (`schema-workbench.sql`, `01-schema-produtos.sql`, `02-schema-pedidos.sql`, `03-schema-query.sql`).
- [`/docs`](./docs): Diagramas de arquitetura (`arquitetura.md`) e coleção Postman.

---

## 🗄️ 3. Configuração dos Bancos de Dados no MySQL Workbench

Para criar os bancos independentes (`db_produtos`, `db_pedidos` e `db_query`) no MySQL Workbench:

1. Abra o **MySQL Workbench** e conecte-se à sua instância MySQL.
2. Abra e execute o script completo [`database/schema-workbench.sql`](./database/schema-workbench.sql).
3. Serão criados automaticamente os 3 schemas (`db_produtos`, `db_pedidos` e `db_query`) com as tabelas de escrita, projeções redundantes (`produtos_query`, `pedidos_query`), fila de sincronização (`fila_sincronizacao`) e carga inicial de testes.

> **Observação**: Os microserviços também garantem automaticamente a criação dos schemas e tabelas na inicialização, funcionando tanto em volumes Docker novos quanto existentes.

---

## 🚀 4. Como Executar o Projeto

### Opção A: Execução Completa via Docker Compose (Recomendado)

Sobe com um único comando: **MySQL + `ms-produtos` + `ms-pedidos` + `ms-query` + `frontend`**:

```bash
docker compose up --build
```

Acessos:
- **Frontend**: [http://localhost:3000](http://localhost:3000)
- **Swagger `ms-produtos`**: [http://localhost:3001/api-docs](http://localhost:3001/api-docs)
- **Swagger `ms-pedidos`**: [http://localhost:3002/api-docs](http://localhost:3002/api-docs)
- **Swagger `ms-query` (CQRS)**: [http://localhost:3003/api-docs](http://localhost:3003/api-docs)

### Opção B: Execução Local com Node.js

```bash
# Terminal 1 - ms-produtos (Porta 3001)
cd ms-produtos && npm install && npm start

# Terminal 2 - ms-pedidos (Porta 3002)
cd ms-pedidos && npm install && npm start

# Terminal 3 - ms-query (Porta 3003 - CQRS Redundante)
cd ms-query && npm install && npm start

# Terminal 4 - frontend (Porta 3000)
cd frontend && npm install && npm run dev
```

---

## 📡 5. Principais Endpoints das APIs

### `ms-produtos` (`http://localhost:3001`)
| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check do serviço |
| `GET` | `/produtos` | Lista produtos (`db_produtos` com fallback para `db_query`) |
| `GET` | `/produtos/:id` | Detalhes do produto |
| `POST` | `/produtos` | Cadastra produto e replica em `db_query` |
| `PUT` | `/produtos/:id` | Atualiza produto e replica em `db_query` |
| `PATCH` | `/produtos/:id/estoque` | Ajuste atômico de estoque |
| `DELETE` | `/produtos/:id` | Remove produto de `db_produtos` e `db_query` |
| `GET` | `/query/pedidos` / `/query/ranking` | Fallback redundante de pedidos e ranking (`db_query`) |
| `GET/POST` | `/sync/fila`, `/sync/enfileirar`, `/sync/processar` | Gestão e drenagem da fila offline |

### `ms-pedidos` (`http://localhost:3002`)
| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check do serviço |
| `GET` | `/pedidos` | Lista histórico (`db_pedidos` com fallback para `db_query`) |
| `GET` | `/pedidos/ranking` | **Ranking gamificado**, XP da loja e conquistas |
| `GET` | `/pedidos/:id` | Detalhes do pedido |
| `POST` | `/pedidos` | Cria pedido (Snapshot síncrono ou `PENDENTE_SYNC` via `db_query`) |
| `PATCH` | `/pedidos/:id/cancelar` | Cancela pedido e estorna estoque (ou enfileira estorno offline) |
| `GET` | `/query/produtos` | Fallback redundante de produtos (`db_query`) |
| `GET/POST` | `/sync/fila`, `/sync/enfileirar`, `/sync/processar` | Gestão, drenagem da fila e reconciliação |

### `ms-query` (`http://localhost:3003`)
| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check do serviço redundante |
| `GET` | `/query/produtos` | Lista produtos de `db_query.produtos_query` |
| `GET` | `/query/pedidos` | Lista pedidos de `db_query.pedidos_query` |
| `GET` | `/query/ranking` | Ranking gamificado a partir de `db_query` |
| `GET/POST` | `/sync/fila` / `/sync/enfileirar` | Consulta e grava operações na fila `db_query.fila_sincronizacao` |

---

## 🧪 6. Roteiro de Testes de Resiliência & Apresentação

1. **Teste 1 — Queda do `ms-produtos`**:
   - Derrube o serviço: `docker stop dsw3-ms-produtos` (ou `Ctrl+C`).
   - Recarregue o frontend: os **produtos continuam listados** via `db_query` com selo de Modo Resiliência.
   - Cadastre um **Novo Produto** offline: ele entra na fila e aparece marcado como `⏳ Aguardando Sync`.
   - Realize um **Pedido** offline: o `ms-pedidos` usa `db_query` para validar e grava com status `PENDENTE_SYNC`.
   - Suba o serviço novamente: `docker start dsw3-ms-produtos`.
   - Em poucos segundos, o novo produto é persistido em `db_produtos`, o estoque do pedido é abatido e o pedido vira `REALIZADO`!
2. **Teste 2 — Queda do `ms-pedidos`**:
   - Derrube o serviço: `docker stop dsw3-ms-pedidos`.
   - O **Histórico de Pedidos** e o **Ranking Gamificado** continuam funcionando via `db_query`.
   - Faça um **Novo Pedido**: ele é armazenado na fila `fila_sincronizacao`.
   - Suba o serviço novamente: `docker start dsw3-ms-pedidos`.
   - O pedido é automaticamente gravado em `db_pedidos`, o estoque é abatido e o Ranking/XP sobe!
3. **Teste 3 — Gamificação & Conquistas**:
   - Acesse a aba **🏆 Ranking & Conquistas**: confira o Pódio Top 3, as patentes, o nível XP da loja e a conquista **`🛡️ Mestre da Resiliência`** desbloqueada após a sincronização offline!
