-- MySQL dump 10.13  Distrib 9.4.0, for macos15.4 (arm64)
--
-- Host: 127.0.0.1    Database: rm_grocery_pos
-- ------------------------------------------------------
-- Server version	9.4.0

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `action` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_type` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_id` bigint DEFAULT NULL,
  `old_data` json DEFAULT NULL,
  `new_data` json DEFAULT NULL,
  `ip_address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `audit_logs_branch_id_foreign` (`branch_id`),
  KEY `audit_logs_user_id_foreign` (`user_id`),
  KEY `idx_audit_logs_lookup` (`company_id`,`branch_id`,`user_id`),
  KEY `idx_audit_logs_entity` (`entity_type`,`entity_id`),
  KEY `idx_audit_logs_date` (`company_id`,`created_at`),
  CONSTRAINT `audit_logs_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `audit_logs_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `audit_logs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `batches`
--

DROP TABLE IF EXISTS `batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `batches` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `supplier_id` bigint unsigned DEFAULT NULL,
  `purchase_item_id` bigint unsigned DEFAULT NULL,
  `batch_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `manufacturing_date` date DEFAULT NULL,
  `expiry_date` date DEFAULT NULL,
  `best_before_date` date DEFAULT NULL,
  `received_qty` decimal(15,3) DEFAULT '0.000',
  `remaining_qty` decimal(15,3) DEFAULT '0.000',
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `storage_location` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `qc_status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'pending',
  `qc_checked_by` bigint unsigned DEFAULT NULL,
  `qc_checked_at` timestamp NULL DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'active',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `batches_company_id_product_id_warehouse_id_batch_no_unique` (`company_id`,`product_id`,`warehouse_id`,`batch_no`),
  KEY `batches_supplier_id_foreign` (`supplier_id`),
  KEY `batches_qc_checked_by_foreign` (`qc_checked_by`),
  KEY `idx_batches_warehouse` (`warehouse_id`),
  KEY `idx_batches_expiry` (`expiry_date`),
  KEY `idx_batches_product_warehouse` (`product_id`,`warehouse_id`,`expiry_date`),
  KEY `idx_batches_fefo` (`product_id`,`warehouse_id`,`expiry_date`,`remaining_qty`),
  KEY `fk_batches_purchase_item` (`purchase_item_id`),
  KEY `idx_batches_active_fefo` (`product_id`,`warehouse_id`,`expiry_date`,`id`),
  CONSTRAINT `batches_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `batches_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `batches_qc_checked_by_foreign` FOREIGN KEY (`qc_checked_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `batches_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `batches_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_batches_purchase_item` FOREIGN KEY (`purchase_item_id`) REFERENCES `purchase_items` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_batches_dates` CHECK (((`manufacturing_date` is null) or (`expiry_date` is null) or (`expiry_date` >= `manufacturing_date`))),
  CONSTRAINT `chk_batches_qc_status` CHECK ((`qc_status` in (_utf8mb4'pending',_utf8mb4'passed',_utf8mb4'failed'))),
  CONSTRAINT `chk_batches_received_qty` CHECK ((`received_qty` >= 0)),
  CONSTRAINT `chk_batches_remaining_lte_received` CHECK ((`remaining_qty` <= `received_qty`)),
  CONSTRAINT `chk_batches_remaining_qty` CHECK ((`remaining_qty` >= 0)),
  CONSTRAINT `chk_batches_status` CHECK ((`status` in (_utf8mb4'active',_utf8mb4'exhausted',_utf8mb4'expired',_utf8mb4'written_off'))),
  CONSTRAINT `chk_batches_unit_cost` CHECK ((`unit_cost` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `batches`
--

LOCK TABLES `batches` WRITE;
/*!40000 ALTER TABLE `batches` DISABLE KEYS */;
INSERT INTO `batches` VALUES (1,3,3,1,NULL,NULL,'B-0003','2026-07-14','2027-07-09',NULL,63.000,43.000,780.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(2,3,4,1,NULL,NULL,'B-0004','2026-07-14','2027-03-31',NULL,64.000,44.000,240.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(3,3,5,1,NULL,NULL,'B-0005','2026-07-14','2026-09-16',NULL,65.000,45.000,85.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(4,3,6,1,NULL,NULL,'B-0006','2026-07-14','2026-09-24',NULL,66.000,46.000,130.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(5,3,7,1,NULL,NULL,'B-0007','2026-07-14','2026-12-11',NULL,67.000,47.000,180.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(6,3,8,1,NULL,NULL,'B-0008','2026-07-14','2027-03-11',NULL,68.000,48.000,110.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(7,3,9,1,NULL,NULL,'B-0009','2026-07-14','2026-10-02',NULL,69.000,49.000,95.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(8,3,11,1,NULL,NULL,'B-0011','2026-07-14','2027-01-10',NULL,71.000,51.000,45.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(9,3,12,1,NULL,NULL,'B-0012','2026-07-14','2027-02-09',NULL,72.000,52.000,110.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(10,3,13,1,NULL,NULL,'B-0013','2026-07-14','2026-11-11',NULL,73.000,53.000,70.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(11,3,14,1,NULL,NULL,'B-0014','2026-07-14','2027-10-17',NULL,74.000,54.000,150.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(12,3,16,1,NULL,NULL,'B-0016','2026-07-14','2027-08-28',NULL,76.000,56.000,90.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(13,3,26,1,NULL,NULL,'B-0026','2026-07-14','2027-10-17',NULL,86.000,66.000,380.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41'),(14,3,27,1,NULL,NULL,'B-0027','2026-07-14','2027-03-31',NULL,87.000,67.000,150.0000,NULL,'passed',NULL,NULL,'active','2026-09-12 03:40:41','2026-09-12 03:40:41');
/*!40000 ALTER TABLE `batches` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_batches_updated_at` BEFORE UPDATE ON `batches` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `branches`
--

DROP TABLE IF EXISTS `branches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `branches` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tax_registration_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `opening_hours` json DEFAULT NULL,
  `manager_id` bigint unsigned DEFAULT NULL,
  `is_main` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `branches_company_id_code_unique` (`company_id`,`code`),
  KEY `idx_branches_company` (`company_id`),
  KEY `idx_branches_company_active` (`company_id`,`is_active`),
  KEY `fk_branches_manager` (`manager_id`),
  CONSTRAINT `branches_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_branches_manager` FOREIGN KEY (`manager_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `branches`
--

LOCK TABLES `branches` WRITE;
/*!40000 ALTER TABLE `branches` DISABLE KEYS */;
INSERT INTO `branches` VALUES (5,3,'Downtown Main','MAIN','827 Strosin Flats Suite 391\nNathanielbury, RI 17459-0463','704-720-5071',NULL,NULL,NULL,NULL,NULL,1,1,'2026-09-12 03:40:40','2026-09-12 03:40:40'),(6,3,'Uptown Branch','RR-377','14598 Cronin Springs Suite 779\nSouth Baileytown, NY 97945-1927','+1 (850) 215-4324',NULL,NULL,NULL,NULL,NULL,0,1,'2026-09-12 03:40:40','2026-09-12 03:40:40');
/*!40000 ALTER TABLE `branches` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_branches_updated_at` BEFORE UPDATE ON `branches` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `brands`
--

DROP TABLE IF EXISTS `brands`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `brands` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `logo` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `brands_company_id_name_unique` (`company_id`,`name`),
  KEY `idx_brands_company` (`company_id`),
  CONSTRAINT `brands_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `brands`
--

LOCK TABLES `brands` WRITE;
/*!40000 ALTER TABLE `brands` DISABLE KEYS */;
/*!40000 ALTER TABLE `brands` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_brands_updated_at` BEFORE UPDATE ON `brands` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `cache`
--

DROP TABLE IF EXISTS `cache`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cache` (
  `key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `value` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiration` int NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cache`
--

LOCK TABLES `cache` WRITE;
/*!40000 ALTER TABLE `cache` DISABLE KEYS */;
/*!40000 ALTER TABLE `cache` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cache_locks`
--

DROP TABLE IF EXISTS `cache_locks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cache_locks` (
  `key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `owner` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiration` int NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cache_locks`
--

LOCK TABLES `cache_locks` WRITE;
/*!40000 ALTER TABLE `cache_locks` DISABLE KEYS */;
/*!40000 ALTER TABLE `cache_locks` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `cash_register_sessions`
--

DROP TABLE IF EXISTS `cash_register_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cash_register_sessions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `register_id` bigint unsigned NOT NULL,
  `opened_by` bigint unsigned NOT NULL,
  `opened_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `opening_cash` decimal(12,2) DEFAULT '0.00',
  `expected_cash` decimal(12,2) DEFAULT '0.00',
  `actual_cash` decimal(12,2) DEFAULT '0.00',
  `closing_cash` decimal(12,2) DEFAULT '0.00',
  `difference` decimal(12,2) DEFAULT '0.00',
  `total_card_sales` decimal(12,2) DEFAULT '0.00',
  `total_mobile_sales` decimal(12,2) DEFAULT '0.00',
  `total_bank_transfer` decimal(12,2) DEFAULT '0.00',
  `total_credit_sales` decimal(12,2) DEFAULT '0.00',
  `total_gift_card_redeemed` decimal(12,2) DEFAULT '0.00',
  `cash_drop_total` decimal(12,2) DEFAULT '0.00',
  `cash_replenishment` decimal(12,2) DEFAULT '0.00',
  `total_sales_count` int DEFAULT '0',
  `total_returns_count` int DEFAULT '0',
  `total_returns_amount` decimal(12,2) DEFAULT '0.00',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'open',
  `closed_at` timestamp NULL DEFAULT NULL,
  `closed_by` bigint unsigned DEFAULT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `cash_register_sessions_branch_id_foreign` (`branch_id`),
  KEY `cash_register_sessions_register_id_foreign` (`register_id`),
  KEY `cash_register_sessions_opened_by_foreign` (`opened_by`),
  KEY `cash_register_sessions_closed_by_foreign` (`closed_by`),
  KEY `idx_cash_reg_sessions_lookup` (`company_id`,`branch_id`,`register_id`,`status`),
  CONSTRAINT `cash_register_sessions_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `cash_register_sessions_closed_by_foreign` FOREIGN KEY (`closed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `cash_register_sessions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `cash_register_sessions_opened_by_foreign` FOREIGN KEY (`opened_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `cash_register_sessions_register_id_foreign` FOREIGN KEY (`register_id`) REFERENCES `cash_registers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `cash_register_sessions_opening_cash_check` CHECK ((`opening_cash` >= 0)),
  CONSTRAINT `cash_register_sessions_status_check` CHECK ((`status` in (_utf8mb4'open',_utf8mb4'closed')))
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cash_register_sessions`
--

LOCK TABLES `cash_register_sessions` WRITE;
/*!40000 ALTER TABLE `cash_register_sessions` DISABLE KEYS */;
INSERT INTO `cash_register_sessions` VALUES (1,3,5,1,3,'2026-08-12 18:00:00',10000.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0,0,0.00,'open',NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(2,3,6,2,3,'2026-08-12 18:00:00',10000.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0,0,0.00,'open',NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41');
/*!40000 ALTER TABLE `cash_register_sessions` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_cash_register_sessions_updated_at` BEFORE UPDATE ON `cash_register_sessions` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `cash_registers`
--

DROP TABLE IF EXISTS `cash_registers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cash_registers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `location` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `assigned_user_id` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cash_registers_branch_id_code_unique` (`branch_id`,`code`),
  KEY `cash_registers_assigned_user_id_foreign` (`assigned_user_id`),
  KEY `idx_cash_registers_company` (`company_id`,`branch_id`),
  CONSTRAINT `cash_registers_assigned_user_id_foreign` FOREIGN KEY (`assigned_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `cash_registers_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `cash_registers_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `cash_registers`
--

LOCK TABLES `cash_registers` WRITE;
/*!40000 ALTER TABLE `cash_registers` DISABLE KEYS */;
INSERT INTO `cash_registers` VALUES (1,3,5,'Counter-1','COUNTER1',NULL,1,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(2,3,6,'Counter-2','COUNTER2',NULL,1,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41');
/*!40000 ALTER TABLE `cash_registers` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_cash_registers_updated_at` BEFORE UPDATE ON `cash_registers` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `parent_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `image` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `icon` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `level` int DEFAULT '0',
  `sort_order` int DEFAULT '0',
  `tax_profile` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `require_expiry_entry` tinyint(1) DEFAULT '0',
  `require_batch_entry` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `categories_company_id_parent_id_name_unique` (`company_id`,`parent_id`,`name`),
  KEY `categories_parent_id_foreign` (`parent_id`),
  KEY `idx_categories_company` (`company_id`),
  KEY `idx_categories_company_active` (`company_id`,`parent_id`,`is_active`),
  CONSTRAINT `categories_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `categories_parent_id_foreign` FOREIGN KEY (`parent_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES (1,3,NULL,'Rice & Grains',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(2,3,NULL,'Cooking Oil',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(3,3,NULL,'Dairy & Eggs',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(4,3,NULL,'Beverages',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(5,3,NULL,'Snacks',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(6,3,NULL,'Spices',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(7,3,NULL,'Fresh Vegetables',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(8,3,NULL,'Household',NULL,NULL,NULL,0,0,NULL,0,0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41');
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_categories_updated_at` BEFORE UPDATE ON `categories` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `companies`
--

DROP TABLE IF EXISTS `companies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `companies` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `legal_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tax_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_2` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `website` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` json DEFAULT NULL,
  `currency` varchar(3) COLLATE utf8mb4_unicode_ci DEFAULT 'USD',
  `logo` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `registration_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `vat_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `timezone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'UTC',
  `date_format` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'YYYY-MM-DD',
  `fiscal_year_start_month` int DEFAULT '1',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `companies_slug_unique` (`slug`),
  CONSTRAINT `chk_companies_fiscal_year_start_month` CHECK ((`fiscal_year_start_month` between 1 and 12))
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `companies`
--

LOCK TABLES `companies` WRITE;
/*!40000 ALTER TABLE `companies` DISABLE KEYS */;
INSERT INTO `companies` VALUES (3,'Fresh Mart Grocery','voluptates-sapiente-at-ut-iure','Fresh Mart Grocery LLC','95-7957346','cassie39@example.com','(561) 627-0978',NULL,'http://anderson.biz/dolore-at-aut-necessitatibus-nisi-sequi-earum-et.html',NULL,'USD',NULL,NULL,NULL,'UTC','YYYY-MM-DD',1,1,'2026-09-12 03:40:40','2026-09-12 03:40:40');
/*!40000 ALTER TABLE `companies` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_companies_updated_at` BEFORE UPDATE ON `companies` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `company_domains`
--

DROP TABLE IF EXISTS `company_domains`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `company_domains` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `domain` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_primary` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `company_domains_domain_unique` (`domain`),
  KEY `idx_company_domains_company` (`company_id`),
  KEY `idx_company_domains_active` (`company_id`,`is_active`),
  CONSTRAINT `company_domains_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `company_domains`
--

LOCK TABLES `company_domains` WRITE;
/*!40000 ALTER TABLE `company_domains` DISABLE KEYS */;
/*!40000 ALTER TABLE `company_domains` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `coupons`
--

DROP TABLE IF EXISTS `coupons`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `coupons` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `discount_id` bigint unsigned DEFAULT NULL,
  `company_id` bigint unsigned NOT NULL,
  `is_used` tinyint(1) DEFAULT '0',
  `used_on` timestamp NULL DEFAULT NULL,
  `used_by_customer_id` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_coupons_company_code` (`company_id`,`code`),
  KEY `coupons_discount_id_foreign` (`discount_id`),
  KEY `coupons_used_by_customer_id_foreign` (`used_by_customer_id`),
  KEY `idx_coupons_company` (`company_id`),
  CONSTRAINT `coupons_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `coupons_discount_id_foreign` FOREIGN KEY (`discount_id`) REFERENCES `discounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `coupons_used_by_customer_id_foreign` FOREIGN KEY (`used_by_customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `coupons`
--

LOCK TABLES `coupons` WRITE;
/*!40000 ALTER TABLE `coupons` DISABLE KEYS */;
/*!40000 ALTER TABLE `coupons` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `currencies`
--

DROP TABLE IF EXISTS `currencies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `currencies` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(3) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `symbol` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `decimal_places` int DEFAULT '2',
  `is_base` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `currencies_code_unique` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `currencies`
--

LOCK TABLES `currencies` WRITE;
/*!40000 ALTER TABLE `currencies` DISABLE KEYS */;
/*!40000 ALTER TABLE `currencies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_addresses`
--

DROP TABLE IF EXISTS `customer_addresses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_addresses` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `customer_id` bigint unsigned NOT NULL,
  `label` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'home',
  `address_line1` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `address_line2` text COLLATE utf8mb4_unicode_ci,
  `city` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `postal_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `country` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT 'US',
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_default` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `customer_addresses_company_id_foreign` (`company_id`),
  KEY `idx_customer_addresses_customer` (`customer_id`),
  CONSTRAINT `customer_addresses_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `customer_addresses_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `customer_addresses_label_check` CHECK ((`label` in (_utf8mb4'home',_utf8mb4'office',_utf8mb4'other')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_addresses`
--

LOCK TABLES `customer_addresses` WRITE;
/*!40000 ALTER TABLE `customer_addresses` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_addresses` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_customer_addresses_updated_at` BEFORE UPDATE ON `customer_addresses` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `customer_feedback`
--

DROP TABLE IF EXISTS `customer_feedback`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_feedback` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned DEFAULT NULL,
  `customer_id` bigint unsigned DEFAULT NULL,
  `rating` smallint DEFAULT NULL,
  `feedback_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `comment` text COLLATE utf8mb4_unicode_ci,
  `response` text COLLATE utf8mb4_unicode_ci,
  `responded_by` bigint unsigned DEFAULT NULL,
  `responded_at` timestamp NULL DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'open',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `customer_feedback_branch_id_foreign` (`branch_id`),
  KEY `customer_feedback_sale_id_foreign` (`sale_id`),
  KEY `customer_feedback_customer_id_foreign` (`customer_id`),
  KEY `customer_feedback_responded_by_foreign` (`responded_by`),
  KEY `idx_customer_feedback_lookup` (`company_id`,`branch_id`,`status`),
  KEY `idx_customer_feedback_rating` (`company_id`,`rating`),
  CONSTRAINT `customer_feedback_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `customer_feedback_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `customer_feedback_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `customer_feedback_responded_by_foreign` FOREIGN KEY (`responded_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `customer_feedback_sale_id_foreign` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_customer_feedback_rating` CHECK ((`rating` between 1 and 5)),
  CONSTRAINT `chk_customer_feedback_status` CHECK ((`status` in (_utf8mb4'open',_utf8mb4'responded',_utf8mb4'closed'))),
  CONSTRAINT `chk_customer_feedback_type` CHECK ((`feedback_type` in (_utf8mb4'service',_utf8mb4'product',_utf8mb4'delivery',_utf8mb4'overall')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_feedback`
--

LOCK TABLES `customer_feedback` WRITE;
/*!40000 ALTER TABLE `customer_feedback` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_feedback` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_customer_feedback_updated_at` BEFORE UPDATE ON `customer_feedback` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `customer_groups`
--

DROP TABLE IF EXISTS `customer_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_groups` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `discount_percent` decimal(15,4) DEFAULT '0.0000',
  `is_default` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_customer_groups_company` (`company_id`),
  CONSTRAINT `customer_groups_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_groups`
--

LOCK TABLES `customer_groups` WRITE;
/*!40000 ALTER TABLE `customer_groups` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_groups` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_customer_groups_updated_at` BEFORE UPDATE ON `customer_groups` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `customer_ledger`
--

DROP TABLE IF EXISTS `customer_ledger`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_ledger` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `customer_id` bigint unsigned NOT NULL,
  `type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reference_type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reference_id` bigint DEFAULT NULL,
  `amount` decimal(12,2) NOT NULL,
  `balance_before` decimal(12,2) DEFAULT '0.00',
  `balance_after` decimal(12,2) DEFAULT '0.00',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `customer_ledger_created_by_foreign` (`created_by`),
  KEY `idx_customer_ledger_customer` (`customer_id`),
  KEY `idx_customer_ledger_company` (`company_id`,`customer_id`,`created_at`),
  CONSTRAINT `customer_ledger_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `customer_ledger_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `customer_ledger_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `customer_ledger_type_check` CHECK ((`type` in (_utf8mb4'sale',_utf8mb4'payment',_utf8mb4'credit',_utf8mb4'debit',_utf8mb4'adjustment',_utf8mb4'opening')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_ledger`
--

LOCK TABLES `customer_ledger` WRITE;
/*!40000 ALTER TABLE `customer_ledger` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_ledger` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customers`
--

DROP TABLE IF EXISTS `customers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `customers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `group_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` json DEFAULT NULL,
  `loyalty_points` int DEFAULT '0',
  `credit_limit` decimal(12,2) DEFAULT NULL,
  `current_balance` decimal(12,2) DEFAULT '0.00',
  `total_spent` decimal(15,2) DEFAULT '0.00',
  `total_visits` int DEFAULT '0',
  `last_visit_at` timestamp NULL DEFAULT NULL,
  `opening_balance` decimal(12,2) DEFAULT '0.00',
  `opening_balance_date` date DEFAULT NULL,
  `date_of_birth` date DEFAULT NULL,
  `gender` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tax_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `vip_tier` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'standard',
  `preferred_branch_id` bigint unsigned DEFAULT NULL,
  `preferred_payment_method` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `credit_terms_days` int DEFAULT '0',
  `referral_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `referred_by_customer_id` bigint unsigned DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `customers_referral_code_unique` (`referral_code`),
  KEY `customers_branch_id_foreign` (`branch_id`),
  KEY `customers_group_id_foreign` (`group_id`),
  KEY `customers_preferred_branch_id_foreign` (`preferred_branch_id`),
  KEY `customers_referred_by_customer_id_foreign` (`referred_by_customer_id`),
  KEY `idx_customers_company` (`company_id`),
  KEY `idx_customers_phone` (`company_id`,`phone`),
  KEY `idx_customers_vip` (`company_id`,`vip_tier`),
  KEY `idx_customers_last_visit` (`company_id`,`last_visit_at`),
  KEY `idx_customers_name_trgm` (`name`),
  CONSTRAINT `customers_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `customers_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `customers_group_id_foreign` FOREIGN KEY (`group_id`) REFERENCES `customer_groups` (`id`) ON DELETE SET NULL,
  CONSTRAINT `customers_preferred_branch_id_foreign` FOREIGN KEY (`preferred_branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `customers_referred_by_customer_id_foreign` FOREIGN KEY (`referred_by_customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `customers_loyalty_points_check` CHECK ((`loyalty_points` >= 0)),
  CONSTRAINT `customers_vip_tier_check` CHECK ((`vip_tier` in (_utf8mb4'standard',_utf8mb4'silver',_utf8mb4'gold',_utf8mb4'platinum')))
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customers`
--

LOCK TABLES `customers` WRITE;
/*!40000 ALTER TABLE `customers` DISABLE KEYS */;
INSERT INTO `customers` VALUES (1,3,5,NULL,'Rahim Uddin','01800000000',NULL,NULL,0,NULL,0.00,5000.00,3,'2026-09-12 06:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-12 04:00:00','2026-09-12 03:40:41',NULL),(2,3,6,NULL,'Karim Sheikh','01807777777',NULL,NULL,0,NULL,2500.00,7300.00,4,'2026-09-11 07:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-11 04:00:00','2026-09-12 03:40:41',NULL),(3,3,5,NULL,'Nasrin Akter','01815555554',NULL,NULL,0,NULL,0.00,9600.00,5,'2026-09-10 08:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-10 04:00:00','2026-09-12 03:40:41',NULL),(4,3,6,NULL,'Hasan Ali','01823333331',NULL,NULL,0,NULL,0.00,11900.00,6,'2026-09-09 09:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-09 04:00:00','2026-09-12 03:40:41',NULL),(5,3,5,NULL,'Fatema Begum','01831111108',NULL,NULL,0,NULL,2500.00,14200.00,7,'2026-09-08 10:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-07 04:00:00','2026-09-12 03:40:41',NULL),(6,3,6,NULL,'Mizanur Rahman','01838888885',NULL,NULL,0,NULL,0.00,16500.00,8,'2026-09-07 11:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-05 04:00:00','2026-09-12 03:40:41',NULL),(7,3,5,NULL,'Sharmin Sultana','01846666662',NULL,NULL,0,NULL,0.00,18800.00,9,'2026-09-12 12:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-03 04:00:00','2026-09-12 03:40:41',NULL),(8,3,6,NULL,'Abdul Malek','01854444439',NULL,NULL,0,NULL,3200.00,21100.00,10,'2026-09-11 13:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-08-31 04:00:00','2026-09-12 03:40:41',NULL),(9,3,5,NULL,'Rina Das','01862222216',NULL,NULL,0,NULL,0.00,23400.00,11,'2026-09-10 06:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-08-28 04:00:00','2026-09-12 03:40:41',NULL),(10,3,6,NULL,'Kamal Hossain','01869999993',NULL,NULL,0,NULL,0.00,25700.00,3,'2026-09-09 07:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-08-25 04:00:00','2026-09-12 03:40:41',NULL),(11,3,5,NULL,'Salma Khatun','01877777770',NULL,NULL,0,NULL,950.00,28000.00,4,'2026-09-08 08:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-08-22 04:00:00','2026-09-12 03:40:41',NULL),(12,3,6,NULL,'Jamal Uddin','01885555547',NULL,NULL,0,NULL,0.00,30300.00,5,'2026-09-07 09:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-08-19 04:00:00','2026-09-12 03:40:41',NULL),(13,3,5,NULL,'Maya Rani','01893333324',NULL,NULL,0,NULL,0.00,32600.00,6,'2026-09-12 10:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-08-16 04:00:00','2026-09-12 03:40:41',NULL),(14,3,6,NULL,'Faruk Ahmed','01901111101',NULL,NULL,0,NULL,0.00,34900.00,7,'2026-09-11 11:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-08-14 04:00:00','2026-09-12 03:40:41',NULL),(15,3,5,NULL,'Walk-in Customer','01908888878',NULL,NULL,0,NULL,0.00,37200.00,8,'2026-09-10 12:15:00',0.00,NULL,NULL,NULL,NULL,'standard',NULL,NULL,0,NULL,NULL,NULL,1,'2026-09-12 04:00:00','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `customers` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_customers_updated_at` BEFORE UPDATE ON `customers` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `dead_stock_reports`
--

DROP TABLE IF EXISTS `dead_stock_reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `dead_stock_reports` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `report_date` date NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `last_sold_date` date DEFAULT NULL,
  `days_since_sale` int DEFAULT NULL,
  `current_stock` decimal(15,3) DEFAULT '0.000',
  `stock_value` decimal(12,2) DEFAULT '0.00',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action_taken` text COLLATE utf8mb4_unicode_ci,
  `resolved_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `dead_stock_reports_branch_id_foreign` (`branch_id`),
  KEY `dead_stock_reports_warehouse_id_foreign` (`warehouse_id`),
  KEY `dead_stock_reports_batch_id_foreign` (`batch_id`),
  KEY `dead_stock_reports_resolved_by_foreign` (`resolved_by`),
  KEY `idx_dead_stock_lookup` (`company_id`,`branch_id`,`report_date`,`status`),
  KEY `idx_dead_stock_product` (`product_id`),
  CONSTRAINT `dead_stock_reports_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `dead_stock_reports_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `dead_stock_reports_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `dead_stock_reports_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `dead_stock_reports_resolved_by_foreign` FOREIGN KEY (`resolved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `dead_stock_reports_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_dead_stock_reports_status` CHECK ((`status` in (_utf8mb4'slow_moving',_utf8mb4'obsolete',_utf8mb4'expired')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `dead_stock_reports`
--

LOCK TABLES `dead_stock_reports` WRITE;
/*!40000 ALTER TABLE `dead_stock_reports` DISABLE KEYS */;
/*!40000 ALTER TABLE `dead_stock_reports` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_dead_stock_reports_updated_at` BEFORE UPDATE ON `dead_stock_reports` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `delivery_slots`
--

DROP TABLE IF EXISTS `delivery_slots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `delivery_slots` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `day_of_week` int DEFAULT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL,
  `max_orders` int DEFAULT '10',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `delivery_slots_branch_id_foreign` (`branch_id`),
  KEY `idx_delivery_slots_lookup` (`company_id`,`branch_id`,`is_active`),
  CONSTRAINT `delivery_slots_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `delivery_slots_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `delivery_slots_day_of_week_check` CHECK ((`day_of_week` between 0 and 6))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `delivery_slots`
--

LOCK TABLES `delivery_slots` WRITE;
/*!40000 ALTER TABLE `delivery_slots` DISABLE KEYS */;
/*!40000 ALTER TABLE `delivery_slots` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_delivery_slots_updated_at` BEFORE UPDATE ON `delivery_slots` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `discount_applicables`
--

DROP TABLE IF EXISTS `discount_applicables`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `discount_applicables` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `discount_id` bigint unsigned NOT NULL,
  `applicable_id` bigint NOT NULL,
  `applicable_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_discount_applicables_unique` (`discount_id`,`applicable_id`,`applicable_type`),
  KEY `idx_discount_applicables_discount` (`discount_id`),
  CONSTRAINT `discount_applicables_discount_id_foreign` FOREIGN KEY (`discount_id`) REFERENCES `discounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `discount_applicables_applicable_type_check` CHECK ((`applicable_type` in (_utf8mb4'product',_utf8mb4'category',_utf8mb4'customer')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `discount_applicables`
--

LOCK TABLES `discount_applicables` WRITE;
/*!40000 ALTER TABLE `discount_applicables` DISABLE KEYS */;
/*!40000 ALTER TABLE `discount_applicables` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `discounts`
--

DROP TABLE IF EXISTS `discounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `discounts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `company_id` bigint unsigned NOT NULL,
  `discount_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `discount_value` decimal(12,2) NOT NULL,
  `applicable_on` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'all',
  `min_purchase_amount` decimal(12,2) DEFAULT '0.00',
  `max_discount_amount` decimal(12,2) DEFAULT NULL,
  `valid_from` date NOT NULL,
  `valid_until` date NOT NULL,
  `usage_count` int DEFAULT '0',
  `max_usage_count` int DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `discounts_created_by_foreign` (`created_by`),
  KEY `idx_discounts_company` (`company_id`),
  KEY `idx_discounts_validity` (`valid_from`,`valid_until`),
  CONSTRAINT `discounts_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `discounts_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `discounts_applicable_on_check` CHECK ((`applicable_on` in (_utf8mb4'products',_utf8mb4'categories',_utf8mb4'customers',_utf8mb4'all'))),
  CONSTRAINT `discounts_discount_type_check` CHECK ((`discount_type` in (_utf8mb4'percentage',_utf8mb4'fixed_amount',_utf8mb4'buy_x_get_y',_utf8mb4'bundle'))),
  CONSTRAINT `discounts_valid_until_check` CHECK ((`valid_until` >= `valid_from`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `discounts`
--

LOCK TABLES `discounts` WRITE;
/*!40000 ALTER TABLE `discounts` DISABLE KEYS */;
/*!40000 ALTER TABLE `discounts` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_discounts_updated_at` BEFORE UPDATE ON `discounts` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `employee_commissions`
--

DROP TABLE IF EXISTS `employee_commissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_commissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned DEFAULT NULL,
  `product_id` bigint unsigned DEFAULT NULL,
  `category_id` bigint unsigned DEFAULT NULL,
  `commission_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'percentage',
  `sale_amount` decimal(12,2) DEFAULT '0.00',
  `commission_rate` decimal(5,2) DEFAULT '0.00',
  `commission_amount` decimal(12,2) DEFAULT '0.00',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'pending',
  `period_start` date DEFAULT NULL,
  `period_end` date DEFAULT NULL,
  `approved_by` bigint unsigned DEFAULT NULL,
  `paid_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `employee_commissions_branch_id_foreign` (`branch_id`),
  KEY `employee_commissions_employee_id_foreign` (`employee_id`),
  KEY `employee_commissions_sale_id_foreign` (`sale_id`),
  KEY `employee_commissions_product_id_foreign` (`product_id`),
  KEY `employee_commissions_category_id_foreign` (`category_id`),
  KEY `employee_commissions_approved_by_foreign` (`approved_by`),
  KEY `idx_employee_commissions_lookup` (`company_id`,`branch_id`,`employee_id`,`status`),
  KEY `idx_employee_commissions_period` (`period_start`,`period_end`),
  CONSTRAINT `employee_commissions_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `employee_commissions_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_commissions_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL,
  CONSTRAINT `employee_commissions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_commissions_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  CONSTRAINT `employee_commissions_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL,
  CONSTRAINT `employee_commissions_sale_id_foreign` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_employee_commissions_status` CHECK ((`status` in (_utf8mb4'pending',_utf8mb4'approved',_utf8mb4'paid'))),
  CONSTRAINT `chk_employee_commissions_type` CHECK ((`commission_type` in (_utf8mb4'percentage',_utf8mb4'fixed')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `employee_commissions`
--

LOCK TABLES `employee_commissions` WRITE;
/*!40000 ALTER TABLE `employee_commissions` DISABLE KEYS */;
/*!40000 ALTER TABLE `employee_commissions` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_employee_commissions_updated_at` BEFORE UPDATE ON `employee_commissions` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `employee_shifts`
--

DROP TABLE IF EXISTS `employee_shifts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee_shifts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `shift_date` date NOT NULL,
  `scheduled_start` time DEFAULT NULL,
  `scheduled_end` time DEFAULT NULL,
  `actual_start` time DEFAULT NULL,
  `actual_end` time DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'scheduled',
  `break_minutes` int DEFAULT '0',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `employee_shifts_branch_id_foreign` (`branch_id`),
  KEY `employee_shifts_employee_id_foreign` (`employee_id`),
  KEY `idx_employee_shifts_lookup` (`company_id`,`branch_id`,`employee_id`,`shift_date`),
  CONSTRAINT `employee_shifts_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_shifts_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employee_shifts_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_employee_shifts_status` CHECK ((`status` in (_utf8mb4'scheduled',_utf8mb4'in_progress',_utf8mb4'completed',_utf8mb4'absent',_utf8mb4'late')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `employee_shifts`
--

LOCK TABLES `employee_shifts` WRITE;
/*!40000 ALTER TABLE `employee_shifts` DISABLE KEYS */;
/*!40000 ALTER TABLE `employee_shifts` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_employee_shifts_updated_at` BEFORE UPDATE ON `employee_shifts` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `employees`
--

DROP TABLE IF EXISTS `employees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `employees` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned DEFAULT NULL,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `employee_code` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `designation` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `department` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `hire_date` date DEFAULT NULL,
  `salary` decimal(12,2) DEFAULT NULL,
  `bank_details` json DEFAULT NULL,
  `pin_code` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `commission_rate` decimal(5,2) DEFAULT '0.00',
  `photo` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `emergency_contact_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `emergency_contact_phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `national_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `max_discount_allowed` decimal(5,2) DEFAULT '0.00',
  `max_void_allowed` tinyint(1) DEFAULT '0',
  `can_open_drawer` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `employees_company_id_employee_code_unique` (`company_id`,`employee_code`),
  KEY `employees_user_id_foreign` (`user_id`),
  KEY `idx_employees_company` (`company_id`),
  KEY `idx_employees_branch` (`branch_id`),
  CONSTRAINT `employees_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employees_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `employees_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `employees`
--

LOCK TABLES `employees` WRITE;
/*!40000 ALTER TABLE `employees` DISABLE KEYS */;
/*!40000 ALTER TABLE `employees` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_employees_updated_at` BEFORE UPDATE ON `employees` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `exchange_rates`
--

DROP TABLE IF EXISTS `exchange_rates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `exchange_rates` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `from_currency` varchar(3) COLLATE utf8mb4_unicode_ci NOT NULL,
  `to_currency` varchar(3) COLLATE utf8mb4_unicode_ci NOT NULL,
  `rate` decimal(15,6) NOT NULL,
  `effective_from` timestamp NOT NULL,
  `effective_to` timestamp NULL DEFAULT NULL,
  `source` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_exchange_rates_lookup` (`from_currency`,`to_currency`,`effective_from`),
  CONSTRAINT `chk_exchange_rates_from_to` CHECK ((`from_currency` <> `to_currency`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `exchange_rates`
--

LOCK TABLES `exchange_rates` WRITE;
/*!40000 ALTER TABLE `exchange_rates` DISABLE KEYS */;
/*!40000 ALTER TABLE `exchange_rates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expense_categories`
--

DROP TABLE IF EXISTS `expense_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_categories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'operational',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `expense_categories_company_id_name_unique` (`company_id`,`name`),
  KEY `expense_categories_branch_id_foreign` (`branch_id`),
  KEY `idx_expense_categories_company` (`company_id`),
  CONSTRAINT `expense_categories_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `expense_categories_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_expense_categories_type` CHECK ((`type` in (_utf8mb4'fixed',_utf8mb4'operational')))
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expense_categories`
--

LOCK TABLES `expense_categories` WRITE;
/*!40000 ALTER TABLE `expense_categories` DISABLE KEYS */;
INSERT INTO `expense_categories` VALUES (1,3,NULL,'Rent','operational',1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(2,3,NULL,'Electricity','operational',1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(3,3,NULL,'Salary','operational',1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(4,3,NULL,'Transport','operational',1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(5,3,NULL,'Maintenance','operational',1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(6,3,NULL,'Other','operational',1,'2026-09-12 03:40:41','2026-09-12 03:40:41');
/*!40000 ALTER TABLE `expense_categories` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_expense_categories_updated_at` BEFORE UPDATE ON `expense_categories` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `expenses`
--

DROP TABLE IF EXISTS `expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expenses` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `register_session_id` bigint unsigned DEFAULT NULL,
  `category_id` bigint unsigned NOT NULL,
  `payment_method` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amount` decimal(12,2) DEFAULT '0.00',
  `expense_date` date NOT NULL,
  `reference` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `receipt_image` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `recurring` tinyint(1) DEFAULT '0',
  `approved_by` bigint unsigned DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'approved',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `expenses_branch_id_foreign` (`branch_id`),
  KEY `expenses_register_session_id_foreign` (`register_session_id`),
  KEY `expenses_category_id_foreign` (`category_id`),
  KEY `expenses_approved_by_foreign` (`approved_by`),
  KEY `expenses_created_by_foreign` (`created_by`),
  KEY `idx_expenses_lookup` (`company_id`,`branch_id`,`category_id`,`expense_date`),
  CONSTRAINT `expenses_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `expenses_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `expense_categories` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `expenses_register_session_id_foreign` FOREIGN KEY (`register_session_id`) REFERENCES `cash_register_sessions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_expenses_amount` CHECK ((`amount` >= 0)),
  CONSTRAINT `chk_expenses_status` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'pending_approval',_utf8mb4'approved',_utf8mb4'rejected')))
) ENGINE=InnoDB AUTO_INCREMENT=33 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expenses`
--

LOCK TABLES `expenses` WRITE;
/*!40000 ALTER TABLE `expenses` DISABLE KEYS */;
INSERT INTO `expenses` VALUES (1,3,5,NULL,1,'cash',30000.00,'2026-09-11',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(2,3,6,NULL,1,'cash',8400.00,'2026-09-08',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(3,3,5,NULL,1,'cash',6300.00,'2026-09-03',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(4,3,6,NULL,1,'cash',10200.00,'2026-08-27',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(5,3,5,NULL,1,'cash',8100.00,'2026-08-20',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(6,3,5,NULL,2,'cash',4500.00,'2026-09-11',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(7,3,6,NULL,2,'cash',1260.00,'2026-09-08',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(8,3,5,NULL,2,'cash',945.00,'2026-09-03',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(9,3,6,NULL,2,'cash',1530.00,'2026-08-27',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(10,3,5,NULL,2,'cash',1215.00,'2026-08-20',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(11,3,5,NULL,3,'cash',25000.00,'2026-09-11',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(12,3,6,NULL,3,'cash',7000.00,'2026-09-08',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(13,3,5,NULL,3,'cash',5250.00,'2026-09-03',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(14,3,6,NULL,3,'cash',8500.00,'2026-08-27',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(15,3,5,NULL,3,'cash',6750.00,'2026-08-20',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(16,3,5,NULL,4,'cash',1800.00,'2026-09-11',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(17,3,6,NULL,4,'cash',504.00,'2026-09-08',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(18,3,5,NULL,4,'cash',378.00,'2026-09-03',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(19,3,6,NULL,4,'cash',612.00,'2026-08-27',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(20,3,5,NULL,4,'cash',486.00,'2026-08-20',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(21,3,5,NULL,5,'cash',2200.00,'2026-09-11',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(22,3,6,NULL,5,'cash',616.00,'2026-09-08',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(23,3,5,NULL,5,'cash',462.00,'2026-09-03',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(24,3,6,NULL,5,'cash',748.00,'2026-08-27',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(25,3,5,NULL,5,'cash',594.00,'2026-08-20',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(26,3,5,NULL,6,'cash',900.00,'2026-09-11',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(27,3,6,NULL,6,'cash',252.00,'2026-09-08',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(28,3,5,NULL,6,'cash',189.00,'2026-09-03',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(29,3,6,NULL,6,'cash',306.00,'2026-08-27',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(30,3,5,NULL,6,'cash',243.00,'2026-08-20',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(31,3,5,NULL,4,'cash',450.00,'2026-09-12',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(32,3,5,NULL,6,'cash',320.00,'2026-09-12',NULL,NULL,0,3,'approved',NULL,3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `expenses` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_expenses_updated_at` BEFORE UPDATE ON `expenses` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `failed_jobs`
--

DROP TABLE IF EXISTS `failed_jobs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `failed_jobs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `uuid` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `connection` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `queue` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `payload` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `exception` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `failed_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `failed_jobs_uuid_unique` (`uuid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `failed_jobs`
--

LOCK TABLES `failed_jobs` WRITE;
/*!40000 ALTER TABLE `failed_jobs` DISABLE KEYS */;
/*!40000 ALTER TABLE `failed_jobs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `gift_card_transactions`
--

DROP TABLE IF EXISTS `gift_card_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `gift_card_transactions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `gift_card_id` bigint unsigned NOT NULL,
  `sale_id` bigint DEFAULT NULL,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `balance_before` decimal(12,2) DEFAULT '0.00',
  `balance_after` decimal(12,2) DEFAULT '0.00',
  `reference_note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `gift_card_transactions_created_by_foreign` (`created_by`),
  KEY `idx_gift_card_tx_gift_card` (`gift_card_id`),
  KEY `idx_gift_card_tx_company` (`company_id`,`created_at`),
  CONSTRAINT `gift_card_transactions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `gift_card_transactions_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `gift_card_transactions_gift_card_id_foreign` FOREIGN KEY (`gift_card_id`) REFERENCES `gift_cards` (`id`) ON DELETE CASCADE,
  CONSTRAINT `gift_card_transactions_type_check` CHECK ((`type` in (_utf8mb4'issue',_utf8mb4'redeem',_utf8mb4'topup',_utf8mb4'refund',_utf8mb4'expiry_adjustment')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `gift_card_transactions`
--

LOCK TABLES `gift_card_transactions` WRITE;
/*!40000 ALTER TABLE `gift_card_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `gift_card_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `gift_cards`
--

DROP TABLE IF EXISTS `gift_cards`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `gift_cards` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `card_number` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `pin_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `initial_value` decimal(12,2) NOT NULL,
  `current_balance` decimal(12,2) NOT NULL,
  `issued_to_customer_id` bigint unsigned DEFAULT NULL,
  `issued_by_user_id` bigint unsigned NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'active',
  `issued_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` timestamp NULL DEFAULT NULL,
  `redeemed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `gift_cards_card_number_unique` (`card_number`),
  KEY `gift_cards_issued_by_user_id_foreign` (`issued_by_user_id`),
  KEY `idx_gift_cards_company` (`company_id`),
  KEY `idx_gift_cards_number` (`card_number`),
  KEY `idx_gift_cards_customer` (`issued_to_customer_id`),
  CONSTRAINT `gift_cards_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `gift_cards_issued_by_user_id_foreign` FOREIGN KEY (`issued_by_user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `gift_cards_issued_to_customer_id_foreign` FOREIGN KEY (`issued_to_customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `gift_cards_current_balance_check` CHECK ((`current_balance` >= 0)),
  CONSTRAINT `gift_cards_initial_value_check` CHECK ((`initial_value` >= 0)),
  CONSTRAINT `gift_cards_status_check` CHECK ((`status` in (_utf8mb4'active',_utf8mb4'used',_utf8mb4'expired',_utf8mb4'blocked')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `gift_cards`
--

LOCK TABLES `gift_cards` WRITE;
/*!40000 ALTER TABLE `gift_cards` DISABLE KEYS */;
/*!40000 ALTER TABLE `gift_cards` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_gift_cards_updated_at` BEFORE UPDATE ON `gift_cards` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `home_deliveries`
--

DROP TABLE IF EXISTS `home_deliveries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `home_deliveries` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned DEFAULT NULL,
  `customer_id` bigint unsigned NOT NULL,
  `delivery_slot_id` bigint unsigned DEFAULT NULL,
  `driver_id` bigint unsigned DEFAULT NULL,
  `address_line1` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `address_line2` text COLLATE utf8mb4_unicode_ci,
  `city` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'pending',
  `estimated_delivery_at` timestamp NULL DEFAULT NULL,
  `actual_delivery_at` timestamp NULL DEFAULT NULL,
  `delivery_fee` decimal(12,2) DEFAULT '0.00',
  `special_instructions` text COLLATE utf8mb4_unicode_ci,
  `proof_of_delivery` json DEFAULT NULL,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `home_deliveries_branch_id_foreign` (`branch_id`),
  KEY `home_deliveries_sale_id_foreign` (`sale_id`),
  KEY `home_deliveries_customer_id_foreign` (`customer_id`),
  KEY `home_deliveries_delivery_slot_id_foreign` (`delivery_slot_id`),
  KEY `home_deliveries_created_by_foreign` (`created_by`),
  KEY `idx_home_deliveries_lookup` (`company_id`,`branch_id`,`status`),
  KEY `idx_home_deliveries_driver` (`driver_id`,`status`),
  KEY `idx_home_deliveries_date` (`company_id`,`estimated_delivery_at`),
  CONSTRAINT `home_deliveries_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `home_deliveries_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `home_deliveries_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `home_deliveries_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `home_deliveries_delivery_slot_id_foreign` FOREIGN KEY (`delivery_slot_id`) REFERENCES `delivery_slots` (`id`) ON DELETE SET NULL,
  CONSTRAINT `home_deliveries_driver_id_foreign` FOREIGN KEY (`driver_id`) REFERENCES `employees` (`id`) ON DELETE SET NULL,
  CONSTRAINT `home_deliveries_sale_id_foreign` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL,
  CONSTRAINT `home_deliveries_status_check` CHECK ((`status` in (_utf8mb4'pending',_utf8mb4'assigned',_utf8mb4'picked_up',_utf8mb4'in_transit',_utf8mb4'delivered',_utf8mb4'failed',_utf8mb4'returned')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `home_deliveries`
--

LOCK TABLES `home_deliveries` WRITE;
/*!40000 ALTER TABLE `home_deliveries` DISABLE KEYS */;
/*!40000 ALTER TABLE `home_deliveries` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_home_deliveries_updated_at` BEFORE UPDATE ON `home_deliveries` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `job_batches`
--

DROP TABLE IF EXISTS `job_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `job_batches` (
  `id` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `total_jobs` int NOT NULL,
  `pending_jobs` int NOT NULL,
  `failed_jobs` int NOT NULL,
  `failed_job_ids` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `options` text COLLATE utf8mb4_unicode_ci,
  `cancelled_at` int DEFAULT NULL,
  `created_at` int NOT NULL,
  `finished_at` int DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `job_batches`
--

LOCK TABLES `job_batches` WRITE;
/*!40000 ALTER TABLE `job_batches` DISABLE KEYS */;
/*!40000 ALTER TABLE `job_batches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `jobs`
--

DROP TABLE IF EXISTS `jobs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `jobs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `queue` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payload` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `attempts` smallint NOT NULL,
  `reserved_at` int DEFAULT NULL,
  `available_at` int NOT NULL,
  `created_at` int NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_jobs_queue` (`queue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `jobs`
--

LOCK TABLES `jobs` WRITE;
/*!40000 ALTER TABLE `jobs` DISABLE KEYS */;
/*!40000 ALTER TABLE `jobs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `kitchen_order_items`
--

DROP TABLE IF EXISTS `kitchen_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `kitchen_order_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `kitchen_order_id` bigint unsigned NOT NULL,
  `sale_item_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `cooking_notes` text COLLATE utf8mb4_unicode_ci,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'pending',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `kitchen_order_items_sale_item_id_foreign` (`sale_item_id`),
  KEY `kitchen_order_items_product_id_foreign` (`product_id`),
  KEY `idx_kitchen_order_items_order` (`kitchen_order_id`),
  CONSTRAINT `kitchen_order_items_kitchen_order_id_foreign` FOREIGN KEY (`kitchen_order_id`) REFERENCES `kitchen_orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `kitchen_order_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `kitchen_order_items_sale_item_id_foreign` FOREIGN KEY (`sale_item_id`) REFERENCES `sale_items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `kitchen_order_items_status_check` CHECK ((`status` in (_utf8mb4'pending',_utf8mb4'preparing',_utf8mb4'ready')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `kitchen_order_items`
--

LOCK TABLES `kitchen_order_items` WRITE;
/*!40000 ALTER TABLE `kitchen_order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `kitchen_order_items` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_kitchen_order_items_updated_at` BEFORE UPDATE ON `kitchen_order_items` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `kitchen_orders`
--

DROP TABLE IF EXISTS `kitchen_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `kitchen_orders` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned NOT NULL,
  `order_ticket_no` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `station` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'pending',
  `priority` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'normal',
  `estimated_ready_at` timestamp NULL DEFAULT NULL,
  `actual_ready_at` timestamp NULL DEFAULT NULL,
  `special_instructions` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `kitchen_orders_branch_id_foreign` (`branch_id`),
  KEY `kitchen_orders_sale_id_foreign` (`sale_id`),
  KEY `idx_kitchen_orders_lookup` (`company_id`,`branch_id`,`station`,`status`),
  CONSTRAINT `kitchen_orders_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `kitchen_orders_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `kitchen_orders_sale_id_foreign` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE CASCADE,
  CONSTRAINT `kitchen_orders_priority_check` CHECK ((`priority` in (_utf8mb4'normal',_utf8mb4'rush',_utf8mb4'vip'))),
  CONSTRAINT `kitchen_orders_station_check` CHECK ((`station` in (_utf8mb4'deli',_utf8mb4'bakery',_utf8mb4'butcher',_utf8mb4'hot_food',_utf8mb4'juice_bar',_utf8mb4'custom'))),
  CONSTRAINT `kitchen_orders_status_check` CHECK ((`status` in (_utf8mb4'pending',_utf8mb4'preparing',_utf8mb4'ready',_utf8mb4'picked_up',_utf8mb4'cancelled')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `kitchen_orders`
--

LOCK TABLES `kitchen_orders` WRITE;
/*!40000 ALTER TABLE `kitchen_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `kitchen_orders` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_kitchen_orders_updated_at` BEFORE UPDATE ON `kitchen_orders` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `loyalty_programs`
--

DROP TABLE IF EXISTS `loyalty_programs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loyalty_programs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `points_per_currency` decimal(15,4) DEFAULT '0.0000',
  `redemption_rate` decimal(15,4) DEFAULT '0.0000',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_loyalty_programs_company` (`company_id`),
  CONSTRAINT `loyalty_programs_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loyalty_programs`
--

LOCK TABLES `loyalty_programs` WRITE;
/*!40000 ALTER TABLE `loyalty_programs` DISABLE KEYS */;
/*!40000 ALTER TABLE `loyalty_programs` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_loyalty_programs_updated_at` BEFORE UPDATE ON `loyalty_programs` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `loyalty_transactions`
--

DROP TABLE IF EXISTS `loyalty_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loyalty_transactions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `customer_id` bigint unsigned NOT NULL,
  `program_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned DEFAULT NULL,
  `points` int DEFAULT '0',
  `type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'earn',
  `balance_after` int DEFAULT '0',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `loyalty_transactions_program_id_foreign` (`program_id`),
  KEY `idx_loyalty_tx_lookup` (`company_id`,`customer_id`,`program_id`),
  KEY `idx_loyalty_tx_customer_date` (`customer_id`,`created_at`),
  KEY `fk_loyalty_tx_sale` (`sale_id`),
  CONSTRAINT `fk_loyalty_tx_sale` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL,
  CONSTRAINT `loyalty_transactions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `loyalty_transactions_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `loyalty_transactions_program_id_foreign` FOREIGN KEY (`program_id`) REFERENCES `loyalty_programs` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `loyalty_transactions_balance_after_check` CHECK ((`balance_after` >= 0)),
  CONSTRAINT `loyalty_transactions_type_check` CHECK ((`type` in (_utf8mb4'earn',_utf8mb4'redeem',_utf8mb4'expire',_utf8mb4'adjust')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loyalty_transactions`
--

LOCK TABLES `loyalty_transactions` WRITE;
/*!40000 ALTER TABLE `loyalty_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `loyalty_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `manufacturers`
--

DROP TABLE IF EXISTS `manufacturers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `manufacturers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_manufacturers_company` (`company_id`),
  CONSTRAINT `manufacturers_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `manufacturers`
--

LOCK TABLES `manufacturers` WRITE;
/*!40000 ALTER TABLE `manufacturers` DISABLE KEYS */;
/*!40000 ALTER TABLE `manufacturers` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_manufacturers_updated_at` BEFORE UPDATE ON `manufacturers` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `migrations`
--

DROP TABLE IF EXISTS `migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `migrations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `migration` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `batch` int NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=111 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `migrations`
--

LOCK TABLES `migrations` WRITE;
/*!40000 ALTER TABLE `migrations` DISABLE KEYS */;
INSERT INTO `migrations` VALUES (1,'2026_09_09_000002_create_companies_table',1),(2,'2026_09_09_000003_create_branches_table',1),(3,'2026_09_09_000004_create_warehouses_table',1),(4,'2026_09_09_000005_create_settings_table',1),(5,'2026_09_09_000006_create_users_table',1),(6,'2026_09_09_000007_create_permissions_table',1),(7,'2026_09_09_000008_create_roles_table',1),(8,'2026_09_09_000009_create_role_permissions_table',1),(9,'2026_09_09_000010_create_user_roles_table',1),(10,'2026_09_09_000011_create_employees_table',1),(11,'2026_09_09_000012_add_manager_foreign_keys_to_branches_and_warehouses',1),(12,'2026_09_09_000013_create_categories_table',1),(13,'2026_09_09_000014_create_brands_table',1),(14,'2026_09_09_000015_create_manufacturers_table',1),(15,'2026_09_09_000016_create_units_table',1),(16,'2026_09_09_000017_create_taxes_table',1),(17,'2026_09_09_000018_create_products_table',1),(18,'2026_09_09_000019_create_product_barcodes_table',1),(19,'2026_09_09_000020_create_product_prices_table',1),(20,'2026_09_09_000021_create_product_taxes_table',1),(21,'2026_09_09_000022_create_product_variants_table',1),(22,'2026_09_09_000023_create_unit_conversions_table',1),(23,'2026_09_09_000024_create_price_change_history_table',1),(24,'2026_09_09_000025_create_product_relationships_table',1),(25,'2026_09_09_000026_create_warehouse_locations_table',1),(26,'2026_09_09_000027_create_product_locations_table',1),(27,'2026_09_09_000028_create_suppliers_table',1),(28,'2026_09_09_000029_create_supplier_products_table',1),(29,'2026_09_09_000030_create_batches_table',1),(30,'2026_09_09_000031_create_stock_levels_table',1),(31,'2026_09_09_000032_create_stock_movements_table',1),(32,'2026_09_09_000033_create_stock_batch_allocations_table',1),(33,'2026_09_09_000034_create_stock_adjustments_table',1),(34,'2026_09_09_000035_create_stock_adjustment_items_table',1),(35,'2026_09_09_000036_create_stock_transfers_table',1),(36,'2026_09_09_000037_create_stock_transfer_items_table',1),(37,'2026_09_09_000038_create_stock_takes_table',1),(38,'2026_09_09_000039_create_stock_take_items_table',1),(39,'2026_09_09_000040_create_stock_count_schedules_table',1),(40,'2026_09_09_000041_create_purchase_orders_table',1),(41,'2026_09_09_000042_create_purchase_order_items_table',1),(42,'2026_09_09_000043_create_purchases_table',1),(43,'2026_09_09_000044_create_purchase_items_table',1),(44,'2026_09_09_000045_add_purchase_item_foreign_key_to_batches_table',1),(45,'2026_09_09_000046_create_purchase_receivings_table',1),(46,'2026_09_09_000047_create_purchase_receiving_items_table',1),(47,'2026_09_09_000048_create_purchase_returns_table',1),(48,'2026_09_09_000049_create_purchase_return_items_table',1),(49,'2026_09_09_000050_create_customer_groups_table',1),(50,'2026_09_09_000051_create_customers_table',1),(51,'2026_09_09_000052_create_customer_addresses_table',1),(52,'2026_09_09_000053_create_loyalty_programs_table',1),(53,'2026_09_09_000054_create_loyalty_transactions_table',1),(54,'2026_09_09_000055_create_customer_ledger_table',1),(55,'2026_09_09_000056_create_promotions_table',1),(56,'2026_09_09_000057_create_promotion_products_table',1),(57,'2026_09_09_000058_create_promotion_categories_table',1),(58,'2026_09_09_000059_create_promotion_customer_groups_table',1),(59,'2026_09_09_000060_create_discounts_table',1),(60,'2026_09_09_000061_create_discount_applicables_table',1),(61,'2026_09_09_000062_create_coupons_table',1),(62,'2026_09_09_000063_create_gift_cards_table',1),(63,'2026_09_09_000064_create_gift_card_transactions_table',1),(64,'2026_09_09_000065_create_store_credits_table',1),(65,'2026_09_09_000066_create_store_credit_transactions_table',1),(66,'2026_09_09_000067_create_cash_registers_table',1),(67,'2026_09_09_000068_create_cash_register_sessions_table',1),(68,'2026_09_09_000069_create_sales_table',1),(69,'2026_09_09_000070_add_sale_foreign_key_to_loyalty_transactions_table',1),(70,'2026_09_09_000071_create_sale_items_table',1),(71,'2026_09_09_000072_create_return_reasons_table',1),(72,'2026_09_09_000073_create_sales_returns_table',1),(73,'2026_09_09_000074_create_sales_return_items_table',1),(74,'2026_09_09_000075_create_payments_table',1),(75,'2026_09_09_000076_create_payment_allocations_table',1),(76,'2026_09_09_000077_create_register_transactions_table',1),(77,'2026_09_09_000078_create_delivery_slots_table',1),(78,'2026_09_09_000079_create_home_deliveries_table',1),(79,'2026_09_09_000080_create_pre_orders_table',1),(80,'2026_09_09_000081_create_pre_order_items_table',1),(81,'2026_09_09_000082_create_kitchen_orders_table',1),(82,'2026_09_09_000083_create_kitchen_order_items_table',1),(83,'2026_09_09_000084_create_employee_shifts_table',1),(84,'2026_09_09_000085_create_shift_assignments_table',1),(85,'2026_09_09_000086_create_employee_commissions_table',1),(86,'2026_09_09_000087_create_expense_categories_table',1),(87,'2026_09_09_000088_create_expenses_table',1),(88,'2026_09_09_000089_create_supplier_ledger_table',1),(89,'2026_09_09_000090_create_customer_feedback_table',1),(90,'2026_09_09_000091_create_notification_rules_table',1),(91,'2026_09_09_000092_create_notification_log_table',1),(92,'2026_09_09_000093_create_dead_stock_reports_table',1),(93,'2026_09_09_000094_create_receipt_templates_table',1),(94,'2026_09_09_000095_create_currencies_table',1),(95,'2026_09_09_000096_create_exchange_rates_table',1),(96,'2026_09_09_000097_create_audit_logs_table',1),(97,'2026_09_09_000098_create_system_logs_table',1),(98,'2026_09_09_000099_create_laravel_system_tables',1),(99,'2026_09_09_000100_create_inventory_functions',2),(100,'2026_09_09_000101_create_updated_at_triggers',2),(101,'2026_09_09_000102_enable_row_level_security',2),(102,'2026_09_09_000103_add_hardening_constraints_and_indexes',3),(103,'2026_09_09_000104_create_reporting_materialized_views',3),(104,'2026_09_09_000105_create_quotations_table',3),(105,'2026_09_09_000106_create_quotation_items_table',3),(106,'2026_09_09_000107_create_company_domains_table',3),(107,'2026_09_09_000108_add_slug_to_companies_table',3),(108,'2026_09_09_000109_scope_coupon_code_to_company',3),(109,'2026_09_09_000110_allow_platform_users_without_company',3),(110,'2026_09_09_000111_harden_user_roles_tenant_consistency',3);
/*!40000 ALTER TABLE `migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Temporary view structure for view `mv_customer_lifetime_value`
--

DROP TABLE IF EXISTS `mv_customer_lifetime_value`;
/*!50001 DROP VIEW IF EXISTS `mv_customer_lifetime_value`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `mv_customer_lifetime_value` AS SELECT 
 1 AS `company_id`,
 1 AS `customer_id`,
 1 AS `customer_name`,
 1 AS `customer_phone`,
 1 AS `total_orders`,
 1 AS `total_spent`,
 1 AS `avg_order_value`,
 1 AS `first_purchase_date`,
 1 AS `last_purchase_date`,
 1 AS `days_since_last_purchase`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `mv_daily_sales_summary`
--

DROP TABLE IF EXISTS `mv_daily_sales_summary`;
/*!50001 DROP VIEW IF EXISTS `mv_daily_sales_summary`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `mv_daily_sales_summary` AS SELECT 
 1 AS `sale_date`,
 1 AS `company_id`,
 1 AS `branch_id`,
 1 AS `transaction_count`,
 1 AS `total_sales`,
 1 AS `total_tax`,
 1 AS `total_discount`,
 1 AS `total_collected`,
 1 AS `total_due`,
 1 AS `avg_transaction_value`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `mv_expiry_alerts`
--

DROP TABLE IF EXISTS `mv_expiry_alerts`;
/*!50001 DROP VIEW IF EXISTS `mv_expiry_alerts`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `mv_expiry_alerts` AS SELECT 
 1 AS `batch_id`,
 1 AS `company_id`,
 1 AS `product_id`,
 1 AS `warehouse_id`,
 1 AS `batch_no`,
 1 AS `expiry_date`,
 1 AS `remaining_qty`,
 1 AS `product_name`,
 1 AS `product_code`,
 1 AS `days_until_expiry`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `mv_product_performance`
--

DROP TABLE IF EXISTS `mv_product_performance`;
/*!50001 DROP VIEW IF EXISTS `mv_product_performance`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `mv_product_performance` AS SELECT 
 1 AS `product_id`,
 1 AS `company_id`,
 1 AS `branch_id`,
 1 AS `sale_month`,
 1 AS `total_quantity_sold`,
 1 AS `total_revenue`,
 1 AS `total_cost`,
 1 AS `total_margin`,
 1 AS `transaction_count`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `mv_stock_health`
--

DROP TABLE IF EXISTS `mv_stock_health`;
/*!50001 DROP VIEW IF EXISTS `mv_stock_health`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `mv_stock_health` AS SELECT 
 1 AS `company_id`,
 1 AS `warehouse_id`,
 1 AS `product_id`,
 1 AS `quantity`,
 1 AS `reserved_quantity`,
 1 AS `avg_cost`,
 1 AS `product_name`,
 1 AS `product_code`,
 1 AS `reorder_level`,
 1 AS `min_stock`,
 1 AS `stock_status`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `notification_log`
--

DROP TABLE IF EXISTS `notification_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `rule_id` bigint unsigned DEFAULT NULL,
  `entity_type` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `entity_id` bigint DEFAULT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'sent',
  `sent_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `read_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `notification_log_rule_id_foreign` (`rule_id`),
  KEY `idx_notification_log_company` (`company_id`,`created_at`),
  KEY `idx_notification_log_entity` (`entity_type`,`entity_id`),
  CONSTRAINT `notification_log_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `notification_log_rule_id_foreign` FOREIGN KEY (`rule_id`) REFERENCES `notification_rules` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_notification_log_status` CHECK ((`status` in (_utf8mb4'sent',_utf8mb4'failed',_utf8mb4'read')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notification_log`
--

LOCK TABLES `notification_log` WRITE;
/*!40000 ALTER TABLE `notification_log` DISABLE KEYS */;
/*!40000 ALTER TABLE `notification_log` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notification_rules`
--

DROP TABLE IF EXISTS `notification_rules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_rules` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `channel` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'in_app',
  `threshold_value` decimal(15,3) DEFAULT NULL,
  `recipients` json DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `notification_rules_branch_id_foreign` (`branch_id`),
  KEY `idx_notification_rules_company` (`company_id`),
  CONSTRAINT `notification_rules_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `notification_rules_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_notification_rules_channel` CHECK ((`channel` in (_utf8mb4'in_app',_utf8mb4'email',_utf8mb4'sms',_utf8mb4'push'))),
  CONSTRAINT `chk_notification_rules_type` CHECK ((`type` in (_utf8mb4'low_stock',_utf8mb4'expiry_alert',_utf8mb4'credit_limit',_utf8mb4'delivery_delay',_utf8mb4'price_change',_utf8mb4'new_order')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notification_rules`
--

LOCK TABLES `notification_rules` WRITE;
/*!40000 ALTER TABLE `notification_rules` DISABLE KEYS */;
/*!40000 ALTER TABLE `notification_rules` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_notification_rules_updated_at` BEFORE UPDATE ON `notification_rules` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `passkeys`
--

DROP TABLE IF EXISTS `passkeys`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `passkeys` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `credential_id` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `credential` json NOT NULL,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `passkeys_credential_id_unique` (`credential_id`),
  KEY `idx_passkeys_user` (`user_id`),
  CONSTRAINT `passkeys_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `passkeys`
--

LOCK TABLES `passkeys` WRITE;
/*!40000 ALTER TABLE `passkeys` DISABLE KEYS */;
/*!40000 ALTER TABLE `passkeys` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_passkeys_updated_at` BEFORE UPDATE ON `passkeys` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `password_reset_otps`
--

DROP TABLE IF EXISTS `password_reset_otps`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_reset_otps` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `otp_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `verified_at` timestamp NULL DEFAULT NULL,
  `attempts` int DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_password_reset_otps_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `password_reset_otps`
--

LOCK TABLES `password_reset_otps` WRITE;
/*!40000 ALTER TABLE `password_reset_otps` DISABLE KEYS */;
/*!40000 ALTER TABLE `password_reset_otps` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_password_reset_otps_updated_at` BEFORE UPDATE ON `password_reset_otps` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `password_reset_tokens`
--

DROP TABLE IF EXISTS `password_reset_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_reset_tokens` (
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `token` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `password_reset_tokens`
--

LOCK TABLES `password_reset_tokens` WRITE;
/*!40000 ALTER TABLE `password_reset_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `password_reset_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_allocations`
--

DROP TABLE IF EXISTS `payment_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_allocations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `payment_id` bigint unsigned NOT NULL,
  `allocatable_type` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `allocatable_id` bigint NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `payment_allocations_company_id_foreign` (`company_id`),
  KEY `payment_allocations_branch_id_foreign` (`branch_id`),
  KEY `idx_payment_alloc_lookup` (`payment_id`,`allocatable_type`,`allocatable_id`),
  CONSTRAINT `payment_allocations_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_allocations_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payment_allocations_payment_id_foreign` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `payment_allocations_amount_check` CHECK ((`amount` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=148 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_allocations`
--

LOCK TABLES `payment_allocations` WRITE;
/*!40000 ALTER TABLE `payment_allocations` DISABLE KEYS */;
INSERT INTO `payment_allocations` VALUES (1,3,6,1,'App\\Models\\Sale',1,2303.00,'2026-09-12 03:40:41'),(2,3,5,2,'App\\Models\\Sale',2,1510.00,'2026-09-12 03:40:41'),(3,3,6,3,'App\\Models\\Sale',3,5974.00,'2026-09-12 03:40:41'),(4,3,5,4,'App\\Models\\Sale',4,465.00,'2026-09-12 03:40:41'),(5,3,6,5,'App\\Models\\Sale',5,525.00,'2026-09-12 03:40:41'),(6,3,5,6,'App\\Models\\Sale',6,2498.00,'2026-09-12 03:40:41'),(7,3,6,7,'App\\Models\\Sale',7,1100.00,'2026-09-12 03:40:41'),(8,3,5,8,'App\\Models\\Sale',8,400.00,'2026-09-12 03:40:41'),(9,3,6,9,'App\\Models\\Sale',9,476.00,'2026-09-12 03:40:41'),(10,3,6,10,'App\\Models\\Sale',10,742.00,'2026-09-12 03:40:41'),(11,3,5,11,'App\\Models\\Sale',11,1050.00,'2026-09-12 03:40:41'),(12,3,6,12,'App\\Models\\Sale',12,1373.00,'2026-09-12 03:40:41'),(13,3,5,13,'App\\Models\\Sale',13,2080.00,'2026-09-12 03:40:41'),(14,3,6,14,'App\\Models\\Sale',14,1080.50,'2026-09-12 03:40:41'),(15,3,5,15,'App\\Models\\Sale',15,210.00,'2026-09-12 03:40:41'),(16,3,6,16,'App\\Models\\Sale',16,1320.00,'2026-09-12 03:40:41'),(17,3,5,17,'App\\Models\\Sale',17,4345.00,'2026-09-12 03:40:41'),(18,3,6,18,'App\\Models\\Sale',18,190.00,'2026-09-12 03:40:41'),(19,3,5,19,'App\\Models\\Sale',19,5200.00,'2026-09-12 03:40:41'),(20,3,6,20,'App\\Models\\Sale',20,765.00,'2026-09-12 03:40:41'),(21,3,5,21,'App\\Models\\Sale',21,1697.00,'2026-09-12 03:40:41'),(22,3,5,22,'App\\Models\\Sale',22,1248.00,'2026-09-12 03:40:41'),(23,3,6,23,'App\\Models\\Sale',23,6930.00,'2026-09-12 03:40:41'),(24,3,5,24,'App\\Models\\Sale',24,5326.00,'2026-09-12 03:40:41'),(25,3,6,25,'App\\Models\\Sale',25,2713.00,'2026-09-12 03:40:41'),(26,3,5,26,'App\\Models\\Sale',26,675.00,'2026-09-12 03:40:41'),(27,3,6,27,'App\\Models\\Sale',27,3210.00,'2026-09-12 03:40:41'),(28,3,5,28,'App\\Models\\Sale',28,628.00,'2026-09-12 03:40:41'),(29,3,6,29,'App\\Models\\Sale',29,1372.50,'2026-09-12 03:40:41'),(30,3,5,30,'App\\Models\\Sale',30,1345.00,'2026-09-12 03:40:41'),(31,3,6,31,'App\\Models\\Sale',31,1550.00,'2026-09-12 03:40:41'),(32,3,5,32,'App\\Models\\Sale',32,1979.00,'2026-09-12 03:40:41'),(33,3,6,33,'App\\Models\\Sale',33,3295.00,'2026-09-12 03:40:41'),(34,3,6,34,'App\\Models\\Sale',34,814.00,'2026-09-12 03:40:41'),(35,3,5,35,'App\\Models\\Sale',35,2083.00,'2026-09-12 03:40:41'),(36,3,6,36,'App\\Models\\Sale',36,360.00,'2026-09-12 03:40:41'),(37,3,5,37,'App\\Models\\Sale',37,180.00,'2026-09-12 03:40:41'),(38,3,6,38,'App\\Models\\Sale',38,236.00,'2026-09-12 03:40:41'),(39,3,5,39,'App\\Models\\Sale',39,1648.00,'2026-09-12 03:40:41'),(40,3,6,40,'App\\Models\\Sale',40,2694.00,'2026-09-12 03:40:41'),(41,3,5,41,'App\\Models\\Sale',41,1787.00,'2026-09-12 03:40:41'),(42,3,6,42,'App\\Models\\Sale',42,698.00,'2026-09-12 03:40:41'),(43,3,5,43,'App\\Models\\Sale',43,5690.00,'2026-09-12 03:40:41'),(44,3,6,44,'App\\Models\\Sale',44,4930.00,'2026-09-12 03:40:41'),(45,3,5,45,'App\\Models\\Sale',45,740.00,'2026-09-12 03:40:41'),(46,3,5,46,'App\\Models\\Sale',46,1215.00,'2026-09-12 03:40:41'),(47,3,6,47,'App\\Models\\Sale',47,1080.00,'2026-09-12 03:40:41'),(48,3,5,48,'App\\Models\\Sale',48,2275.00,'2026-09-12 03:40:41'),(49,3,6,49,'App\\Models\\Sale',49,950.00,'2026-09-12 03:40:41'),(50,3,5,50,'App\\Models\\Sale',50,668.50,'2026-09-12 03:40:41'),(51,3,6,51,'App\\Models\\Sale',51,1028.00,'2026-09-12 03:40:41'),(52,3,5,52,'App\\Models\\Sale',52,3790.00,'2026-09-12 03:40:41'),(53,3,6,53,'App\\Models\\Sale',53,1720.00,'2026-09-12 03:40:41'),(54,3,5,54,'App\\Models\\Sale',54,5206.00,'2026-09-12 03:40:41'),(55,3,6,55,'App\\Models\\Sale',55,2173.00,'2026-09-12 03:40:41'),(56,3,5,56,'App\\Models\\Sale',56,57.00,'2026-09-12 03:40:41'),(57,3,6,57,'App\\Models\\Sale',57,348.00,'2026-09-12 03:40:41'),(58,3,6,58,'App\\Models\\Sale',58,2760.00,'2026-09-12 03:40:41'),(59,3,5,59,'App\\Models\\Sale',59,570.00,'2026-09-12 03:40:41'),(60,3,6,60,'App\\Models\\Sale',60,2005.00,'2026-09-12 03:40:41'),(61,3,5,61,'App\\Models\\Sale',61,899.00,'2026-09-12 03:40:41'),(62,3,6,62,'App\\Models\\Sale',62,1495.00,'2026-09-12 03:40:41'),(63,3,5,63,'App\\Models\\Sale',63,3778.00,'2026-09-12 03:40:41'),(64,3,6,64,'App\\Models\\Sale',64,930.00,'2026-09-12 03:40:41'),(65,3,5,65,'App\\Models\\Sale',65,780.00,'2026-09-12 03:40:41'),(66,3,6,66,'App\\Models\\Sale',66,2612.00,'2026-09-12 03:40:41'),(67,3,5,67,'App\\Models\\Sale',67,275.00,'2026-09-12 03:40:41'),(68,3,6,68,'App\\Models\\Sale',68,910.00,'2026-09-12 03:40:41'),(69,3,5,69,'App\\Models\\Sale',69,890.00,'2026-09-12 03:40:41'),(70,3,5,70,'App\\Models\\Sale',70,1148.00,'2026-09-12 03:40:41'),(71,3,6,71,'App\\Models\\Sale',71,2580.00,'2026-09-12 03:40:41'),(72,3,5,72,'App\\Models\\Sale',72,1709.00,'2026-09-12 03:40:41'),(73,3,6,73,'App\\Models\\Sale',73,4750.00,'2026-09-12 03:40:41'),(74,3,5,74,'App\\Models\\Sale',74,1795.00,'2026-09-12 03:40:41'),(75,3,6,75,'App\\Models\\Sale',75,840.00,'2026-09-12 03:40:41'),(76,3,5,76,'App\\Models\\Sale',76,636.00,'2026-09-12 03:40:41'),(77,3,6,77,'App\\Models\\Sale',77,4780.00,'2026-09-12 03:40:41'),(78,3,5,78,'App\\Models\\Sale',78,475.00,'2026-09-12 03:40:41'),(79,3,6,79,'App\\Models\\Sale',79,2740.00,'2026-09-12 03:40:41'),(80,3,5,80,'App\\Models\\Sale',80,585.00,'2026-09-12 03:40:41'),(81,3,6,81,'App\\Models\\Sale',81,2228.00,'2026-09-12 03:40:41'),(82,3,6,82,'App\\Models\\Sale',82,376.50,'2026-09-12 03:40:41'),(83,3,5,83,'App\\Models\\Sale',83,3240.00,'2026-09-12 03:40:41'),(84,3,6,84,'App\\Models\\Sale',84,3160.00,'2026-09-12 03:40:41'),(85,3,5,85,'App\\Models\\Sale',85,2674.00,'2026-09-12 03:40:41'),(86,3,6,86,'App\\Models\\Sale',86,135.00,'2026-09-12 03:40:41'),(87,3,5,87,'App\\Models\\Sale',87,1590.00,'2026-09-12 03:40:41'),(88,3,6,88,'App\\Models\\Sale',88,1462.00,'2026-09-12 03:40:41'),(89,3,5,89,'App\\Models\\Sale',89,2421.00,'2026-09-12 03:40:41'),(90,3,6,90,'App\\Models\\Sale',90,445.00,'2026-09-12 03:40:41'),(91,3,5,91,'App\\Models\\Sale',91,2075.00,'2026-09-12 03:40:41'),(92,3,6,92,'App\\Models\\Sale',92,1421.50,'2026-09-12 03:40:41'),(93,3,5,93,'App\\Models\\Sale',93,1960.00,'2026-09-12 03:40:41'),(94,3,5,94,'App\\Models\\Sale',94,1198.00,'2026-09-12 03:40:41'),(95,3,6,95,'App\\Models\\Sale',95,3262.00,'2026-09-12 03:40:41'),(96,3,5,96,'App\\Models\\Sale',96,900.00,'2026-09-12 03:40:41'),(97,3,6,97,'App\\Models\\Sale',97,722.50,'2026-09-12 03:40:41'),(98,3,5,98,'App\\Models\\Sale',98,495.00,'2026-09-12 03:40:41'),(99,3,6,99,'App\\Models\\Sale',99,4776.00,'2026-09-12 03:40:41'),(100,3,6,100,'App\\Models\\Sale',100,360.00,'2026-09-12 03:40:41'),(101,3,5,101,'App\\Models\\Sale',101,770.00,'2026-09-12 03:40:41'),(102,3,6,102,'App\\Models\\Sale',102,1684.00,'2026-09-12 03:40:41'),(103,3,5,103,'App\\Models\\Sale',103,1278.00,'2026-09-12 03:40:41'),(104,3,6,104,'App\\Models\\Sale',104,842.50,'2026-09-12 03:40:41'),(105,3,5,105,'App\\Models\\Sale',105,110.00,'2026-09-12 03:40:41'),(106,3,6,106,'App\\Models\\Sale',106,920.00,'2026-09-12 03:40:41'),(107,3,5,107,'App\\Models\\Sale',107,1350.00,'2026-09-12 03:40:41'),(108,3,5,108,'App\\Models\\Sale',108,1439.00,'2026-09-12 03:40:41'),(109,3,6,109,'App\\Models\\Sale',109,2315.00,'2026-09-12 03:40:41'),(110,3,5,110,'App\\Models\\Sale',110,2530.00,'2026-09-12 03:40:41'),(111,3,6,111,'App\\Models\\Sale',111,296.00,'2026-09-12 03:40:41'),(112,3,5,112,'App\\Models\\Sale',112,1020.00,'2026-09-12 03:40:41'),(113,3,6,113,'App\\Models\\Sale',113,930.00,'2026-09-12 03:40:41'),(114,3,5,114,'App\\Models\\Sale',114,4645.00,'2026-09-12 03:40:41'),(115,3,6,115,'App\\Models\\Sale',115,2571.00,'2026-09-12 03:40:41'),(116,3,5,116,'App\\Models\\Sale',116,540.00,'2026-09-12 03:40:41'),(117,3,6,117,'App\\Models\\Sale',117,640.00,'2026-09-12 03:40:41'),(118,3,5,118,'App\\Models\\Sale',118,5850.00,'2026-09-12 03:40:41'),(119,3,6,119,'App\\Models\\Sale',119,1995.00,'2026-09-12 03:40:41'),(120,3,5,120,'App\\Models\\Sale',120,1862.00,'2026-09-12 03:40:41'),(121,3,5,121,'App\\Models\\Sale',121,440.00,'2026-09-12 03:40:41'),(122,3,6,122,'App\\Models\\Sale',122,1328.00,'2026-09-12 03:40:41'),(123,3,5,123,'App\\Models\\Sale',123,2348.00,'2026-09-12 03:40:41'),(124,3,6,124,'App\\Models\\Sale',124,7150.00,'2026-09-12 03:40:41'),(125,3,5,125,'App\\Models\\Sale',125,4300.00,'2026-09-12 03:40:41'),(126,3,6,126,'App\\Models\\Sale',126,715.00,'2026-09-12 03:40:41'),(127,3,5,127,'App\\Models\\Sale',127,634.00,'2026-09-12 03:40:41'),(128,3,6,128,'App\\Models\\Sale',128,1286.50,'2026-09-12 03:40:41'),(129,3,6,129,'App\\Models\\Sale',129,2680.00,'2026-09-12 03:40:41'),(130,3,5,130,'App\\Models\\Sale',130,3199.00,'2026-09-12 03:40:41'),(131,3,6,131,'App\\Models\\Sale',131,228.00,'2026-09-12 03:40:41'),(132,3,5,132,'App\\Models\\Sale',132,987.00,'2026-09-12 03:40:41'),(133,3,6,133,'App\\Models\\Sale',133,3330.00,'2026-09-12 03:40:41'),(134,3,5,134,'App\\Models\\Sale',134,1348.00,'2026-09-12 03:40:41'),(135,3,6,135,'App\\Models\\Sale',135,3145.00,'2026-09-12 03:40:41'),(136,3,5,136,'App\\Models\\Sale',136,345.00,'2026-09-12 03:40:41'),(137,3,6,137,'App\\Models\\Sale',137,1230.00,'2026-09-12 03:40:41'),(138,3,5,138,'App\\Models\\Sale',138,2125.00,'2026-09-12 03:40:41'),(139,3,6,139,'App\\Models\\Sale',139,1760.00,'2026-09-12 03:40:41'),(140,3,5,140,'App\\Models\\Sale',140,2219.00,'2026-09-12 03:40:41'),(141,3,6,141,'App\\Models\\Sale',141,300.00,'2026-09-12 03:40:41'),(142,3,5,142,'App\\Models\\Sale',142,438.00,'2026-09-12 03:40:41'),(143,3,6,143,'App\\Models\\Sale',143,2822.00,'2026-09-12 03:40:41'),(144,3,5,144,'App\\Models\\Sale',144,2460.00,'2026-09-12 03:40:41'),(145,3,6,145,'App\\Models\\Sale',145,1331.50,'2026-09-12 03:40:41'),(146,3,5,146,'App\\Models\\Sale',146,180.00,'2026-09-12 03:40:41'),(147,3,6,147,'App\\Models\\Sale',147,236.00,'2026-09-12 03:40:41');
/*!40000 ALTER TABLE `payment_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `register_session_id` bigint unsigned DEFAULT NULL,
  `party_type` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `party_id` bigint DEFAULT NULL,
  `payment_method` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'cash',
  `amount` decimal(12,2) NOT NULL,
  `direction` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT 'in',
  `currency_code` varchar(3) COLLATE utf8mb4_unicode_ci DEFAULT 'USD',
  `exchange_rate` decimal(15,6) DEFAULT '1.000000',
  `reference_no` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `paid_by` bigint unsigned NOT NULL,
  `paid_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'completed',
  `card_last_four` varchar(4) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `card_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gateway_transaction_id` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `wallet_provider` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `split_group_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cheque_number` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bank_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `received_from` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `payments_branch_id_foreign` (`branch_id`),
  KEY `payments_paid_by_foreign` (`paid_by`),
  KEY `idx_payments_lookup` (`company_id`,`branch_id`,`party_type`,`party_id`,`payment_method`,`paid_at`),
  KEY `idx_payments_session` (`register_session_id`),
  KEY `idx_payments_status` (`company_id`,`status`,`paid_at`),
  KEY `idx_payments_split` (`split_group_id`),
  CONSTRAINT `payments_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payments_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payments_paid_by_foreign` FOREIGN KEY (`paid_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `payments_register_session_id_foreign` FOREIGN KEY (`register_session_id`) REFERENCES `cash_register_sessions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `payments_amount_check` CHECK ((`amount` >= 0)),
  CONSTRAINT `payments_direction_check` CHECK ((`direction` in (_utf8mb4'in',_utf8mb4'out'))),
  CONSTRAINT `payments_payment_method_check` CHECK ((`payment_method` in (_utf8mb4'cash',_utf8mb4'card',_utf8mb4'mobile',_utf8mb4'bank',_utf8mb4'gift_card',_utf8mb4'store_credit',_utf8mb4'other'))),
  CONSTRAINT `payments_status_check` CHECK ((`status` in (_utf8mb4'pending',_utf8mb4'completed',_utf8mb4'failed',_utf8mb4'refunded',_utf8mb4'cancelled')))
) ENGINE=InnoDB AUTO_INCREMENT=148 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
INSERT INTO `payments` VALUES (1,3,6,2,'customer',15,'cash',2303.00,'in','USD',1.000000,NULL,8,'2026-08-14 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(2,3,5,1,'customer',3,'cash',1510.00,'in','USD',1.000000,NULL,9,'2026-08-14 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(3,3,6,2,'customer',6,'card',5974.00,'in','USD',1.000000,NULL,10,'2026-08-14 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(4,3,5,1,'customer',NULL,'card',465.00,'in','USD',1.000000,NULL,11,'2026-08-14 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(5,3,6,2,'customer',12,'mobile',525.00,'in','USD',1.000000,NULL,12,'2026-08-14 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(6,3,5,1,'customer',NULL,'cash',2498.00,'in','USD',1.000000,NULL,7,'2026-08-15 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(7,3,6,2,'customer',2,'cash',1100.00,'in','USD',1.000000,NULL,8,'2026-08-15 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(8,3,5,1,'customer',5,'cash',400.00,'in','USD',1.000000,NULL,9,'2026-08-15 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(9,3,6,2,'customer',8,'card',476.00,'in','USD',1.000000,NULL,10,'2026-08-15 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(10,3,6,2,'customer',13,'cash',742.00,'in','USD',1.000000,NULL,6,'2026-08-16 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(11,3,5,1,'customer',NULL,'cash',1050.00,'in','USD',1.000000,NULL,7,'2026-08-16 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(12,3,6,2,'customer',4,'cash',1373.00,'in','USD',1.000000,NULL,8,'2026-08-16 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(13,3,5,1,'customer',12,'mobile',2080.00,'in','USD',1.000000,NULL,5,'2026-08-17 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(14,3,6,2,'customer',15,'bank',1080.50,'in','USD',1.000000,NULL,6,'2026-08-17 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(15,3,5,1,'customer',NULL,'cash',210.00,'in','USD',1.000000,NULL,7,'2026-08-17 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(16,3,6,2,'customer',6,'cash',1320.00,'in','USD',1.000000,NULL,8,'2026-08-17 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(17,3,5,1,'customer',9,'cash',4345.00,'in','USD',1.000000,NULL,9,'2026-08-17 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(18,3,6,2,'customer',11,'card',190.00,'in','USD',1.000000,NULL,4,'2026-08-18 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(19,3,5,1,'customer',14,'mobile',5200.00,'in','USD',1.000000,NULL,5,'2026-08-18 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(20,3,6,2,'customer',2,'cash',765.00,'in','USD',1.000000,NULL,6,'2026-08-18 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(21,3,5,1,'customer',NULL,'cash',1697.00,'in','USD',1.000000,NULL,7,'2026-08-18 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(22,3,5,1,'customer',NULL,'card',1248.00,'in','USD',1.000000,NULL,3,'2026-08-19 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(23,3,6,2,'customer',13,'card',6930.00,'in','USD',1.000000,NULL,4,'2026-08-19 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(24,3,5,1,'customer',1,'mobile',5326.00,'in','USD',1.000000,NULL,5,'2026-08-19 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(25,3,6,2,'customer',9,'cash',2713.00,'in','USD',1.000000,NULL,14,'2026-08-20 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(26,3,5,1,'customer',NULL,'card',675.00,'in','USD',1.000000,NULL,3,'2026-08-20 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(27,3,6,2,'customer',15,'card',3210.00,'in','USD',1.000000,NULL,4,'2026-08-20 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(28,3,5,1,'customer',3,'mobile',628.00,'in','USD',1.000000,NULL,5,'2026-08-20 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(29,3,6,2,'customer',6,'cash',1372.50,'in','USD',1.000000,NULL,6,'2026-08-20 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(30,3,5,1,'customer',8,'cash',1345.00,'in','USD',1.000000,NULL,13,'2026-08-21 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(31,3,6,2,'customer',11,'cash',1550.00,'in','USD',1.000000,NULL,14,'2026-08-21 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(32,3,5,1,'customer',NULL,'card',1979.00,'in','USD',1.000000,NULL,3,'2026-08-21 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(33,3,6,2,'customer',2,'card',3295.00,'in','USD',1.000000,NULL,4,'2026-08-21 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(34,3,6,2,'customer',7,'cash',814.00,'in','USD',1.000000,NULL,12,'2026-08-22 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(35,3,5,1,'customer',10,'cash',2083.00,'in','USD',1.000000,NULL,13,'2026-08-22 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(36,3,6,2,'customer',13,'cash',360.00,'in','USD',1.000000,NULL,14,'2026-08-22 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(37,3,5,1,'customer',NULL,'bank',180.00,'in','USD',1.000000,NULL,11,'2026-08-23 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(38,3,6,2,'customer',9,'cash',236.00,'in','USD',1.000000,NULL,12,'2026-08-23 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(39,3,5,1,'customer',12,'cash',1648.00,'in','USD',1.000000,NULL,13,'2026-08-23 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(40,3,6,2,'customer',15,'cash',2694.00,'in','USD',1.000000,NULL,14,'2026-08-23 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(41,3,5,1,'customer',NULL,'card',1787.00,'in','USD',1.000000,NULL,3,'2026-08-23 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(42,3,6,2,'customer',5,'mobile',698.00,'in','USD',1.000000,NULL,10,'2026-08-24 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(43,3,5,1,'customer',NULL,'bank',5690.00,'in','USD',1.000000,NULL,11,'2026-08-24 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(44,3,6,2,'customer',11,'cash',4930.00,'in','USD',1.000000,NULL,12,'2026-08-24 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(45,3,5,1,'customer',14,'cash',740.00,'in','USD',1.000000,NULL,13,'2026-08-24 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(46,3,5,1,'customer',4,'cash',1215.00,'in','USD',1.000000,NULL,9,'2026-08-25 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(47,3,6,2,'customer',7,'mobile',1080.00,'in','USD',1.000000,NULL,10,'2026-08-25 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(48,3,5,1,'customer',NULL,'bank',2275.00,'in','USD',1.000000,NULL,11,'2026-08-25 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(49,3,6,2,'customer',3,'card',950.00,'in','USD',1.000000,NULL,8,'2026-08-26 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(50,3,5,1,'customer',6,'card',668.50,'in','USD',1.000000,NULL,9,'2026-08-26 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(51,3,6,2,'customer',9,'mobile',1028.00,'in','USD',1.000000,NULL,10,'2026-08-26 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(52,3,5,1,'customer',NULL,'bank',3790.00,'in','USD',1.000000,NULL,11,'2026-08-26 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(53,3,6,2,'customer',15,'cash',1720.00,'in','USD',1.000000,NULL,12,'2026-08-26 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(54,3,5,1,'customer',NULL,'cash',5206.00,'in','USD',1.000000,NULL,7,'2026-08-27 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(55,3,6,2,'customer',5,'card',2173.00,'in','USD',1.000000,NULL,8,'2026-08-27 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(56,3,5,1,'customer',8,'cash',57.00,'in','USD',1.000000,NULL,9,'2026-08-27 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(57,3,6,2,'customer',11,'mobile',348.00,'in','USD',1.000000,NULL,10,'2026-08-27 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(58,3,6,2,'customer',1,'cash',2760.00,'in','USD',1.000000,NULL,6,'2026-08-28 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(59,3,5,1,'customer',NULL,'cash',570.00,'in','USD',1.000000,NULL,7,'2026-08-28 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(60,3,6,2,'customer',7,'card',2005.00,'in','USD',1.000000,NULL,8,'2026-08-28 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(61,3,5,1,'customer',15,'cash',899.00,'in','USD',1.000000,NULL,5,'2026-08-29 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(62,3,6,2,'customer',3,'cash',1495.00,'in','USD',1.000000,NULL,6,'2026-08-29 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(63,3,5,1,'customer',NULL,'cash',3778.00,'in','USD',1.000000,NULL,7,'2026-08-29 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(64,3,6,2,'customer',9,'card',930.00,'in','USD',1.000000,NULL,8,'2026-08-29 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(65,3,5,1,'customer',12,'cash',780.00,'in','USD',1.000000,NULL,9,'2026-08-29 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(66,3,6,2,'customer',14,'bank',2612.00,'in','USD',1.000000,NULL,4,'2026-08-30 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(67,3,5,1,'customer',2,'cash',275.00,'in','USD',1.000000,NULL,5,'2026-08-30 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(68,3,6,2,'customer',5,'cash',910.00,'in','USD',1.000000,NULL,6,'2026-08-30 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(69,3,5,1,'customer',NULL,'cash',890.00,'in','USD',1.000000,NULL,7,'2026-08-30 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(70,3,5,1,'customer',NULL,'mobile',1148.00,'in','USD',1.000000,NULL,3,'2026-08-31 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(71,3,6,2,'customer',1,'bank',2580.00,'in','USD',1.000000,NULL,4,'2026-08-31 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(72,3,5,1,'customer',4,'cash',1709.00,'in','USD',1.000000,NULL,5,'2026-08-31 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(73,3,6,2,'customer',12,'card',4750.00,'in','USD',1.000000,NULL,14,'2026-09-01 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(74,3,5,1,'customer',NULL,'mobile',1795.00,'in','USD',1.000000,NULL,3,'2026-09-01 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(75,3,6,2,'customer',3,'bank',840.00,'in','USD',1.000000,NULL,4,'2026-09-01 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(76,3,5,1,'customer',6,'cash',636.00,'in','USD',1.000000,NULL,5,'2026-09-01 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(77,3,6,2,'customer',9,'cash',4780.00,'in','USD',1.000000,NULL,6,'2026-09-01 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(78,3,5,1,'customer',11,'card',475.00,'in','USD',1.000000,NULL,13,'2026-09-02 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(79,3,6,2,'customer',14,'card',2740.00,'in','USD',1.000000,NULL,14,'2026-09-02 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(80,3,5,1,'customer',NULL,'mobile',585.00,'in','USD',1.000000,NULL,3,'2026-09-02 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(81,3,6,2,'customer',5,'bank',2228.00,'in','USD',1.000000,NULL,4,'2026-09-02 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(82,3,6,2,'customer',10,'cash',376.50,'in','USD',1.000000,NULL,12,'2026-09-03 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(83,3,5,1,'customer',13,'card',3240.00,'in','USD',1.000000,NULL,13,'2026-09-03 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(84,3,6,2,'customer',1,'card',3160.00,'in','USD',1.000000,NULL,14,'2026-09-03 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(85,3,5,1,'customer',NULL,'cash',2674.00,'in','USD',1.000000,NULL,11,'2026-09-04 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(86,3,6,2,'customer',12,'cash',135.00,'in','USD',1.000000,NULL,12,'2026-09-04 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(87,3,5,1,'customer',15,'card',1590.00,'in','USD',1.000000,NULL,13,'2026-09-04 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(88,3,6,2,'customer',3,'card',1462.00,'in','USD',1.000000,NULL,14,'2026-09-04 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(89,3,5,1,'customer',NULL,'mobile',2421.00,'in','USD',1.000000,NULL,3,'2026-09-04 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(90,3,6,2,'customer',8,'cash',445.00,'in','USD',1.000000,NULL,10,'2026-09-05 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(91,3,5,1,'customer',NULL,'cash',2075.00,'in','USD',1.000000,NULL,11,'2026-09-05 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(92,3,6,2,'customer',14,'cash',1421.50,'in','USD',1.000000,NULL,12,'2026-09-05 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(93,3,5,1,'customer',2,'card',1960.00,'in','USD',1.000000,NULL,13,'2026-09-05 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(94,3,5,1,'customer',7,'bank',1198.00,'in','USD',1.000000,NULL,9,'2026-09-06 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(95,3,6,2,'customer',10,'cash',3262.00,'in','USD',1.000000,NULL,10,'2026-09-06 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(96,3,5,1,'customer',NULL,'cash',900.00,'in','USD',1.000000,NULL,11,'2026-09-06 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(97,3,6,2,'customer',1,'cash',722.50,'in','USD',1.000000,NULL,12,'2026-09-06 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(98,3,5,1,'customer',4,'card',495.00,'in','USD',1.000000,NULL,13,'2026-09-06 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(99,3,6,2,'customer',7,'card',4776.00,'in','USD',1.000000,NULL,14,'2026-09-06 13:25:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(100,3,6,2,'customer',6,'mobile',360.00,'in','USD',1.000000,NULL,8,'2026-09-07 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(101,3,5,1,'customer',9,'bank',770.00,'in','USD',1.000000,NULL,9,'2026-09-07 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(102,3,6,2,'customer',12,'cash',1684.00,'in','USD',1.000000,NULL,10,'2026-09-07 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(103,3,5,1,'customer',NULL,'cash',1278.00,'in','USD',1.000000,NULL,11,'2026-09-07 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(104,3,6,2,'customer',3,'cash',842.50,'in','USD',1.000000,NULL,12,'2026-09-07 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(105,3,5,1,'customer',6,'card',110.00,'in','USD',1.000000,NULL,13,'2026-09-07 13:25:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(106,3,6,2,'customer',9,'card',920.00,'in','USD',1.000000,NULL,14,'2026-09-07 03:42:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(107,3,5,1,'customer',NULL,'mobile',1350.00,'in','USD',1.000000,NULL,3,'2026-09-07 05:59:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(108,3,5,1,'customer',NULL,'card',1439.00,'in','USD',1.000000,NULL,7,'2026-09-08 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(109,3,6,2,'customer',8,'mobile',2315.00,'in','USD',1.000000,NULL,8,'2026-09-08 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(110,3,5,1,'customer',11,'bank',2530.00,'in','USD',1.000000,NULL,9,'2026-09-08 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(111,3,6,2,'customer',14,'cash',296.00,'in','USD',1.000000,NULL,10,'2026-09-08 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(112,3,5,1,'customer',NULL,'cash',1020.00,'in','USD',1.000000,NULL,11,'2026-09-08 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(113,3,6,2,'customer',5,'cash',930.00,'in','USD',1.000000,NULL,12,'2026-09-08 13:25:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(114,3,5,1,'customer',8,'card',4645.00,'in','USD',1.000000,NULL,13,'2026-09-08 03:42:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(115,3,6,2,'customer',4,'card',2571.00,'in','USD',1.000000,NULL,6,'2026-09-09 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(116,3,5,1,'customer',NULL,'card',540.00,'in','USD',1.000000,NULL,7,'2026-09-09 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(117,3,6,2,'customer',10,'mobile',640.00,'in','USD',1.000000,NULL,8,'2026-09-09 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(118,3,5,1,'customer',13,'bank',5850.00,'in','USD',1.000000,NULL,9,'2026-09-09 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(119,3,6,2,'customer',1,'cash',1995.00,'in','USD',1.000000,NULL,10,'2026-09-09 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(120,3,5,1,'customer',NULL,'cash',1862.00,'in','USD',1.000000,NULL,11,'2026-09-09 13:25:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(121,3,5,1,'customer',3,'cash',440.00,'in','USD',1.000000,NULL,5,'2026-09-10 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(122,3,6,2,'customer',6,'card',1328.00,'in','USD',1.000000,NULL,6,'2026-09-10 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(123,3,5,1,'customer',NULL,'card',2348.00,'in','USD',1.000000,NULL,7,'2026-09-10 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(124,3,6,2,'customer',12,'mobile',7150.00,'in','USD',1.000000,NULL,8,'2026-09-10 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(125,3,5,1,'customer',15,'bank',4300.00,'in','USD',1.000000,NULL,9,'2026-09-10 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(126,3,6,2,'customer',3,'cash',715.00,'in','USD',1.000000,NULL,10,'2026-09-10 13:25:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(127,3,5,1,'customer',NULL,'cash',634.00,'in','USD',1.000000,NULL,11,'2026-09-10 03:42:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(128,3,6,2,'customer',9,'cash',1286.50,'in','USD',1.000000,NULL,12,'2026-09-10 05:59:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(129,3,6,2,'customer',2,'cash',2680.00,'in','USD',1.000000,NULL,4,'2026-09-11 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(130,3,5,1,'customer',5,'cash',3199.00,'in','USD',1.000000,NULL,5,'2026-09-11 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(131,3,6,2,'customer',8,'card',228.00,'in','USD',1.000000,NULL,6,'2026-09-11 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(132,3,5,1,'customer',NULL,'card',987.00,'in','USD',1.000000,NULL,7,'2026-09-11 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(133,3,6,2,'customer',14,'mobile',3330.00,'in','USD',1.000000,NULL,8,'2026-09-11 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(134,3,5,1,'customer',2,'bank',1348.00,'in','USD',1.000000,NULL,9,'2026-09-11 13:25:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(135,3,6,2,'customer',5,'cash',3145.00,'in','USD',1.000000,NULL,10,'2026-09-11 03:42:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(136,3,5,1,'customer',NULL,'cash',345.00,'in','USD',1.000000,NULL,3,'2026-09-12 03:00:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(137,3,6,2,'customer',4,'cash',1230.00,'in','USD',1.000000,NULL,4,'2026-09-12 05:17:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(138,3,5,1,'customer',7,'cash',2125.00,'in','USD',1.000000,NULL,5,'2026-09-12 07:34:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(139,3,6,2,'customer',10,'card',1760.00,'in','USD',1.000000,NULL,6,'2026-09-12 09:51:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(140,3,5,1,'customer',NULL,'card',2219.00,'in','USD',1.000000,NULL,7,'2026-09-12 11:08:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(141,3,6,2,'customer',1,'mobile',300.00,'in','USD',1.000000,NULL,8,'2026-09-12 13:25:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(142,3,5,1,'customer',4,'bank',438.00,'in','USD',1.000000,NULL,9,'2026-09-12 03:42:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(143,3,6,2,'customer',7,'cash',2822.00,'in','USD',1.000000,NULL,10,'2026-09-12 05:59:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(144,3,5,1,'customer',NULL,'cash',2460.00,'in','USD',1.000000,NULL,11,'2026-09-12 07:16:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(145,3,6,2,'customer',13,'cash',1331.50,'in','USD',1.000000,NULL,12,'2026-09-12 09:33:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(146,3,5,1,'customer',1,'card',180.00,'in','USD',1.000000,NULL,13,'2026-09-12 11:50:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(147,3,6,2,'customer',4,'card',236.00,'in','USD',1.000000,NULL,14,'2026-09-12 13:07:00','completed',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_payments_updated_at` BEFORE UPDATE ON `payments` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `group` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `permissions_slug_unique` (`slug`),
  KEY `idx_permissions_group` (`group`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `permissions`
--

LOCK TABLES `permissions` WRITE;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_permissions_updated_at` BEFORE UPDATE ON `permissions` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `personal_access_tokens`
--

DROP TABLE IF EXISTS `personal_access_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `personal_access_tokens` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tokenable_type` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tokenable_id` bigint NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `token` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `abilities` text COLLATE utf8mb4_unicode_ci,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `personal_access_tokens_token_unique` (`token`),
  KEY `idx_personal_access_tokens_tokenable` (`tokenable_type`,`tokenable_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `personal_access_tokens`
--

LOCK TABLES `personal_access_tokens` WRITE;
/*!40000 ALTER TABLE `personal_access_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `personal_access_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `pre_order_items`
--

DROP TABLE IF EXISTS `pre_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pre_order_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `pre_order_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_price` decimal(15,4) DEFAULT '0.0000',
  `line_total` decimal(12,2) DEFAULT '0.00',
  `fulfilled_quantity` decimal(15,3) DEFAULT '0.000',
  `batch_id` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `pre_order_items_company_id_foreign` (`company_id`),
  KEY `pre_order_items_product_id_foreign` (`product_id`),
  KEY `pre_order_items_batch_id_foreign` (`batch_id`),
  KEY `idx_pre_order_items_order` (`pre_order_id`),
  CONSTRAINT `pre_order_items_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `pre_order_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `pre_order_items_pre_order_id_foreign` FOREIGN KEY (`pre_order_id`) REFERENCES `pre_orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `pre_order_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pre_order_items`
--

LOCK TABLES `pre_order_items` WRITE;
/*!40000 ALTER TABLE `pre_order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `pre_order_items` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_pre_order_items_updated_at` BEFORE UPDATE ON `pre_order_items` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `pre_orders`
--

DROP TABLE IF EXISTS `pre_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pre_orders` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `customer_id` bigint unsigned NOT NULL,
  `pre_order_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scheduled_date` date NOT NULL,
  `requested_delivery_date` date DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'pending',
  `subtotal` decimal(12,2) DEFAULT '0.00',
  `total_discount` decimal(12,2) DEFAULT '0.00',
  `total_tax` decimal(12,2) DEFAULT '0.00',
  `total` decimal(12,2) DEFAULT '0.00',
  `paid_amount` decimal(12,2) DEFAULT '0.00',
  `due_amount` decimal(12,2) DEFAULT '0.00',
  `deposit_amount` decimal(12,2) DEFAULT '0.00',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pre_orders_company_id_branch_id_pre_order_no_unique` (`company_id`,`branch_id`,`pre_order_no`),
  KEY `pre_orders_branch_id_foreign` (`branch_id`),
  KEY `pre_orders_customer_id_foreign` (`customer_id`),
  KEY `pre_orders_created_by_foreign` (`created_by`),
  KEY `idx_pre_orders_lookup` (`company_id`,`branch_id`,`customer_id`,`status`),
  KEY `idx_pre_orders_date` (`company_id`,`scheduled_date`),
  CONSTRAINT `pre_orders_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `pre_orders_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `pre_orders_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `pre_orders_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `pre_orders_status_check` CHECK ((`status` in (_utf8mb4'pending',_utf8mb4'confirmed',_utf8mb4'partially_fulfilled',_utf8mb4'fulfilled',_utf8mb4'cancelled')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pre_orders`
--

LOCK TABLES `pre_orders` WRITE;
/*!40000 ALTER TABLE `pre_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `pre_orders` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_pre_orders_updated_at` BEFORE UPDATE ON `pre_orders` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `price_change_history`
--

DROP TABLE IF EXISTS `price_change_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `price_change_history` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `price_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `old_price` decimal(15,4) NOT NULL,
  `new_price` decimal(15,4) NOT NULL,
  `change_reason` text COLLATE utf8mb4_unicode_ci,
  `effective_date` date DEFAULT NULL,
  `changed_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `price_change_history_changed_by_foreign` (`changed_by`),
  KEY `idx_price_history_product` (`product_id`),
  KEY `idx_price_history_company` (`company_id`,`created_at`),
  CONSTRAINT `price_change_history_changed_by_foreign` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `price_change_history_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `price_change_history_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `price_change_history`
--

LOCK TABLES `price_change_history` WRITE;
/*!40000 ALTER TABLE `price_change_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `price_change_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_barcodes`
--

DROP TABLE IF EXISTS `product_barcodes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_barcodes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `product_id` bigint unsigned NOT NULL,
  `code` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'primary',
  `unit_id` bigint unsigned DEFAULT NULL,
  `is_primary` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `code_active` varchar(255) COLLATE utf8mb4_unicode_ci GENERATED ALWAYS AS (if(`is_active`,`code`,NULL)) VIRTUAL,
  `primary_product` bigint unsigned GENERATED ALWAYS AS (if(((0 <> `is_primary`) and (0 <> `is_active`)),`product_id`,NULL)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_barcodes_product_id_code_unique` (`product_id`,`code`),
  UNIQUE KEY `uq_product_barcodes_active_code` (`code_active`),
  UNIQUE KEY `uq_product_barcodes_primary` (`primary_product`),
  KEY `product_barcodes_unit_id_foreign` (`unit_id`),
  KEY `idx_product_barcodes_product` (`product_id`),
  KEY `idx_product_barcodes_code_trgm` (`code`),
  KEY `idx_product_barcodes_active_code` (`code`),
  CONSTRAINT `product_barcodes_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_barcodes_unit_id_foreign` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_product_barcodes_code_not_blank` CHECK ((length(trim(`code`)) > 0)),
  CONSTRAINT `product_barcodes_type_check` CHECK ((`type` in (_utf8mb4'primary',_utf8mb4'supplier',_utf8mb4'internal',_utf8mb4'plu',_utf8mb4'carton')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_barcodes`
--

LOCK TABLES `product_barcodes` WRITE;
/*!40000 ALTER TABLE `product_barcodes` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_barcodes` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_product_barcodes_updated_at` BEFORE UPDATE ON `product_barcodes` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `product_locations`
--

DROP TABLE IF EXISTS `product_locations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_locations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `location_id` bigint unsigned NOT NULL,
  `is_primary` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_locations_product_id_location_id_unique` (`product_id`,`location_id`),
  KEY `product_locations_company_id_foreign` (`company_id`),
  KEY `product_locations_location_id_foreign` (`location_id`),
  KEY `idx_product_locations_product` (`product_id`),
  CONSTRAINT `product_locations_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `product_locations_location_id_foreign` FOREIGN KEY (`location_id`) REFERENCES `warehouse_locations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_locations_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_locations`
--

LOCK TABLES `product_locations` WRITE;
/*!40000 ALTER TABLE `product_locations` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_locations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_prices`
--

DROP TABLE IF EXISTS `product_prices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_prices` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `product_id` bigint unsigned NOT NULL,
  `price_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'retail',
  `branch_id` bigint unsigned DEFAULT NULL,
  `effective_from` date NOT NULL,
  `effective_to` date DEFAULT NULL,
  `price` decimal(15,4) DEFAULT '0.0000',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'approved',
  `approved_by` bigint unsigned DEFAULT NULL,
  `approved_at` timestamp NULL DEFAULT NULL,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `product_prices_branch_id_foreign` (`branch_id`),
  KEY `product_prices_approved_by_foreign` (`approved_by`),
  KEY `product_prices_created_by_foreign` (`created_by`),
  KEY `idx_product_prices_product` (`product_id`),
  KEY `idx_product_prices_lookup` (`product_id`,`price_type`,`branch_id`),
  CONSTRAINT `product_prices_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `product_prices_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `product_prices_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `product_prices_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_prices_price_check` CHECK ((`price` >= 0)),
  CONSTRAINT `product_prices_price_type_check` CHECK ((`price_type` in (_utf8mb4'retail',_utf8mb4'wholesale',_utf8mb4'branch'))),
  CONSTRAINT `product_prices_status_check` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'pending_approval',_utf8mb4'approved',_utf8mb4'rejected')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_prices`
--

LOCK TABLES `product_prices` WRITE;
/*!40000 ALTER TABLE `product_prices` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_prices` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_product_prices_updated_at` BEFORE UPDATE ON `product_prices` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `product_relationships`
--

DROP TABLE IF EXISTS `product_relationships`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_relationships` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `related_product_id` bigint unsigned NOT NULL,
  `relationship_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `priority` int DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_product_relationships_unique` (`product_id`,`related_product_id`,`relationship_type`),
  KEY `product_relationships_company_id_foreign` (`company_id`),
  KEY `idx_product_rel_product` (`product_id`),
  KEY `idx_product_rel_related` (`related_product_id`),
  CONSTRAINT `product_relationships_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `product_relationships_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_relationships_related_product_id_foreign` FOREIGN KEY (`related_product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_relationships_type_check` CHECK ((`relationship_type` in (_utf8mb4'cross_sell',_utf8mb4'upsell',_utf8mb4'frequently_bought',_utf8mb4'substitute',_utf8mb4'complementary')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_relationships`
--

LOCK TABLES `product_relationships` WRITE;
/*!40000 ALTER TABLE `product_relationships` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_relationships` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_taxes`
--

DROP TABLE IF EXISTS `product_taxes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_taxes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `product_id` bigint unsigned NOT NULL,
  `tax_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_taxes_product_id_tax_id_unique` (`product_id`,`tax_id`),
  KEY `product_taxes_tax_id_foreign` (`tax_id`),
  CONSTRAINT `product_taxes_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_taxes_tax_id_foreign` FOREIGN KEY (`tax_id`) REFERENCES `taxes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_taxes`
--

LOCK TABLES `product_taxes` WRITE;
/*!40000 ALTER TABLE `product_taxes` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_taxes` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_product_taxes_updated_at` BEFORE UPDATE ON `product_taxes` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `product_variants`
--

DROP TABLE IF EXISTS `product_variants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_variants` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `product_id` bigint unsigned NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sku_suffix` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cost_price` decimal(15,4) DEFAULT NULL,
  `selling_price` decimal(15,4) DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_product_variants_product_sku_suffix` (`product_id`,`sku_suffix`),
  KEY `idx_product_variants_product` (`product_id`),
  CONSTRAINT `product_variants_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_variants_cost_price_check` CHECK ((`cost_price` >= 0)),
  CONSTRAINT `product_variants_selling_price_check` CHECK ((`selling_price` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_variants`
--

LOCK TABLES `product_variants` WRITE;
/*!40000 ALTER TABLE `product_variants` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_variants` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_product_variants_updated_at` BEFORE UPDATE ON `product_variants` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `products` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `category_id` bigint unsigned NOT NULL,
  `brand_id` bigint unsigned DEFAULT NULL,
  `manufacturer_id` bigint unsigned DEFAULT NULL,
  `parent_product_id` bigint unsigned DEFAULT NULL,
  `code` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sku` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `unit_id` bigint unsigned NOT NULL,
  `purchase_unit_id` bigint unsigned DEFAULT NULL,
  `tax_id` bigint unsigned DEFAULT NULL,
  `cost_price` decimal(15,4) DEFAULT '0.0000',
  `price` decimal(15,4) DEFAULT '0.0000',
  `wholesale_price` decimal(15,4) DEFAULT '0.0000',
  `discount_price` decimal(15,4) DEFAULT NULL,
  `min_stock` decimal(15,3) DEFAULT '0.000',
  `reorder_level` decimal(15,3) DEFAULT '0.000',
  `track_batch` tinyint(1) DEFAULT '0',
  `has_expiry` tinyint(1) DEFAULT '0',
  `is_weighable` tinyint(1) DEFAULT '0',
  `tare_weight` decimal(10,3) DEFAULT '0.000',
  `shelf_life_days` int DEFAULT NULL,
  `min_selling_quantity` decimal(15,3) DEFAULT '1.000',
  `max_discount_percent` decimal(5,2) DEFAULT NULL,
  `weight` decimal(15,3) DEFAULT NULL,
  `image` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gallery` json DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `barcode_format` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_serialized` tinyint(1) DEFAULT '0',
  `tax_inclusive` tinyint(1) DEFAULT '0',
  `print_barcode_on_label` tinyint(1) DEFAULT '0',
  `min_age_required` int DEFAULT NULL,
  `restricted_sale_hours` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `storage_temp_min` decimal(5,1) DEFAULT NULL,
  `storage_temp_max` decimal(5,1) DEFAULT NULL,
  `origin_country` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `organic_certified` tinyint(1) DEFAULT '0',
  `halal_certified` tinyint(1) DEFAULT '0',
  `contains_allergens` json DEFAULT NULL,
  `nutrition_info` json DEFAULT NULL,
  `seasonal` tinyint(1) DEFAULT '0',
  `season_start` date DEFAULT NULL,
  `season_end` date DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `featured` tinyint(1) DEFAULT '0',
  `created_by` bigint unsigned DEFAULT NULL,
  `updated_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `sku_active` varchar(100) COLLATE utf8mb4_unicode_ci GENERATED ALWAYS AS (if((`deleted_at` is null),`sku`,NULL)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `products_company_id_code_unique` (`company_id`,`code`),
  UNIQUE KEY `uq_products_company_sku_active` (`company_id`,`sku_active`),
  KEY `products_manufacturer_id_foreign` (`manufacturer_id`),
  KEY `products_parent_product_id_foreign` (`parent_product_id`),
  KEY `products_purchase_unit_id_foreign` (`purchase_unit_id`),
  KEY `products_tax_id_foreign` (`tax_id`),
  KEY `products_created_by_foreign` (`created_by`),
  KEY `products_updated_by_foreign` (`updated_by`),
  KEY `idx_products_company` (`company_id`),
  KEY `idx_products_category` (`category_id`),
  KEY `idx_products_brand` (`brand_id`),
  KEY `idx_products_unit` (`unit_id`),
  KEY `idx_products_slug` (`company_id`,`slug`),
  KEY `idx_products_lookup` (`company_id`,`category_id`,`brand_id`,`is_active`,`code`,`name`),
  KEY `idx_products_name_trgm` (`name`),
  KEY `idx_products_code_trgm` (`code`),
  KEY `idx_products_active` (`company_id`,`is_active`),
  CONSTRAINT `products_brand_id_foreign` FOREIGN KEY (`brand_id`) REFERENCES `brands` (`id`) ON DELETE SET NULL,
  CONSTRAINT `products_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `products_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `products_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `products_manufacturer_id_foreign` FOREIGN KEY (`manufacturer_id`) REFERENCES `manufacturers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `products_parent_product_id_foreign` FOREIGN KEY (`parent_product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL,
  CONSTRAINT `products_purchase_unit_id_foreign` FOREIGN KEY (`purchase_unit_id`) REFERENCES `units` (`id`) ON DELETE SET NULL,
  CONSTRAINT `products_tax_id_foreign` FOREIGN KEY (`tax_id`) REFERENCES `taxes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `products_unit_id_foreign` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `products_updated_by_foreign` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `products_cost_price_check` CHECK ((`cost_price` >= 0)),
  CONSTRAINT `products_min_stock_check` CHECK ((`min_stock` >= 0)),
  CONSTRAINT `products_price_check` CHECK ((`price` >= 0)),
  CONSTRAINT `products_reorder_level_check` CHECK ((`reorder_level` >= 0)),
  CONSTRAINT `products_wholesale_price_check` CHECK ((`wholesale_price` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
INSERT INTO `products` (`id`, `company_id`, `category_id`, `brand_id`, `manufacturer_id`, `parent_product_id`, `code`, `sku`, `name`, `slug`, `unit_id`, `purchase_unit_id`, `tax_id`, `cost_price`, `price`, `wholesale_price`, `discount_price`, `min_stock`, `reorder_level`, `track_batch`, `has_expiry`, `is_weighable`, `tare_weight`, `shelf_life_days`, `min_selling_quantity`, `max_discount_percent`, `weight`, `image`, `gallery`, `description`, `barcode_format`, `is_serialized`, `tax_inclusive`, `print_barcode_on_label`, `min_age_required`, `restricted_sale_hours`, `storage_temp_min`, `storage_temp_max`, `origin_country`, `organic_certified`, `halal_certified`, `contains_allergens`, `nutrition_info`, `seasonal`, `season_start`, `season_end`, `is_active`, `featured`, `created_by`, `updated_by`, `created_at`, `updated_at`, `deleted_at`) VALUES (1,3,1,NULL,NULL,NULL,'P-0001','RICE-001','Miniket Rice 5kg',NULL,5,NULL,NULL,620.0000,690.0000,0.0000,NULL,10.000,20.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(2,3,1,NULL,NULL,NULL,'P-0002','RICE-002','Basmati Rice 1kg',NULL,5,NULL,NULL,145.0000,165.0000,0.0000,NULL,15.000,30.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(3,3,2,NULL,NULL,NULL,'P-0003','OIL-001','Soybean Oil 5L',NULL,4,NULL,NULL,780.0000,860.0000,0.0000,NULL,8.000,15.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(4,3,2,NULL,NULL,NULL,'P-0004','OIL-002','Mustard Oil 1L',NULL,4,NULL,NULL,240.0000,275.0000,0.0000,NULL,10.000,20.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(5,3,3,NULL,NULL,NULL,'P-0005','DAIRY-001','Fresh Milk 1L',NULL,4,NULL,NULL,85.0000,100.0000,0.0000,NULL,20.000,40.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(6,3,3,NULL,NULL,NULL,'P-0006','DAIRY-002','Farm Eggs 12pcs',NULL,5,NULL,NULL,130.0000,150.0000,0.0000,NULL,15.000,30.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(7,3,3,NULL,NULL,NULL,'P-0007','DAIRY-003','Butter 200g',NULL,3,NULL,NULL,180.0000,210.0000,0.0000,NULL,8.000,15.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(8,3,4,NULL,NULL,NULL,'P-0008','BEV-001','Cola 2L',NULL,4,NULL,NULL,110.0000,130.0000,0.0000,NULL,12.000,25.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(9,3,4,NULL,NULL,NULL,'P-0009','BEV-002','Mango Juice 1L',NULL,4,NULL,NULL,95.0000,115.0000,0.0000,NULL,12.000,25.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(10,3,4,NULL,NULL,NULL,'P-0010','BEV-003','Mineral Water 5L',NULL,4,NULL,NULL,55.0000,70.0000,0.0000,NULL,15.000,30.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(11,3,5,NULL,NULL,NULL,'P-0011','SNK-001','Potato Chips 150g',NULL,5,NULL,NULL,45.0000,60.0000,0.0000,NULL,25.000,50.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(12,3,5,NULL,NULL,NULL,'P-0012','SNK-002','Chanachur 500g',NULL,5,NULL,NULL,110.0000,135.0000,0.0000,NULL,15.000,30.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(13,3,5,NULL,NULL,NULL,'P-0013','SNK-003','Biscuits 400g',NULL,5,NULL,NULL,70.0000,90.0000,0.0000,NULL,20.000,40.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(14,3,6,NULL,NULL,NULL,'P-0014','SPC-001','Turmeric Powder 500g',NULL,5,NULL,NULL,150.0000,180.0000,0.0000,NULL,10.000,20.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(15,3,6,NULL,NULL,NULL,'P-0015','SPC-002','Chili Powder 250g',NULL,5,NULL,NULL,120.0000,145.0000,0.0000,NULL,10.000,20.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(16,3,6,NULL,NULL,NULL,'P-0016','SPC-003','Cumin Seeds 100g',NULL,5,NULL,NULL,90.0000,110.0000,0.0000,NULL,8.000,15.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(17,3,7,NULL,NULL,NULL,'P-0017','VEG-001','Potato 1kg',NULL,2,NULL,NULL,28.0000,38.0000,0.0000,NULL,30.000,60.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(18,3,7,NULL,NULL,NULL,'P-0018','VEG-002','Onion 1kg',NULL,2,NULL,NULL,45.0000,58.0000,0.0000,NULL,30.000,60.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(19,3,7,NULL,NULL,NULL,'P-0019','VEG-003','Tomato 1kg',NULL,2,NULL,NULL,35.0000,48.0000,0.0000,NULL,20.000,40.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(20,3,8,NULL,NULL,NULL,'P-0020','HH-001','Detergent Powder 1kg',NULL,5,NULL,NULL,130.0000,155.0000,0.0000,NULL,12.000,25.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(21,3,8,NULL,NULL,NULL,'P-0021','HH-002','Dish Soap 500ml',NULL,4,NULL,NULL,75.0000,95.0000,0.0000,NULL,10.000,20.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(22,3,8,NULL,NULL,NULL,'P-0022','HH-003','Toilet Tissue 4 Rolls',NULL,5,NULL,NULL,140.0000,170.0000,0.0000,NULL,8.000,15.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(23,3,1,NULL,NULL,NULL,'P-0023','RICE-003','Sugar 1kg',NULL,2,NULL,NULL,105.0000,120.0000,0.0000,NULL,20.000,40.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(24,3,1,NULL,NULL,NULL,'P-0024','RICE-004','Lentils (Masoor) 1kg',NULL,2,NULL,NULL,115.0000,135.0000,0.0000,NULL,15.000,30.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(25,3,4,NULL,NULL,NULL,'P-0025','BEV-004','Tea Leaves 500g',NULL,5,NULL,NULL,220.0000,260.0000,0.0000,NULL,8.000,15.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(26,3,4,NULL,NULL,NULL,'P-0026','BEV-005','Coffee 200g',NULL,5,NULL,NULL,380.0000,450.0000,0.0000,NULL,5.000,10.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(27,3,5,NULL,NULL,NULL,'P-0027','SNK-004','Noodles 8 Pack',NULL,5,NULL,NULL,150.0000,180.0000,0.0000,NULL,12.000,25.000,0,1,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(28,3,6,NULL,NULL,NULL,'P-0028','SPC-004','Salt 1kg',NULL,2,NULL,NULL,32.0000,40.0000,0.0000,NULL,25.000,50.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(29,3,7,NULL,NULL,NULL,'P-0029','VEG-004','Garlic 500g',NULL,3,NULL,NULL,60.0000,78.0000,0.0000,NULL,15.000,30.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(30,3,8,NULL,NULL,NULL,'P-0030','HH-004','Floor Cleaner 1L',NULL,4,NULL,NULL,120.0000,148.0000,0.0000,NULL,8.000,15.000,0,0,0,0.000,NULL,1.000,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,NULL,NULL,NULL,NULL,NULL,0,0,NULL,NULL,0,NULL,NULL,1,0,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_products_updated_at` BEFORE UPDATE ON `products` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `promotion_categories`
--

DROP TABLE IF EXISTS `promotion_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_categories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `promotion_id` bigint unsigned NOT NULL,
  `category_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `promotion_categories_promotion_id_category_id_unique` (`promotion_id`,`category_id`),
  KEY `promotion_categories_category_id_foreign` (`category_id`),
  CONSTRAINT `promotion_categories_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE,
  CONSTRAINT `promotion_categories_promotion_id_foreign` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_categories`
--

LOCK TABLES `promotion_categories` WRITE;
/*!40000 ALTER TABLE `promotion_categories` DISABLE KEYS */;
/*!40000 ALTER TABLE `promotion_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_customer_groups`
--

DROP TABLE IF EXISTS `promotion_customer_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_customer_groups` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `promotion_id` bigint unsigned NOT NULL,
  `customer_group_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `promotion_customer_groups_promotion_id_customer_group_id_unique` (`promotion_id`,`customer_group_id`),
  KEY `promotion_customer_groups_customer_group_id_foreign` (`customer_group_id`),
  CONSTRAINT `promotion_customer_groups_customer_group_id_foreign` FOREIGN KEY (`customer_group_id`) REFERENCES `customer_groups` (`id`) ON DELETE CASCADE,
  CONSTRAINT `promotion_customer_groups_promotion_id_foreign` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_customer_groups`
--

LOCK TABLES `promotion_customer_groups` WRITE;
/*!40000 ALTER TABLE `promotion_customer_groups` DISABLE KEYS */;
/*!40000 ALTER TABLE `promotion_customer_groups` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotion_products`
--

DROP TABLE IF EXISTS `promotion_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotion_products` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `promotion_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `promotion_products_promotion_id_product_id_unique` (`promotion_id`,`product_id`),
  KEY `promotion_products_product_id_foreign` (`product_id`),
  CONSTRAINT `promotion_products_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `promotion_products_promotion_id_foreign` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotion_products`
--

LOCK TABLES `promotion_products` WRITE;
/*!40000 ALTER TABLE `promotion_products` DISABLE KEYS */;
/*!40000 ALTER TABLE `promotion_products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotions`
--

DROP TABLE IF EXISTS `promotions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `promotions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'percentage',
  `value` decimal(15,4) DEFAULT '0.0000',
  `buy_quantity` int DEFAULT NULL,
  `get_quantity` int DEFAULT NULL,
  `get_discount_percent` decimal(5,2) DEFAULT NULL,
  `min_quantity` int DEFAULT NULL,
  `min_amount` decimal(12,2) DEFAULT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `stackable` tinyint(1) DEFAULT '0',
  `priority` int DEFAULT '0',
  `max_uses_total` int DEFAULT NULL,
  `max_uses_per_customer` int DEFAULT NULL,
  `current_uses` int DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `promotions_branch_id_foreign` (`branch_id`),
  KEY `promotions_created_by_foreign` (`created_by`),
  KEY `idx_promotions_lookup` (`company_id`,`branch_id`,`is_active`,`start_date`,`end_date`),
  CONSTRAINT `promotions_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `promotions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `promotions_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `promotions_end_date_check` CHECK ((`end_date` >= `start_date`)),
  CONSTRAINT `promotions_type_check` CHECK ((`type` in (_utf8mb4'percentage',_utf8mb4'fixed',_utf8mb4'bxgy',_utf8mb4'promotional_price')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotions`
--

LOCK TABLES `promotions` WRITE;
/*!40000 ALTER TABLE `promotions` DISABLE KEYS */;
/*!40000 ALTER TABLE `promotions` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_promotions_updated_at` BEFORE UPDATE ON `promotions` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `purchase_items`
--

DROP TABLE IF EXISTS `purchase_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `purchase_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `variant_id` bigint unsigned DEFAULT NULL,
  `unit_id` bigint unsigned NOT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `received_quantity` decimal(15,3) DEFAULT '0.000',
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `discount` decimal(12,2) DEFAULT '0.00',
  `tax_rate` decimal(15,4) DEFAULT '0.0000',
  `tax_amount` decimal(12,2) DEFAULT '0.00',
  `line_total` decimal(12,2) DEFAULT '0.00',
  `expiry_date` date DEFAULT NULL,
  `manufacturing_date` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `purchase_items_company_id_foreign` (`company_id`),
  KEY `purchase_items_variant_id_foreign` (`variant_id`),
  KEY `purchase_items_unit_id_foreign` (`unit_id`),
  KEY `purchase_items_batch_id_foreign` (`batch_id`),
  KEY `idx_purchase_items_purchase` (`purchase_id`),
  KEY `idx_purchase_items_product` (`product_id`),
  CONSTRAINT `purchase_items_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchase_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_items_purchase_id_foreign` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`) ON DELETE CASCADE,
  CONSTRAINT `purchase_items_unit_id_foreign` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_items_variant_id_foreign` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_purchase_items_discount` CHECK ((`discount` >= 0)),
  CONSTRAINT `chk_purchase_items_line_total` CHECK ((`line_total` >= 0)),
  CONSTRAINT `chk_purchase_items_received_lte_quantity` CHECK ((`received_quantity` <= `quantity`)),
  CONSTRAINT `chk_purchase_items_tax_amount` CHECK ((`tax_amount` >= 0)),
  CONSTRAINT `chk_purchase_items_tax_amount_tbl` CHECK ((`tax_amount` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=49 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_items`
--

LOCK TABLES `purchase_items` WRITE;
/*!40000 ALTER TABLE `purchase_items` DISABLE KEYS */;
INSERT INTO `purchase_items` VALUES (1,3,1,1,NULL,5,NULL,20.000,20.000,620.0000,0.00,0.0000,0.00,12400.00,NULL,NULL,'2026-09-12 03:40:41'),(2,3,1,4,NULL,4,NULL,33.000,33.000,240.0000,0.00,0.0000,0.00,7920.00,NULL,NULL,'2026-09-12 03:40:41'),(3,3,1,7,NULL,3,NULL,46.000,46.000,180.0000,0.00,0.0000,0.00,8280.00,NULL,NULL,'2026-09-12 03:40:41'),(4,3,2,6,NULL,5,NULL,27.000,27.000,130.0000,0.00,0.0000,0.00,3510.00,NULL,NULL,'2026-09-12 03:40:41'),(5,3,2,9,NULL,4,NULL,40.000,40.000,95.0000,0.00,0.0000,0.00,3800.00,NULL,NULL,'2026-09-12 03:40:41'),(6,3,2,12,NULL,5,NULL,53.000,53.000,110.0000,0.00,0.0000,0.00,5830.00,NULL,NULL,'2026-09-12 03:40:41'),(7,3,2,15,NULL,5,NULL,66.000,66.000,120.0000,0.00,0.0000,0.00,7920.00,NULL,NULL,'2026-09-12 03:40:41'),(8,3,3,11,NULL,5,NULL,34.000,34.000,45.0000,0.00,0.0000,0.00,1530.00,NULL,NULL,'2026-09-12 03:40:41'),(9,3,3,14,NULL,5,NULL,47.000,47.000,150.0000,0.00,0.0000,0.00,7050.00,NULL,NULL,'2026-09-12 03:40:41'),(10,3,3,17,NULL,2,NULL,60.000,60.000,28.0000,0.00,0.0000,0.00,1680.00,NULL,NULL,'2026-09-12 03:40:41'),(11,3,3,20,NULL,5,NULL,73.000,73.000,130.0000,0.00,0.0000,0.00,9490.00,NULL,NULL,'2026-09-12 03:40:41'),(12,3,3,23,NULL,2,NULL,86.000,86.000,105.0000,0.00,0.0000,0.00,9030.00,NULL,NULL,'2026-09-12 03:40:41'),(13,3,4,16,NULL,5,NULL,41.000,41.000,90.0000,0.00,0.0000,0.00,3690.00,NULL,NULL,'2026-09-12 03:40:41'),(14,3,4,19,NULL,2,NULL,54.000,54.000,35.0000,0.00,0.0000,0.00,1890.00,NULL,NULL,'2026-09-12 03:40:41'),(15,3,4,22,NULL,5,NULL,67.000,67.000,140.0000,0.00,0.0000,0.00,9380.00,NULL,NULL,'2026-09-12 03:40:41'),(16,3,5,21,NULL,4,NULL,48.000,48.000,75.0000,0.00,0.0000,0.00,3600.00,NULL,NULL,'2026-09-12 03:40:41'),(17,3,5,24,NULL,2,NULL,61.000,61.000,115.0000,0.00,0.0000,0.00,7015.00,NULL,NULL,'2026-09-12 03:40:41'),(18,3,5,27,NULL,5,NULL,74.000,74.000,150.0000,0.00,0.0000,0.00,11100.00,NULL,NULL,'2026-09-12 03:40:41'),(19,3,5,30,NULL,4,NULL,87.000,87.000,120.0000,0.00,0.0000,0.00,10440.00,NULL,NULL,'2026-09-12 03:40:41'),(20,3,6,26,NULL,5,NULL,55.000,55.000,380.0000,0.00,0.0000,0.00,20900.00,NULL,NULL,'2026-09-12 03:40:41'),(21,3,6,29,NULL,3,NULL,68.000,68.000,60.0000,0.00,0.0000,0.00,4080.00,NULL,NULL,'2026-09-12 03:40:41'),(22,3,6,2,NULL,5,NULL,81.000,81.000,145.0000,0.00,0.0000,0.00,11745.00,NULL,NULL,'2026-09-12 03:40:41'),(23,3,6,5,NULL,4,NULL,94.000,94.000,85.0000,0.00,0.0000,0.00,7990.00,NULL,NULL,'2026-09-12 03:40:41'),(24,3,6,8,NULL,4,NULL,27.000,27.000,110.0000,0.00,0.0000,0.00,2970.00,NULL,NULL,'2026-09-12 03:40:41'),(25,3,7,1,NULL,5,NULL,62.000,62.000,620.0000,0.00,0.0000,0.00,38440.00,NULL,NULL,'2026-09-12 03:40:41'),(26,3,7,4,NULL,4,NULL,75.000,75.000,240.0000,0.00,0.0000,0.00,18000.00,NULL,NULL,'2026-09-12 03:40:41'),(27,3,7,7,NULL,3,NULL,88.000,88.000,180.0000,0.00,0.0000,0.00,15840.00,NULL,NULL,'2026-09-12 03:40:41'),(28,3,8,6,NULL,5,NULL,69.000,69.000,130.0000,0.00,0.0000,0.00,8970.00,NULL,NULL,'2026-09-12 03:40:41'),(29,3,8,9,NULL,4,NULL,82.000,82.000,95.0000,0.00,0.0000,0.00,7790.00,NULL,NULL,'2026-09-12 03:40:41'),(30,3,8,12,NULL,5,NULL,95.000,95.000,110.0000,0.00,0.0000,0.00,10450.00,NULL,NULL,'2026-09-12 03:40:41'),(31,3,8,15,NULL,5,NULL,28.000,28.000,120.0000,0.00,0.0000,0.00,3360.00,NULL,NULL,'2026-09-12 03:40:41'),(32,3,9,11,NULL,5,NULL,76.000,76.000,45.0000,0.00,0.0000,0.00,3420.00,NULL,NULL,'2026-09-12 03:40:41'),(33,3,9,14,NULL,5,NULL,89.000,89.000,150.0000,0.00,0.0000,0.00,13350.00,NULL,NULL,'2026-09-12 03:40:41'),(34,3,9,17,NULL,2,NULL,22.000,22.000,28.0000,0.00,0.0000,0.00,616.00,NULL,NULL,'2026-09-12 03:40:41'),(35,3,9,20,NULL,5,NULL,35.000,35.000,130.0000,0.00,0.0000,0.00,4550.00,NULL,NULL,'2026-09-12 03:40:41'),(36,3,9,23,NULL,2,NULL,48.000,48.000,105.0000,0.00,0.0000,0.00,5040.00,NULL,NULL,'2026-09-12 03:40:41'),(37,3,10,16,NULL,5,NULL,83.000,83.000,90.0000,0.00,0.0000,0.00,7470.00,NULL,NULL,'2026-09-12 03:40:41'),(38,3,10,19,NULL,2,NULL,96.000,96.000,35.0000,0.00,0.0000,0.00,3360.00,NULL,NULL,'2026-09-12 03:40:41'),(39,3,10,22,NULL,5,NULL,29.000,29.000,140.0000,0.00,0.0000,0.00,4060.00,NULL,NULL,'2026-09-12 03:40:41'),(40,3,11,21,NULL,4,NULL,90.000,90.000,75.0000,0.00,0.0000,0.00,6750.00,NULL,NULL,'2026-09-12 03:40:41'),(41,3,11,24,NULL,2,NULL,23.000,23.000,115.0000,0.00,0.0000,0.00,2645.00,NULL,NULL,'2026-09-12 03:40:41'),(42,3,11,27,NULL,5,NULL,36.000,36.000,150.0000,0.00,0.0000,0.00,5400.00,NULL,NULL,'2026-09-12 03:40:41'),(43,3,11,30,NULL,4,NULL,49.000,49.000,120.0000,0.00,0.0000,0.00,5880.00,NULL,NULL,'2026-09-12 03:40:41'),(44,3,12,26,NULL,5,NULL,97.000,97.000,380.0000,0.00,0.0000,0.00,36860.00,NULL,NULL,'2026-09-12 03:40:41'),(45,3,12,29,NULL,3,NULL,30.000,30.000,60.0000,0.00,0.0000,0.00,1800.00,NULL,NULL,'2026-09-12 03:40:41'),(46,3,12,2,NULL,5,NULL,43.000,43.000,145.0000,0.00,0.0000,0.00,6235.00,NULL,NULL,'2026-09-12 03:40:41'),(47,3,12,5,NULL,4,NULL,56.000,56.000,85.0000,0.00,0.0000,0.00,4760.00,NULL,NULL,'2026-09-12 03:40:41'),(48,3,12,8,NULL,4,NULL,69.000,69.000,110.0000,0.00,0.0000,0.00,7590.00,NULL,NULL,'2026-09-12 03:40:41');
/*!40000 ALTER TABLE `purchase_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_order_items`
--

DROP TABLE IF EXISTS `purchase_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_order_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `purchase_order_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `received_quantity` decimal(15,3) DEFAULT '0.000',
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `line_total` decimal(12,2) DEFAULT '0.00',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `purchase_order_items_company_id_foreign` (`company_id`),
  KEY `purchase_order_items_product_id_foreign` (`product_id`),
  KEY `idx_purchase_order_items_order` (`purchase_order_id`),
  CONSTRAINT `purchase_order_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_order_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_order_items_purchase_order_id_foreign` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_purchase_order_items_quantity` CHECK ((`quantity` > 0)),
  CONSTRAINT `chk_purchase_order_items_received_quantity` CHECK ((`received_quantity` >= 0)),
  CONSTRAINT `chk_purchase_order_items_unit_cost` CHECK ((`unit_cost` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_order_items`
--

LOCK TABLES `purchase_order_items` WRITE;
/*!40000 ALTER TABLE `purchase_order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_order_items` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_purchase_order_items_updated_at` BEFORE UPDATE ON `purchase_order_items` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `purchase_orders`
--

DROP TABLE IF EXISTS `purchase_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_orders` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `supplier_id` bigint unsigned NOT NULL,
  `po_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `order_date` date NOT NULL,
  `expected_date` date DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'draft',
  `subtotal` decimal(12,2) DEFAULT '0.00',
  `discount` decimal(12,2) DEFAULT '0.00',
  `tax` decimal(12,2) DEFAULT '0.00',
  `total` decimal(12,2) DEFAULT '0.00',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `approved_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_orders_company_id_branch_id_po_no_unique` (`company_id`,`branch_id`,`po_no`),
  KEY `purchase_orders_branch_id_foreign` (`branch_id`),
  KEY `purchase_orders_supplier_id_foreign` (`supplier_id`),
  KEY `purchase_orders_created_by_foreign` (`created_by`),
  KEY `purchase_orders_approved_by_foreign` (`approved_by`),
  KEY `idx_purchase_orders_lookup` (`company_id`,`branch_id`,`supplier_id`,`status`),
  CONSTRAINT `purchase_orders_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchase_orders_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_orders_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_orders_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchase_orders_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_purchase_orders_status` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'sent',_utf8mb4'confirmed',_utf8mb4'partially_received',_utf8mb4'received',_utf8mb4'cancelled')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_orders`
--

LOCK TABLES `purchase_orders` WRITE;
/*!40000 ALTER TABLE `purchase_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_orders` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_purchase_orders_updated_at` BEFORE UPDATE ON `purchase_orders` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `purchase_receiving_items`
--

DROP TABLE IF EXISTS `purchase_receiving_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_receiving_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `receiving_id` bigint unsigned NOT NULL,
  `purchase_item_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `batch_id` bigint unsigned NOT NULL,
  `received_quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  PRIMARY KEY (`id`),
  KEY `purchase_receiving_items_company_id_foreign` (`company_id`),
  KEY `purchase_receiving_items_branch_id_foreign` (`branch_id`),
  KEY `purchase_receiving_items_warehouse_id_foreign` (`warehouse_id`),
  KEY `purchase_receiving_items_purchase_item_id_foreign` (`purchase_item_id`),
  KEY `purchase_receiving_items_product_id_foreign` (`product_id`),
  KEY `purchase_receiving_items_batch_id_foreign` (`batch_id`),
  KEY `idx_purchase_recv_items_receiving` (`receiving_id`),
  CONSTRAINT `purchase_receiving_items_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_receiving_items_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_receiving_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_receiving_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_receiving_items_purchase_item_id_foreign` FOREIGN KEY (`purchase_item_id`) REFERENCES `purchase_items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `purchase_receiving_items_receiving_id_foreign` FOREIGN KEY (`receiving_id`) REFERENCES `purchase_receivings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `purchase_receiving_items_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_receiving_items`
--

LOCK TABLES `purchase_receiving_items` WRITE;
/*!40000 ALTER TABLE `purchase_receiving_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_receiving_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_receivings`
--

DROP TABLE IF EXISTS `purchase_receivings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_receivings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `purchase_id` bigint unsigned NOT NULL,
  `received_date` date NOT NULL,
  `received_by` bigint unsigned NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'in_progress',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `purchase_receivings_branch_id_foreign` (`branch_id`),
  KEY `purchase_receivings_warehouse_id_foreign` (`warehouse_id`),
  KEY `purchase_receivings_purchase_id_foreign` (`purchase_id`),
  KEY `purchase_receivings_received_by_foreign` (`received_by`),
  KEY `idx_purchase_receivings_lookup` (`company_id`,`branch_id`,`warehouse_id`,`purchase_id`),
  CONSTRAINT `purchase_receivings_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_receivings_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_receivings_purchase_id_foreign` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`) ON DELETE CASCADE,
  CONSTRAINT `purchase_receivings_received_by_foreign` FOREIGN KEY (`received_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_receivings_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_purchase_receivings_status` CHECK ((`status` in (_utf8mb4'in_progress',_utf8mb4'completed')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_receivings`
--

LOCK TABLES `purchase_receivings` WRITE;
/*!40000 ALTER TABLE `purchase_receivings` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_receivings` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_purchase_receivings_updated_at` BEFORE UPDATE ON `purchase_receivings` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `purchase_return_items`
--

DROP TABLE IF EXISTS `purchase_return_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_return_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `purchase_return_id` bigint unsigned NOT NULL,
  `purchase_item_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `tax_rate` decimal(15,4) DEFAULT '0.0000',
  `line_total` decimal(12,2) DEFAULT '0.00',
  `reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `purchase_return_items_company_id_foreign` (`company_id`),
  KEY `purchase_return_items_purchase_item_id_foreign` (`purchase_item_id`),
  KEY `purchase_return_items_product_id_foreign` (`product_id`),
  KEY `idx_purchase_return_items_return` (`purchase_return_id`),
  CONSTRAINT `purchase_return_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_return_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_return_items_purchase_item_id_foreign` FOREIGN KEY (`purchase_item_id`) REFERENCES `purchase_items` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_return_items_purchase_return_id_foreign` FOREIGN KEY (`purchase_return_id`) REFERENCES `purchase_returns` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_return_items`
--

LOCK TABLES `purchase_return_items` WRITE;
/*!40000 ALTER TABLE `purchase_return_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_return_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_returns`
--

DROP TABLE IF EXISTS `purchase_returns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_returns` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `supplier_id` bigint unsigned NOT NULL,
  `purchase_id` bigint unsigned NOT NULL,
  `return_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `return_date` date NOT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci,
  `subtotal` decimal(12,2) DEFAULT '0.00',
  `tax` decimal(12,2) DEFAULT '0.00',
  `total` decimal(12,2) DEFAULT '0.00',
  `refund_amount` decimal(12,2) DEFAULT '0.00',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'completed',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_returns_company_id_branch_id_return_no_unique` (`company_id`,`branch_id`,`return_no`),
  KEY `purchase_returns_branch_id_foreign` (`branch_id`),
  KEY `purchase_returns_warehouse_id_foreign` (`warehouse_id`),
  KEY `purchase_returns_supplier_id_foreign` (`supplier_id`),
  KEY `purchase_returns_purchase_id_foreign` (`purchase_id`),
  KEY `purchase_returns_created_by_foreign` (`created_by`),
  KEY `idx_purchase_returns_lookup` (`company_id`,`branch_id`,`supplier_id`,`purchase_id`),
  CONSTRAINT `purchase_returns_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_returns_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_returns_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchase_returns_purchase_id_foreign` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_returns_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_returns_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_purchase_returns_status` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'completed',_utf8mb4'cancelled')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_returns`
--

LOCK TABLES `purchase_returns` WRITE;
/*!40000 ALTER TABLE `purchase_returns` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_returns` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_purchase_returns_updated_at` BEFORE UPDATE ON `purchase_returns` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `purchases`
--

DROP TABLE IF EXISTS `purchases`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchases` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `supplier_id` bigint unsigned NOT NULL,
  `purchase_order_id` bigint unsigned DEFAULT NULL,
  `purchase_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reference_no` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `purchase_date` date NOT NULL,
  `received_date` date DEFAULT NULL,
  `currency_code` varchar(3) COLLATE utf8mb4_unicode_ci DEFAULT 'USD',
  `currency_rate` decimal(15,6) DEFAULT '1.000000',
  `subtotal` decimal(12,2) DEFAULT '0.00',
  `discount` decimal(12,2) DEFAULT '0.00',
  `tax` decimal(12,2) DEFAULT '0.00',
  `shipping_cost` decimal(12,2) DEFAULT '0.00',
  `other_charges` decimal(12,2) DEFAULT '0.00',
  `total` decimal(12,2) DEFAULT '0.00',
  `paid_amount` decimal(12,2) DEFAULT '0.00',
  `due_amount` decimal(12,2) DEFAULT '0.00',
  `due_date` date DEFAULT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `approved_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchases_company_id_branch_id_purchase_no_unique` (`company_id`,`branch_id`,`purchase_no`),
  KEY `purchases_branch_id_foreign` (`branch_id`),
  KEY `purchases_warehouse_id_foreign` (`warehouse_id`),
  KEY `purchases_supplier_id_foreign` (`supplier_id`),
  KEY `purchases_purchase_order_id_foreign` (`purchase_order_id`),
  KEY `purchases_created_by_foreign` (`created_by`),
  KEY `purchases_approved_by_foreign` (`approved_by`),
  KEY `idx_purchases_lookup` (`company_id`,`branch_id`,`supplier_id`,`purchase_date`),
  CONSTRAINT `purchases_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchases_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchases_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchases_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchases_purchase_order_id_foreign` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE SET NULL,
  CONSTRAINT `purchases_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchases_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_purchases_due_amount` CHECK ((`due_amount` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchases`
--

LOCK TABLES `purchases` WRITE;
/*!40000 ALTER TABLE `purchases` DISABLE KEYS */;
INSERT INTO `purchases` VALUES (1,3,5,1,1,NULL,'PO-00001',NULL,'2026-09-12',NULL,'USD',1.000000,28600.00,0.00,0.00,0.00,0.00,28600.00,28600.00,0.00,NULL,NULL,3,NULL,'2026-09-12 05:00:00','2026-09-12 03:40:41',NULL),(2,3,6,2,2,NULL,'PO-00002',NULL,'2026-09-11',NULL,'USD',1.000000,21060.00,0.00,0.00,0.00,0.00,21060.00,21060.00,0.00,NULL,NULL,3,NULL,'2026-09-11 05:00:00','2026-09-12 03:40:41',NULL),(3,3,5,1,3,NULL,'PO-00003',NULL,'2026-09-10',NULL,'USD',1.000000,28780.00,0.00,0.00,0.00,0.00,28780.00,17268.00,11512.00,NULL,NULL,3,NULL,'2026-09-10 05:00:00','2026-09-12 03:40:41',NULL),(4,3,6,2,4,NULL,'PO-00004',NULL,'2026-09-08',NULL,'USD',1.000000,14960.00,0.00,0.00,0.00,0.00,14960.00,14960.00,0.00,NULL,NULL,3,NULL,'2026-09-08 05:00:00','2026-09-12 03:40:41',NULL),(5,3,5,1,5,NULL,'PO-00005',NULL,'2026-09-06',NULL,'USD',1.000000,32155.00,0.00,0.00,0.00,0.00,32155.00,32155.00,0.00,NULL,NULL,3,NULL,'2026-09-06 05:00:00','2026-09-12 03:40:41',NULL),(6,3,6,2,1,NULL,'PO-00006',NULL,'2026-09-04',NULL,'USD',1.000000,47685.00,0.00,0.00,0.00,0.00,47685.00,28611.00,19074.00,NULL,NULL,3,NULL,'2026-09-04 05:00:00','2026-09-12 03:40:41',NULL),(7,3,5,1,2,NULL,'PO-00007',NULL,'2026-09-01',NULL,'USD',1.000000,72280.00,0.00,0.00,0.00,0.00,72280.00,72280.00,0.00,NULL,NULL,3,NULL,'2026-09-01 05:00:00','2026-09-12 03:40:41',NULL),(8,3,6,2,3,NULL,'PO-00008',NULL,'2026-08-29',NULL,'USD',1.000000,30570.00,0.00,0.00,0.00,0.00,30570.00,30570.00,0.00,NULL,NULL,3,NULL,'2026-08-29 05:00:00','2026-09-12 03:40:41',NULL),(9,3,5,1,4,NULL,'PO-00009',NULL,'2026-08-25',NULL,'USD',1.000000,26976.00,0.00,0.00,0.00,0.00,26976.00,16185.60,10790.40,NULL,NULL,3,NULL,'2026-08-25 05:00:00','2026-09-12 03:40:41',NULL),(10,3,6,2,5,NULL,'PO-00010',NULL,'2026-08-21',NULL,'USD',1.000000,14890.00,0.00,0.00,0.00,0.00,14890.00,14890.00,0.00,NULL,NULL,3,NULL,'2026-08-21 05:00:00','2026-09-12 03:40:41',NULL),(11,3,5,1,1,NULL,'PO-00011',NULL,'2026-08-17',NULL,'USD',1.000000,20675.00,0.00,0.00,0.00,0.00,20675.00,20675.00,0.00,NULL,NULL,3,NULL,'2026-08-17 05:00:00','2026-09-12 03:40:41',NULL),(12,3,6,2,2,NULL,'PO-00012',NULL,'2026-08-14',NULL,'USD',1.000000,57245.00,0.00,0.00,0.00,0.00,57245.00,34347.00,22898.00,NULL,NULL,3,NULL,'2026-08-14 05:00:00','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `purchases` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_purchases_updated_at` BEFORE UPDATE ON `purchases` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `quotation_items`
--

DROP TABLE IF EXISTS `quotation_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `quotation_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `quotation_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `variant_id` bigint unsigned DEFAULT NULL,
  `unit_id` bigint unsigned NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_price` decimal(12,2) DEFAULT '0.00',
  `discount` decimal(12,2) DEFAULT '0.00',
  `discount_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tax_rate` decimal(8,4) DEFAULT '0.0000',
  `tax_amount` decimal(12,2) DEFAULT '0.00',
  `line_total` decimal(12,2) DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `quotation_items_company_id_foreign` (`company_id`),
  KEY `quotation_items_variant_id_foreign` (`variant_id`),
  KEY `quotation_items_unit_id_foreign` (`unit_id`),
  KEY `idx_quotation_items_quotation` (`quotation_id`),
  KEY `idx_quotation_items_product` (`product_id`),
  KEY `idx_quotation_items_lookup` (`quotation_id`,`product_id`),
  CONSTRAINT `quotation_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `quotation_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `quotation_items_quotation_id_foreign` FOREIGN KEY (`quotation_id`) REFERENCES `quotations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `quotation_items_unit_id_foreign` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `quotation_items_variant_id_foreign` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `quotation_items`
--

LOCK TABLES `quotation_items` WRITE;
/*!40000 ALTER TABLE `quotation_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `quotation_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `quotations`
--

DROP TABLE IF EXISTS `quotations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `quotations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `customer_id` bigint unsigned DEFAULT NULL,
  `quote_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `quote_date` date NOT NULL,
  `valid_until` date DEFAULT NULL,
  `currency_code` varchar(3) COLLATE utf8mb4_unicode_ci DEFAULT 'USD',
  `currency_rate` decimal(15,6) DEFAULT '1.000000',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'draft',
  `subtotal` decimal(12,2) DEFAULT '0.00',
  `discount` decimal(12,2) DEFAULT '0.00',
  `tax` decimal(12,2) DEFAULT '0.00',
  `total` decimal(12,2) DEFAULT '0.00',
  `converted_sale_id` bigint unsigned DEFAULT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `quotations_company_id_branch_id_quote_no_unique` (`company_id`,`branch_id`,`quote_no`),
  KEY `quotations_branch_id_foreign` (`branch_id`),
  KEY `quotations_converted_sale_id_foreign` (`converted_sale_id`),
  KEY `quotations_created_by_foreign` (`created_by`),
  KEY `idx_quotations_lookup` (`company_id`,`branch_id`,`quote_no`,`quote_date`,`customer_id`,`status`),
  KEY `idx_quotations_status` (`company_id`,`status`),
  KEY `idx_quotations_customer` (`customer_id`),
  CONSTRAINT `quotations_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `quotations_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `quotations_converted_sale_id_foreign` FOREIGN KEY (`converted_sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL,
  CONSTRAINT `quotations_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `quotations_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `quotations_status_check` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'sent',_utf8mb4'accepted',_utf8mb4'expired',_utf8mb4'converted',_utf8mb4'cancelled'))),
  CONSTRAINT `quotations_valid_until_check` CHECK (((`valid_until` is null) or (`valid_until` >= `quote_date`)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `quotations`
--

LOCK TABLES `quotations` WRITE;
/*!40000 ALTER TABLE `quotations` DISABLE KEYS */;
/*!40000 ALTER TABLE `quotations` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_quotations_updated_at` BEFORE UPDATE ON `quotations` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `receipt_templates`
--

DROP TABLE IF EXISTS `receipt_templates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `receipt_templates` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'thermal_80mm',
  `header_text` text COLLATE utf8mb4_unicode_ci,
  `footer_text` text COLLATE utf8mb4_unicode_ci,
  `show_logo` tinyint(1) DEFAULT '1',
  `show_tax_breakdown` tinyint(1) DEFAULT '1',
  `custom_fields` json DEFAULT NULL,
  `is_default` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `receipt_templates_branch_id_foreign` (`branch_id`),
  KEY `idx_receipt_templates_company` (`company_id`),
  CONSTRAINT `receipt_templates_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `receipt_templates_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_receipt_templates_type` CHECK ((`type` in (_utf8mb4'thermal_58mm',_utf8mb4'thermal_80mm',_utf8mb4'A4',_utf8mb4'digital')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `receipt_templates`
--

LOCK TABLES `receipt_templates` WRITE;
/*!40000 ALTER TABLE `receipt_templates` DISABLE KEYS */;
/*!40000 ALTER TABLE `receipt_templates` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_receipt_templates_updated_at` BEFORE UPDATE ON `receipt_templates` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `register_transactions`
--

DROP TABLE IF EXISTS `register_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `register_transactions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `session_id` bigint unsigned NOT NULL,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reference_id` bigint DEFAULT NULL,
  `amount` decimal(12,2) NOT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `register_transactions_branch_id_foreign` (`branch_id`),
  KEY `register_transactions_session_id_foreign` (`session_id`),
  KEY `register_transactions_created_by_foreign` (`created_by`),
  KEY `idx_register_tx_lookup` (`company_id`,`branch_id`,`session_id`,`type`),
  CONSTRAINT `register_transactions_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `register_transactions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `register_transactions_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `register_transactions_session_id_foreign` FOREIGN KEY (`session_id`) REFERENCES `cash_register_sessions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `register_transactions_amount_check` CHECK ((`amount` >= 0)),
  CONSTRAINT `register_transactions_type_check` CHECK ((`type` in (_utf8mb4'sale_cash',_utf8mb4'cash_in',_utf8mb4'cash_out',_utf8mb4'expense',_utf8mb4'refund',_utf8mb4'cash_drop',_utf8mb4'cash_replenishment')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `register_transactions`
--

LOCK TABLES `register_transactions` WRITE;
/*!40000 ALTER TABLE `register_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `register_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `return_reasons`
--

DROP TABLE IF EXISTS `return_reasons`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `return_reasons` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_return_reasons_company` (`company_id`),
  CONSTRAINT `return_reasons_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `return_reasons_category_check` CHECK ((`category` in (_utf8mb4'quality',_utf8mb4'expiry',_utf8mb4'wrong_item',_utf8mb4'changed_mind',_utf8mb4'damaged',_utf8mb4'allergy',_utf8mb4'other')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `return_reasons`
--

LOCK TABLES `return_reasons` WRITE;
/*!40000 ALTER TABLE `return_reasons` DISABLE KEYS */;
/*!40000 ALTER TABLE `return_reasons` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_return_reasons_updated_at` BEFORE UPDATE ON `return_reasons` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_permissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `role_id` bigint unsigned NOT NULL,
  `permission_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `role_permissions_role_id_permission_id_unique` (`role_id`,`permission_id`),
  KEY `role_permissions_permission_id_foreign` (`permission_id`),
  KEY `idx_role_permissions_role` (`role_id`),
  CONSTRAINT `role_permissions_permission_id_foreign` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `role_permissions_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_permissions`
--

LOCK TABLES `role_permissions` WRITE;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_role_permissions_updated_at` BEFORE UPDATE ON `role_permissions` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `guard` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'web',
  `is_system` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `roles_company_id_slug_unique` (`company_id`,`slug`),
  UNIQUE KEY `uq_roles_id_company` (`id`,`company_id`),
  KEY `idx_roles_company` (`company_id`),
  CONSTRAINT `roles_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (7,3,'Admin','admin','web',1,'2026-09-12 03:40:40','2026-09-12 03:40:40'),(8,3,'Manager','manager','web',1,'2026-09-12 03:40:40','2026-09-12 03:40:40'),(9,3,'Cashier','cashier','web',1,'2026-09-12 03:40:40','2026-09-12 03:40:40');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_roles_updated_at` BEFORE UPDATE ON `roles` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `sale_items`
--

DROP TABLE IF EXISTS `sale_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sale_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `variant_id` bigint unsigned DEFAULT NULL,
  `unit_id` bigint unsigned NOT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `weight` decimal(15,3) DEFAULT NULL,
  `tare_weight` decimal(15,3) DEFAULT '0.000',
  `unit_price` decimal(15,4) DEFAULT '0.0000',
  `original_unit_price` decimal(15,4) DEFAULT NULL,
  `cost_price` decimal(15,4) DEFAULT '0.0000',
  `discount` decimal(12,2) DEFAULT '0.00',
  `discount_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `discount_id` bigint DEFAULT NULL,
  `tax_rate` decimal(15,4) DEFAULT '0.0000',
  `tax_amount` decimal(12,2) DEFAULT '0.00',
  `line_total` decimal(12,2) DEFAULT '0.00',
  `promotion_id` bigint unsigned DEFAULT NULL,
  `is_returned` tinyint(1) DEFAULT '0',
  `returned_quantity` decimal(15,3) DEFAULT '0.000',
  `void_reason` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `sale_items_company_id_foreign` (`company_id`),
  KEY `sale_items_variant_id_foreign` (`variant_id`),
  KEY `sale_items_unit_id_foreign` (`unit_id`),
  KEY `sale_items_promotion_id_foreign` (`promotion_id`),
  KEY `idx_sale_items_sale` (`sale_id`),
  KEY `idx_sale_items_product` (`product_id`),
  KEY `idx_sale_items_batch` (`batch_id`),
  KEY `idx_sale_items_lookup` (`sale_id`,`product_id`),
  KEY `idx_sale_items_product_date` (`product_id`,`created_at`),
  CONSTRAINT `sale_items_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sale_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_promotion_id_foreign` FOREIGN KEY (`promotion_id`) REFERENCES `promotions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sale_items_sale_id_foreign` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE CASCADE,
  CONSTRAINT `sale_items_unit_id_foreign` FOREIGN KEY (`unit_id`) REFERENCES `units` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_variant_id_foreign` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sale_items_discount_check` CHECK ((`discount` >= 0)),
  CONSTRAINT `sale_items_discount_type_check` CHECK ((`discount_type` in (_utf8mb4'manual',_utf8mb4'promotion',_utf8mb4'coupon',_utf8mb4'group'))),
  CONSTRAINT `sale_items_quantity_check` CHECK ((`quantity` > 0)),
  CONSTRAINT `sale_items_returned_quantity_check` CHECK ((`returned_quantity` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=445 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sale_items`
--

LOCK TABLES `sale_items` WRITE;
/*!40000 ALTER TABLE `sale_items` DISABLE KEYS */;
INSERT INTO `sale_items` VALUES (1,3,1,29,NULL,3,NULL,6.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,468.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(2,3,1,4,NULL,4,NULL,5.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,1375.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(3,3,1,9,NULL,4,NULL,4.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,460.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(4,3,2,6,NULL,5,NULL,5.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,750.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(5,3,2,11,NULL,5,NULL,4.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(6,3,2,16,NULL,5,NULL,3.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,330.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(7,3,2,21,NULL,4,NULL,2.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,190.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(8,3,3,13,NULL,5,NULL,4.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(9,3,3,18,NULL,2,NULL,3.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,174.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(10,3,3,23,NULL,2,NULL,2.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(11,3,3,28,NULL,2,NULL,1.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,40.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(12,3,3,3,NULL,4,NULL,6.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,5160.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(13,3,4,20,NULL,5,NULL,3.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,465.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(14,3,5,27,NULL,5,NULL,2.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(15,3,5,2,NULL,5,NULL,1.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,165.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(16,3,6,27,NULL,5,NULL,5.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,900.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(17,3,6,2,NULL,5,NULL,4.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,660.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(18,3,6,7,NULL,3,NULL,3.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,630.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(19,3,6,12,NULL,5,NULL,2.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(20,3,6,17,NULL,2,NULL,1.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,38.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(21,3,7,4,NULL,4,NULL,4.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,1100.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(22,3,8,11,NULL,5,NULL,3.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(23,3,8,16,NULL,5,NULL,2.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,220.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(24,3,9,18,NULL,2,NULL,2.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,116.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(25,3,9,23,NULL,2,NULL,1.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,120.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(26,3,9,28,NULL,2,NULL,6.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(27,3,10,25,NULL,5,NULL,4.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1040.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(28,3,10,30,NULL,4,NULL,3.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,444.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(29,3,11,2,NULL,5,NULL,3.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,495.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(30,3,11,7,NULL,3,NULL,2.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,420.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(31,3,11,12,NULL,5,NULL,1.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,135.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(32,3,12,9,NULL,4,NULL,2.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,230.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(33,3,12,14,NULL,5,NULL,1.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(34,3,12,19,NULL,2,NULL,6.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,288.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(35,3,12,24,NULL,2,NULL,5.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(36,3,13,23,NULL,2,NULL,3.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(37,3,13,28,NULL,2,NULL,2.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,80.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(38,3,13,3,NULL,4,NULL,1.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,860.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(39,3,13,8,NULL,4,NULL,6.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,780.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(40,3,14,30,NULL,4,NULL,2.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,296.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(41,3,14,5,NULL,4,NULL,1.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,100.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(42,3,14,10,NULL,4,NULL,6.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,420.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(43,3,14,15,NULL,5,NULL,5.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,725.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(44,3,14,20,NULL,5,NULL,4.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,620.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(45,3,15,7,NULL,3,NULL,1.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,210.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(46,3,16,14,NULL,5,NULL,6.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,1080.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(47,3,16,19,NULL,2,NULL,5.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(48,3,17,21,NULL,4,NULL,5.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,475.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(49,3,17,26,NULL,5,NULL,4.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,1800.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(50,3,17,1,NULL,5,NULL,3.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,2070.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(51,3,18,21,NULL,4,NULL,2.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,190.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(52,3,19,28,NULL,2,NULL,1.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,40.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(53,3,19,3,NULL,4,NULL,6.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,5160.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(54,3,20,5,NULL,4,NULL,6.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(55,3,20,10,NULL,4,NULL,5.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,350.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(56,3,20,15,NULL,5,NULL,4.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,580.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(57,3,21,12,NULL,5,NULL,5.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(58,3,21,17,NULL,2,NULL,4.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,152.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(59,3,21,22,NULL,5,NULL,3.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,510.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(60,3,21,27,NULL,5,NULL,2.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(61,3,22,19,NULL,2,NULL,1.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,48.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(62,3,22,24,NULL,2,NULL,6.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,810.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(63,3,22,29,NULL,3,NULL,5.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,390.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(64,3,23,26,NULL,5,NULL,6.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,2700.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(65,3,23,1,NULL,5,NULL,5.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,3450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(66,3,23,6,NULL,5,NULL,4.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(67,3,23,11,NULL,5,NULL,3.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(68,3,24,3,NULL,4,NULL,5.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,4300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(69,3,24,8,NULL,4,NULL,4.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,520.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(70,3,24,13,NULL,5,NULL,3.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(71,3,24,18,NULL,2,NULL,2.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,116.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(72,3,24,23,NULL,2,NULL,1.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,120.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(73,3,25,17,NULL,2,NULL,6.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,228.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(74,3,25,22,NULL,5,NULL,5.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,850.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(75,3,25,27,NULL,5,NULL,4.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(76,3,25,2,NULL,5,NULL,3.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,495.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(77,3,25,7,NULL,3,NULL,2.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,420.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(78,3,26,24,NULL,2,NULL,5.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(79,3,27,1,NULL,5,NULL,4.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,2760.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(80,3,27,6,NULL,5,NULL,3.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(81,3,28,8,NULL,4,NULL,3.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,390.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(82,3,28,13,NULL,5,NULL,2.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(83,3,28,18,NULL,2,NULL,1.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,58.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(84,3,29,15,NULL,5,NULL,2.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(85,3,29,20,NULL,5,NULL,1.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,155.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(86,3,29,25,NULL,5,NULL,6.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1560.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(87,3,29,30,NULL,4,NULL,5.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,740.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(88,3,30,15,NULL,5,NULL,5.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,725.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(89,3,30,20,NULL,5,NULL,4.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,620.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(90,3,31,22,NULL,5,NULL,4.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,680.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(91,3,31,27,NULL,5,NULL,3.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(92,3,31,2,NULL,5,NULL,2.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,330.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(93,3,32,29,NULL,3,NULL,3.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,234.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(94,3,32,4,NULL,4,NULL,2.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,550.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(95,3,32,9,NULL,4,NULL,1.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,115.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(96,3,32,14,NULL,5,NULL,6.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,1080.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(97,3,33,6,NULL,5,NULL,2.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(98,3,33,11,NULL,5,NULL,1.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,60.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(99,3,33,16,NULL,5,NULL,6.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,660.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(100,3,33,21,NULL,4,NULL,5.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,475.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(101,3,33,26,NULL,5,NULL,4.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,1800.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(102,3,34,13,NULL,5,NULL,4.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(103,3,34,18,NULL,2,NULL,3.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,174.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(104,3,34,23,NULL,2,NULL,2.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(105,3,34,28,NULL,2,NULL,1.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,40.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(106,3,35,20,NULL,5,NULL,3.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,465.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(107,3,35,25,NULL,5,NULL,2.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,520.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(108,3,35,30,NULL,4,NULL,1.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,148.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(109,3,35,5,NULL,4,NULL,6.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(110,3,35,10,NULL,4,NULL,5.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,350.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(111,3,36,27,NULL,5,NULL,2.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(112,3,37,11,NULL,5,NULL,3.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(113,3,38,18,NULL,2,NULL,2.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,116.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(114,3,38,23,NULL,2,NULL,1.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,120.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(115,3,39,25,NULL,5,NULL,1.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,260.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(116,3,39,30,NULL,4,NULL,6.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,888.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(117,3,39,5,NULL,4,NULL,5.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,500.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(118,3,40,2,NULL,5,NULL,6.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,990.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(119,3,40,7,NULL,3,NULL,5.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,1050.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(120,3,40,12,NULL,5,NULL,4.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(121,3,40,17,NULL,2,NULL,3.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,114.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(122,3,41,9,NULL,4,NULL,5.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,575.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(123,3,41,14,NULL,5,NULL,4.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(124,3,41,19,NULL,2,NULL,3.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,144.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(125,3,41,24,NULL,2,NULL,2.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(126,3,41,29,NULL,3,NULL,1.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,78.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(127,3,42,9,NULL,4,NULL,2.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,230.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(128,3,42,14,NULL,5,NULL,1.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(129,3,42,19,NULL,2,NULL,6.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,288.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(130,3,43,16,NULL,5,NULL,1.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,110.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(131,3,43,21,NULL,4,NULL,6.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,570.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(132,3,43,26,NULL,5,NULL,5.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,2250.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(133,3,43,1,NULL,5,NULL,4.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,2760.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(134,3,44,23,NULL,2,NULL,6.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(135,3,44,28,NULL,2,NULL,5.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,200.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(136,3,44,3,NULL,4,NULL,4.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,3440.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(137,3,44,8,NULL,4,NULL,3.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,390.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(138,3,44,13,NULL,5,NULL,2.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(139,3,45,30,NULL,4,NULL,5.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,740.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(140,3,46,7,NULL,3,NULL,1.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,210.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(141,3,46,12,NULL,5,NULL,6.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,810.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(142,3,46,17,NULL,2,NULL,5.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,190.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(143,3,46,22,NULL,5,NULL,4.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,680.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(144,3,46,27,NULL,5,NULL,3.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(145,3,47,14,NULL,5,NULL,6.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,1080.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(146,3,48,21,NULL,4,NULL,5.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,475.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(147,3,48,26,NULL,5,NULL,4.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,1800.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(148,3,49,5,NULL,4,NULL,6.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(149,3,49,10,NULL,4,NULL,5.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,350.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(150,3,50,12,NULL,5,NULL,5.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(151,3,50,17,NULL,2,NULL,4.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,152.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(152,3,50,22,NULL,5,NULL,3.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,510.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(153,3,51,19,NULL,2,NULL,4.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,192.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(154,3,51,24,NULL,2,NULL,3.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,405.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(155,3,51,29,NULL,3,NULL,2.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,156.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(156,3,51,4,NULL,4,NULL,1.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,275.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(157,3,52,26,NULL,5,NULL,3.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,1350.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(158,3,52,1,NULL,5,NULL,2.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,1380.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(159,3,52,6,NULL,5,NULL,1.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,150.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(160,3,52,11,NULL,5,NULL,6.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(161,3,52,16,NULL,5,NULL,5.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,550.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(162,3,53,3,NULL,4,NULL,2.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,1720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(163,3,54,3,NULL,4,NULL,5.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,4300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(164,3,54,8,NULL,4,NULL,4.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,520.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(165,3,54,13,NULL,5,NULL,3.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(166,3,54,18,NULL,2,NULL,2.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,116.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(167,3,55,10,NULL,4,NULL,4.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,280.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(168,3,55,15,NULL,5,NULL,3.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,435.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(169,3,55,20,NULL,5,NULL,2.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,310.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(170,3,55,25,NULL,5,NULL,1.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,260.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(171,3,55,30,NULL,4,NULL,6.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,888.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(172,3,56,17,NULL,2,NULL,3.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,114.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(173,3,57,24,NULL,2,NULL,2.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(174,3,57,29,NULL,3,NULL,1.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,78.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(175,3,58,1,NULL,5,NULL,4.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,2760.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(176,3,59,8,NULL,4,NULL,3.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,390.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(177,3,59,13,NULL,5,NULL,2.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(178,3,60,15,NULL,5,NULL,2.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(179,3,60,20,NULL,5,NULL,1.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,155.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(180,3,60,25,NULL,5,NULL,6.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1560.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(181,3,61,29,NULL,3,NULL,3.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,234.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(182,3,61,4,NULL,4,NULL,2.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,550.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(183,3,61,9,NULL,4,NULL,1.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,115.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(184,3,62,6,NULL,5,NULL,2.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(185,3,62,11,NULL,5,NULL,1.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,60.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(186,3,62,16,NULL,5,NULL,6.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,660.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(187,3,62,21,NULL,4,NULL,5.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,475.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(188,3,63,13,NULL,5,NULL,1.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,90.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(189,3,63,18,NULL,2,NULL,6.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,348.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(190,3,63,23,NULL,2,NULL,5.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(191,3,63,28,NULL,2,NULL,4.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,160.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(192,3,63,3,NULL,4,NULL,3.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,2580.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(193,3,64,20,NULL,5,NULL,6.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,930.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(194,3,65,27,NULL,5,NULL,5.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,900.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(195,3,65,2,NULL,5,NULL,4.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,660.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(196,3,66,27,NULL,5,NULL,2.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(197,3,66,2,NULL,5,NULL,1.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,165.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(198,3,66,7,NULL,3,NULL,6.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,1260.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(199,3,66,12,NULL,5,NULL,5.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(200,3,66,17,NULL,2,NULL,4.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,152.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(201,3,67,4,NULL,4,NULL,1.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,275.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(202,3,68,11,NULL,5,NULL,6.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(203,3,68,16,NULL,5,NULL,5.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,550.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(204,3,69,18,NULL,2,NULL,5.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(205,3,69,23,NULL,2,NULL,4.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,480.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(206,3,69,28,NULL,2,NULL,3.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,120.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(207,3,70,25,NULL,5,NULL,1.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,260.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(208,3,70,30,NULL,4,NULL,6.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,888.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(209,3,71,2,NULL,5,NULL,6.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,990.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(210,3,71,7,NULL,3,NULL,5.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,1050.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(211,3,71,12,NULL,5,NULL,4.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(212,3,72,9,NULL,4,NULL,5.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,575.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(213,3,72,14,NULL,5,NULL,4.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(214,3,72,19,NULL,2,NULL,3.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,144.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(215,3,72,24,NULL,2,NULL,2.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(216,3,73,23,NULL,2,NULL,6.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(217,3,73,28,NULL,2,NULL,5.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,200.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(218,3,73,3,NULL,4,NULL,4.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,3440.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(219,3,73,8,NULL,4,NULL,3.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,390.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(220,3,74,30,NULL,4,NULL,5.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,740.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(221,3,74,5,NULL,4,NULL,4.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,400.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(222,3,74,10,NULL,4,NULL,3.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,210.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(223,3,74,15,NULL,5,NULL,2.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(224,3,74,20,NULL,5,NULL,1.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,155.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(225,3,75,7,NULL,3,NULL,4.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,840.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(226,3,76,14,NULL,5,NULL,3.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(227,3,76,19,NULL,2,NULL,2.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,96.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(228,3,77,21,NULL,4,NULL,2.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,190.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(229,3,77,26,NULL,5,NULL,1.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(230,3,77,1,NULL,5,NULL,6.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,4140.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(231,3,78,21,NULL,4,NULL,5.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,475.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(232,3,79,28,NULL,2,NULL,4.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,160.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(233,3,79,3,NULL,4,NULL,3.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,2580.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(234,3,80,5,NULL,4,NULL,3.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(235,3,80,10,NULL,4,NULL,2.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,140.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(236,3,80,15,NULL,5,NULL,1.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,145.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(237,3,81,12,NULL,5,NULL,2.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(238,3,81,17,NULL,2,NULL,1.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,38.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(239,3,81,22,NULL,5,NULL,6.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,1020.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(240,3,81,27,NULL,5,NULL,5.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,900.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(241,3,82,19,NULL,2,NULL,4.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,192.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(242,3,82,24,NULL,2,NULL,3.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,405.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(243,3,82,29,NULL,3,NULL,2.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,156.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(244,3,83,26,NULL,5,NULL,3.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,1350.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(245,3,83,1,NULL,5,NULL,2.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,1380.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(246,3,83,6,NULL,5,NULL,1.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,150.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(247,3,83,11,NULL,5,NULL,6.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(248,3,84,3,NULL,4,NULL,2.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,1720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(249,3,84,8,NULL,4,NULL,1.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,130.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(250,3,84,13,NULL,5,NULL,6.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(251,3,84,18,NULL,2,NULL,5.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(252,3,84,23,NULL,2,NULL,4.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,480.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(253,3,85,17,NULL,2,NULL,3.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,114.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(254,3,85,22,NULL,5,NULL,2.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,340.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(255,3,85,27,NULL,5,NULL,1.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(256,3,85,2,NULL,5,NULL,6.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,990.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(257,3,85,7,NULL,3,NULL,5.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,1050.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(258,3,86,24,NULL,2,NULL,2.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(259,3,87,1,NULL,5,NULL,1.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,690.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(260,3,87,6,NULL,5,NULL,6.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,900.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(261,3,88,8,NULL,4,NULL,6.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,780.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(262,3,88,13,NULL,5,NULL,5.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(263,3,88,18,NULL,2,NULL,4.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,232.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(264,3,89,15,NULL,5,NULL,5.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,725.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(265,3,89,20,NULL,5,NULL,4.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,620.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(266,3,89,25,NULL,5,NULL,3.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,780.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(267,3,89,30,NULL,4,NULL,2.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,296.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(268,3,90,15,NULL,5,NULL,2.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(269,3,90,20,NULL,5,NULL,1.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,155.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(270,3,91,22,NULL,5,NULL,1.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,170.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(271,3,91,27,NULL,5,NULL,6.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,1080.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(272,3,91,2,NULL,5,NULL,5.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,825.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(273,3,92,29,NULL,3,NULL,6.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,468.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(274,3,92,4,NULL,4,NULL,5.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,1375.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(275,3,92,9,NULL,4,NULL,4.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,460.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(276,3,92,14,NULL,5,NULL,3.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(277,3,93,6,NULL,5,NULL,5.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,750.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(278,3,93,11,NULL,5,NULL,4.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(279,3,93,16,NULL,5,NULL,3.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,330.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(280,3,93,21,NULL,4,NULL,2.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,190.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(281,3,93,26,NULL,5,NULL,1.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(282,3,94,13,NULL,5,NULL,1.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,90.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(283,3,94,18,NULL,2,NULL,6.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,348.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(284,3,94,23,NULL,2,NULL,5.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(285,3,94,28,NULL,2,NULL,4.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,160.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(286,3,95,20,NULL,5,NULL,6.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,930.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(287,3,95,25,NULL,5,NULL,5.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(288,3,95,30,NULL,4,NULL,4.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,592.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(289,3,95,5,NULL,4,NULL,3.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(290,3,95,10,NULL,4,NULL,2.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,140.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(291,3,96,27,NULL,5,NULL,5.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,900.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(292,3,97,4,NULL,4,NULL,4.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,1100.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(293,3,97,9,NULL,4,NULL,3.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,345.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(294,3,98,11,NULL,5,NULL,3.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(295,3,98,16,NULL,5,NULL,2.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,220.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(296,3,98,21,NULL,4,NULL,1.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,95.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(297,3,99,18,NULL,2,NULL,2.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,116.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(298,3,99,23,NULL,2,NULL,1.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,120.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(299,3,99,28,NULL,2,NULL,6.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(300,3,99,3,NULL,4,NULL,5.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,4300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(301,3,100,11,NULL,5,NULL,6.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(302,3,101,18,NULL,2,NULL,5.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(303,3,101,23,NULL,2,NULL,4.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,480.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(304,3,102,25,NULL,5,NULL,4.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1040.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(305,3,102,30,NULL,4,NULL,3.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,444.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(306,3,102,5,NULL,4,NULL,2.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,200.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(307,3,103,2,NULL,5,NULL,3.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,495.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(308,3,103,7,NULL,3,NULL,2.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,420.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(309,3,103,12,NULL,5,NULL,1.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,135.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(310,3,103,17,NULL,2,NULL,6.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,228.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(311,3,104,9,NULL,4,NULL,2.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,230.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(312,3,104,14,NULL,5,NULL,1.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(313,3,104,19,NULL,2,NULL,6.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,288.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(314,3,104,24,NULL,2,NULL,5.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(315,3,104,29,NULL,3,NULL,4.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,312.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(316,3,105,16,NULL,5,NULL,1.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,110.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(317,3,106,23,NULL,2,NULL,6.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(318,3,106,28,NULL,2,NULL,5.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,200.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(319,3,107,30,NULL,4,NULL,5.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,740.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(320,3,107,5,NULL,4,NULL,4.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,400.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(321,3,107,10,NULL,4,NULL,3.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,210.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(322,3,108,9,NULL,4,NULL,5.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,575.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(323,3,108,14,NULL,5,NULL,4.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(324,3,108,19,NULL,2,NULL,3.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,144.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(325,3,109,16,NULL,5,NULL,4.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,440.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(326,3,109,21,NULL,4,NULL,3.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,285.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(327,3,109,26,NULL,5,NULL,2.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,900.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(328,3,109,1,NULL,5,NULL,1.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,690.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(329,3,110,23,NULL,2,NULL,3.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(330,3,110,28,NULL,2,NULL,2.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,80.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(331,3,110,3,NULL,4,NULL,1.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,860.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(332,3,110,8,NULL,4,NULL,6.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,780.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(333,3,110,13,NULL,5,NULL,5.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(334,3,111,30,NULL,4,NULL,2.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,296.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(335,3,112,7,NULL,3,NULL,1.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,210.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(336,3,112,12,NULL,5,NULL,6.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,810.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(337,3,113,14,NULL,5,NULL,6.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,1080.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(338,3,113,19,NULL,2,NULL,5.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(339,3,113,24,NULL,2,NULL,4.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(340,3,114,21,NULL,4,NULL,5.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,475.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(341,3,114,26,NULL,5,NULL,4.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,1800.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(342,3,114,1,NULL,5,NULL,3.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,2070.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(343,3,114,6,NULL,5,NULL,2.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(344,3,115,7,NULL,3,NULL,4.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,840.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(345,3,115,12,NULL,5,NULL,3.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,405.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(346,3,115,17,NULL,2,NULL,2.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,76.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(347,3,115,22,NULL,5,NULL,1.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,170.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(348,3,115,27,NULL,5,NULL,6.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,1080.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(349,3,116,14,NULL,5,NULL,3.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(350,3,117,21,NULL,4,NULL,2.000,NULL,0.000,95.0000,95.0000,75.0000,0.00,NULL,NULL,0.0000,0.00,190.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(351,3,117,26,NULL,5,NULL,1.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(352,3,118,28,NULL,2,NULL,1.000,NULL,0.000,40.0000,40.0000,32.0000,0.00,NULL,NULL,0.0000,0.00,40.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(353,3,118,3,NULL,4,NULL,6.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,5160.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(354,3,118,8,NULL,4,NULL,5.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,650.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(355,3,119,5,NULL,4,NULL,6.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(356,3,119,10,NULL,4,NULL,5.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,350.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(357,3,119,15,NULL,5,NULL,4.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,580.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(358,3,119,20,NULL,5,NULL,3.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,465.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(359,3,120,12,NULL,5,NULL,5.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(360,3,120,17,NULL,2,NULL,4.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,152.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(361,3,120,22,NULL,5,NULL,3.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,510.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(362,3,120,27,NULL,5,NULL,2.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(363,3,120,2,NULL,5,NULL,1.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,165.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(364,3,121,5,NULL,4,NULL,3.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(365,3,121,10,NULL,4,NULL,2.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,140.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(366,3,122,12,NULL,5,NULL,2.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(367,3,122,17,NULL,2,NULL,1.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,38.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(368,3,122,22,NULL,5,NULL,6.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,1020.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(369,3,123,19,NULL,2,NULL,1.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,48.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(370,3,123,24,NULL,2,NULL,6.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,810.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(371,3,123,29,NULL,3,NULL,5.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,390.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(372,3,123,4,NULL,4,NULL,4.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,1100.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(373,3,124,26,NULL,5,NULL,6.000,NULL,0.000,450.0000,450.0000,380.0000,0.00,NULL,NULL,0.0000,0.00,2700.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(374,3,124,1,NULL,5,NULL,5.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,3450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(375,3,124,6,NULL,5,NULL,4.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,600.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(376,3,124,11,NULL,5,NULL,3.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(377,3,124,16,NULL,5,NULL,2.000,NULL,0.000,110.0000,110.0000,90.0000,0.00,NULL,NULL,0.0000,0.00,220.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(378,3,125,3,NULL,4,NULL,5.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,4300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(379,3,126,10,NULL,4,NULL,4.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,280.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(380,3,126,15,NULL,5,NULL,3.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,435.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(381,3,127,17,NULL,2,NULL,3.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,114.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(382,3,127,22,NULL,5,NULL,2.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,340.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(383,3,127,27,NULL,5,NULL,1.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(384,3,128,24,NULL,2,NULL,2.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(385,3,128,29,NULL,3,NULL,1.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,78.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(386,3,128,4,NULL,4,NULL,6.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,1650.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(387,3,128,9,NULL,4,NULL,5.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,575.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(388,3,129,3,NULL,4,NULL,2.000,NULL,0.000,860.0000,860.0000,780.0000,0.00,NULL,NULL,0.0000,0.00,1720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(389,3,129,8,NULL,4,NULL,1.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,130.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(390,3,129,13,NULL,5,NULL,6.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(391,3,129,18,NULL,2,NULL,5.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(392,3,130,10,NULL,4,NULL,1.000,NULL,0.000,70.0000,70.0000,55.0000,0.00,NULL,NULL,0.0000,0.00,70.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(393,3,130,15,NULL,5,NULL,6.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,870.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(394,3,130,20,NULL,5,NULL,5.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,775.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(395,3,130,25,NULL,5,NULL,4.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1040.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(396,3,130,30,NULL,4,NULL,3.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,444.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(397,3,131,17,NULL,2,NULL,6.000,NULL,0.000,38.0000,38.0000,28.0000,0.00,NULL,NULL,0.0000,0.00,228.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(398,3,132,24,NULL,2,NULL,5.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,675.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(399,3,132,29,NULL,3,NULL,4.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,312.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(400,3,133,1,NULL,5,NULL,4.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,2760.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(401,3,133,6,NULL,5,NULL,3.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(402,3,133,11,NULL,5,NULL,2.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,120.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(403,3,134,8,NULL,4,NULL,3.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,390.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(404,3,134,13,NULL,5,NULL,2.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(405,3,134,18,NULL,2,NULL,1.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,58.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(406,3,134,23,NULL,2,NULL,6.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,720.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(407,3,135,15,NULL,5,NULL,2.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,290.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(408,3,135,20,NULL,5,NULL,1.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,155.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(409,3,135,25,NULL,5,NULL,6.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1560.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(410,3,135,30,NULL,4,NULL,5.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,740.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(411,3,135,5,NULL,4,NULL,4.000,NULL,0.000,100.0000,100.0000,85.0000,0.00,NULL,NULL,0.0000,0.00,400.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(412,3,136,1,NULL,5,NULL,1.000,NULL,0.000,690.0000,690.0000,620.0000,0.00,NULL,NULL,0.0000,0.00,690.00,NULL,1,1.000,NULL,'2026-09-12 03:40:41'),(413,3,137,8,NULL,4,NULL,6.000,NULL,0.000,130.0000,130.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,780.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(414,3,137,13,NULL,5,NULL,5.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,450.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(415,3,138,15,NULL,5,NULL,5.000,NULL,0.000,145.0000,145.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,725.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(416,3,138,20,NULL,5,NULL,4.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,620.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(417,3,138,25,NULL,5,NULL,3.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,780.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(418,3,139,22,NULL,5,NULL,4.000,NULL,0.000,170.0000,170.0000,140.0000,0.00,NULL,NULL,0.0000,0.00,680.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(419,3,139,27,NULL,5,NULL,3.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,540.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(420,3,139,2,NULL,5,NULL,2.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,330.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(421,3,139,7,NULL,3,NULL,1.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,210.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(422,3,140,29,NULL,3,NULL,3.000,NULL,0.000,78.0000,78.0000,60.0000,0.00,NULL,NULL,0.0000,0.00,234.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(423,3,140,4,NULL,4,NULL,2.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,550.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(424,3,140,9,NULL,4,NULL,1.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,115.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(425,3,140,14,NULL,5,NULL,6.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,1080.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(426,3,140,19,NULL,2,NULL,5.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,240.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(427,3,141,6,NULL,5,NULL,2.000,NULL,0.000,150.0000,150.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(428,3,142,13,NULL,5,NULL,1.000,NULL,0.000,90.0000,90.0000,70.0000,0.00,NULL,NULL,0.0000,0.00,90.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(429,3,142,18,NULL,2,NULL,6.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,348.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(430,3,143,20,NULL,5,NULL,6.000,NULL,0.000,155.0000,155.0000,130.0000,0.00,NULL,NULL,0.0000,0.00,930.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(431,3,143,25,NULL,5,NULL,5.000,NULL,0.000,260.0000,260.0000,220.0000,0.00,NULL,NULL,0.0000,0.00,1300.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(432,3,143,30,NULL,4,NULL,4.000,NULL,0.000,148.0000,148.0000,120.0000,0.00,NULL,NULL,0.0000,0.00,592.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(433,3,144,27,NULL,5,NULL,5.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,900.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(434,3,144,2,NULL,5,NULL,4.000,NULL,0.000,165.0000,165.0000,145.0000,0.00,NULL,NULL,0.0000,0.00,660.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(435,3,144,7,NULL,3,NULL,3.000,NULL,0.000,210.0000,210.0000,180.0000,0.00,NULL,NULL,0.0000,0.00,630.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(436,3,144,12,NULL,5,NULL,2.000,NULL,0.000,135.0000,135.0000,110.0000,0.00,NULL,NULL,0.0000,0.00,270.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(437,3,145,4,NULL,4,NULL,4.000,NULL,0.000,275.0000,275.0000,240.0000,0.00,NULL,NULL,0.0000,0.00,1100.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(438,3,145,9,NULL,4,NULL,3.000,NULL,0.000,115.0000,115.0000,95.0000,0.00,NULL,NULL,0.0000,0.00,345.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(439,3,145,14,NULL,5,NULL,2.000,NULL,0.000,180.0000,180.0000,150.0000,0.00,NULL,NULL,0.0000,0.00,360.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(440,3,145,19,NULL,2,NULL,1.000,NULL,0.000,48.0000,48.0000,35.0000,0.00,NULL,NULL,0.0000,0.00,48.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(441,3,145,24,NULL,2,NULL,6.000,NULL,0.000,135.0000,135.0000,115.0000,0.00,NULL,NULL,0.0000,0.00,810.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(442,3,146,11,NULL,5,NULL,3.000,NULL,0.000,60.0000,60.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,180.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(443,3,147,18,NULL,2,NULL,2.000,NULL,0.000,58.0000,58.0000,45.0000,0.00,NULL,NULL,0.0000,0.00,116.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41'),(444,3,147,23,NULL,2,NULL,1.000,NULL,0.000,120.0000,120.0000,105.0000,0.00,NULL,NULL,0.0000,0.00,120.00,NULL,0,0.000,NULL,'2026-09-12 03:40:41');
/*!40000 ALTER TABLE `sale_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales`
--

DROP TABLE IF EXISTS `sales`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `register_session_id` bigint unsigned NOT NULL,
  `cashier_id` bigint unsigned NOT NULL,
  `customer_id` bigint unsigned DEFAULT NULL,
  `sale_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sale_date` date NOT NULL,
  `currency_code` varchar(3) COLLATE utf8mb4_unicode_ci DEFAULT 'USD',
  `currency_rate` decimal(15,6) DEFAULT '1.000000',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'completed',
  `payment_status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'paid',
  `subtotal` decimal(12,2) DEFAULT '0.00',
  `total_discount` decimal(12,2) DEFAULT '0.00',
  `total_tax` decimal(12,2) DEFAULT '0.00',
  `total` decimal(12,2) DEFAULT '0.00',
  `paid_amount` decimal(12,2) DEFAULT '0.00',
  `due_amount` decimal(12,2) DEFAULT '0.00',
  `change_amount` decimal(12,2) DEFAULT '0.00',
  `total_items_count` int DEFAULT '0',
  `total_weight` decimal(15,3) DEFAULT '0.000',
  `held_at` timestamp NULL DEFAULT NULL,
  `held_by` bigint unsigned DEFAULT NULL,
  `hold_reason` text COLLATE utf8mb4_unicode_ci,
  `channel` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'pos',
  `original_sale_id` bigint unsigned DEFAULT NULL,
  `return_allowed_until` timestamp NULL DEFAULT NULL,
  `device_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sales_company_id_branch_id_sale_no_unique` (`company_id`,`branch_id`,`sale_no`),
  KEY `sales_branch_id_foreign` (`branch_id`),
  KEY `sales_warehouse_id_foreign` (`warehouse_id`),
  KEY `sales_register_session_id_foreign` (`register_session_id`),
  KEY `sales_held_by_foreign` (`held_by`),
  KEY `sales_original_sale_id_foreign` (`original_sale_id`),
  KEY `sales_created_by_foreign` (`created_by`),
  KEY `idx_sales_lookup` (`company_id`,`branch_id`,`sale_no`,`sale_date`,`customer_id`,`cashier_id`,`status`),
  KEY `idx_sales_company_branch_date` (`company_id`,`branch_id`,`sale_date`),
  KEY `idx_sales_date` (`sale_date`),
  KEY `idx_sales_status` (`company_id`,`status`),
  KEY `idx_sales_customer` (`customer_id`),
  KEY `idx_sales_cashier` (`cashier_id`),
  CONSTRAINT `sales_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_cashier_id_foreign` FOREIGN KEY (`cashier_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_held_by_foreign` FOREIGN KEY (`held_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_original_sale_id_foreign` FOREIGN KEY (`original_sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_register_session_id_foreign` FOREIGN KEY (`register_session_id`) REFERENCES `cash_register_sessions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_channel_check` CHECK ((`channel` in (_utf8mb4'pos',_utf8mb4'online',_utf8mb4'phone',_utf8mb4'delivery'))),
  CONSTRAINT `sales_due_amount_check` CHECK ((`due_amount` >= 0)),
  CONSTRAINT `sales_payment_status_check` CHECK ((`payment_status` in (_utf8mb4'paid',_utf8mb4'partial',_utf8mb4'unpaid',_utf8mb4'overpaid'))),
  CONSTRAINT `sales_status_check` CHECK ((`status` in (_utf8mb4'completed',_utf8mb4'hold',_utf8mb4'cancelled',_utf8mb4'returned')))
) ENGINE=InnoDB AUTO_INCREMENT=148 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales`
--

LOCK TABLES `sales` WRITE;
/*!40000 ALTER TABLE `sales` DISABLE KEYS */;
INSERT INTO `sales` VALUES (1,3,6,2,2,8,15,'S-20260814-0001','2026-08-14','USD',1.000000,'completed','paid',2303.00,0.00,0.00,2303.00,2303.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-14 03:00:00','2026-09-12 03:40:41',NULL),(2,3,5,1,1,9,3,'S-20260814-0002','2026-08-14','USD',1.000000,'completed','paid',1510.00,0.00,0.00,1510.00,1510.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-08-14 05:17:00','2026-09-12 03:40:41',NULL),(3,3,6,2,2,10,6,'S-20260814-0003','2026-08-14','USD',1.000000,'completed','paid',5974.00,0.00,0.00,5974.00,5974.00,0.00,0.00,16,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-08-14 07:34:00','2026-09-12 03:40:41',NULL),(4,3,5,1,1,11,NULL,'S-20260814-0004','2026-08-14','USD',1.000000,'completed','paid',465.00,0.00,0.00,465.00,465.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-08-14 09:51:00','2026-09-12 03:40:41',NULL),(5,3,6,2,2,12,12,'S-20260814-0005','2026-08-14','USD',1.000000,'completed','paid',525.00,0.00,0.00,525.00,525.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-08-14 11:08:00','2026-09-12 03:40:41',NULL),(6,3,5,1,1,7,NULL,'S-20260815-0006','2026-08-15','USD',1.000000,'completed','paid',2498.00,0.00,0.00,2498.00,2498.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-15 03:00:00','2026-09-12 03:40:41',NULL),(7,3,6,2,2,8,2,'S-20260815-0007','2026-08-15','USD',1.000000,'completed','paid',1100.00,0.00,0.00,1100.00,1100.00,0.00,0.00,4,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-15 05:17:00','2026-09-12 03:40:41',NULL),(8,3,5,1,1,9,5,'S-20260815-0008','2026-08-15','USD',1.000000,'completed','paid',400.00,0.00,0.00,400.00,400.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-08-15 07:34:00','2026-09-12 03:40:41',NULL),(9,3,6,2,2,10,8,'S-20260815-0009','2026-08-15','USD',1.000000,'completed','paid',476.00,0.00,0.00,476.00,476.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-08-15 09:51:00','2026-09-12 03:40:41',NULL),(10,3,6,2,2,6,13,'S-20260816-0010','2026-08-16','USD',1.000000,'completed','partial',1484.00,0.00,0.00,1484.00,742.00,742.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-08-16 03:00:00','2026-09-12 03:40:41',NULL),(11,3,5,1,1,7,NULL,'S-20260816-0011','2026-08-16','USD',1.000000,'completed','paid',1050.00,0.00,0.00,1050.00,1050.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-16 05:17:00','2026-09-12 03:40:41',NULL),(12,3,6,2,2,8,4,'S-20260816-0012','2026-08-16','USD',1.000000,'completed','paid',1373.00,0.00,0.00,1373.00,1373.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-16 07:34:00','2026-09-12 03:40:41',NULL),(13,3,5,1,1,5,12,'S-20260817-0013','2026-08-17','USD',1.000000,'completed','paid',2080.00,0.00,0.00,2080.00,2080.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-08-17 03:00:00','2026-09-12 03:40:41',NULL),(14,3,6,2,2,6,15,'S-20260817-0014','2026-08-17','USD',1.000000,'completed','partial',2161.00,0.00,0.00,2161.00,1080.50,1080.50,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-08-17 05:17:00','2026-09-12 03:40:41',NULL),(15,3,5,1,1,7,NULL,'S-20260817-0015','2026-08-17','USD',1.000000,'completed','paid',210.00,0.00,0.00,210.00,210.00,0.00,0.00,1,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-17 07:34:00','2026-09-12 03:40:41',NULL),(16,3,6,2,2,8,6,'S-20260817-0016','2026-08-17','USD',1.000000,'completed','paid',1320.00,0.00,0.00,1320.00,1320.00,0.00,0.00,11,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-17 09:51:00','2026-09-12 03:40:41',NULL),(17,3,5,1,1,9,9,'S-20260817-0017','2026-08-17','USD',1.000000,'completed','paid',4345.00,0.00,0.00,4345.00,4345.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-08-17 11:08:00','2026-09-12 03:40:41',NULL),(18,3,6,2,2,4,11,'S-20260818-0018','2026-08-18','USD',1.000000,'completed','paid',190.00,0.00,0.00,190.00,190.00,0.00,0.00,2,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-08-18 03:00:00','2026-09-12 03:40:41',NULL),(19,3,5,1,1,5,14,'S-20260818-0019','2026-08-18','USD',1.000000,'completed','paid',5200.00,0.00,0.00,5200.00,5200.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-08-18 05:17:00','2026-09-12 03:40:41',NULL),(20,3,6,2,2,6,2,'S-20260818-0020','2026-08-18','USD',1.000000,'completed','partial',1530.00,0.00,0.00,1530.00,765.00,765.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-08-18 07:34:00','2026-09-12 03:40:41',NULL),(21,3,5,1,1,7,NULL,'S-20260818-0021','2026-08-18','USD',1.000000,'completed','paid',1697.00,0.00,0.00,1697.00,1697.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-18 09:51:00','2026-09-12 03:40:41',NULL),(22,3,5,1,1,3,NULL,'S-20260819-0022','2026-08-19','USD',1.000000,'completed','paid',1248.00,0.00,0.00,1248.00,1248.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-08-19 03:00:00','2026-09-12 03:40:41',NULL),(23,3,6,2,2,4,13,'S-20260819-0023','2026-08-19','USD',1.000000,'completed','paid',6930.00,0.00,0.00,6930.00,6930.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-08-19 05:17:00','2026-09-12 03:40:41',NULL),(24,3,5,1,1,5,1,'S-20260819-0024','2026-08-19','USD',1.000000,'completed','paid',5326.00,0.00,0.00,5326.00,5326.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-08-19 07:34:00','2026-09-12 03:40:41',NULL),(25,3,6,2,2,14,9,'S-20260820-0025','2026-08-20','USD',1.000000,'completed','paid',2713.00,0.00,0.00,2713.00,2713.00,0.00,0.00,20,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-08-20 03:00:00','2026-09-12 03:40:41',NULL),(26,3,5,1,1,3,NULL,'S-20260820-0026','2026-08-20','USD',1.000000,'completed','paid',675.00,0.00,0.00,675.00,675.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-08-20 05:17:00','2026-09-12 03:40:41',NULL),(27,3,6,2,2,4,15,'S-20260820-0027','2026-08-20','USD',1.000000,'completed','paid',3210.00,0.00,0.00,3210.00,3210.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-08-20 07:34:00','2026-09-12 03:40:41',NULL),(28,3,5,1,1,5,3,'S-20260820-0028','2026-08-20','USD',1.000000,'completed','paid',628.00,0.00,0.00,628.00,628.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-08-20 09:51:00','2026-09-12 03:40:41',NULL),(29,3,6,2,2,6,6,'S-20260820-0029','2026-08-20','USD',1.000000,'completed','partial',2745.00,0.00,0.00,2745.00,1372.50,1372.50,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-08-20 11:08:00','2026-09-12 03:40:41',NULL),(30,3,5,1,1,13,8,'S-20260821-0030','2026-08-21','USD',1.000000,'completed','paid',1345.00,0.00,0.00,1345.00,1345.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-08-21 03:00:00','2026-09-12 03:40:41',NULL),(31,3,6,2,2,14,11,'S-20260821-0031','2026-08-21','USD',1.000000,'completed','paid',1550.00,0.00,0.00,1550.00,1550.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-08-21 05:17:00','2026-09-12 03:40:41',NULL),(32,3,5,1,1,3,NULL,'S-20260821-0032','2026-08-21','USD',1.000000,'completed','paid',1979.00,0.00,0.00,1979.00,1979.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-08-21 07:34:00','2026-09-12 03:40:41',NULL),(33,3,6,2,2,4,2,'S-20260821-0033','2026-08-21','USD',1.000000,'completed','paid',3295.00,0.00,0.00,3295.00,3295.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-08-21 09:51:00','2026-09-12 03:40:41',NULL),(34,3,6,2,2,12,7,'S-20260822-0034','2026-08-22','USD',1.000000,'completed','paid',814.00,0.00,0.00,814.00,814.00,0.00,0.00,10,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-08-22 03:00:00','2026-09-12 03:40:41',NULL),(35,3,5,1,1,13,10,'S-20260822-0035','2026-08-22','USD',1.000000,'completed','paid',2083.00,0.00,0.00,2083.00,2083.00,0.00,0.00,17,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-08-22 05:17:00','2026-09-12 03:40:41',NULL),(36,3,6,2,2,14,13,'S-20260822-0036','2026-08-22','USD',1.000000,'completed','paid',360.00,0.00,0.00,360.00,360.00,0.00,0.00,2,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-08-22 07:34:00','2026-09-12 03:40:41',NULL),(37,3,5,1,1,11,NULL,'S-20260823-0037','2026-08-23','USD',1.000000,'completed','paid',180.00,0.00,0.00,180.00,180.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-08-23 03:00:00','2026-09-12 03:40:41',NULL),(38,3,6,2,2,12,9,'S-20260823-0038','2026-08-23','USD',1.000000,'completed','paid',236.00,0.00,0.00,236.00,236.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-08-23 05:17:00','2026-09-12 03:40:41',NULL),(39,3,5,1,1,13,12,'S-20260823-0039','2026-08-23','USD',1.000000,'completed','paid',1648.00,0.00,0.00,1648.00,1648.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-08-23 07:34:00','2026-09-12 03:40:41',NULL),(40,3,6,2,2,14,15,'S-20260823-0040','2026-08-23','USD',1.000000,'completed','paid',2694.00,0.00,0.00,2694.00,2694.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-08-23 09:51:00','2026-09-12 03:40:41',NULL),(41,3,5,1,1,3,NULL,'S-20260823-0041','2026-08-23','USD',1.000000,'completed','paid',1787.00,0.00,0.00,1787.00,1787.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-08-23 11:08:00','2026-09-12 03:40:41',NULL),(42,3,6,2,2,10,5,'S-20260824-0042','2026-08-24','USD',1.000000,'completed','paid',698.00,0.00,0.00,698.00,698.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-08-24 03:00:00','2026-09-12 03:40:41',NULL),(43,3,5,1,1,11,NULL,'S-20260824-0043','2026-08-24','USD',1.000000,'completed','paid',5690.00,0.00,0.00,5690.00,5690.00,0.00,0.00,16,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-08-24 05:17:00','2026-09-12 03:40:41',NULL),(44,3,6,2,2,12,11,'S-20260824-0044','2026-08-24','USD',1.000000,'completed','paid',4930.00,0.00,0.00,4930.00,4930.00,0.00,0.00,20,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-08-24 07:34:00','2026-09-12 03:40:41',NULL),(45,3,5,1,1,13,14,'S-20260824-0045','2026-08-24','USD',1.000000,'completed','paid',740.00,0.00,0.00,740.00,740.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-08-24 09:51:00','2026-09-12 03:40:41',NULL),(46,3,5,1,1,9,4,'S-20260825-0046','2026-08-25','USD',1.000000,'completed','partial',2430.00,0.00,0.00,2430.00,1215.00,1215.00,0.00,19,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-08-25 03:00:00','2026-09-12 03:40:41',NULL),(47,3,6,2,2,10,7,'S-20260825-0047','2026-08-25','USD',1.000000,'completed','paid',1080.00,0.00,0.00,1080.00,1080.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-08-25 05:17:00','2026-09-12 03:40:41',NULL),(48,3,5,1,1,11,NULL,'S-20260825-0048','2026-08-25','USD',1.000000,'completed','paid',2275.00,0.00,0.00,2275.00,2275.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-08-25 07:34:00','2026-09-12 03:40:41',NULL),(49,3,6,2,2,8,3,'S-20260826-0049','2026-08-26','USD',1.000000,'completed','paid',950.00,0.00,0.00,950.00,950.00,0.00,0.00,11,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-26 03:00:00','2026-09-12 03:40:41',NULL),(50,3,5,1,1,9,6,'S-20260826-0050','2026-08-26','USD',1.000000,'completed','partial',1337.00,0.00,0.00,1337.00,668.50,668.50,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-08-26 05:17:00','2026-09-12 03:40:41',NULL),(51,3,6,2,2,10,9,'S-20260826-0051','2026-08-26','USD',1.000000,'completed','paid',1028.00,0.00,0.00,1028.00,1028.00,0.00,0.00,10,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-08-26 07:34:00','2026-09-12 03:40:41',NULL),(52,3,5,1,1,11,NULL,'S-20260826-0052','2026-08-26','USD',1.000000,'completed','paid',3790.00,0.00,0.00,3790.00,3790.00,0.00,0.00,17,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-08-26 09:51:00','2026-09-12 03:40:41',NULL),(53,3,6,2,2,12,15,'S-20260826-0053','2026-08-26','USD',1.000000,'completed','paid',1720.00,0.00,0.00,1720.00,1720.00,0.00,0.00,2,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-08-26 11:08:00','2026-09-12 03:40:41',NULL),(54,3,5,1,1,7,NULL,'S-20260827-0054','2026-08-27','USD',1.000000,'completed','paid',5206.00,0.00,0.00,5206.00,5206.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-27 03:00:00','2026-09-12 03:40:41',NULL),(55,3,6,2,2,8,5,'S-20260827-0055','2026-08-27','USD',1.000000,'completed','paid',2173.00,0.00,0.00,2173.00,2173.00,0.00,0.00,16,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-27 05:17:00','2026-09-12 03:40:41',NULL),(56,3,5,1,1,9,8,'S-20260827-0056','2026-08-27','USD',1.000000,'completed','partial',114.00,0.00,0.00,114.00,57.00,57.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-08-27 07:34:00','2026-09-12 03:40:41',NULL),(57,3,6,2,2,10,11,'S-20260827-0057','2026-08-27','USD',1.000000,'completed','paid',348.00,0.00,0.00,348.00,348.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-08-27 09:51:00','2026-09-12 03:40:41',NULL),(58,3,6,2,2,6,1,'S-20260828-0058','2026-08-28','USD',1.000000,'completed','paid',2760.00,0.00,0.00,2760.00,2760.00,0.00,0.00,4,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-08-28 03:00:00','2026-09-12 03:40:41',NULL),(59,3,5,1,1,7,NULL,'S-20260828-0059','2026-08-28','USD',1.000000,'completed','paid',570.00,0.00,0.00,570.00,570.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-28 05:17:00','2026-09-12 03:40:41',NULL),(60,3,6,2,2,8,7,'S-20260828-0060','2026-08-28','USD',1.000000,'completed','paid',2005.00,0.00,0.00,2005.00,2005.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-28 07:34:00','2026-09-12 03:40:41',NULL),(61,3,5,1,1,5,15,'S-20260829-0061','2026-08-29','USD',1.000000,'completed','paid',899.00,0.00,0.00,899.00,899.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-08-29 03:00:00','2026-09-12 03:40:41',NULL),(62,3,6,2,2,6,3,'S-20260829-0062','2026-08-29','USD',1.000000,'completed','paid',1495.00,0.00,0.00,1495.00,1495.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-08-29 05:17:00','2026-09-12 03:40:41',NULL),(63,3,5,1,1,7,NULL,'S-20260829-0063','2026-08-29','USD',1.000000,'completed','paid',3778.00,0.00,0.00,3778.00,3778.00,0.00,0.00,19,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-29 07:34:00','2026-09-12 03:40:41',NULL),(64,3,6,2,2,8,9,'S-20260829-0064','2026-08-29','USD',1.000000,'completed','paid',930.00,0.00,0.00,930.00,930.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-08-29 09:51:00','2026-09-12 03:40:41',NULL),(65,3,5,1,1,9,12,'S-20260829-0065','2026-08-29','USD',1.000000,'completed','partial',1560.00,0.00,0.00,1560.00,780.00,780.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-08-29 11:08:00','2026-09-12 03:40:41',NULL),(66,3,6,2,2,4,14,'S-20260830-0066','2026-08-30','USD',1.000000,'completed','paid',2612.00,0.00,0.00,2612.00,2612.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-08-30 03:00:00','2026-09-12 03:40:41',NULL),(67,3,5,1,1,5,2,'S-20260830-0067','2026-08-30','USD',1.000000,'completed','paid',275.00,0.00,0.00,275.00,275.00,0.00,0.00,1,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-08-30 05:17:00','2026-09-12 03:40:41',NULL),(68,3,6,2,2,6,5,'S-20260830-0068','2026-08-30','USD',1.000000,'completed','paid',910.00,0.00,0.00,910.00,910.00,0.00,0.00,11,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-08-30 07:34:00','2026-09-12 03:40:41',NULL),(69,3,5,1,1,7,NULL,'S-20260830-0069','2026-08-30','USD',1.000000,'completed','paid',890.00,0.00,0.00,890.00,890.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-08-30 09:51:00','2026-09-12 03:40:41',NULL),(70,3,5,1,1,3,NULL,'S-20260831-0070','2026-08-31','USD',1.000000,'completed','paid',1148.00,0.00,0.00,1148.00,1148.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-08-31 03:00:00','2026-09-12 03:40:41',NULL),(71,3,6,2,2,4,1,'S-20260831-0071','2026-08-31','USD',1.000000,'completed','paid',2580.00,0.00,0.00,2580.00,2580.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-08-31 05:17:00','2026-09-12 03:40:41',NULL),(72,3,5,1,1,5,4,'S-20260831-0072','2026-08-31','USD',1.000000,'completed','paid',1709.00,0.00,0.00,1709.00,1709.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-08-31 07:34:00','2026-09-12 03:40:41',NULL),(73,3,6,2,2,14,12,'S-20260901-0073','2026-09-01','USD',1.000000,'completed','paid',4750.00,0.00,0.00,4750.00,4750.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-09-01 03:00:00','2026-09-12 03:40:41',NULL),(74,3,5,1,1,3,NULL,'S-20260901-0074','2026-09-01','USD',1.000000,'completed','paid',1795.00,0.00,0.00,1795.00,1795.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-09-01 05:17:00','2026-09-12 03:40:41',NULL),(75,3,6,2,2,4,3,'S-20260901-0075','2026-09-01','USD',1.000000,'completed','paid',840.00,0.00,0.00,840.00,840.00,0.00,0.00,4,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-09-01 07:34:00','2026-09-12 03:40:41',NULL),(76,3,5,1,1,5,6,'S-20260901-0076','2026-09-01','USD',1.000000,'completed','paid',636.00,0.00,0.00,636.00,636.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-09-01 09:51:00','2026-09-12 03:40:41',NULL),(77,3,6,2,2,6,9,'S-20260901-0077','2026-09-01','USD',1.000000,'completed','paid',4780.00,0.00,0.00,4780.00,4780.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-09-01 11:08:00','2026-09-12 03:40:41',NULL),(78,3,5,1,1,13,11,'S-20260902-0078','2026-09-02','USD',1.000000,'completed','paid',475.00,0.00,0.00,475.00,475.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-02 03:00:00','2026-09-12 03:40:41',NULL),(79,3,6,2,2,14,14,'S-20260902-0079','2026-09-02','USD',1.000000,'completed','paid',2740.00,0.00,0.00,2740.00,2740.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-09-02 05:17:00','2026-09-12 03:40:41',NULL),(80,3,5,1,1,3,NULL,'S-20260902-0080','2026-09-02','USD',1.000000,'completed','paid',585.00,0.00,0.00,585.00,585.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-09-02 07:34:00','2026-09-12 03:40:41',NULL),(81,3,6,2,2,4,5,'S-20260902-0081','2026-09-02','USD',1.000000,'completed','paid',2228.00,0.00,0.00,2228.00,2228.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-09-02 09:51:00','2026-09-12 03:40:41',NULL),(82,3,6,2,2,12,10,'S-20260903-0082','2026-09-03','USD',1.000000,'completed','partial',753.00,0.00,0.00,753.00,376.50,376.50,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-03 03:00:00','2026-09-12 03:40:41',NULL),(83,3,5,1,1,13,13,'S-20260903-0083','2026-09-03','USD',1.000000,'completed','paid',3240.00,0.00,0.00,3240.00,3240.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-03 05:17:00','2026-09-12 03:40:41',NULL),(84,3,6,2,2,14,1,'S-20260903-0084','2026-09-03','USD',1.000000,'completed','paid',3160.00,0.00,0.00,3160.00,3160.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-09-03 07:34:00','2026-09-12 03:40:41',NULL),(85,3,5,1,1,11,NULL,'S-20260904-0085','2026-09-04','USD',1.000000,'completed','paid',2674.00,0.00,0.00,2674.00,2674.00,0.00,0.00,17,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-04 03:00:00','2026-09-12 03:40:41',NULL),(86,3,6,2,2,12,12,'S-20260904-0086','2026-09-04','USD',1.000000,'completed','partial',270.00,0.00,0.00,270.00,135.00,135.00,0.00,2,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-04 05:17:00','2026-09-12 03:40:41',NULL),(87,3,5,1,1,13,15,'S-20260904-0087','2026-09-04','USD',1.000000,'completed','paid',1590.00,0.00,0.00,1590.00,1590.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-04 07:34:00','2026-09-12 03:40:41',NULL),(88,3,6,2,2,14,3,'S-20260904-0088','2026-09-04','USD',1.000000,'completed','paid',1462.00,0.00,0.00,1462.00,1462.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-09-04 09:51:00','2026-09-12 03:40:41',NULL),(89,3,5,1,1,3,NULL,'S-20260904-0089','2026-09-04','USD',1.000000,'completed','paid',2421.00,0.00,0.00,2421.00,2421.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-09-04 11:08:00','2026-09-12 03:40:41',NULL),(90,3,6,2,2,10,8,'S-20260905-0090','2026-09-05','USD',1.000000,'completed','paid',445.00,0.00,0.00,445.00,445.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-05 03:00:00','2026-09-12 03:40:41',NULL),(91,3,5,1,1,11,NULL,'S-20260905-0091','2026-09-05','USD',1.000000,'completed','paid',2075.00,0.00,0.00,2075.00,2075.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-05 05:17:00','2026-09-12 03:40:41',NULL),(92,3,6,2,2,12,14,'S-20260905-0092','2026-09-05','USD',1.000000,'completed','partial',2843.00,0.00,0.00,2843.00,1421.50,1421.50,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-05 07:34:00','2026-09-12 03:40:41',NULL),(93,3,5,1,1,13,2,'S-20260905-0093','2026-09-05','USD',1.000000,'completed','paid',1960.00,0.00,0.00,1960.00,1960.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-05 09:51:00','2026-09-12 03:40:41',NULL),(94,3,5,1,1,9,7,'S-20260906-0094','2026-09-06','USD',1.000000,'completed','paid',1198.00,0.00,0.00,1198.00,1198.00,0.00,0.00,16,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-09-06 03:00:00','2026-09-12 03:40:41',NULL),(95,3,6,2,2,10,10,'S-20260906-0095','2026-09-06','USD',1.000000,'completed','paid',3262.00,0.00,0.00,3262.00,3262.00,0.00,0.00,20,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-06 05:17:00','2026-09-12 03:40:41',NULL),(96,3,5,1,1,11,NULL,'S-20260906-0096','2026-09-06','USD',1.000000,'completed','paid',900.00,0.00,0.00,900.00,900.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-06 07:34:00','2026-09-12 03:40:41',NULL),(97,3,6,2,2,12,1,'S-20260906-0097','2026-09-06','USD',1.000000,'completed','partial',1445.00,0.00,0.00,1445.00,722.50,722.50,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-06 09:51:00','2026-09-12 03:40:41',NULL),(98,3,5,1,1,13,4,'S-20260906-0098','2026-09-06','USD',1.000000,'completed','paid',495.00,0.00,0.00,495.00,495.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-06 11:08:00','2026-09-12 03:40:41',NULL),(99,3,6,2,2,14,7,'S-20260906-0099','2026-09-06','USD',1.000000,'completed','paid',4776.00,0.00,0.00,4776.00,4776.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-09-06 13:25:00','2026-09-12 03:40:41',NULL),(100,3,6,2,2,8,6,'S-20260907-0100','2026-09-07','USD',1.000000,'completed','paid',360.00,0.00,0.00,360.00,360.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-09-07 03:00:00','2026-09-12 03:40:41',NULL),(101,3,5,1,1,9,9,'S-20260907-0101','2026-09-07','USD',1.000000,'completed','paid',770.00,0.00,0.00,770.00,770.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-09-07 05:17:00','2026-09-12 03:40:41',NULL),(102,3,6,2,2,10,12,'S-20260907-0102','2026-09-07','USD',1.000000,'completed','paid',1684.00,0.00,0.00,1684.00,1684.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-07 07:34:00','2026-09-12 03:40:41',NULL),(103,3,5,1,1,11,NULL,'S-20260907-0103','2026-09-07','USD',1.000000,'completed','paid',1278.00,0.00,0.00,1278.00,1278.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-07 09:51:00','2026-09-12 03:40:41',NULL),(104,3,6,2,2,12,3,'S-20260907-0104','2026-09-07','USD',1.000000,'completed','partial',1685.00,0.00,0.00,1685.00,842.50,842.50,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-07 11:08:00','2026-09-12 03:40:41',NULL),(105,3,5,1,1,13,6,'S-20260907-0105','2026-09-07','USD',1.000000,'completed','paid',110.00,0.00,0.00,110.00,110.00,0.00,0.00,1,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-07 13:25:00','2026-09-12 03:40:41',NULL),(106,3,6,2,2,14,9,'S-20260907-0106','2026-09-07','USD',1.000000,'completed','paid',920.00,0.00,0.00,920.00,920.00,0.00,0.00,11,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-09-07 03:42:00','2026-09-12 03:40:41',NULL),(107,3,5,1,1,3,NULL,'S-20260907-0107','2026-09-07','USD',1.000000,'completed','paid',1350.00,0.00,0.00,1350.00,1350.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-09-07 05:59:00','2026-09-12 03:40:41',NULL),(108,3,5,1,1,7,NULL,'S-20260908-0108','2026-09-08','USD',1.000000,'completed','paid',1439.00,0.00,0.00,1439.00,1439.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-09-08 03:00:00','2026-09-12 03:40:41',NULL),(109,3,6,2,2,8,8,'S-20260908-0109','2026-09-08','USD',1.000000,'completed','paid',2315.00,0.00,0.00,2315.00,2315.00,0.00,0.00,10,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-09-08 05:17:00','2026-09-12 03:40:41',NULL),(110,3,5,1,1,9,11,'S-20260908-0110','2026-09-08','USD',1.000000,'completed','paid',2530.00,0.00,0.00,2530.00,2530.00,0.00,0.00,17,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-09-08 07:34:00','2026-09-12 03:40:41',NULL),(111,3,6,2,2,10,14,'S-20260908-0111','2026-09-08','USD',1.000000,'completed','paid',296.00,0.00,0.00,296.00,296.00,0.00,0.00,2,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-08 09:51:00','2026-09-12 03:40:41',NULL),(112,3,5,1,1,11,NULL,'S-20260908-0112','2026-09-08','USD',1.000000,'completed','paid',1020.00,0.00,0.00,1020.00,1020.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-08 11:08:00','2026-09-12 03:40:41',NULL),(113,3,6,2,2,12,5,'S-20260908-0113','2026-09-08','USD',1.000000,'completed','partial',1860.00,0.00,0.00,1860.00,930.00,930.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-08 13:25:00','2026-09-12 03:40:41',NULL),(114,3,5,1,1,13,8,'S-20260908-0114','2026-09-08','USD',1.000000,'completed','paid',4645.00,0.00,0.00,4645.00,4645.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-08 03:42:00','2026-09-12 03:40:41',NULL),(115,3,6,2,2,6,4,'S-20260909-0115','2026-09-09','USD',1.000000,'completed','paid',2571.00,0.00,0.00,2571.00,2571.00,0.00,0.00,16,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-09-09 03:00:00','2026-09-12 03:40:41',NULL),(116,3,5,1,1,7,NULL,'S-20260909-0116','2026-09-09','USD',1.000000,'completed','paid',540.00,0.00,0.00,540.00,540.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-09-09 05:17:00','2026-09-12 03:40:41',NULL),(117,3,6,2,2,8,10,'S-20260909-0117','2026-09-09','USD',1.000000,'completed','paid',640.00,0.00,0.00,640.00,640.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-09-09 07:34:00','2026-09-12 03:40:41',NULL),(118,3,5,1,1,9,13,'S-20260909-0118','2026-09-09','USD',1.000000,'completed','paid',5850.00,0.00,0.00,5850.00,5850.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-09-09 09:51:00','2026-09-12 03:40:41',NULL),(119,3,6,2,2,10,1,'S-20260909-0119','2026-09-09','USD',1.000000,'completed','paid',1995.00,0.00,0.00,1995.00,1995.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-09 11:08:00','2026-09-12 03:40:41',NULL),(120,3,5,1,1,11,NULL,'S-20260909-0120','2026-09-09','USD',1.000000,'completed','paid',1862.00,0.00,0.00,1862.00,1862.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-09 13:25:00','2026-09-12 03:40:41',NULL),(121,3,5,1,1,5,3,'S-20260910-0121','2026-09-10','USD',1.000000,'completed','paid',440.00,0.00,0.00,440.00,440.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-09-10 03:00:00','2026-09-12 03:40:41',NULL),(122,3,6,2,2,6,6,'S-20260910-0122','2026-09-10','USD',1.000000,'completed','paid',1328.00,0.00,0.00,1328.00,1328.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-09-10 05:17:00','2026-09-12 03:40:41',NULL),(123,3,5,1,1,7,NULL,'S-20260910-0123','2026-09-10','USD',1.000000,'completed','paid',2348.00,0.00,0.00,2348.00,2348.00,0.00,0.00,16,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-09-10 07:34:00','2026-09-12 03:40:41',NULL),(124,3,6,2,2,8,12,'S-20260910-0124','2026-09-10','USD',1.000000,'completed','paid',7150.00,0.00,0.00,7150.00,7150.00,0.00,0.00,20,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-09-10 09:51:00','2026-09-12 03:40:41',NULL),(125,3,5,1,1,9,15,'S-20260910-0125','2026-09-10','USD',1.000000,'completed','paid',4300.00,0.00,0.00,4300.00,4300.00,0.00,0.00,5,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-09-10 11:08:00','2026-09-12 03:40:41',NULL),(126,3,6,2,2,10,3,'S-20260910-0126','2026-09-10','USD',1.000000,'completed','paid',715.00,0.00,0.00,715.00,715.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-10 13:25:00','2026-09-12 03:40:41',NULL),(127,3,5,1,1,11,NULL,'S-20260910-0127','2026-09-10','USD',1.000000,'completed','paid',634.00,0.00,0.00,634.00,634.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-10 03:42:00','2026-09-12 03:40:41',NULL),(128,3,6,2,2,12,9,'S-20260910-0128','2026-09-10','USD',1.000000,'completed','partial',2573.00,0.00,0.00,2573.00,1286.50,1286.50,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-10 05:59:00','2026-09-12 03:40:41',NULL),(129,3,6,2,2,4,2,'S-20260911-0129','2026-09-11','USD',1.000000,'completed','paid',2680.00,0.00,0.00,2680.00,2680.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-09-11 03:00:00','2026-09-12 03:40:41',NULL),(130,3,5,1,1,5,5,'S-20260911-0130','2026-09-11','USD',1.000000,'completed','paid',3199.00,0.00,0.00,3199.00,3199.00,0.00,0.00,19,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-09-11 05:17:00','2026-09-12 03:40:41',NULL),(131,3,6,2,2,6,8,'S-20260911-0131','2026-09-11','USD',1.000000,'completed','paid',228.00,0.00,0.00,228.00,228.00,0.00,0.00,6,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-09-11 07:34:00','2026-09-12 03:40:41',NULL),(132,3,5,1,1,7,NULL,'S-20260911-0132','2026-09-11','USD',1.000000,'completed','paid',987.00,0.00,0.00,987.00,987.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-09-11 09:51:00','2026-09-12 03:40:41',NULL),(133,3,6,2,2,8,14,'S-20260911-0133','2026-09-11','USD',1.000000,'completed','paid',3330.00,0.00,0.00,3330.00,3330.00,0.00,0.00,9,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-09-11 11:08:00','2026-09-12 03:40:41',NULL),(134,3,5,1,1,9,2,'S-20260911-0134','2026-09-11','USD',1.000000,'completed','paid',1348.00,0.00,0.00,1348.00,1348.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-09-11 13:25:00','2026-09-12 03:40:41',NULL),(135,3,6,2,2,10,5,'S-20260911-0135','2026-09-11','USD',1.000000,'completed','paid',3145.00,0.00,0.00,3145.00,3145.00,0.00,0.00,18,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-11 03:42:00','2026-09-12 03:40:41',NULL),(136,3,5,1,1,3,NULL,'S-20260912-0136','2026-09-12','USD',1.000000,'completed','partial',690.00,0.00,0.00,690.00,345.00,345.00,0.00,1,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,3,'2026-09-12 03:00:00','2026-09-12 03:40:41',NULL),(137,3,6,2,2,4,4,'S-20260912-0137','2026-09-12','USD',1.000000,'completed','paid',1230.00,0.00,0.00,1230.00,1230.00,0.00,0.00,11,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,4,'2026-09-12 05:17:00','2026-09-12 03:40:41',NULL),(138,3,5,1,1,5,7,'S-20260912-0138','2026-09-12','USD',1.000000,'completed','paid',2125.00,0.00,0.00,2125.00,2125.00,0.00,0.00,12,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,5,'2026-09-12 07:34:00','2026-09-12 03:40:41',NULL),(139,3,6,2,2,6,10,'S-20260912-0139','2026-09-12','USD',1.000000,'completed','paid',1760.00,0.00,0.00,1760.00,1760.00,0.00,0.00,10,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,6,'2026-09-12 09:51:00','2026-09-12 03:40:41',NULL),(140,3,5,1,1,7,NULL,'S-20260912-0140','2026-09-12','USD',1.000000,'completed','paid',2219.00,0.00,0.00,2219.00,2219.00,0.00,0.00,17,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,7,'2026-09-12 11:08:00','2026-09-12 03:40:41',NULL),(141,3,6,2,2,8,1,'S-20260912-0141','2026-09-12','USD',1.000000,'completed','paid',300.00,0.00,0.00,300.00,300.00,0.00,0.00,2,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,8,'2026-09-12 13:25:00','2026-09-12 03:40:41',NULL),(142,3,5,1,1,9,4,'S-20260912-0142','2026-09-12','USD',1.000000,'completed','paid',438.00,0.00,0.00,438.00,438.00,0.00,0.00,7,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,9,'2026-09-12 03:42:00','2026-09-12 03:40:41',NULL),(143,3,6,2,2,10,7,'S-20260912-0143','2026-09-12','USD',1.000000,'completed','paid',2822.00,0.00,0.00,2822.00,2822.00,0.00,0.00,15,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,10,'2026-09-12 05:59:00','2026-09-12 03:40:41',NULL),(144,3,5,1,1,11,NULL,'S-20260912-0144','2026-09-12','USD',1.000000,'completed','paid',2460.00,0.00,0.00,2460.00,2460.00,0.00,0.00,14,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,11,'2026-09-12 07:16:00','2026-09-12 03:40:41',NULL),(145,3,6,2,2,12,13,'S-20260912-0145','2026-09-12','USD',1.000000,'completed','partial',2663.00,0.00,0.00,2663.00,1331.50,1331.50,0.00,16,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,12,'2026-09-12 09:33:00','2026-09-12 03:40:41',NULL),(146,3,5,1,1,13,1,'S-20260912-0146','2026-09-12','USD',1.000000,'completed','paid',180.00,0.00,0.00,180.00,180.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,13,'2026-09-12 11:50:00','2026-09-12 03:40:41',NULL),(147,3,6,2,2,14,4,'S-20260912-0147','2026-09-12','USD',1.000000,'completed','paid',236.00,0.00,0.00,236.00,236.00,0.00,0.00,3,0.000,NULL,NULL,NULL,'pos',NULL,NULL,NULL,NULL,NULL,14,'2026-09-12 13:07:00','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `sales` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_sales_updated_at` BEFORE UPDATE ON `sales` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `sales_return_items`
--

DROP TABLE IF EXISTS `sales_return_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_return_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `sales_return_id` bigint unsigned NOT NULL,
  `sale_item_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_price` decimal(15,4) DEFAULT '0.0000',
  `cost_price` decimal(15,4) DEFAULT '0.0000',
  `tax_rate` decimal(15,4) DEFAULT '0.0000',
  `line_total` decimal(12,2) DEFAULT '0.00',
  `reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `sales_return_items_company_id_foreign` (`company_id`),
  KEY `sales_return_items_sale_item_id_foreign` (`sale_item_id`),
  KEY `sales_return_items_product_id_foreign` (`product_id`),
  KEY `idx_sales_return_items_return` (`sales_return_id`),
  CONSTRAINT `sales_return_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_return_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_return_items_sale_item_id_foreign` FOREIGN KEY (`sale_item_id`) REFERENCES `sale_items` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_return_items_sales_return_id_foreign` FOREIGN KEY (`sales_return_id`) REFERENCES `sales_returns` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_return_items`
--

LOCK TABLES `sales_return_items` WRITE;
/*!40000 ALTER TABLE `sales_return_items` DISABLE KEYS */;
INSERT INTO `sales_return_items` VALUES (1,3,1,412,1,1.000,690.0000,0.0000,0.0000,690.00,NULL);
/*!40000 ALTER TABLE `sales_return_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_returns`
--

DROP TABLE IF EXISTS `sales_returns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_returns` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned DEFAULT NULL,
  `customer_id` bigint unsigned DEFAULT NULL,
  `store_credit_id` bigint unsigned DEFAULT NULL,
  `return_reason_id` bigint DEFAULT NULL,
  `return_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `return_date` date NOT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci,
  `id_verified` tinyint(1) DEFAULT '0',
  `subtotal` decimal(12,2) DEFAULT '0.00',
  `tax` decimal(12,2) DEFAULT '0.00',
  `total` decimal(12,2) DEFAULT '0.00',
  `refund_amount` decimal(12,2) DEFAULT '0.00',
  `refund_method` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'original',
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'completed',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sales_returns_company_id_branch_id_return_no_unique` (`company_id`,`branch_id`,`return_no`),
  KEY `sales_returns_branch_id_foreign` (`branch_id`),
  KEY `sales_returns_sale_id_foreign` (`sale_id`),
  KEY `sales_returns_customer_id_foreign` (`customer_id`),
  KEY `sales_returns_store_credit_id_foreign` (`store_credit_id`),
  KEY `sales_returns_created_by_foreign` (`created_by`),
  KEY `idx_sales_returns_lookup` (`company_id`,`branch_id`,`sale_id`,`customer_id`),
  CONSTRAINT `sales_returns_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_returns_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_returns_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_returns_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_returns_sale_id_foreign` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_returns_store_credit_id_foreign` FOREIGN KEY (`store_credit_id`) REFERENCES `store_credits` (`id`) ON DELETE SET NULL,
  CONSTRAINT `sales_returns_refund_method_check` CHECK ((`refund_method` in (_utf8mb4'original',_utf8mb4'cash',_utf8mb4'store_credit',_utf8mb4'gift_card'))),
  CONSTRAINT `sales_returns_status_check` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'completed',_utf8mb4'cancelled')))
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_returns`
--

LOCK TABLES `sales_returns` WRITE;
/*!40000 ALTER TABLE `sales_returns` DISABLE KEYS */;
INSERT INTO `sales_returns` VALUES (1,3,5,136,NULL,NULL,NULL,'SR-00001','2026-09-12',NULL,0,690.00,0.00,690.00,690.00,'cash','completed',3,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `sales_returns` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_sales_returns_updated_at` BEFORE UPDATE ON `sales_returns` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `sessions`
--

DROP TABLE IF EXISTS `sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sessions` (
  `id` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `payload` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `last_activity` int NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sessions_user` (`user_id`),
  KEY `idx_sessions_last_activity` (`last_activity`),
  CONSTRAINT `sessions_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `value` json DEFAULT NULL,
  `group` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `settings_company_id_key_unique` (`company_id`,`key`),
  KEY `idx_settings_company` (`company_id`),
  CONSTRAINT `settings_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_settings_updated_at` BEFORE UPDATE ON `settings` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `shift_assignments`
--

DROP TABLE IF EXISTS `shift_assignments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `shift_assignments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `employee_id` bigint unsigned NOT NULL,
  `shift_id` bigint unsigned NOT NULL,
  `register_id` bigint unsigned DEFAULT NULL,
  `assigned_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `shift_assignments_company_id_foreign` (`company_id`),
  KEY `shift_assignments_branch_id_foreign` (`branch_id`),
  KEY `shift_assignments_employee_id_foreign` (`employee_id`),
  KEY `shift_assignments_register_id_foreign` (`register_id`),
  KEY `shift_assignments_assigned_by_foreign` (`assigned_by`),
  KEY `idx_shift_assignments_shift` (`shift_id`),
  CONSTRAINT `shift_assignments_assigned_by_foreign` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `shift_assignments_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `shift_assignments_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `shift_assignments_employee_id_foreign` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
  CONSTRAINT `shift_assignments_register_id_foreign` FOREIGN KEY (`register_id`) REFERENCES `cash_registers` (`id`) ON DELETE SET NULL,
  CONSTRAINT `shift_assignments_shift_id_foreign` FOREIGN KEY (`shift_id`) REFERENCES `employee_shifts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shift_assignments`
--

LOCK TABLES `shift_assignments` WRITE;
/*!40000 ALTER TABLE `shift_assignments` DISABLE KEYS */;
/*!40000 ALTER TABLE `shift_assignments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_adjustment_items`
--

DROP TABLE IF EXISTS `stock_adjustment_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_adjustment_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `stock_adjustment_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `reason` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `stock_adjustment_items_company_id_foreign` (`company_id`),
  KEY `stock_adjustment_items_product_id_foreign` (`product_id`),
  KEY `stock_adjustment_items_batch_id_foreign` (`batch_id`),
  KEY `idx_stock_adj_items_adjustment` (`stock_adjustment_id`),
  CONSTRAINT `stock_adjustment_items_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_adjustment_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_adjustment_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_adjustment_items_stock_adjustment_id_foreign` FOREIGN KEY (`stock_adjustment_id`) REFERENCES `stock_adjustments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_adjustment_items`
--

LOCK TABLES `stock_adjustment_items` WRITE;
/*!40000 ALTER TABLE `stock_adjustment_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_adjustment_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_adjustments`
--

DROP TABLE IF EXISTS `stock_adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_adjustments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `reference_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'manual',
  `reference_id` bigint DEFAULT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'draft',
  `approved_by` bigint unsigned DEFAULT NULL,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `stock_adjustments_branch_id_foreign` (`branch_id`),
  KEY `stock_adjustments_warehouse_id_foreign` (`warehouse_id`),
  KEY `stock_adjustments_approved_by_foreign` (`approved_by`),
  KEY `stock_adjustments_created_by_foreign` (`created_by`),
  KEY `idx_stock_adjustments_lookup` (`company_id`,`branch_id`,`warehouse_id`,`status`),
  CONSTRAINT `stock_adjustments_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_adjustments_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_adjustments_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_adjustments_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_adjustments_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_adjustments_reference_type` CHECK ((`reference_type` in (_utf8mb4'manual',_utf8mb4'stock_take',_utf8mb4'damaged',_utf8mb4'expired'))),
  CONSTRAINT `chk_stock_adjustments_status` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'approved')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_adjustments`
--

LOCK TABLES `stock_adjustments` WRITE;
/*!40000 ALTER TABLE `stock_adjustments` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_adjustments` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_stock_adjustments_updated_at` BEFORE UPDATE ON `stock_adjustments` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `stock_batch_allocations`
--

DROP TABLE IF EXISTS `stock_batch_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_batch_allocations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `allocatable_type` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `allocatable_id` bigint NOT NULL,
  `batch_id` bigint unsigned NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `stock_batch_allocations_company_id_foreign` (`company_id`),
  KEY `stock_batch_allocations_branch_id_foreign` (`branch_id`),
  KEY `stock_batch_allocations_warehouse_id_foreign` (`warehouse_id`),
  KEY `idx_stock_batch_alloc_lookup` (`allocatable_type`,`allocatable_id`,`batch_id`),
  KEY `idx_stock_batch_alloc_batch` (`batch_id`),
  CONSTRAINT `stock_batch_allocations_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_batch_allocations_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_batch_allocations_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_batch_allocations_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_batch_allocations`
--

LOCK TABLES `stock_batch_allocations` WRITE;
/*!40000 ALTER TABLE `stock_batch_allocations` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_batch_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_count_schedules`
--

DROP TABLE IF EXISTS `stock_count_schedules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_count_schedules` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `frequency` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `day_of_week` int DEFAULT NULL,
  `day_of_month` int DEFAULT NULL,
  `last_run_at` timestamp NULL DEFAULT NULL,
  `next_run_at` timestamp NULL DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `stock_count_schedules_branch_id_foreign` (`branch_id`),
  KEY `stock_count_schedules_warehouse_id_foreign` (`warehouse_id`),
  KEY `idx_stock_count_schedules_lookup` (`company_id`,`branch_id`,`next_run_at`),
  CONSTRAINT `stock_count_schedules_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_count_schedules_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_count_schedules_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_count_schedules_frequency` CHECK ((`frequency` in (_utf8mb4'daily',_utf8mb4'weekly',_utf8mb4'monthly',_utf8mb4'quarterly')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_count_schedules`
--

LOCK TABLES `stock_count_schedules` WRITE;
/*!40000 ALTER TABLE `stock_count_schedules` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_count_schedules` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_stock_count_schedules_updated_at` BEFORE UPDATE ON `stock_count_schedules` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `stock_levels`
--

DROP TABLE IF EXISTS `stock_levels`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_levels` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `variant_id` bigint unsigned DEFAULT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `quantity` decimal(15,3) DEFAULT '0.000',
  `reserved_quantity` decimal(15,3) DEFAULT '0.000',
  `avg_cost` decimal(15,4) DEFAULT '0.0000',
  `last_counted_at` timestamp NULL DEFAULT NULL,
  `last_sold_at` timestamp NULL DEFAULT NULL,
  `last_received_at` timestamp NULL DEFAULT NULL,
  `reorder_suggested` tinyint(1) DEFAULT '0',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `variant_key` bigint unsigned GENERATED ALWAYS AS (coalesce(`variant_id`,0)) VIRTUAL,
  `batch_key` bigint unsigned GENERATED ALWAYS AS (coalesce(`batch_id`,0)) VIRTUAL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_stock_levels_identity` (`company_id`,`warehouse_id`,`product_id`,`variant_key`,`batch_key`),
  KEY `stock_levels_branch_id_foreign` (`branch_id`),
  KEY `stock_levels_variant_id_foreign` (`variant_id`),
  KEY `stock_levels_batch_id_foreign` (`batch_id`),
  KEY `idx_stock_levels_product` (`product_id`),
  KEY `idx_stock_levels_warehouse_product` (`warehouse_id`,`product_id`),
  KEY `idx_stock_levels_company` (`company_id`,`warehouse_id`,`product_id`),
  KEY `idx_stock_levels_pos_product` (`company_id`,`warehouse_id`,`product_id`),
  CONSTRAINT `stock_levels_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_levels_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_levels_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_levels_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_levels_variant_id_foreign` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_levels_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_levels_avg_cost_nonnegative` CHECK ((`avg_cost` >= 0)),
  CONSTRAINT `chk_stock_levels_quantity` CHECK ((`quantity` >= 0)),
  CONSTRAINT `chk_stock_levels_reserved_lte_quantity` CHECK ((`reserved_quantity` <= `quantity`)),
  CONSTRAINT `chk_stock_levels_reserved_quantity` CHECK ((`reserved_quantity` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=53 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_levels`
--

LOCK TABLES `stock_levels` WRITE;
/*!40000 ALTER TABLE `stock_levels` DISABLE KEYS */;
INSERT INTO `stock_levels` (`id`, `company_id`, `branch_id`, `warehouse_id`, `product_id`, `variant_id`, `batch_id`, `quantity`, `reserved_quantity`, `avg_cost`, `last_counted_at`, `last_sold_at`, `last_received_at`, `reorder_suggested`, `updated_at`) VALUES (1,3,5,1,1,NULL,NULL,53.000,0.000,620.0000,NULL,'2026-05-14 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 09:40:41'),(2,3,6,2,1,NULL,NULL,60.000,0.000,620.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(3,3,5,1,2,NULL,NULL,64.000,0.000,145.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(4,3,6,2,2,NULL,NULL,71.000,0.000,145.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(5,3,5,1,3,NULL,NULL,50.000,0.000,780.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(6,3,6,2,3,NULL,NULL,57.000,0.000,780.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(7,3,5,1,4,NULL,NULL,9.000,0.000,240.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(8,3,6,2,4,NULL,NULL,9.000,0.000,240.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(9,3,5,1,5,NULL,NULL,77.000,0.000,85.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(10,3,6,2,5,NULL,NULL,84.000,0.000,85.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(11,3,5,1,6,NULL,NULL,14.000,0.000,130.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(12,3,6,2,6,NULL,NULL,14.000,0.000,130.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(13,3,5,1,7,NULL,NULL,54.000,0.000,180.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(14,3,6,2,7,NULL,NULL,61.000,0.000,180.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(15,3,5,1,8,NULL,NULL,65.000,0.000,110.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(16,3,6,2,8,NULL,NULL,72.000,0.000,110.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(17,3,5,1,9,NULL,NULL,66.000,0.000,95.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(18,3,6,2,9,NULL,NULL,73.000,0.000,95.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(19,3,5,1,10,NULL,NULL,14.000,0.000,55.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(20,3,6,2,10,NULL,NULL,14.000,0.000,55.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(21,3,5,1,11,NULL,NULL,82.000,0.000,45.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(22,3,6,2,11,NULL,NULL,89.000,0.000,45.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(23,3,5,1,12,NULL,NULL,63.000,0.000,110.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(24,3,6,2,12,NULL,NULL,70.000,0.000,110.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(25,3,5,1,13,NULL,NULL,19.000,0.000,70.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(26,3,6,2,13,NULL,NULL,19.000,0.000,70.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(27,3,5,1,14,NULL,NULL,55.000,0.000,150.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(28,3,6,2,14,NULL,NULL,62.000,0.000,150.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(29,3,5,1,16,NULL,NULL,52.000,0.000,90.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(30,3,6,2,16,NULL,NULL,59.000,0.000,90.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(31,3,5,1,17,NULL,NULL,98.000,0.000,28.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(32,3,6,2,17,NULL,NULL,105.000,0.000,28.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(33,3,5,1,18,NULL,NULL,29.000,0.000,45.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(34,3,6,2,18,NULL,NULL,29.000,0.000,45.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(35,3,5,1,20,NULL,NULL,66.000,0.000,130.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(36,3,6,2,20,NULL,NULL,73.000,0.000,130.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(37,3,5,1,21,NULL,NULL,62.000,0.000,75.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(38,3,6,2,21,NULL,NULL,69.000,0.000,75.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(39,3,5,1,22,NULL,NULL,6.000,0.000,140.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(40,3,6,2,22,NULL,NULL,7.000,0.000,140.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(41,3,5,1,23,NULL,NULL,73.000,0.000,105.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(42,3,6,2,23,NULL,NULL,80.000,0.000,105.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(43,3,5,1,24,NULL,NULL,64.000,0.000,115.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(44,3,6,2,24,NULL,NULL,71.000,0.000,115.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(45,3,5,1,26,NULL,NULL,46.000,0.000,380.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(46,3,6,2,26,NULL,NULL,53.000,0.000,380.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(47,3,5,1,27,NULL,NULL,62.000,0.000,150.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(48,3,6,2,27,NULL,NULL,69.000,0.000,150.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(49,3,5,1,28,NULL,NULL,88.000,0.000,32.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(50,3,6,2,28,NULL,NULL,95.000,0.000,32.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(51,3,5,1,29,NULL,NULL,14.000,0.000,60.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41'),(52,3,6,2,29,NULL,NULL,14.000,0.000,60.0000,NULL,'2026-09-10 18:00:00','2026-09-09 18:00:00',0,'2026-09-12 03:40:41');
/*!40000 ALTER TABLE `stock_levels` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_stock_levels_updated_at` BEFORE UPDATE ON `stock_levels` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `stock_movements`
--

DROP TABLE IF EXISTS `stock_movements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_movements` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `variant_id` bigint unsigned DEFAULT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `reference_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reference_id` bigint DEFAULT NULL,
  `reference_no` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `movement_type` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `balance_after` decimal(15,3) DEFAULT '0.000',
  `reason` text COLLATE utf8mb4_unicode_ci,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `stock_movements_branch_id_foreign` (`branch_id`),
  KEY `stock_movements_variant_id_foreign` (`variant_id`),
  KEY `stock_movements_batch_id_foreign` (`batch_id`),
  KEY `stock_movements_created_by_foreign` (`created_by`),
  KEY `idx_stock_movements_product` (`product_id`),
  KEY `idx_stock_movements_warehouse` (`warehouse_id`),
  KEY `idx_stock_movements_lookup` (`company_id`,`warehouse_id`,`product_id`,`reference_type`,`reference_id`,`created_at`),
  KEY `idx_stock_movements_date` (`company_id`,`created_at`),
  KEY `idx_stock_movements_product_date` (`company_id`,`warehouse_id`,`product_id`,`created_at` DESC,`id` DESC),
  CONSTRAINT `stock_movements_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_movements_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_movements_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_variant_id_foreign` FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_movements_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_movements_balance_after` CHECK ((`balance_after` >= 0)),
  CONSTRAINT `chk_stock_movements_movement_type` CHECK ((`movement_type` in (_utf8mb4'IN',_utf8mb4'OUT',_utf8mb4'ADJUST'))),
  CONSTRAINT `chk_stock_movements_quantity` CHECK ((`quantity` > 0)),
  CONSTRAINT `chk_stock_movements_unit_cost` CHECK ((`unit_cost` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_movements`
--

LOCK TABLES `stock_movements` WRITE;
/*!40000 ALTER TABLE `stock_movements` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_movements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_take_items`
--

DROP TABLE IF EXISTS `stock_take_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_take_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `stock_take_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `system_quantity` decimal(15,3) DEFAULT '0.000',
  `physical_quantity` decimal(15,3) DEFAULT '0.000',
  `difference` decimal(15,3) DEFAULT '0.000',
  PRIMARY KEY (`id`),
  KEY `stock_take_items_company_id_foreign` (`company_id`),
  KEY `stock_take_items_branch_id_foreign` (`branch_id`),
  KEY `stock_take_items_warehouse_id_foreign` (`warehouse_id`),
  KEY `stock_take_items_product_id_foreign` (`product_id`),
  KEY `stock_take_items_batch_id_foreign` (`batch_id`),
  KEY `idx_stock_take_items_take` (`stock_take_id`),
  CONSTRAINT `stock_take_items_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_take_items_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_take_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_take_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_take_items_stock_take_id_foreign` FOREIGN KEY (`stock_take_id`) REFERENCES `stock_takes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `stock_take_items_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_take_items_physical_quantity` CHECK ((`physical_quantity` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_take_items`
--

LOCK TABLES `stock_take_items` WRITE;
/*!40000 ALTER TABLE `stock_take_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_take_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_takes`
--

DROP TABLE IF EXISTS `stock_takes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_takes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'in_progress',
  `started_by` bigint unsigned NOT NULL,
  `approved_by` bigint unsigned DEFAULT NULL,
  `started_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `approved_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `stock_takes_branch_id_foreign` (`branch_id`),
  KEY `stock_takes_warehouse_id_foreign` (`warehouse_id`),
  KEY `stock_takes_started_by_foreign` (`started_by`),
  KEY `stock_takes_approved_by_foreign` (`approved_by`),
  KEY `idx_stock_takes_lookup` (`company_id`,`branch_id`,`warehouse_id`,`status`),
  CONSTRAINT `stock_takes_approved_by_foreign` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_takes_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_takes_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_takes_started_by_foreign` FOREIGN KEY (`started_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_takes_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_takes_status` CHECK ((`status` in (_utf8mb4'in_progress',_utf8mb4'pending_approval',_utf8mb4'approved')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_takes`
--

LOCK TABLES `stock_takes` WRITE;
/*!40000 ALTER TABLE `stock_takes` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_takes` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_stock_takes_updated_at` BEFORE UPDATE ON `stock_takes` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `stock_transfer_items`
--

DROP TABLE IF EXISTS `stock_transfer_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_transfer_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `stock_transfer_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `batch_id` bigint unsigned DEFAULT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `received_quantity` decimal(15,3) DEFAULT '0.000',
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `note` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  KEY `stock_transfer_items_company_id_foreign` (`company_id`),
  KEY `stock_transfer_items_product_id_foreign` (`product_id`),
  KEY `stock_transfer_items_batch_id_foreign` (`batch_id`),
  KEY `idx_stock_transfer_items_transfer` (`stock_transfer_id`),
  CONSTRAINT `stock_transfer_items_batch_id_foreign` FOREIGN KEY (`batch_id`) REFERENCES `batches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_transfer_items_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_transfer_items_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_transfer_items_stock_transfer_id_foreign` FOREIGN KEY (`stock_transfer_id`) REFERENCES `stock_transfers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_stock_transfer_items_quantity` CHECK ((`quantity` > 0)),
  CONSTRAINT `chk_stock_transfer_items_received_lte_quantity` CHECK ((`received_quantity` <= `quantity`)),
  CONSTRAINT `chk_stock_transfer_items_received_quantity` CHECK ((`received_quantity` >= 0)),
  CONSTRAINT `chk_stock_transfer_items_unit_cost` CHECK ((`unit_cost` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_transfer_items`
--

LOCK TABLES `stock_transfer_items` WRITE;
/*!40000 ALTER TABLE `stock_transfer_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_transfer_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_transfers`
--

DROP TABLE IF EXISTS `stock_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_transfers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `transfer_no` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `from_branch_id` bigint unsigned NOT NULL,
  `from_warehouse_id` bigint unsigned NOT NULL,
  `to_branch_id` bigint unsigned NOT NULL,
  `to_warehouse_id` bigint unsigned NOT NULL,
  `transfer_date` date NOT NULL,
  `expected_receive_date` date DEFAULT NULL,
  `received_date` date DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'draft',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `received_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `stock_transfers_company_id_transfer_no_unique` (`company_id`,`transfer_no`),
  KEY `stock_transfers_from_branch_id_foreign` (`from_branch_id`),
  KEY `stock_transfers_from_warehouse_id_foreign` (`from_warehouse_id`),
  KEY `stock_transfers_to_branch_id_foreign` (`to_branch_id`),
  KEY `stock_transfers_to_warehouse_id_foreign` (`to_warehouse_id`),
  KEY `stock_transfers_created_by_foreign` (`created_by`),
  KEY `stock_transfers_received_by_foreign` (`received_by`),
  KEY `idx_stock_transfers_lookup` (`company_id`,`from_warehouse_id`,`to_warehouse_id`,`status`),
  CONSTRAINT `stock_transfers_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_transfers_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_transfers_from_branch_id_foreign` FOREIGN KEY (`from_branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_transfers_from_warehouse_id_foreign` FOREIGN KEY (`from_warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_transfers_received_by_foreign` FOREIGN KEY (`received_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `stock_transfers_to_branch_id_foreign` FOREIGN KEY (`to_branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_transfers_to_warehouse_id_foreign` FOREIGN KEY (`to_warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_stock_transfers_status` CHECK ((`status` in (_utf8mb4'draft',_utf8mb4'in_transit',_utf8mb4'received',_utf8mb4'partial',_utf8mb4'cancelled')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_transfers`
--

LOCK TABLES `stock_transfers` WRITE;
/*!40000 ALTER TABLE `stock_transfers` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_transfers` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_stock_transfers_updated_at` BEFORE UPDATE ON `stock_transfers` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `store_credit_transactions`
--

DROP TABLE IF EXISTS `store_credit_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `store_credit_transactions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `store_credit_id` bigint unsigned NOT NULL,
  `sale_id` bigint DEFAULT NULL,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `balance_before` decimal(12,2) DEFAULT '0.00',
  `balance_after` decimal(12,2) DEFAULT '0.00',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `store_credit_transactions_company_id_foreign` (`company_id`),
  KEY `store_credit_transactions_created_by_foreign` (`created_by`),
  KEY `idx_store_credit_tx_store_credit` (`store_credit_id`),
  CONSTRAINT `store_credit_transactions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `store_credit_transactions_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `store_credit_transactions_store_credit_id_foreign` FOREIGN KEY (`store_credit_id`) REFERENCES `store_credits` (`id`) ON DELETE CASCADE,
  CONSTRAINT `store_credit_transactions_type_check` CHECK ((`type` in (_utf8mb4'issue',_utf8mb4'redeem',_utf8mb4'expire')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `store_credit_transactions`
--

LOCK TABLES `store_credit_transactions` WRITE;
/*!40000 ALTER TABLE `store_credit_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `store_credit_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `store_credits`
--

DROP TABLE IF EXISTS `store_credits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `store_credits` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `customer_id` bigint unsigned NOT NULL,
  `code` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `initial_amount` decimal(12,2) NOT NULL,
  `current_amount` decimal(12,2) NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'active',
  `reason` text COLLATE utf8mb4_unicode_ci,
  `issued_by` bigint unsigned DEFAULT NULL,
  `issued_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `store_credits_code_unique` (`code`),
  KEY `store_credits_issued_by_foreign` (`issued_by`),
  KEY `idx_store_credits_company` (`company_id`),
  KEY `idx_store_credits_customer` (`customer_id`),
  CONSTRAINT `store_credits_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `store_credits_customer_id_foreign` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `store_credits_issued_by_foreign` FOREIGN KEY (`issued_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `store_credits_current_amount_check` CHECK ((`current_amount` >= 0)),
  CONSTRAINT `store_credits_initial_amount_check` CHECK ((`initial_amount` >= 0)),
  CONSTRAINT `store_credits_status_check` CHECK ((`status` in (_utf8mb4'active',_utf8mb4'used',_utf8mb4'expired')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `store_credits`
--

LOCK TABLES `store_credits` WRITE;
/*!40000 ALTER TABLE `store_credits` DISABLE KEYS */;
/*!40000 ALTER TABLE `store_credits` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_store_credits_updated_at` BEFORE UPDATE ON `store_credits` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `supplier_ledger`
--

DROP TABLE IF EXISTS `supplier_ledger`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_ledger` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `supplier_id` bigint unsigned NOT NULL,
  `type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reference_type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reference_id` bigint DEFAULT NULL,
  `amount` decimal(12,2) NOT NULL,
  `balance_before` decimal(12,2) DEFAULT '0.00',
  `balance_after` decimal(12,2) DEFAULT '0.00',
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `supplier_ledger_created_by_foreign` (`created_by`),
  KEY `idx_supplier_ledger_supplier` (`supplier_id`),
  KEY `idx_supplier_ledger_company` (`company_id`,`supplier_id`,`created_at`),
  CONSTRAINT `supplier_ledger_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `supplier_ledger_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `supplier_ledger_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_supplier_ledger_type` CHECK ((`type` in (_utf8mb4'purchase',_utf8mb4'payment',_utf8mb4'credit',_utf8mb4'debit',_utf8mb4'adjustment',_utf8mb4'opening')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_ledger`
--

LOCK TABLES `supplier_ledger` WRITE;
/*!40000 ALTER TABLE `supplier_ledger` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_ledger` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_products`
--

DROP TABLE IF EXISTS `supplier_products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_products` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `supplier_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned NOT NULL,
  `supplier_product_code` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `supplier_product_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pack_size` decimal(15,3) DEFAULT NULL,
  `pack_unit_id` bigint unsigned DEFAULT NULL,
  `unit_cost` decimal(15,4) DEFAULT '0.0000',
  `lead_time_days` int DEFAULT NULL,
  `min_order_qty` decimal(15,3) DEFAULT NULL,
  `is_preferred` tinyint(1) DEFAULT '0',
  `last_supplied_at` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplier_products_supplier_id_product_id_unique` (`supplier_id`,`product_id`),
  KEY `supplier_products_company_id_foreign` (`company_id`),
  KEY `supplier_products_pack_unit_id_foreign` (`pack_unit_id`),
  KEY `idx_supplier_products_supplier` (`supplier_id`),
  KEY `idx_supplier_products_product` (`product_id`),
  CONSTRAINT `supplier_products_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `supplier_products_pack_unit_id_foreign` FOREIGN KEY (`pack_unit_id`) REFERENCES `units` (`id`) ON DELETE SET NULL,
  CONSTRAINT `supplier_products_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `supplier_products_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_products`
--

LOCK TABLES `supplier_products` WRITE;
/*!40000 ALTER TABLE `supplier_products` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_products` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_supplier_products_updated_at` BEFORE UPDATE ON `supplier_products` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `suppliers`
--

DROP TABLE IF EXISTS `suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `suppliers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contact_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tax_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` json DEFAULT NULL,
  `opening_balance` decimal(12,2) DEFAULT '0.00',
  `opening_balance_date` date DEFAULT NULL,
  `current_balance` decimal(12,2) DEFAULT '0.00',
  `credit_limit` decimal(12,2) DEFAULT NULL,
  `payment_terms_days` int DEFAULT '0',
  `lead_time_days` int DEFAULT '0',
  `minimum_order_amount` decimal(12,2) DEFAULT NULL,
  `quality_rating` decimal(3,2) DEFAULT NULL,
  `on_time_delivery_rate` decimal(5,2) DEFAULT NULL,
  `bank_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bank_account_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bank_routing_number` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payment_method_preference` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `website` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) DEFAULT '1',
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `suppliers_branch_id_foreign` (`branch_id`),
  KEY `suppliers_created_by_foreign` (`created_by`),
  KEY `idx_suppliers_company` (`company_id`),
  KEY `idx_suppliers_company_active` (`company_id`,`is_active`),
  KEY `idx_suppliers_name_trgm` (`name`),
  CONSTRAINT `suppliers_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `suppliers_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `suppliers_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `suppliers`
--

LOCK TABLES `suppliers` WRITE;
/*!40000 ALTER TABLE `suppliers` DISABLE KEYS */;
INSERT INTO `suppliers` VALUES (1,3,5,'Fresh Agro Suppliers',NULL,NULL,'01700000000',NULL,NULL,0.00,NULL,0.00,NULL,0,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(2,3,5,'City Wholesale Ltd',NULL,NULL,'01711111111',NULL,NULL,0.00,NULL,45000.00,NULL,0,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(3,3,5,'Dairy Farm Co',NULL,NULL,'01722222222',NULL,NULL,0.00,NULL,12500.00,NULL,0,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(4,3,5,'Spice Traders',NULL,NULL,'01733333333',NULL,NULL,0.00,NULL,0.00,NULL,0,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(5,3,5,'Packaging & Household Inc',NULL,NULL,'01744444444',NULL,NULL,0.00,NULL,8200.00,NULL,0,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `suppliers` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_suppliers_updated_at` BEFORE UPDATE ON `suppliers` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `system_logs`
--

DROP TABLE IF EXISTS `system_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `system_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `level` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `context` json DEFAULT NULL,
  `trace` text COLLATE utf8mb4_unicode_ci,
  `user_id` bigint unsigned DEFAULT NULL,
  `company_id` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `system_logs_user_id_foreign` (`user_id`),
  KEY `idx_system_logs_level` (`level`),
  KEY `idx_system_logs_date` (`company_id`,`created_at`),
  CONSTRAINT `system_logs_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE CASCADE,
  CONSTRAINT `system_logs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_system_logs_level` CHECK ((`level` in (_utf8mb4'error',_utf8mb4'warning',_utf8mb4'info',_utf8mb4'debug')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `system_logs`
--

LOCK TABLES `system_logs` WRITE;
/*!40000 ALTER TABLE `system_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `system_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `taxes`
--

DROP TABLE IF EXISTS `taxes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `taxes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rate` decimal(15,4) DEFAULT '0.0000',
  `type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'percentage',
  `is_compound` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_taxes_company` (`company_id`),
  CONSTRAINT `taxes_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `taxes_type_check` CHECK ((`type` in (_utf8mb4'percentage',_utf8mb4'fixed')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `taxes`
--

LOCK TABLES `taxes` WRITE;
/*!40000 ALTER TABLE `taxes` DISABLE KEYS */;
/*!40000 ALTER TABLE `taxes` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_taxes_updated_at` BEFORE UPDATE ON `taxes` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `unit_conversions`
--

DROP TABLE IF EXISTS `unit_conversions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `unit_conversions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `product_id` bigint unsigned DEFAULT NULL,
  `from_unit_id` bigint unsigned NOT NULL,
  `to_unit_id` bigint unsigned NOT NULL,
  `factor` decimal(15,4) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_unit_conversions_prod_units` (`company_id`,`product_id`,`from_unit_id`,`to_unit_id`),
  KEY `unit_conversions_from_unit_id_foreign` (`from_unit_id`),
  KEY `unit_conversions_to_unit_id_foreign` (`to_unit_id`),
  KEY `idx_unit_conversions_product` (`product_id`),
  CONSTRAINT `unit_conversions_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `unit_conversions_from_unit_id_foreign` FOREIGN KEY (`from_unit_id`) REFERENCES `units` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `unit_conversions_product_id_foreign` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL,
  CONSTRAINT `unit_conversions_to_unit_id_foreign` FOREIGN KEY (`to_unit_id`) REFERENCES `units` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `unit_conversions_factor_check` CHECK ((`factor` > 0)),
  CONSTRAINT `unit_conversions_from_to_check` CHECK ((`from_unit_id` <> `to_unit_id`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `unit_conversions`
--

LOCK TABLES `unit_conversions` WRITE;
/*!40000 ALTER TABLE `unit_conversions` DISABLE KEYS */;
/*!40000 ALTER TABLE `unit_conversions` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_unit_conversions_updated_at` BEFORE UPDATE ON `unit_conversions` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `units`
--

DROP TABLE IF EXISTS `units`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `units` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `short_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `base_type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'discrete',
  `decimal_places` int DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `units_company_id_short_code_unique` (`company_id`,`short_code`),
  KEY `idx_units_company` (`company_id`),
  CONSTRAINT `units_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `units_base_type_check` CHECK ((`base_type` in (_utf8mb4'discrete',_utf8mb4'weight',_utf8mb4'volume')))
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `units`
--

LOCK TABLES `units` WRITE;
/*!40000 ALTER TABLE `units` DISABLE KEYS */;
INSERT INTO `units` VALUES (1,3,'Piece','pcs','discrete',0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(2,3,'Kilogram','kg','discrete',0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(3,3,'Gram','g','discrete',0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(4,3,'Liter','L','discrete',0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(5,3,'Pack','pack','discrete',0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41');
/*!40000 ALTER TABLE `units` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_units_updated_at` BEFORE UPDATE ON `units` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `role_id` bigint unsigned NOT NULL,
  `company_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_roles_user_id_role_id_unique` (`user_id`,`role_id`),
  KEY `idx_user_roles_user` (`user_id`),
  KEY `fk_user_roles_user_company` (`user_id`,`company_id`),
  KEY `fk_user_roles_role_company` (`role_id`,`company_id`),
  KEY `idx_user_roles_company` (`company_id`),
  CONSTRAINT `fk_user_roles_role_company` FOREIGN KEY (`role_id`, `company_id`) REFERENCES `roles` (`id`, `company_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_roles_user_company` FOREIGN KEY (`user_id`, `company_id`) REFERENCES `users` (`id`, `company_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_roles`
--

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
INSERT INTO `user_roles` VALUES (1,3,7,3,'2026-09-12 09:40:40','2026-09-12 09:40:40'),(2,4,8,3,'2026-09-12 09:40:40','2026-09-12 09:40:40'),(3,5,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(4,7,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(5,8,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(6,9,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(7,10,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(8,11,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(9,12,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(10,13,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41'),(11,14,9,3,'2026-09-12 09:40:41','2026-09-12 09:40:41');
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_user_roles_updated_at` BEFORE UPDATE ON `user_roles` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email_verified_at` timestamp NULL DEFAULT NULL,
  `password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `two_factor_secret` text COLLATE utf8mb4_unicode_ci,
  `two_factor_recovery_codes` text COLLATE utf8mb4_unicode_ci,
  `two_factor_confirmed_at` timestamp NULL DEFAULT NULL,
  `remember_token` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `company_id` bigint unsigned DEFAULT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `last_login_at` timestamp NULL DEFAULT NULL,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_company_id_email_unique` (`company_id`,`email`),
  UNIQUE KEY `uq_users_id_company` (`id`,`company_id`),
  KEY `users_created_by_foreign` (`created_by`),
  KEY `idx_users_company` (`company_id`),
  KEY `idx_users_branch` (`branch_id`),
  CONSTRAINT `users_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `users_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `users_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (3,'Admin User','admin@example.com',NULL,NULL,'2026-09-12 03:40:40','$2y$12$Wl/FHXHEr12Z8huXZXylwe9T4lEsOTBJyX.aD2NZqoEx9UdGBaS.C',NULL,NULL,NULL,'wQo6pKpNT6',3,5,1,NULL,NULL,'2026-09-12 03:40:40','2026-09-12 03:40:40',NULL),(4,'Manager User','manager@example.com',NULL,NULL,'2026-09-12 03:40:40','$2y$12$Zu5mChr4oIfR4PlWSfjw4evsvM13yDtavqg0SgHer2pXXgz0qCYJS',NULL,NULL,NULL,'Shg9XopqcI',3,5,1,NULL,NULL,'2026-09-12 03:40:40','2026-09-12 03:40:40',NULL),(5,'Cashier User','cashier@example.com',NULL,NULL,'2026-09-12 03:40:40','$2y$12$7K7vucUB3sD2IVoxD1kb7.Fk2z/osRoFV3uVvxzbqJDe6J1KBwlBG',NULL,NULL,NULL,'RyPHxQoWx6',3,6,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(6,'Test User','test@example.com',NULL,NULL,'2026-09-12 03:40:41','$2y$12$adAMAv2vAgxUo.NGNB3wnuQGwE35MvC1DAgwj.MCmC3dLJadO5UGa',NULL,NULL,NULL,'ffVWGw5al7',3,5,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(7,'Kay Legros','alana43@example.net',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'0nXm5L32gX',3,5,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(8,'Alexie O\'Reilly','froob@example.com',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'5zSmDrgIHk',3,5,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(9,'Prof. Katherine Kunde V','raynor.kian@example.net',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'1kqati1KLU',3,5,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(10,'Prof. Jettie Sawayn PhD','erica.dibbert@example.org',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'uSxBJQEz9f',3,5,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(11,'Dimitri Fay','yost.sallie@example.net',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'iwmB5EcwrG',3,5,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(12,'Merle Stroman','beverly.towne@example.com',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'KoBgYMpsIN',3,6,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(13,'Janiya Gorczany V','bernardo.rutherford@example.com',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'g3ONxSThZ4',3,6,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL),(14,'Dr. Tyrell Cole','ngaylord@example.org',NULL,NULL,'2026-09-12 03:40:41','$2y$12$bZkW8mreH0oXiaTDZHbeKuJ6GEoOi0c7UTQzBwfQqGYeQdWA/7T4O',NULL,NULL,NULL,'m2a9pSHxXW',3,6,1,NULL,NULL,'2026-09-12 03:40:41','2026-09-12 03:40:41',NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_users_updated_at` BEFORE UPDATE ON `users` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `warehouse_locations`
--

DROP TABLE IF EXISTS `warehouse_locations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouse_locations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `warehouse_id` bigint unsigned NOT NULL,
  `zone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `aisle` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rack` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shelf` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bin` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `location_code` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `capacity` decimal(15,3) DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `warehouse_locations_warehouse_id_location_code_unique` (`warehouse_id`,`location_code`),
  KEY `warehouse_locations_company_id_foreign` (`company_id`),
  KEY `idx_warehouse_locations_warehouse` (`warehouse_id`),
  CONSTRAINT `warehouse_locations_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `warehouse_locations_warehouse_id_foreign` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouse_locations`
--

LOCK TABLES `warehouse_locations` WRITE;
/*!40000 ALTER TABLE `warehouse_locations` DISABLE KEYS */;
/*!40000 ALTER TABLE `warehouse_locations` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_warehouse_locations_updated_at` BEFORE UPDATE ON `warehouse_locations` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Table structure for table `warehouses`
--

DROP TABLE IF EXISTS `warehouses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouses` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint unsigned NOT NULL,
  `branch_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'store',
  `address` text COLLATE utf8mb4_unicode_ci,
  `phone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `manager_id` bigint unsigned DEFAULT NULL,
  `capacity` decimal(15,3) DEFAULT NULL,
  `temperature_zone` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'ambient',
  `is_default` tinyint(1) DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `warehouses_company_id_code_unique` (`company_id`,`code`),
  KEY `idx_warehouses_company` (`company_id`),
  KEY `idx_warehouses_branch` (`branch_id`),
  KEY `fk_warehouses_manager` (`manager_id`),
  CONSTRAINT `fk_warehouses_manager` FOREIGN KEY (`manager_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `warehouses_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL,
  CONSTRAINT `warehouses_company_id_foreign` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_warehouses_temperature_zone` CHECK ((`temperature_zone` in (_utf8mb4'ambient',_utf8mb4'refrigerated',_utf8mb4'frozen'))),
  CONSTRAINT `chk_warehouses_type` CHECK ((`type` in (_utf8mb4'store',_utf8mb4'cold',_utf8mb4'central')))
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouses`
--

LOCK TABLES `warehouses` WRITE;
/*!40000 ALTER TABLE `warehouses` DISABLE KEYS */;
INSERT INTO `warehouses` VALUES (1,3,5,'Main Store','WH-01','store',NULL,NULL,NULL,NULL,'ambient',1,1,'2026-09-12 03:40:41','2026-09-12 03:40:41'),(2,3,6,'Uptown Storage','WH-02','central',NULL,NULL,NULL,NULL,'ambient',0,1,'2026-09-12 03:40:41','2026-09-12 03:40:41');
/*!40000 ALTER TABLE `warehouses` ENABLE KEYS */;
UNLOCK TABLES;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50017 DEFINER=`root`@`localhost`*/ /*!50003 TRIGGER `update_warehouses_updated_at` BEFORE UPDATE ON `warehouses` FOR EACH ROW SET NEW.updated_at = CURRENT_TIMESTAMP */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Dumping events for database 'rm_grocery_pos'
--

--
-- Dumping routines for database 'rm_grocery_pos'
--
/*!50003 DROP FUNCTION IF EXISTS `adjust_stock_level` */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
CREATE DEFINER=`root`@`localhost` FUNCTION `adjust_stock_level`(
      p_company_id BIGINT UNSIGNED,
      p_branch_id BIGINT UNSIGNED,
      p_warehouse_id BIGINT UNSIGNED,
      p_product_id BIGINT UNSIGNED,
      p_variant_id BIGINT UNSIGNED,
      p_batch_id BIGINT UNSIGNED,
      p_delta DECIMAL(15,3)
    ) RETURNS decimal(15,3)
    MODIFIES SQL DATA
BEGIN
      DECLARE v_quantity DECIMAL(15,3);

      IF p_delta = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Stock delta cannot be zero';
      END IF;

      IF p_delta > 0 THEN
        INSERT INTO stock_levels (
          company_id, branch_id, warehouse_id, product_id, variant_id, batch_id,
          quantity, reserved_quantity, avg_cost, updated_at
        )
        VALUES (
          p_company_id, p_branch_id, p_warehouse_id, p_product_id, p_variant_id, p_batch_id,
          p_delta, 0, 0, CURRENT_TIMESTAMP
        )
        ON DUPLICATE KEY UPDATE
          quantity = stock_levels.quantity + p_delta,
          updated_at = CURRENT_TIMESTAMP;

        SELECT quantity INTO v_quantity
          FROM stock_levels
         WHERE company_id = p_company_id
           AND warehouse_id = p_warehouse_id
           AND product_id = p_product_id
           AND variant_id <=> p_variant_id
           AND batch_id <=> p_batch_id;
      ELSE
        UPDATE stock_levels
           SET quantity = quantity + p_delta,
               updated_at = CURRENT_TIMESTAMP
         WHERE company_id = p_company_id
           AND warehouse_id = p_warehouse_id
           AND product_id = p_product_id
           AND variant_id <=> p_variant_id
           AND batch_id <=> p_batch_id
           AND quantity + p_delta >= reserved_quantity;

        IF ROW_COUNT() = 0 THEN
          SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Insufficient available stock';
        END IF;

        SELECT quantity INTO v_quantity
          FROM stock_levels
         WHERE company_id = p_company_id
           AND warehouse_id = p_warehouse_id
           AND product_id = p_product_id
           AND variant_id <=> p_variant_id
           AND batch_id <=> p_batch_id;
      END IF;

      RETURN v_quantity;
    END ;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;

--
-- Final view structure for view `mv_customer_lifetime_value`
--

/*!50001 DROP VIEW IF EXISTS `mv_customer_lifetime_value`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `mv_customer_lifetime_value` AS select `s`.`company_id` AS `company_id`,`s`.`customer_id` AS `customer_id`,`c`.`name` AS `customer_name`,`c`.`phone` AS `customer_phone`,count(distinct `s`.`id`) AS `total_orders`,sum(`s`.`total`) AS `total_spent`,avg(`s`.`total`) AS `avg_order_value`,min(`s`.`sale_date`) AS `first_purchase_date`,max(`s`.`sale_date`) AS `last_purchase_date`,(to_days(curdate()) - to_days(max(`s`.`sale_date`))) AS `days_since_last_purchase` from (`sales` `s` join `customers` `c` on((`s`.`customer_id` = `c`.`id`))) where ((`s`.`status` <> 'cancelled') and (`s`.`customer_id` is not null)) group by `s`.`company_id`,`s`.`customer_id`,`c`.`name`,`c`.`phone` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `mv_daily_sales_summary`
--

/*!50001 DROP VIEW IF EXISTS `mv_daily_sales_summary`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `mv_daily_sales_summary` AS select `sales`.`sale_date` AS `sale_date`,`sales`.`company_id` AS `company_id`,`sales`.`branch_id` AS `branch_id`,count(0) AS `transaction_count`,sum(`sales`.`total`) AS `total_sales`,sum(`sales`.`total_tax`) AS `total_tax`,sum(`sales`.`total_discount`) AS `total_discount`,sum(`sales`.`paid_amount`) AS `total_collected`,sum(`sales`.`due_amount`) AS `total_due`,avg(`sales`.`total`) AS `avg_transaction_value` from `sales` where (`sales`.`status` <> 'cancelled') group by `sales`.`sale_date`,`sales`.`company_id`,`sales`.`branch_id` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `mv_expiry_alerts`
--

/*!50001 DROP VIEW IF EXISTS `mv_expiry_alerts`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `mv_expiry_alerts` AS select `b`.`id` AS `batch_id`,`b`.`company_id` AS `company_id`,`b`.`product_id` AS `product_id`,`b`.`warehouse_id` AS `warehouse_id`,`b`.`batch_no` AS `batch_no`,`b`.`expiry_date` AS `expiry_date`,`b`.`remaining_qty` AS `remaining_qty`,`p`.`name` AS `product_name`,`p`.`code` AS `product_code`,(to_days(curdate()) - to_days(`b`.`expiry_date`)) AS `days_until_expiry` from (`batches` `b` join `products` `p` on((`b`.`product_id` = `p`.`id`))) where ((`b`.`status` = 'active') and (`b`.`expiry_date` is not null) and (`b`.`expiry_date` <= (curdate() + interval 30 day)) and (`b`.`remaining_qty` > 0)) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `mv_product_performance`
--

/*!50001 DROP VIEW IF EXISTS `mv_product_performance`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `mv_product_performance` AS select `si`.`product_id` AS `product_id`,`s`.`company_id` AS `company_id`,`s`.`branch_id` AS `branch_id`,cast(date_format(`s`.`sale_date`,'%Y-%m-01') as date) AS `sale_month`,sum(`si`.`quantity`) AS `total_quantity_sold`,sum(`si`.`line_total`) AS `total_revenue`,sum((`si`.`cost_price` * `si`.`quantity`)) AS `total_cost`,sum((`si`.`line_total` - (`si`.`cost_price` * `si`.`quantity`))) AS `total_margin`,count(distinct `s`.`id`) AS `transaction_count` from (`sale_items` `si` join `sales` `s` on((`si`.`sale_id` = `s`.`id`))) where (`s`.`status` <> 'cancelled') group by `si`.`product_id`,`s`.`company_id`,`s`.`branch_id`,cast(date_format(`s`.`sale_date`,'%Y-%m-01') as date) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `mv_stock_health`
--

/*!50001 DROP VIEW IF EXISTS `mv_stock_health`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `mv_stock_health` AS select `sl`.`company_id` AS `company_id`,`sl`.`warehouse_id` AS `warehouse_id`,`sl`.`product_id` AS `product_id`,`sl`.`quantity` AS `quantity`,`sl`.`reserved_quantity` AS `reserved_quantity`,`sl`.`avg_cost` AS `avg_cost`,`p`.`name` AS `product_name`,`p`.`code` AS `product_code`,`p`.`reorder_level` AS `reorder_level`,`p`.`min_stock` AS `min_stock`,(case when (`sl`.`quantity` <= 0) then 'out_of_stock' when (`sl`.`quantity` <= `p`.`reorder_level`) then 'low_stock' when (`sl`.`quantity` <= `p`.`min_stock`) then 'critical' else 'healthy' end) AS `stock_status` from (`stock_levels` `sl` join `products` `p` on((`sl`.`product_id` = `p`.`id`))) where (`p`.`is_active` = 1) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-09-12 17:44:32
