-- ============================================================================
-- Cloud Usage and Cost Analyzer Using SQL
-- Analytical SQL Queries Powering Dashboard Metrics
-- ============================================================================

-- 1. Total Cloud Spending & Resource Overview
SELECT
    ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS total_cloud_spending,
    COUNT(DISTINCT r.resource_id)              AS total_resources,
    ROUND(COALESCE(AVG(r.utilization_pct), 0), 1) AS avg_utilization_pct
FROM Cloud_Resources r
LEFT JOIN Cloud_Billing b ON r.resource_id = b.resource_id;

-- 2. Service-Wise Cloud Expenditure & Percentage Share
SELECT
    s.service_id,
    s.service_name,
    COUNT(DISTINCT r.resource_id) AS resource_count,
    ROUND(COALESCE(SUM(b.cost_amount), 0), 2) AS total_service_cost,
    ROUND(
        COALESCE(SUM(b.cost_amount), 0) * 100.0 /
        NULLIF((SELECT SUM(cost_amount) FROM Cloud_Billing), 0),
        2
    ) AS percentage_of_total
FROM Cloud_Services s
LEFT JOIN Cloud_Resources r ON s.service_id = r.service_id
LEFT JOIN Cloud_Billing b   ON r.resource_id = b.resource_id
GROUP BY s.service_id, s.service_name
ORDER BY total_service_cost DESC;

-- 3. Date-Wise Daily Expenditure
SELECT
    b.billing_date AS period_label,
    COUNT(b.billing_id) AS record_count,
    ROUND(SUM(b.usage_hours), 1) AS total_usage_hours,
    ROUND(SUM(b.cost_amount), 2) AS total_cost
FROM Cloud_Billing b
GROUP BY b.billing_date
ORDER BY b.billing_date ASC;

-- 4. Identify the Highest-Spending Cloud Service
SELECT
    s.service_name,
    ROUND(SUM(b.cost_amount), 2) AS highest_spend,
    ROUND(
        SUM(b.cost_amount) * 100.0 /
        NULLIF((SELECT SUM(cost_amount) FROM Cloud_Billing), 0),
        2
    ) AS share_percentage
FROM Cloud_Billing b
INNER JOIN Cloud_Services s ON b.service_id = s.service_id
GROUP BY s.service_id, s.service_name
ORDER BY highest_spend DESC
LIMIT 1;

-- 5. Detect Low-Utilization Resources (Below 20%)
SELECT
    r.resource_code,
    r.resource_name,
    s.service_name,
    r.instance_tier,
    r.utilization_pct,
    r.monthly_cost,
    ROUND(r.monthly_cost * 0.45, 2) AS estimated_monthly_savings
FROM Cloud_Resources r
INNER JOIN Cloud_Services s ON r.service_id = s.service_id
WHERE r.utilization_pct < 20.0
ORDER BY r.monthly_cost DESC;

-- 6. Average Resource Utilization by Service
SELECT
    s.service_name,
    COUNT(r.resource_id) AS resource_count,
    ROUND(AVG(r.utilization_pct), 1) AS avg_utilization_pct,
    SUM(CASE WHEN r.utilization_pct < 20.0 THEN 1 ELSE 0 END) AS underutilized_count
FROM Cloud_Services s
LEFT JOIN Cloud_Resources r ON s.service_id = r.service_id
GROUP BY s.service_id, s.service_name
ORDER BY avg_utilization_pct ASC;
