<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Reporting views (same names as before, so existing references keep
        // working). Regular views always reflect current data — no refresh step
        // needed. Views cannot carry indexes on MySQL; add caching or summary
        // tables if dashboard queries slow down under load.
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW mv_daily_sales_summary AS
            SELECT
              sale_date,
              company_id,
              branch_id,
              COUNT(*) AS transaction_count,
              SUM(total) AS total_sales,
              SUM(total_tax) AS total_tax,
              SUM(total_discount) AS total_discount,
              SUM(paid_amount) AS total_collected,
              SUM(due_amount) AS total_due,
              AVG(total) AS avg_transaction_value
            FROM sales
            WHERE status != 'cancelled'
            GROUP BY sale_date, company_id, branch_id
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW mv_product_performance AS
            SELECT
              si.product_id,
              s.company_id,
              s.branch_id,
              CAST(DATE_FORMAT(s.sale_date, '%Y-%m-01') AS DATE) AS sale_month,
              SUM(si.quantity) AS total_quantity_sold,
              SUM(si.line_total) AS total_revenue,
              SUM(si.cost_price * si.quantity) AS total_cost,
              SUM(si.line_total - (si.cost_price * si.quantity)) AS total_margin,
              COUNT(DISTINCT s.id) AS transaction_count
            FROM sale_items si
            JOIN sales s ON si.sale_id = s.id
            WHERE s.status != 'cancelled'
            GROUP BY si.product_id, s.company_id, s.branch_id, CAST(DATE_FORMAT(s.sale_date, '%Y-%m-01') AS DATE)
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW mv_expiry_alerts AS
            SELECT
              b.id AS batch_id,
              b.company_id,
              b.product_id,
              b.warehouse_id,
              b.batch_no,
              b.expiry_date,
              b.remaining_qty,
              p.name AS product_name,
              p.code AS product_code,
              DATEDIFF(CURRENT_DATE, b.expiry_date) AS days_until_expiry
            FROM batches b
            JOIN products p ON b.product_id = p.id
            WHERE b.status = 'active'
              AND b.expiry_date IS NOT NULL
              AND b.expiry_date <= CURRENT_DATE + INTERVAL 30 DAY
              AND b.remaining_qty > 0
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW mv_stock_health AS
            SELECT
              sl.company_id,
              sl.warehouse_id,
              sl.product_id,
              sl.quantity,
              sl.reserved_quantity,
              sl.avg_cost,
              p.name AS product_name,
              p.code AS product_code,
              p.reorder_level,
              p.min_stock,
              CASE
                WHEN sl.quantity <= 0 THEN 'out_of_stock'
                WHEN sl.quantity <= p.reorder_level THEN 'low_stock'
                WHEN sl.quantity <= p.min_stock THEN 'critical'
                ELSE 'healthy'
              END AS stock_status
            FROM stock_levels sl
            JOIN products p ON sl.product_id = p.id
            WHERE p.is_active = 1
        SQL);

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW mv_customer_lifetime_value AS
            SELECT
              s.company_id,
              s.customer_id,
              c.name AS customer_name,
              c.phone AS customer_phone,
              COUNT(DISTINCT s.id) AS total_orders,
              SUM(s.total) AS total_spent,
              AVG(s.total) AS avg_order_value,
              MIN(s.sale_date) AS first_purchase_date,
              MAX(s.sale_date) AS last_purchase_date,
              DATEDIFF(CURRENT_DATE, MAX(s.sale_date)) AS days_since_last_purchase
            FROM sales s
            JOIN customers c ON s.customer_id = c.id
            WHERE s.status != 'cancelled'
              AND s.customer_id IS NOT NULL
            GROUP BY s.company_id, s.customer_id, c.name, c.phone
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS mv_customer_lifetime_value');
        DB::statement('DROP VIEW IF EXISTS mv_stock_health');
        DB::statement('DROP VIEW IF EXISTS mv_expiry_alerts');
        DB::statement('DROP VIEW IF EXISTS mv_product_performance');
        DB::statement('DROP VIEW IF EXISTS mv_daily_sales_summary');
    }
};
