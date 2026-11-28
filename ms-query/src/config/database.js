const { Sequelize } = require('sequelize');
const mysql = require('mysql2/promise');
require('dotenv').config();

const rawHost = process.env.DB_HOST || '127.0.0.1';
const [DB_HOST, hostPort] = rawHost.includes(':') ? rawHost.split(':') : [rawHost, null];
const DB_PORT = Number(process.env.DB_PORT || hostPort || 3306);
const DB_USER = process.env.DB_USER || 'admin';
const DB_PASS = process.env.DB_PASS || 'minhasenhamysql';
const DB_QUERY_NAME = process.env.DB_QUERY_NAME || 'db_query';

const querySequelize = new Sequelize(DB_QUERY_NAME, DB_USER, DB_PASS, {
  host: DB_HOST,
  port: DB_PORT,
  dialect: 'mysql',
  logging: false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000
  }
});

const ensureQueryDatabase = async () => {
  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASS
  });
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB_QUERY_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.end();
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
};

const testConnection = async () => {
  await querySequelize.authenticate();
  console.log('[ms-query] Conexão com o banco redundante (db_query) estabelecida.');
};

module.exports = {
  querySequelize,
  ensureQueryDatabase,
  initQuerySchema,
  testConnection
};
