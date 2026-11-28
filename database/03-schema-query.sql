-- Script de Inicialização para o Banco Redundante de Leitura (CQRS Query DB)
CREATE DATABASE IF NOT EXISTS `db_query` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `db_query`;

CREATE TABLE IF NOT EXISTS `produtos_query` (
  `id` INT PRIMARY KEY,
  `nome` VARCHAR(255) NOT NULL,
  `preco` DECIMAL(10, 2) NOT NULL,
  `descricao` TEXT NULL,
  `estoque` INT NOT NULL DEFAULT 0,
  `sincronizadoEm` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `pedidos_query` (
  `id` INT PRIMARY KEY,
  `produtoId` INT NOT NULL,
  `nomeProduto` VARCHAR(255) NOT NULL,
  `precoUnitario` DECIMAL(10, 2) NOT NULL,
  `quantidade` INT NOT NULL,
  `valorTotal` DECIMAL(10, 2) NOT NULL,
  `dataPedido` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('REALIZADO', 'CANCELADO', 'PENDENTE_SYNC') NOT NULL DEFAULT 'REALIZADO',
  `sincronizadoEm` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `fila_sincronizacao` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `syncId` VARCHAR(100) NOT NULL UNIQUE,
  `destino` ENUM('ms-produtos', 'ms-pedidos') NOT NULL,
  `tipoOperacao` ENUM('CRIAR_PRODUTO', 'CRIAR_PEDIDO', 'CANCELAR_PEDIDO', 'ATUALIZAR_ESTOQUE') NOT NULL,
  `payload` JSON NOT NULL,
  `status` ENUM('PENDENTE', 'SINCRONIZADO', 'ERRO') NOT NULL DEFAULT 'PENDENTE',
  `tentativas` INT NOT NULL DEFAULT 0,
  `erroMensagem` TEXT NULL,
  `criadoEm` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sincronizadoEm` DATETIME NULL
) ENGINE=InnoDB;

INSERT INTO `produtos_query` (`id`, `nome`, `preco`, `descricao`, `estoque`) VALUES
(1, 'Notebook Gamer Dell G15', 5299.90, 'Intel Core i7, 16GB RAM, SSD 512GB, RTX 3050', 10),
(2, 'Mouse Sem Fio Logitech MX Master 3S', 489.90, 'Design ergonômico, sensor 8K DPI e clique silencioso', 25),
(3, 'Teclado Mecânico Keychron K2', 650.00, 'Layout 75%, switches Gateron Brown, Bluetooth/Cabo', 15),
(4, 'Monitor Ultrawide LG 29"', 1299.00, 'Painel IPS Full HD 75Hz com HDR10 e FreeSync', 8),
(5, 'Headset HyperX Cloud II', 499.00, 'Som Surround 7.1 virtual e almofadas com memory foam', 0);

INSERT INTO `pedidos_query` (`id`, `produtoId`, `nomeProduto`, `precoUnitario`, `quantidade`, `valorTotal`, `status`) VALUES
(1, 1, 'Notebook Gamer Dell G15', 5299.90, 1, 5299.90, 'REALIZADO'),
(2, 2, 'Mouse Sem Fio Logitech MX Master 3S', 489.90, 2, 979.80, 'REALIZADO'),
(3, 3, 'Teclado Mecânico Keychron K2', 650.00, 3, 1950.00, 'REALIZADO'),
(4, 2, 'Mouse Sem Fio Logitech MX Master 3S', 489.90, 2, 979.80, 'REALIZADO');
