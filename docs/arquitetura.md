# Arquitetura do Sistema de Microserviços (DSW 3)

Projeto prático desenvolvido para a disciplina **Desenvolvimento Web 3 (DSW 3) - 5º Semestre** do **Curso Superior de Tecnologia em Análise e Desenvolvimento de Sistemas (IFSP)**.
Professor: **Prof. Me. André Luís Bordignon**.

---

## 1. Visão Geral da Arquitetura (CQRS + Store-and-Forward + Gamificação)

O sistema evoluiu para uma arquitetura distribuída altamente resiliente composta pelos microserviços principais **`ms-produtos`** e **`ms-pedidos`**, pelo microserviço redundante de leitura **`ms-query`**, por **três bases MySQL independentes** (`db_produtos`, `db_pedidos` e o banco redundante `db_query`) e por uma aplicação **Frontend React (Vite)**.

```mermaid
graph TD
    subgraph Frontend ["Camada de Apresentação"]
        UI["Cliente Web (React + Vite)<br/>Porta: 3000<br/>Cache Local + Auto-Sync + Ranking"]
    end

    subgraph Backend ["Camada de Microserviços (Node.js + Express)"]
        MSP["ms-produtos (Porta 3001)<br/>Command + Replicação + Sync Worker"]
        MSO["ms-pedidos (Porta 3002)<br/>Command + Snapshot + Ranking + Worker"]
        MSQ["ms-query (Porta 3003)<br/>CQRS Query Redundante + Buffer Offline"]
    end

    subgraph Database ["Persistência Distribuída (MySQL 8.0)"]
        DBP[("db_produtos<br/>Tabela: produtos")]
        DBO[("db_pedidos<br/>Tabela: pedidos")]
        DBQ[("db_query (Redundante)<br/>produtos_query<br/>pedidos_query<br/>fila_sincronizacao")]
    end

    UI -->|"CRUD Produtos"| MSP
    UI -->|"Pedidos & Ranking"| MSO
    UI -.->|"Fallback Leitura / Fila Offline"| MSQ

    MSO -->|"Validação Síncrona & Estoque"| MSP
    MSP -->|"Escrita Principal"| DBP
    MSO -->|"Escrita Principal"| DBO

    MSP -->|"Projeção CQRS & Drain Fila"| DBQ
    MSO -->|"Projeção CQRS & Drain Fila"| DBQ
    MSQ -->|"Leitura & Buffer Offline"| DBQ
```

---

## 2. Estratégia de Resiliência (Leitura Redundante CQRS)

Para atender ao requisito de manter produtos e pedidos listados mesmo quando seus respectivos microserviços caem:

1. **Projeção Redundante (`db_query`)**:
   - Sempre que `ms-produtos` cria, altera, ajusta estoque ou remove um item em `db_produtos`, ele replica o estado atualizado para `db_query.produtos_query`.
   - Sempre que `ms-pedidos` cria ou cancela um pedido em `db_pedidos`, ele replica o registro para `db_query.pedidos_query`.
   - Na inicialização de cada microserviço, uma sincronização completa garante que `db_query` reflita fielmente os bancos principais.
2. **Cadeia de Fallback Multi-Camada no Frontend**:
   - **Produtos**: `ms-produtos (3001)` → `ms-query (3003/query/produtos)` → `ms-pedidos (3002/query/produtos)` → `localStorage`.
   - **Pedidos**: `ms-pedidos (3002)` → `ms-query (3003/query/pedidos)` → `ms-produtos (3001/query/pedidos)` → `localStorage`.
   - **Ranking Gamificado**: `ms-pedidos (3002/pedidos/ranking)` → `ms-query (3003/query/ranking)` → `ms-produtos (3001/query/ranking)` → cálculo local.

---

## 3. Escrita Offline e Sincronização Automática (Store-and-Forward)

Para preservar dados inseridos enquanto um serviço está fora do ar e gravá-los automaticamente quando retornar:

1. **Cadastro de Produto com `ms-produtos` offline**:
   - A operação é gravada em `db_query.fila_sincronizacao` (`destino = 'ms-produtos'`, `tipoOperacao = 'CRIAR_PRODUTO'`, `status = 'PENDENTE'`) via `ms-query` ou `ms-pedidos` (ou `localStorage` em queda total).
   - Ao retornar ao ar, o worker do `ms-produtos` lê a fila automaticamente (na inicialização e a cada 4s), persiste o produto em `db_produtos`, atualiza `db_query.produtos_query` e marca o registro como `SINCRONIZADO`.
2. **Criação de Pedido com `ms-pedidos` offline**:
   - A operação é armazenada em `db_query.fila_sincronizacao` (`destino = 'ms-pedidos'`, `tipoOperacao = 'CRIAR_PEDIDO'`) com snapshot prévio para exibição imediata.
   - Quando `ms-pedidos` retorna, seu worker drena a fila, valida produto/estoque, persiste o pedido em `db_pedidos` e replica em `db_query.pedidos_query`.
3. **Criação de Pedido com `ms-produtos` offline e `ms-pedidos` online**:
   - O `ms-pedidos` realiza fallback para `db_query.produtos_query` para validar existência/estoque e capturar o snapshot.
   - O pedido é gravado em `db_pedidos` com status `PENDENTE_SYNC` e o estoque é ajustado tentativamente na projeção `db_query`.
   - Quando `ms-produtos` volta ao ar, o worker de reconciliação do `ms-pedidos` executa o abate real em `ms-produtos` e promove o status do pedido para `REALIZADO`.
4. **Idempotência**:
   - Todas as operações offline carregam um identificador único `syncId` (`X-Sync-Id`), impedindo duplicações na gravação.

---

## 4. Nova Funcionalidade Gamificada (Arena de Produtos & Conquistas)

- **Endpoint dedicado**: `GET /pedidos/ranking` (com fallback `GET /query/ranking`).
- **Cálculo de XP por Produto**: `XP = (Unidades Vendidas × 100) + (Total de Pedidos × 50)`.
- **Patentes**: Bronze (`< 250 XP`), Prata (`250+ XP`), Ouro (`500+ XP`), Lendário (`1000+ XP`).
- **Nível da Loja**: Evolui do Nível 1 (*Startup de Garagem*) ao Nível 5 (*Unicórnio Microserviços*) somando o XP dos produtos ao bônus das conquistas.
- **Conquistas Desbloqueáveis**:
  - *Primeira Venda* (+100 XP)
  - *Combo Master* (+150 XP — pedido com 3+ unidades)
  - *Grande Negócio* (+250 XP — R$ 5.000+ em vendas)
  - *Catálogo Diverso* (+200 XP — 3+ produtos distintos vendidos)
  - *Mestre da Resiliência* (+300 XP — sincronizar ao menos 1 operação criada offline!)
  - *Top Seller 10+* (+350 XP — 10+ unidades vendidas)
