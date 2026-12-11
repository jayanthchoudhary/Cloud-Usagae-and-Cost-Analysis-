-- ============================================================================
-- Cloud Usage and Cost Analyzer Using SQL
-- Database Schema (MySQL 8.0+ / ANSI SQL Compatible)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS cloud_cost_analyzer;
USE cloud_cost_analyzer;

DROP TABLE IF EXISTS Cloud_Billing;
DROP TABLE IF EXISTS Cloud_Resources;
DROP TABLE IF EXISTS Cloud_Services;

-- 1. Cloud_Services: Master catalog of cloud service categories
CREATE TABLE Cloud_Services (
    service_id      INT PRIMARY KEY AUTO_INCREMENT,
    service_name    VARCHAR(50) NOT NULL UNIQUE,
    category_code   VARCHAR(20) NOT NULL,
    unit_rate_usd   DECIMAL(10, 4) NOT NULL,
    description     VARCHAR(255) NOT NULL
);

-- 2. Cloud_Resources: Monitored cloud infrastructure resources
CREATE TABLE Cloud_Resources (
    resource_id     INT PRIMARY KEY AUTO_INCREMENT,
    resource_code   VARCHAR(64) NOT NULL UNIQUE,
    service_id      INT NOT NULL,
    resource_name   VARCHAR(100) NOT NULL,
    region          VARCHAR(40) NOT NULL,
    instance_tier   VARCHAR(40) NOT NULL,
    usage_hours     DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    utilization_pct DECIMAL(5, 2) NOT NULL CHECK (utilization_pct >= 0 AND utilization_pct <= 100),
    monthly_cost    DECIMAL(12, 2) NOT NULL CHECK (monthly_cost >= 0),
    status          VARCHAR(20) NOT NULL DEFAULT 'Active',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_resources_service
        FOREIGN KEY (service_id) REFERENCES Cloud_Services(service_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 3. Cloud_Billing: Dated billing ledger entries for trend & service analysis
CREATE TABLE Cloud_Billing (
    billing_id      INT PRIMARY KEY AUTO_INCREMENT,
    resource_id     INT NOT NULL,
    service_id      INT NOT NULL,
    billing_date    DATE NOT NULL,
    usage_hours     DECIMAL(10, 2) NOT NULL CHECK (usage_hours >= 0),
    cost_amount     DECIMAL(12, 2) NOT NULL CHECK (cost_amount >= 0),
    CONSTRAINT fk_billing_resource
        FOREIGN KEY (resource_id) REFERENCES Cloud_Resources(resource_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_billing_service
        FOREIGN KEY (service_id) REFERENCES Cloud_Services(service_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX idx_billing_date ON Cloud_Billing (billing_date);
CREATE INDEX idx_billing_service ON Cloud_Billing (service_id);
CREATE INDEX idx_resources_utilization ON Cloud_Resources (utilization_pct);
