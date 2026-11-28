const { Sequelize } = require('sequelize');
const mysql = require('mysql2/promise');
require('dotenv').config();

const rawHost = process.env.DB_HOST || 'localhost';
const [DB_HOST, hostPort] = rawHost.includes(':') ? rawHost.split(':') : [rawHost, null];
const DB_PORT = Number(process.env.DB_PORT || hostPort || 3306);
const DB_USER = process.env.DB_USER || 'admin';
const DB_PASS = process.env.DB_PASS || 'minhasenhamysql';
const DB_NAME = process.env.DB_NAME || 'db_pedidos';

const DB_QUERY_HOST = process.env.DB_QUERY_HOST || DB_HOST;
const DB_QUERY_PORT = Number(process.env.DB_QUERY_PORT || DB_PORT);
const DB_QUERY_USER = process.env.DB_QUERY_USER || DB_USER;
const DB_QUERY_PASS = process.env.DB_QUERY_PASS || DB_PASS;
const DB_QUERY_NAME = process.env.DB_QUERY_NAME || 'db_query';

// Conexão Principal (Command/Write DB: db_pedidos)
const sequelize = new Sequelize(DB_NAME, DB_USER, DB_PASS, {
  host: DB_HOST,
  port: DB_PORT,
  dialect: 'mysql',
  logging: false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000
  },
  define: {
    timestamps: true
  }
});

// Conexão Redundante de Leitura / CQRS (Query DB: db_query)
const querySequelize = new Sequelize(DB_QUERY_NAME, DB_QUERY_USER, DB_QUERY_PASS, {
  host: DB_QUERY_HOST,
  port: DB_QUERY_PORT,
  dialect: 'mysql',
  logging: false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000
  }
});

const ensureDatabasesExist = async () => {
  try {
    const connPrimary = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASS
    });
    await connPrimary.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connPrimary.end();

    const connQuery = await mysql.createConnection({
      host: DB_QUERY_HOST,
      port: DB_QUERY_PORT,
      user: DB_QUERY_USER,
      password: DB_QUERY_PASS
    });
    await connQuery.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_QUERY_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connQuery.end();
  } catch (error) {
    console.warn('[ms-pedidos] Aviso ao garantir criação dos schemas:', error.message);
  }
};

const ensurePedidoStatusEnum = async () => {
  try {
    await sequelize.query(`
      ALTER TABLE pedidos
      MODIFY COLUMN status ENUM('REALIZADO', 'CANCELADO', 'PENDENTE_SYNC') NOT NULL DEFAULT 'REALIZADO'
    `);
  } catch (error) {
    console.warn('[ms-pedidos] Aviso ao ajustar ENUM de status em db_pedidos:', error.message);
  }
};

const initQuerySchema = async () => {
  await querySequelize.query(`
    CREATE TABLE IF NOT EXISTS produtos_query (
      id INT PRIMARY KEY,
      nome VARCHAR(255) NOT NULL,
      preco DECIMAL(10, 2) NOT NULL,
      descricao TEXT NULL,
      estoque INT NOT NULL DEFAULT 0,
      sincronizadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);

  await querySequelize.query(`
    CREATE TABLE IF NOT EXISTS pedidos_query (
      id INT PRIMARY KEY,
      produtoId INT NOT NULL,
      nomeProduto VARCHAR(255) NOT NULL,
      precoUnitario DECIMAL(10, 2) NOT NULL,
      quantidade INT NOT NULL,
      valorTotal DECIMAL(10, 2) NOT NULL,
      dataPedido DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      status ENUM('REALIZADO', 'CANCELADO', 'PENDENTE_SYNC') NOT NULL DEFAULT 'REALIZADO',
      sincronizadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);

  await querySequelize.query(`
    CREATE TABLE IF NOT EXISTS fila_sincronizacao (
      id INT AUTO_INCREMENT PRIMARY KEY,
      syncId VARCHAR(100) NOT NULL UNIQUE,
      destino ENUM('ms-produtos', 'ms-pedidos') NOT NULL,
      tipoOperacao ENUM('CRIAR_PRODUTO', 'CRIAR_PEDIDO', 'CANCELAR_PEDIDO', 'ATUALIZAR_ESTOQUE') NOT NULL,
      payload JSON NOT NULL,
      status ENUM('PENDENTE', 'SINCRONIZADO', 'ERRO') NOT NULL DEFAULT 'PENDENTE',
      tentativas INT NOT NULL DEFAULT 0,
      erroMensagem TEXT NULL,
      criadoEm DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      sincronizadoEm DATETIME NULL
    ) ENGINE=InnoDB
  `);

  try {
    await querySequelize.query(`
      ALTER TABLE pedidos_query
      MODIFY COLUMN status ENUM('REALIZADO', 'CANCELADO', 'PENDENTE_SYNC') NOT NULL DEFAULT 'REALIZADO'
    `);
  } catch {
    // Tabela recém-criada já possui o ENUM atualizado
  }
};

const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log('[ms-pedidos] Conexão com o banco principal (db_pedidos) estabelecida.');
  } catch (error) {
    console.error('[ms-pedidos] Erro ao conectar ao db_pedidos:', error.message);
  }

  try {
    await querySequelize.authenticate();
    console.log('[ms-pedidos] Conexão com o banco redundante (db_query) estabelecida.');
  } catch (error) {
    console.error('[ms-pedidos] Erro ao conectar ao db_query:', error.message);
  }
};

module.exports = {
  sequelize,
  querySequelize,
  ensureDatabasesExist,
  ensurePedidoStatusEnum,
  initQuerySchema,
  testConnection
};
