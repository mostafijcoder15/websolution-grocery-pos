--
-- PostgreSQL database dump (reference only; Laravel uses MySQL migrations)
--

\restrict lkZBlC0aTjthBhrY5I9ZJTn1iKAeOCCP2JOGEbhqDern3mvxDclsRb5VzWLsUWG

-- Dumped from database version 16.15 (Homebrew)
-- Dumped by pg_dump version 16.15 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: btree_gin; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS btree_gin WITH SCHEMA public;


--
-- Name: EXTENSION btree_gin; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION btree_gin IS 'support for indexing common datatypes in GIN';


--
-- Name: pg_trgm; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;


--
-- Name: EXTENSION pg_trgm; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: adjust_stock_level(bigint, bigint, bigint, bigint, bigint, bigint, numeric); Type: FUNCTION; Schema: public; Owner: md.mostafijurrahman
--

CREATE FUNCTION public.adjust_stock_level(p_company_id bigint, p_branch_id bigint, p_warehouse_id bigint, p_product_id bigint, p_variant_id bigint, p_batch_id bigint, p_delta numeric) RETURNS numeric
    LANGUAGE plpgsql
    AS $$
    DECLARE
      v_quantity NUMERIC(15,3);
    BEGIN
      IF p_delta = 0 THEN
        RAISE EXCEPTION 'Stock delta cannot be zero';
      END IF;

      INSERT INTO stock_levels (
        company_id, branch_id, warehouse_id, product_id, variant_id, batch_id,
        quantity, reserved_quantity, avg_cost, updated_at
      )
      VALUES (
        p_company_id, p_branch_id, p_warehouse_id, p_product_id, p_variant_id, p_batch_id,
        GREATEST(p_delta, 0), 0, 0, CURRENT_TIMESTAMP
      )
      ON CONFLICT (company_id, warehouse_id, product_id, variant_id, batch_id)
      DO UPDATE SET
        quantity = stock_levels.quantity + EXCLUDED.quantity,
        updated_at = CURRENT_TIMESTAMP
      WHERE p_delta > 0
      RETURNING quantity INTO v_quantity;

      IF p_delta < 0 THEN
        UPDATE stock_levels
           SET quantity = quantity + p_delta,
               updated_at = CURRENT_TIMESTAMP
         WHERE company_id = p_company_id
           AND warehouse_id = p_warehouse_id
           AND product_id = p_product_id
           AND variant_id IS NOT DISTINCT FROM p_variant_id
           AND batch_id IS NOT DISTINCT FROM p_batch_id
           AND quantity + p_delta >= reserved_quantity
        RETURNING quantity INTO v_quantity;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Insufficient available stock for product %, warehouse %',
            p_product_id, p_warehouse_id;
        END IF;
      END IF;

      RETURN v_quantity;
    END;
    $$;


ALTER FUNCTION public.adjust_stock_level(p_company_id bigint, p_branch_id bigint, p_warehouse_id bigint, p_product_id bigint, p_variant_id bigint, p_batch_id bigint, p_delta numeric) OWNER TO "md.mostafijurrahman";

--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: md.mostafijurrahman
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $$;


ALTER FUNCTION public.update_updated_at_column() OWNER TO "md.mostafijurrahman";

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.audit_logs (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    user_id bigint NOT NULL,
    action character varying(255) NOT NULL,
    entity_type character varying(255) NOT NULL,
    entity_id bigint,
    old_data jsonb,
    new_data jsonb,
    ip_address character varying(255),
    user_agent text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.audit_logs OWNER TO "md.mostafijurrahman";

--
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_logs_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- Name: batches; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.batches (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    product_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    supplier_id bigint,
    purchase_item_id bigint,
    batch_no character varying(255) NOT NULL,
    manufacturing_date date,
    expiry_date date,
    best_before_date date,
    received_qty numeric(15,3) DEFAULT '0'::numeric,
    remaining_qty numeric(15,3) DEFAULT '0'::numeric,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    storage_location character varying(255),
    qc_status character varying(20) DEFAULT 'pending'::character varying,
    qc_checked_by bigint,
    qc_checked_at timestamp(0) without time zone,
    status character varying(20) DEFAULT 'active'::character varying,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_batches_dates CHECK (((manufacturing_date IS NULL) OR (expiry_date IS NULL) OR (expiry_date >= manufacturing_date))),
    CONSTRAINT chk_batches_qc_status CHECK (((qc_status)::text = ANY ((ARRAY['pending'::character varying, 'passed'::character varying, 'failed'::character varying])::text[]))),
    CONSTRAINT chk_batches_received_qty CHECK ((received_qty >= (0)::numeric)),
    CONSTRAINT chk_batches_remaining_lte_received CHECK ((remaining_qty <= received_qty)),
    CONSTRAINT chk_batches_remaining_qty CHECK ((remaining_qty >= (0)::numeric)),
    CONSTRAINT chk_batches_status CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'exhausted'::character varying, 'expired'::character varying, 'written_off'::character varying])::text[]))),
    CONSTRAINT chk_batches_unit_cost CHECK ((unit_cost >= (0)::numeric))
);


ALTER TABLE public.batches OWNER TO "md.mostafijurrahman";

--
-- Name: batches_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.batches_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.batches_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: batches_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.batches_id_seq OWNED BY public.batches.id;


--
-- Name: branches; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.branches (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(100) NOT NULL,
    address text,
    phone character varying(50),
    tax_registration_number character varying(100),
    latitude numeric(10,7),
    longitude numeric(10,7),
    opening_hours jsonb,
    manager_id bigint,
    is_main boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.branches OWNER TO "md.mostafijurrahman";

--
-- Name: branches_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.branches_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.branches_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: branches_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.branches_id_seq OWNED BY public.branches.id;


--
-- Name: brands; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.brands (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    logo character varying(500),
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.brands OWNER TO "md.mostafijurrahman";

--
-- Name: brands_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.brands_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.brands_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: brands_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.brands_id_seq OWNED BY public.brands.id;


--
-- Name: cache; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.cache (
    key character varying(255) NOT NULL,
    value text NOT NULL,
    expiration integer NOT NULL
);


ALTER TABLE public.cache OWNER TO "md.mostafijurrahman";

--
-- Name: cache_locks; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.cache_locks (
    key character varying(255) NOT NULL,
    owner character varying(255) NOT NULL,
    expiration integer NOT NULL
);


ALTER TABLE public.cache_locks OWNER TO "md.mostafijurrahman";

--
-- Name: cash_register_sessions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.cash_register_sessions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    register_id bigint NOT NULL,
    opened_by bigint NOT NULL,
    opened_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    opening_cash numeric(12,2) DEFAULT '0'::numeric,
    expected_cash numeric(12,2) DEFAULT '0'::numeric,
    actual_cash numeric(12,2) DEFAULT '0'::numeric,
    closing_cash numeric(12,2) DEFAULT '0'::numeric,
    difference numeric(12,2) DEFAULT '0'::numeric,
    total_card_sales numeric(12,2) DEFAULT '0'::numeric,
    total_mobile_sales numeric(12,2) DEFAULT '0'::numeric,
    total_bank_transfer numeric(12,2) DEFAULT '0'::numeric,
    total_credit_sales numeric(12,2) DEFAULT '0'::numeric,
    total_gift_card_redeemed numeric(12,2) DEFAULT '0'::numeric,
    cash_drop_total numeric(12,2) DEFAULT '0'::numeric,
    cash_replenishment numeric(12,2) DEFAULT '0'::numeric,
    total_sales_count integer DEFAULT 0,
    total_returns_count integer DEFAULT 0,
    total_returns_amount numeric(12,2) DEFAULT '0'::numeric,
    status character varying(20) DEFAULT 'open'::character varying,
    closed_at timestamp(0) without time zone,
    closed_by bigint,
    note text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT cash_register_sessions_opening_cash_check CHECK ((opening_cash >= (0)::numeric)),
    CONSTRAINT cash_register_sessions_status_check CHECK (((status)::text = ANY ((ARRAY['open'::character varying, 'closed'::character varying])::text[])))
);


ALTER TABLE public.cash_register_sessions OWNER TO "md.mostafijurrahman";

--
-- Name: cash_register_sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.cash_register_sessions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.cash_register_sessions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: cash_register_sessions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.cash_register_sessions_id_seq OWNED BY public.cash_register_sessions.id;


--
-- Name: cash_registers; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.cash_registers (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(100) NOT NULL,
    location character varying(255),
    is_active boolean DEFAULT true,
    assigned_user_id bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.cash_registers OWNER TO "md.mostafijurrahman";

--
-- Name: cash_registers_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.cash_registers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.cash_registers_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: cash_registers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.cash_registers_id_seq OWNED BY public.cash_registers.id;


--
-- Name: categories; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.categories (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    parent_id bigint,
    name character varying(255) NOT NULL,
    slug character varying(255),
    image character varying(500),
    icon character varying(100),
    level integer DEFAULT 0,
    sort_order integer DEFAULT 0,
    tax_profile character varying(50),
    require_expiry_entry boolean DEFAULT false,
    require_batch_entry boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.categories OWNER TO "md.mostafijurrahman";

--
-- Name: categories_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.categories_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.categories_id_seq OWNED BY public.categories.id;


--
-- Name: companies; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.companies (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    legal_name character varying(255),
    tax_id character varying(100),
    email character varying(255),
    phone character varying(50),
    phone_2 character varying(50),
    website character varying(500),
    address jsonb,
    currency character varying(3) DEFAULT 'USD'::character varying,
    logo character varying(500),
    registration_number character varying(100),
    vat_number character varying(100),
    timezone character varying(50) DEFAULT 'UTC'::character varying,
    date_format character varying(20) DEFAULT 'YYYY-MM-DD'::character varying,
    fiscal_year_start_month integer DEFAULT 1,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_companies_fiscal_year_start_month CHECK (((fiscal_year_start_month >= 1) AND (fiscal_year_start_month <= 12)))
);


ALTER TABLE public.companies OWNER TO "md.mostafijurrahman";

--
-- Name: companies_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.companies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.companies_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: companies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.companies_id_seq OWNED BY public.companies.id;


--
-- Name: coupons; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.coupons (
    id bigint NOT NULL,
    code character varying(50) NOT NULL,
    discount_id bigint,
    company_id bigint NOT NULL,
    is_used boolean DEFAULT false,
    used_on timestamp(0) without time zone,
    used_by_customer_id bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.coupons OWNER TO "md.mostafijurrahman";

--
-- Name: coupons_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.coupons_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.coupons_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: coupons_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.coupons_id_seq OWNED BY public.coupons.id;


--
-- Name: currencies; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.currencies (
    id bigint NOT NULL,
    code character varying(3) NOT NULL,
    name character varying(100) NOT NULL,
    symbol character varying(10),
    decimal_places integer DEFAULT 2,
    is_base boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.currencies OWNER TO "md.mostafijurrahman";

--
-- Name: currencies_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.currencies_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.currencies_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: currencies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.currencies_id_seq OWNED BY public.currencies.id;


--
-- Name: customer_addresses; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.customer_addresses (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    customer_id bigint NOT NULL,
    label character varying(50) DEFAULT 'home'::character varying,
    address_line1 text NOT NULL,
    address_line2 text,
    city character varying(100),
    state character varying(100),
    postal_code character varying(20),
    country character varying(100) DEFAULT 'US'::character varying,
    latitude numeric(10,7),
    longitude numeric(10,7),
    phone character varying(50),
    contact_name character varying(255),
    is_default boolean DEFAULT false,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT customer_addresses_label_check CHECK (((label)::text = ANY ((ARRAY['home'::character varying, 'office'::character varying, 'other'::character varying])::text[])))
);


ALTER TABLE public.customer_addresses OWNER TO "md.mostafijurrahman";

--
-- Name: customer_addresses_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.customer_addresses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_addresses_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: customer_addresses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.customer_addresses_id_seq OWNED BY public.customer_addresses.id;


--
-- Name: customer_feedback; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.customer_feedback (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    sale_id bigint,
    customer_id bigint,
    rating smallint,
    feedback_type character varying(20),
    comment text,
    response text,
    responded_by bigint,
    responded_at timestamp(0) without time zone,
    status character varying(20) DEFAULT 'open'::character varying,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_customer_feedback_rating CHECK (((rating >= 1) AND (rating <= 5))),
    CONSTRAINT chk_customer_feedback_status CHECK (((status)::text = ANY ((ARRAY['open'::character varying, 'responded'::character varying, 'closed'::character varying])::text[]))),
    CONSTRAINT chk_customer_feedback_type CHECK (((feedback_type)::text = ANY ((ARRAY['service'::character varying, 'product'::character varying, 'delivery'::character varying, 'overall'::character varying])::text[])))
);


ALTER TABLE public.customer_feedback OWNER TO "md.mostafijurrahman";

--
-- Name: customer_feedback_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.customer_feedback_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_feedback_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: customer_feedback_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.customer_feedback_id_seq OWNED BY public.customer_feedback.id;


--
-- Name: customer_groups; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.customer_groups (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    discount_percent numeric(15,4) DEFAULT '0'::numeric,
    is_default boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.customer_groups OWNER TO "md.mostafijurrahman";

--
-- Name: customer_groups_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.customer_groups_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_groups_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: customer_groups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.customer_groups_id_seq OWNED BY public.customer_groups.id;


--
-- Name: customer_ledger; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.customer_ledger (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    customer_id bigint NOT NULL,
    type character varying(50) NOT NULL,
    reference_type character varying(50),
    reference_id bigint,
    amount numeric(12,2) NOT NULL,
    balance_before numeric(12,2) DEFAULT '0'::numeric,
    balance_after numeric(12,2) DEFAULT '0'::numeric,
    note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT customer_ledger_type_check CHECK (((type)::text = ANY ((ARRAY['sale'::character varying, 'payment'::character varying, 'credit'::character varying, 'debit'::character varying, 'adjustment'::character varying, 'opening'::character varying])::text[])))
);


ALTER TABLE public.customer_ledger OWNER TO "md.mostafijurrahman";

--
-- Name: customer_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.customer_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customer_ledger_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: customer_ledger_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.customer_ledger_id_seq OWNED BY public.customer_ledger.id;


--
-- Name: customers; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.customers (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint,
    group_id bigint,
    name character varying(255) NOT NULL,
    phone character varying(50),
    email character varying(255),
    address jsonb,
    loyalty_points integer DEFAULT 0,
    credit_limit numeric(12,2),
    current_balance numeric(12,2) DEFAULT '0'::numeric,
    total_spent numeric(15,2) DEFAULT '0'::numeric,
    total_visits integer DEFAULT 0,
    last_visit_at timestamp(0) without time zone,
    opening_balance numeric(12,2) DEFAULT '0'::numeric,
    opening_balance_date date,
    date_of_birth date,
    gender character varying(20),
    tax_number character varying(100),
    vip_tier character varying(20) DEFAULT 'standard'::character varying,
    preferred_branch_id bigint,
    preferred_payment_method character varying(50),
    credit_terms_days integer DEFAULT 0,
    referral_code character varying(50),
    referred_by_customer_id bigint,
    notes text,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT customers_loyalty_points_check CHECK ((loyalty_points >= 0)),
    CONSTRAINT customers_vip_tier_check CHECK (((vip_tier)::text = ANY ((ARRAY['standard'::character varying, 'silver'::character varying, 'gold'::character varying, 'platinum'::character varying])::text[])))
);


ALTER TABLE public.customers OWNER TO "md.mostafijurrahman";

--
-- Name: customers_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.customers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.customers_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: customers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.customers_id_seq OWNED BY public.customers.id;


--
-- Name: dead_stock_reports; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.dead_stock_reports (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    report_date date NOT NULL,
    product_id bigint NOT NULL,
    batch_id bigint,
    last_sold_date date,
    days_since_sale integer,
    current_stock numeric(15,3) DEFAULT '0'::numeric,
    stock_value numeric(12,2) DEFAULT '0'::numeric,
    status character varying(20),
    action_taken text,
    resolved_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_dead_stock_reports_status CHECK (((status)::text = ANY ((ARRAY['slow_moving'::character varying, 'obsolete'::character varying, 'expired'::character varying])::text[])))
);


ALTER TABLE public.dead_stock_reports OWNER TO "md.mostafijurrahman";

--
-- Name: dead_stock_reports_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.dead_stock_reports_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.dead_stock_reports_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: dead_stock_reports_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.dead_stock_reports_id_seq OWNED BY public.dead_stock_reports.id;


--
-- Name: delivery_slots; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.delivery_slots (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    day_of_week integer,
    start_time time(0) without time zone NOT NULL,
    end_time time(0) without time zone NOT NULL,
    max_orders integer DEFAULT 10,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT delivery_slots_day_of_week_check CHECK (((day_of_week >= 0) AND (day_of_week <= 6)))
);


ALTER TABLE public.delivery_slots OWNER TO "md.mostafijurrahman";

--
-- Name: delivery_slots_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.delivery_slots_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.delivery_slots_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: delivery_slots_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.delivery_slots_id_seq OWNED BY public.delivery_slots.id;


--
-- Name: discount_applicables; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.discount_applicables (
    id bigint NOT NULL,
    discount_id bigint NOT NULL,
    applicable_id bigint NOT NULL,
    applicable_type character varying(50) NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT discount_applicables_applicable_type_check CHECK (((applicable_type)::text = ANY ((ARRAY['product'::character varying, 'category'::character varying, 'customer'::character varying])::text[])))
);


ALTER TABLE public.discount_applicables OWNER TO "md.mostafijurrahman";

--
-- Name: discount_applicables_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.discount_applicables_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.discount_applicables_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: discount_applicables_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.discount_applicables_id_seq OWNED BY public.discount_applicables.id;


--
-- Name: discounts; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.discounts (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    company_id bigint NOT NULL,
    discount_type character varying(50) NOT NULL,
    discount_value numeric(12,2) NOT NULL,
    applicable_on character varying(50) DEFAULT 'all'::character varying,
    min_purchase_amount numeric(12,2) DEFAULT '0'::numeric,
    max_discount_amount numeric(12,2),
    valid_from date NOT NULL,
    valid_until date NOT NULL,
    usage_count integer DEFAULT 0,
    max_usage_count integer,
    is_active boolean DEFAULT true,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT discounts_applicable_on_check CHECK (((applicable_on)::text = ANY ((ARRAY['products'::character varying, 'categories'::character varying, 'customers'::character varying, 'all'::character varying])::text[]))),
    CONSTRAINT discounts_discount_type_check CHECK (((discount_type)::text = ANY ((ARRAY['percentage'::character varying, 'fixed_amount'::character varying, 'buy_x_get_y'::character varying, 'bundle'::character varying])::text[]))),
    CONSTRAINT discounts_valid_until_check CHECK ((valid_until >= valid_from))
);


ALTER TABLE public.discounts OWNER TO "md.mostafijurrahman";

--
-- Name: discounts_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.discounts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.discounts_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: discounts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.discounts_id_seq OWNED BY public.discounts.id;


--
-- Name: employee_commissions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.employee_commissions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    employee_id bigint NOT NULL,
    sale_id bigint,
    product_id bigint,
    category_id bigint,
    commission_type character varying(20) DEFAULT 'percentage'::character varying,
    sale_amount numeric(12,2) DEFAULT '0'::numeric,
    commission_rate numeric(5,2) DEFAULT '0'::numeric,
    commission_amount numeric(12,2) DEFAULT '0'::numeric,
    status character varying(20) DEFAULT 'pending'::character varying,
    period_start date,
    period_end date,
    approved_by bigint,
    paid_at timestamp(0) without time zone,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_employee_commissions_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'paid'::character varying])::text[]))),
    CONSTRAINT chk_employee_commissions_type CHECK (((commission_type)::text = ANY ((ARRAY['percentage'::character varying, 'fixed'::character varying])::text[])))
);


ALTER TABLE public.employee_commissions OWNER TO "md.mostafijurrahman";

--
-- Name: employee_commissions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.employee_commissions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.employee_commissions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: employee_commissions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.employee_commissions_id_seq OWNED BY public.employee_commissions.id;


--
-- Name: employee_shifts; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.employee_shifts (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    employee_id bigint NOT NULL,
    shift_date date NOT NULL,
    scheduled_start time(0) without time zone,
    scheduled_end time(0) without time zone,
    actual_start time(0) without time zone,
    actual_end time(0) without time zone,
    status character varying(20) DEFAULT 'scheduled'::character varying,
    break_minutes integer DEFAULT 0,
    notes text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_employee_shifts_status CHECK (((status)::text = ANY ((ARRAY['scheduled'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'absent'::character varying, 'late'::character varying])::text[])))
);


ALTER TABLE public.employee_shifts OWNER TO "md.mostafijurrahman";

--
-- Name: employee_shifts_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.employee_shifts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.employee_shifts_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: employee_shifts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.employee_shifts_id_seq OWNED BY public.employee_shifts.id;


--
-- Name: employees; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.employees (
    id bigint NOT NULL,
    user_id bigint,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    employee_code character varying(100) NOT NULL,
    designation character varying(255),
    department character varying(255),
    hire_date date,
    salary numeric(12,2),
    bank_details jsonb,
    pin_code character varying(10),
    commission_rate numeric(5,2) DEFAULT '0'::numeric,
    photo character varying(500),
    emergency_contact_name character varying(255),
    emergency_contact_phone character varying(50),
    national_id character varying(100),
    max_discount_allowed numeric(5,2) DEFAULT '0'::numeric,
    max_void_allowed boolean DEFAULT false,
    can_open_drawer boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone
);


ALTER TABLE public.employees OWNER TO "md.mostafijurrahman";

--
-- Name: employees_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.employees_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.employees_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: employees_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.employees_id_seq OWNED BY public.employees.id;


--
-- Name: exchange_rates; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.exchange_rates (
    id bigint NOT NULL,
    from_currency character varying(3) NOT NULL,
    to_currency character varying(3) NOT NULL,
    rate numeric(15,6) NOT NULL,
    effective_from timestamp(0) without time zone NOT NULL,
    effective_to timestamp(0) without time zone,
    source character varying(100),
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_exchange_rates_from_to CHECK (((from_currency)::text <> (to_currency)::text))
);


ALTER TABLE public.exchange_rates OWNER TO "md.mostafijurrahman";

--
-- Name: exchange_rates_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.exchange_rates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.exchange_rates_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: exchange_rates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.exchange_rates_id_seq OWNED BY public.exchange_rates.id;


--
-- Name: expense_categories; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.expense_categories (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint,
    name character varying(255) NOT NULL,
    type character varying(20) DEFAULT 'operational'::character varying,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_expense_categories_type CHECK (((type)::text = ANY ((ARRAY['fixed'::character varying, 'operational'::character varying])::text[])))
);


ALTER TABLE public.expense_categories OWNER TO "md.mostafijurrahman";

--
-- Name: expense_categories_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.expense_categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.expense_categories_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: expense_categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.expense_categories_id_seq OWNED BY public.expense_categories.id;


--
-- Name: expenses; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.expenses (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    register_session_id bigint,
    category_id bigint NOT NULL,
    payment_method character varying(50),
    amount numeric(12,2) DEFAULT '0'::numeric,
    expense_date date NOT NULL,
    reference character varying(255),
    receipt_image character varying(500),
    recurring boolean DEFAULT false,
    approved_by bigint,
    status character varying(20) DEFAULT 'approved'::character varying,
    note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT chk_expenses_amount CHECK ((amount >= (0)::numeric)),
    CONSTRAINT chk_expenses_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'pending_approval'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);


ALTER TABLE public.expenses OWNER TO "md.mostafijurrahman";

--
-- Name: expenses_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.expenses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.expenses_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: expenses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.expenses_id_seq OWNED BY public.expenses.id;


--
-- Name: failed_jobs; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.failed_jobs (
    id bigint NOT NULL,
    uuid character varying(255) NOT NULL,
    connection text NOT NULL,
    queue text NOT NULL,
    payload text NOT NULL,
    exception text NOT NULL,
    failed_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.failed_jobs OWNER TO "md.mostafijurrahman";

--
-- Name: failed_jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.failed_jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.failed_jobs_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: failed_jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.failed_jobs_id_seq OWNED BY public.failed_jobs.id;


--
-- Name: gift_card_transactions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.gift_card_transactions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    gift_card_id bigint NOT NULL,
    sale_id bigint,
    type character varying(20) NOT NULL,
    amount numeric(12,2) NOT NULL,
    balance_before numeric(12,2) DEFAULT '0'::numeric,
    balance_after numeric(12,2) DEFAULT '0'::numeric,
    reference_note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT gift_card_transactions_type_check CHECK (((type)::text = ANY ((ARRAY['issue'::character varying, 'redeem'::character varying, 'topup'::character varying, 'refund'::character varying, 'expiry_adjustment'::character varying])::text[])))
);


ALTER TABLE public.gift_card_transactions OWNER TO "md.mostafijurrahman";

--
-- Name: gift_card_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.gift_card_transactions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.gift_card_transactions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: gift_card_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.gift_card_transactions_id_seq OWNED BY public.gift_card_transactions.id;


--
-- Name: gift_cards; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.gift_cards (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    card_number character varying(100) NOT NULL,
    pin_hash character varying(255) NOT NULL,
    initial_value numeric(12,2) NOT NULL,
    current_balance numeric(12,2) NOT NULL,
    issued_to_customer_id bigint,
    issued_by_user_id bigint NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying,
    issued_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp(0) without time zone,
    redeemed_at timestamp(0) without time zone,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT gift_cards_current_balance_check CHECK ((current_balance >= (0)::numeric)),
    CONSTRAINT gift_cards_initial_value_check CHECK ((initial_value >= (0)::numeric)),
    CONSTRAINT gift_cards_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'used'::character varying, 'expired'::character varying, 'blocked'::character varying])::text[])))
);


ALTER TABLE public.gift_cards OWNER TO "md.mostafijurrahman";

--
-- Name: gift_cards_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.gift_cards_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.gift_cards_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: gift_cards_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.gift_cards_id_seq OWNED BY public.gift_cards.id;


--
-- Name: home_deliveries; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.home_deliveries (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    sale_id bigint,
    customer_id bigint NOT NULL,
    delivery_slot_id bigint,
    driver_id bigint,
    address_line1 text NOT NULL,
    address_line2 text,
    city character varying(100),
    latitude numeric(10,7),
    longitude numeric(10,7),
    status character varying(20) DEFAULT 'pending'::character varying,
    estimated_delivery_at timestamp(0) without time zone,
    actual_delivery_at timestamp(0) without time zone,
    delivery_fee numeric(12,2) DEFAULT '0'::numeric,
    special_instructions text,
    proof_of_delivery jsonb,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT home_deliveries_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'assigned'::character varying, 'picked_up'::character varying, 'in_transit'::character varying, 'delivered'::character varying, 'failed'::character varying, 'returned'::character varying])::text[])))
);


ALTER TABLE public.home_deliveries OWNER TO "md.mostafijurrahman";

--
-- Name: home_deliveries_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.home_deliveries_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.home_deliveries_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: home_deliveries_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.home_deliveries_id_seq OWNED BY public.home_deliveries.id;


--
-- Name: job_batches; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.job_batches (
    id character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    total_jobs integer NOT NULL,
    pending_jobs integer NOT NULL,
    failed_jobs integer NOT NULL,
    failed_job_ids text NOT NULL,
    options text,
    cancelled_at integer,
    created_at integer NOT NULL,
    finished_at integer
);


ALTER TABLE public.job_batches OWNER TO "md.mostafijurrahman";

--
-- Name: jobs; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.jobs (
    id bigint NOT NULL,
    queue character varying(255) NOT NULL,
    payload text NOT NULL,
    attempts smallint NOT NULL,
    reserved_at integer,
    available_at integer NOT NULL,
    created_at integer NOT NULL
);


ALTER TABLE public.jobs OWNER TO "md.mostafijurrahman";

--
-- Name: jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.jobs_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.jobs_id_seq OWNED BY public.jobs.id;


--
-- Name: kitchen_order_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.kitchen_order_items (
    id bigint NOT NULL,
    kitchen_order_id bigint NOT NULL,
    sale_item_id bigint NOT NULL,
    product_id bigint NOT NULL,
    quantity numeric(15,3) NOT NULL,
    cooking_notes text,
    status character varying(20) DEFAULT 'pending'::character varying,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT kitchen_order_items_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'preparing'::character varying, 'ready'::character varying])::text[])))
);


ALTER TABLE public.kitchen_order_items OWNER TO "md.mostafijurrahman";

--
-- Name: kitchen_order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.kitchen_order_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.kitchen_order_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: kitchen_order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.kitchen_order_items_id_seq OWNED BY public.kitchen_order_items.id;


--
-- Name: kitchen_orders; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.kitchen_orders (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    sale_id bigint NOT NULL,
    order_ticket_no character varying(100) NOT NULL,
    station character varying(50) NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying,
    priority character varying(20) DEFAULT 'normal'::character varying,
    estimated_ready_at timestamp(0) without time zone,
    actual_ready_at timestamp(0) without time zone,
    special_instructions text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT kitchen_orders_priority_check CHECK (((priority)::text = ANY ((ARRAY['normal'::character varying, 'rush'::character varying, 'vip'::character varying])::text[]))),
    CONSTRAINT kitchen_orders_station_check CHECK (((station)::text = ANY ((ARRAY['deli'::character varying, 'bakery'::character varying, 'butcher'::character varying, 'hot_food'::character varying, 'juice_bar'::character varying, 'custom'::character varying])::text[]))),
    CONSTRAINT kitchen_orders_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'preparing'::character varying, 'ready'::character varying, 'picked_up'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.kitchen_orders OWNER TO "md.mostafijurrahman";

--
-- Name: kitchen_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.kitchen_orders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.kitchen_orders_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: kitchen_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.kitchen_orders_id_seq OWNED BY public.kitchen_orders.id;


--
-- Name: loyalty_programs; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.loyalty_programs (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    points_per_currency numeric(15,4) DEFAULT '0'::numeric,
    redemption_rate numeric(15,4) DEFAULT '0'::numeric,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.loyalty_programs OWNER TO "md.mostafijurrahman";

--
-- Name: loyalty_programs_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.loyalty_programs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.loyalty_programs_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: loyalty_programs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.loyalty_programs_id_seq OWNED BY public.loyalty_programs.id;


--
-- Name: loyalty_transactions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.loyalty_transactions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    customer_id bigint NOT NULL,
    program_id bigint NOT NULL,
    sale_id bigint,
    points integer DEFAULT 0,
    type character varying(20) DEFAULT 'earn'::character varying,
    balance_after integer DEFAULT 0,
    note text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT loyalty_transactions_balance_after_check CHECK ((balance_after >= 0)),
    CONSTRAINT loyalty_transactions_type_check CHECK (((type)::text = ANY ((ARRAY['earn'::character varying, 'redeem'::character varying, 'expire'::character varying, 'adjust'::character varying])::text[])))
);


ALTER TABLE public.loyalty_transactions OWNER TO "md.mostafijurrahman";

--
-- Name: loyalty_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.loyalty_transactions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.loyalty_transactions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: loyalty_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.loyalty_transactions_id_seq OWNED BY public.loyalty_transactions.id;


--
-- Name: manufacturers; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.manufacturers (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.manufacturers OWNER TO "md.mostafijurrahman";

--
-- Name: manufacturers_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.manufacturers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.manufacturers_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: manufacturers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.manufacturers_id_seq OWNED BY public.manufacturers.id;


--
-- Name: migrations; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.migrations (
    id integer NOT NULL,
    migration character varying(255) NOT NULL,
    batch integer NOT NULL
);


ALTER TABLE public.migrations OWNER TO "md.mostafijurrahman";

--
-- Name: migrations_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.migrations_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.migrations_id_seq OWNED BY public.migrations.id;


--
-- Name: sales; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.sales (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    register_session_id bigint NOT NULL,
    cashier_id bigint NOT NULL,
    customer_id bigint,
    sale_no character varying(255) NOT NULL,
    sale_date date NOT NULL,
    currency_code character varying(3) DEFAULT 'USD'::character varying,
    currency_rate numeric(15,6) DEFAULT '1'::numeric,
    status character varying(20) DEFAULT 'completed'::character varying,
    payment_status character varying(20) DEFAULT 'paid'::character varying,
    subtotal numeric(12,2) DEFAULT '0'::numeric,
    total_discount numeric(12,2) DEFAULT '0'::numeric,
    total_tax numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2) DEFAULT '0'::numeric,
    paid_amount numeric(12,2) DEFAULT '0'::numeric,
    due_amount numeric(12,2) DEFAULT '0'::numeric,
    change_amount numeric(12,2) DEFAULT '0'::numeric,
    total_items_count integer DEFAULT 0,
    total_weight numeric(15,3) DEFAULT '0'::numeric,
    held_at timestamp(0) without time zone,
    held_by bigint,
    hold_reason text,
    channel character varying(20) DEFAULT 'pos'::character varying,
    original_sale_id bigint,
    return_allowed_until timestamp(0) without time zone,
    device_id character varying(100),
    ip_address character varying(45),
    note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT sales_channel_check CHECK (((channel)::text = ANY ((ARRAY['pos'::character varying, 'online'::character varying, 'phone'::character varying, 'delivery'::character varying])::text[]))),
    CONSTRAINT sales_due_amount_check CHECK ((due_amount >= (0)::numeric)),
    CONSTRAINT sales_payment_status_check CHECK (((payment_status)::text = ANY ((ARRAY['paid'::character varying, 'partial'::character varying, 'unpaid'::character varying, 'overpaid'::character varying])::text[]))),
    CONSTRAINT sales_status_check CHECK (((status)::text = ANY ((ARRAY['completed'::character varying, 'hold'::character varying, 'cancelled'::character varying, 'returned'::character varying])::text[])))
);


ALTER TABLE public.sales OWNER TO "md.mostafijurrahman";

--
-- Name: mv_customer_lifetime_value; Type: MATERIALIZED VIEW; Schema: public; Owner: md.mostafijurrahman
--

CREATE MATERIALIZED VIEW public.mv_customer_lifetime_value AS
 SELECT s.company_id,
    s.customer_id,
    c.name AS customer_name,
    c.phone AS customer_phone,
    count(DISTINCT s.id) AS total_orders,
    sum(s.total) AS total_spent,
    avg(s.total) AS avg_order_value,
    min(s.sale_date) AS first_purchase_date,
    max(s.sale_date) AS last_purchase_date,
    (CURRENT_DATE - max(s.sale_date)) AS days_since_last_purchase
   FROM (public.sales s
     JOIN public.customers c ON ((s.customer_id = c.id)))
  WHERE (((s.status)::text <> 'cancelled'::text) AND (s.customer_id IS NOT NULL))
  GROUP BY s.company_id, s.customer_id, c.name, c.phone
  WITH NO DATA;


ALTER MATERIALIZED VIEW public.mv_customer_lifetime_value OWNER TO "md.mostafijurrahman";

--
-- Name: mv_daily_sales_summary; Type: MATERIALIZED VIEW; Schema: public; Owner: md.mostafijurrahman
--

CREATE MATERIALIZED VIEW public.mv_daily_sales_summary AS
 SELECT sale_date,
    company_id,
    branch_id,
    count(*) AS transaction_count,
    sum(total) AS total_sales,
    sum(total_tax) AS total_tax,
    sum(total_discount) AS total_discount,
    sum(paid_amount) AS total_collected,
    sum(due_amount) AS total_due,
    avg(total) AS avg_transaction_value
   FROM public.sales
  WHERE ((status)::text <> 'cancelled'::text)
  GROUP BY sale_date, company_id, branch_id
  WITH NO DATA;


ALTER MATERIALIZED VIEW public.mv_daily_sales_summary OWNER TO "md.mostafijurrahman";

--
-- Name: products; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.products (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    category_id bigint NOT NULL,
    brand_id bigint,
    manufacturer_id bigint,
    parent_product_id bigint,
    code character varying(255) NOT NULL,
    sku character varying(100),
    name character varying(255) NOT NULL,
    slug character varying(255),
    unit_id bigint NOT NULL,
    purchase_unit_id bigint,
    tax_id bigint,
    cost_price numeric(15,4) DEFAULT '0'::numeric,
    price numeric(15,4) DEFAULT '0'::numeric,
    wholesale_price numeric(15,4) DEFAULT '0'::numeric,
    discount_price numeric(15,4),
    min_stock numeric(15,3) DEFAULT '0'::numeric,
    reorder_level numeric(15,3) DEFAULT '0'::numeric,
    track_batch boolean DEFAULT false,
    has_expiry boolean DEFAULT false,
    is_weighable boolean DEFAULT false,
    tare_weight numeric(10,3) DEFAULT '0'::numeric,
    shelf_life_days integer,
    min_selling_quantity numeric(15,3) DEFAULT '1'::numeric,
    max_discount_percent numeric(5,2),
    weight numeric(15,3),
    image character varying(500),
    gallery jsonb,
    description text,
    barcode_format character varying(20),
    is_serialized boolean DEFAULT false,
    tax_inclusive boolean DEFAULT false,
    print_barcode_on_label boolean DEFAULT false,
    min_age_required integer,
    restricted_sale_hours character varying(50),
    storage_temp_min numeric(5,1),
    storage_temp_max numeric(5,1),
    origin_country character varying(100),
    organic_certified boolean DEFAULT false,
    halal_certified boolean DEFAULT false,
    contains_allergens jsonb,
    nutrition_info jsonb,
    seasonal boolean DEFAULT false,
    season_start date,
    season_end date,
    is_active boolean DEFAULT true,
    featured boolean DEFAULT false,
    created_by bigint,
    updated_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT products_cost_price_check CHECK ((cost_price >= (0)::numeric)),
    CONSTRAINT products_min_stock_check CHECK ((min_stock >= (0)::numeric)),
    CONSTRAINT products_price_check CHECK ((price >= (0)::numeric)),
    CONSTRAINT products_reorder_level_check CHECK ((reorder_level >= (0)::numeric)),
    CONSTRAINT products_wholesale_price_check CHECK ((wholesale_price >= (0)::numeric))
);


ALTER TABLE public.products OWNER TO "md.mostafijurrahman";

--
-- Name: mv_expiry_alerts; Type: MATERIALIZED VIEW; Schema: public; Owner: md.mostafijurrahman
--

CREATE MATERIALIZED VIEW public.mv_expiry_alerts AS
 SELECT b.id AS batch_id,
    b.company_id,
    b.product_id,
    b.warehouse_id,
    b.batch_no,
    b.expiry_date,
    b.remaining_qty,
    p.name AS product_name,
    p.code AS product_code,
    (CURRENT_DATE - b.expiry_date) AS days_until_expiry
   FROM (public.batches b
     JOIN public.products p ON ((b.product_id = p.id)))
  WHERE (((b.status)::text = 'active'::text) AND (b.expiry_date IS NOT NULL) AND (b.expiry_date <= (CURRENT_DATE + '30 days'::interval)) AND (b.remaining_qty > (0)::numeric))
  WITH NO DATA;


ALTER MATERIALIZED VIEW public.mv_expiry_alerts OWNER TO "md.mostafijurrahman";

--
-- Name: sale_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.sale_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    sale_id bigint NOT NULL,
    product_id bigint NOT NULL,
    variant_id bigint,
    unit_id bigint NOT NULL,
    batch_id bigint,
    quantity numeric(15,3) NOT NULL,
    weight numeric(15,3),
    tare_weight numeric(15,3) DEFAULT '0'::numeric,
    unit_price numeric(15,4) DEFAULT '0'::numeric,
    original_unit_price numeric(15,4),
    cost_price numeric(15,4) DEFAULT '0'::numeric,
    discount numeric(12,2) DEFAULT '0'::numeric,
    discount_type character varying(20),
    discount_id bigint,
    tax_rate numeric(15,4) DEFAULT '0'::numeric,
    tax_amount numeric(12,2) DEFAULT '0'::numeric,
    line_total numeric(12,2) DEFAULT '0'::numeric,
    promotion_id bigint,
    is_returned boolean DEFAULT false,
    returned_quantity numeric(15,3) DEFAULT '0'::numeric,
    void_reason text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT sale_items_discount_check CHECK ((discount >= (0)::numeric)),
    CONSTRAINT sale_items_discount_type_check CHECK (((discount_type)::text = ANY ((ARRAY['manual'::character varying, 'promotion'::character varying, 'coupon'::character varying, 'group'::character varying])::text[]))),
    CONSTRAINT sale_items_quantity_check CHECK ((quantity > (0)::numeric)),
    CONSTRAINT sale_items_returned_quantity_check CHECK ((returned_quantity >= (0)::numeric))
);


ALTER TABLE public.sale_items OWNER TO "md.mostafijurrahman";

--
-- Name: mv_product_performance; Type: MATERIALIZED VIEW; Schema: public; Owner: md.mostafijurrahman
--

CREATE MATERIALIZED VIEW public.mv_product_performance AS
 SELECT si.product_id,
    s.company_id,
    s.branch_id,
    date_trunc('month'::text, (s.sale_date)::timestamp with time zone) AS sale_month,
    sum(si.quantity) AS total_quantity_sold,
    sum(si.line_total) AS total_revenue,
    sum((si.cost_price * si.quantity)) AS total_cost,
    sum((si.line_total - (si.cost_price * si.quantity))) AS total_margin,
    count(DISTINCT s.id) AS transaction_count
   FROM (public.sale_items si
     JOIN public.sales s ON ((si.sale_id = s.id)))
  WHERE ((s.status)::text <> 'cancelled'::text)
  GROUP BY si.product_id, s.company_id, s.branch_id, (date_trunc('month'::text, (s.sale_date)::timestamp with time zone))
  WITH NO DATA;


ALTER MATERIALIZED VIEW public.mv_product_performance OWNER TO "md.mostafijurrahman";

--
-- Name: stock_levels; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_levels (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    product_id bigint NOT NULL,
    variant_id bigint,
    batch_id bigint,
    quantity numeric(15,3) DEFAULT '0'::numeric,
    reserved_quantity numeric(15,3) DEFAULT '0'::numeric,
    avg_cost numeric(15,4) DEFAULT '0'::numeric,
    last_counted_at timestamp(0) without time zone,
    last_sold_at timestamp(0) without time zone,
    last_received_at timestamp(0) without time zone,
    reorder_suggested boolean DEFAULT false,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_levels_avg_cost_nonnegative CHECK ((avg_cost >= (0)::numeric)),
    CONSTRAINT chk_stock_levels_quantity CHECK ((quantity >= (0)::numeric)),
    CONSTRAINT chk_stock_levels_reserved_lte_quantity CHECK ((reserved_quantity <= quantity)),
    CONSTRAINT chk_stock_levels_reserved_quantity CHECK ((reserved_quantity >= (0)::numeric))
);


ALTER TABLE public.stock_levels OWNER TO "md.mostafijurrahman";

--
-- Name: mv_stock_health; Type: MATERIALIZED VIEW; Schema: public; Owner: md.mostafijurrahman
--

CREATE MATERIALIZED VIEW public.mv_stock_health AS
 SELECT sl.company_id,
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
            WHEN (sl.quantity <= (0)::numeric) THEN 'out_of_stock'::text
            WHEN (sl.quantity <= p.reorder_level) THEN 'low_stock'::text
            WHEN (sl.quantity <= p.min_stock) THEN 'critical'::text
            ELSE 'healthy'::text
        END AS stock_status
   FROM (public.stock_levels sl
     JOIN public.products p ON ((sl.product_id = p.id)))
  WHERE (p.is_active = true)
  WITH NO DATA;


ALTER MATERIALIZED VIEW public.mv_stock_health OWNER TO "md.mostafijurrahman";

--
-- Name: notification_log; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.notification_log (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    rule_id bigint,
    entity_type character varying(100),
    entity_id bigint,
    message text NOT NULL,
    status character varying(20) DEFAULT 'sent'::character varying,
    sent_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    read_at timestamp(0) without time zone,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_notification_log_status CHECK (((status)::text = ANY ((ARRAY['sent'::character varying, 'failed'::character varying, 'read'::character varying])::text[])))
);


ALTER TABLE public.notification_log OWNER TO "md.mostafijurrahman";

--
-- Name: notification_log_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.notification_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notification_log_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: notification_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.notification_log_id_seq OWNED BY public.notification_log.id;


--
-- Name: notification_rules; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.notification_rules (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint,
    type character varying(50) NOT NULL,
    channel character varying(20) DEFAULT 'in_app'::character varying,
    threshold_value numeric(15,3),
    recipients jsonb,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_notification_rules_channel CHECK (((channel)::text = ANY ((ARRAY['in_app'::character varying, 'email'::character varying, 'sms'::character varying, 'push'::character varying])::text[]))),
    CONSTRAINT chk_notification_rules_type CHECK (((type)::text = ANY ((ARRAY['low_stock'::character varying, 'expiry_alert'::character varying, 'credit_limit'::character varying, 'delivery_delay'::character varying, 'price_change'::character varying, 'new_order'::character varying])::text[])))
);


ALTER TABLE public.notification_rules OWNER TO "md.mostafijurrahman";

--
-- Name: notification_rules_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.notification_rules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.notification_rules_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: notification_rules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.notification_rules_id_seq OWNED BY public.notification_rules.id;


--
-- Name: passkeys; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.passkeys (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    credential_id character varying(255) NOT NULL,
    credential jsonb NOT NULL,
    last_used_at timestamp(0) without time zone,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.passkeys OWNER TO "md.mostafijurrahman";

--
-- Name: passkeys_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.passkeys_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.passkeys_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: passkeys_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.passkeys_id_seq OWNED BY public.passkeys.id;


--
-- Name: password_reset_otps; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.password_reset_otps (
    id bigint NOT NULL,
    email character varying(255) NOT NULL,
    otp_hash character varying(255) NOT NULL,
    expires_at timestamp(0) without time zone,
    verified_at timestamp(0) without time zone,
    attempts integer DEFAULT 0,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.password_reset_otps OWNER TO "md.mostafijurrahman";

--
-- Name: password_reset_otps_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.password_reset_otps_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.password_reset_otps_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: password_reset_otps_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.password_reset_otps_id_seq OWNED BY public.password_reset_otps.id;


--
-- Name: password_reset_tokens; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.password_reset_tokens (
    email character varying(255) NOT NULL,
    token character varying(255) NOT NULL,
    created_at timestamp(0) without time zone
);


ALTER TABLE public.password_reset_tokens OWNER TO "md.mostafijurrahman";

--
-- Name: payment_allocations; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.payment_allocations (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    payment_id bigint NOT NULL,
    allocatable_type character varying(255) NOT NULL,
    allocatable_id bigint NOT NULL,
    amount numeric(12,2) NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT payment_allocations_amount_check CHECK ((amount >= (0)::numeric))
);


ALTER TABLE public.payment_allocations OWNER TO "md.mostafijurrahman";

--
-- Name: payment_allocations_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.payment_allocations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.payment_allocations_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: payment_allocations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.payment_allocations_id_seq OWNED BY public.payment_allocations.id;


--
-- Name: payments; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.payments (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    register_session_id bigint,
    party_type character varying(255),
    party_id bigint,
    payment_method character varying(20) DEFAULT 'cash'::character varying,
    amount numeric(12,2) NOT NULL,
    direction character varying(10) DEFAULT 'in'::character varying,
    currency_code character varying(3) DEFAULT 'USD'::character varying,
    exchange_rate numeric(15,6) DEFAULT '1'::numeric,
    reference_no character varying(255),
    paid_by bigint NOT NULL,
    paid_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    status character varying(20) DEFAULT 'completed'::character varying,
    card_last_four character varying(4),
    card_type character varying(20),
    gateway_transaction_id character varying(255),
    wallet_provider character varying(50),
    split_group_id character varying(100),
    cheque_number character varying(50),
    bank_name character varying(255),
    received_from character varying(255),
    note text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT payments_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT payments_direction_check CHECK (((direction)::text = ANY ((ARRAY['in'::character varying, 'out'::character varying])::text[]))),
    CONSTRAINT payments_payment_method_check CHECK (((payment_method)::text = ANY ((ARRAY['cash'::character varying, 'card'::character varying, 'mobile'::character varying, 'bank'::character varying, 'gift_card'::character varying, 'store_credit'::character varying, 'other'::character varying])::text[]))),
    CONSTRAINT payments_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying, 'failed'::character varying, 'refunded'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.payments OWNER TO "md.mostafijurrahman";

--
-- Name: payments_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.payments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.payments_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: payments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.payments_id_seq OWNED BY public.payments.id;


--
-- Name: permissions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.permissions (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    "group" character varying(100),
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.permissions OWNER TO "md.mostafijurrahman";

--
-- Name: permissions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.permissions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.permissions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: permissions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.permissions_id_seq OWNED BY public.permissions.id;


--
-- Name: personal_access_tokens; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.personal_access_tokens (
    id bigint NOT NULL,
    tokenable_type character varying(255) NOT NULL,
    tokenable_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    token character varying(64) NOT NULL,
    abilities text,
    last_used_at timestamp(0) without time zone,
    expires_at timestamp(0) without time zone,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.personal_access_tokens OWNER TO "md.mostafijurrahman";

--
-- Name: personal_access_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.personal_access_tokens_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.personal_access_tokens_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: personal_access_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.personal_access_tokens_id_seq OWNED BY public.personal_access_tokens.id;


--
-- Name: pre_order_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.pre_order_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    pre_order_id bigint NOT NULL,
    product_id bigint NOT NULL,
    quantity numeric(15,3) NOT NULL,
    unit_price numeric(15,4) DEFAULT '0'::numeric,
    line_total numeric(12,2) DEFAULT '0'::numeric,
    fulfilled_quantity numeric(15,3) DEFAULT '0'::numeric,
    batch_id bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.pre_order_items OWNER TO "md.mostafijurrahman";

--
-- Name: pre_order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.pre_order_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pre_order_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: pre_order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.pre_order_items_id_seq OWNED BY public.pre_order_items.id;


--
-- Name: pre_orders; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.pre_orders (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    customer_id bigint NOT NULL,
    pre_order_no character varying(255) NOT NULL,
    scheduled_date date NOT NULL,
    requested_delivery_date date,
    status character varying(20) DEFAULT 'pending'::character varying,
    subtotal numeric(12,2) DEFAULT '0'::numeric,
    total_discount numeric(12,2) DEFAULT '0'::numeric,
    total_tax numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2) DEFAULT '0'::numeric,
    paid_amount numeric(12,2) DEFAULT '0'::numeric,
    due_amount numeric(12,2) DEFAULT '0'::numeric,
    deposit_amount numeric(12,2) DEFAULT '0'::numeric,
    note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT pre_orders_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'confirmed'::character varying, 'partially_fulfilled'::character varying, 'fulfilled'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.pre_orders OWNER TO "md.mostafijurrahman";

--
-- Name: pre_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.pre_orders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pre_orders_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: pre_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.pre_orders_id_seq OWNED BY public.pre_orders.id;


--
-- Name: price_change_history; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.price_change_history (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    product_id bigint NOT NULL,
    price_type character varying(20) NOT NULL,
    old_price numeric(15,4) NOT NULL,
    new_price numeric(15,4) NOT NULL,
    change_reason text,
    effective_date date,
    changed_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.price_change_history OWNER TO "md.mostafijurrahman";

--
-- Name: price_change_history_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.price_change_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.price_change_history_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: price_change_history_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.price_change_history_id_seq OWNED BY public.price_change_history.id;


--
-- Name: product_barcodes; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.product_barcodes (
    id bigint NOT NULL,
    product_id bigint NOT NULL,
    code character varying(255) NOT NULL,
    type character varying(20) DEFAULT 'primary'::character varying,
    unit_id bigint,
    is_primary boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_product_barcodes_code_not_blank CHECK ((length(btrim((code)::text)) > 0)),
    CONSTRAINT product_barcodes_type_check CHECK (((type)::text = ANY ((ARRAY['primary'::character varying, 'supplier'::character varying, 'internal'::character varying, 'plu'::character varying, 'carton'::character varying])::text[])))
);


ALTER TABLE public.product_barcodes OWNER TO "md.mostafijurrahman";

--
-- Name: product_barcodes_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.product_barcodes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_barcodes_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: product_barcodes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.product_barcodes_id_seq OWNED BY public.product_barcodes.id;


--
-- Name: product_locations; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.product_locations (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    product_id bigint NOT NULL,
    location_id bigint NOT NULL,
    is_primary boolean DEFAULT false,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.product_locations OWNER TO "md.mostafijurrahman";

--
-- Name: product_locations_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.product_locations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_locations_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: product_locations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.product_locations_id_seq OWNED BY public.product_locations.id;


--
-- Name: product_prices; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.product_prices (
    id bigint NOT NULL,
    product_id bigint NOT NULL,
    price_type character varying(20) DEFAULT 'retail'::character varying,
    branch_id bigint,
    effective_from date NOT NULL,
    effective_to date,
    price numeric(15,4) DEFAULT '0'::numeric,
    status character varying(20) DEFAULT 'approved'::character varying,
    approved_by bigint,
    approved_at timestamp(0) without time zone,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_product_prices_branch_scope CHECK (((((price_type)::text = 'branch'::text) AND (branch_id IS NOT NULL)) OR (((price_type)::text = ANY ((ARRAY['retail'::character varying, 'wholesale'::character varying])::text[])) AND (branch_id IS NULL)))),
    CONSTRAINT product_prices_price_check CHECK ((price >= (0)::numeric)),
    CONSTRAINT product_prices_price_type_check CHECK (((price_type)::text = ANY ((ARRAY['retail'::character varying, 'wholesale'::character varying, 'branch'::character varying])::text[]))),
    CONSTRAINT product_prices_status_check CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'pending_approval'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);


ALTER TABLE public.product_prices OWNER TO "md.mostafijurrahman";

--
-- Name: product_prices_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.product_prices_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_prices_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: product_prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.product_prices_id_seq OWNED BY public.product_prices.id;


--
-- Name: product_relationships; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.product_relationships (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    product_id bigint NOT NULL,
    related_product_id bigint NOT NULL,
    relationship_type character varying(20) NOT NULL,
    priority integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT product_relationships_type_check CHECK (((relationship_type)::text = ANY ((ARRAY['cross_sell'::character varying, 'upsell'::character varying, 'frequently_bought'::character varying, 'substitute'::character varying, 'complementary'::character varying])::text[])))
);


ALTER TABLE public.product_relationships OWNER TO "md.mostafijurrahman";

--
-- Name: product_relationships_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.product_relationships_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_relationships_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: product_relationships_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.product_relationships_id_seq OWNED BY public.product_relationships.id;


--
-- Name: product_taxes; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.product_taxes (
    id bigint NOT NULL,
    product_id bigint NOT NULL,
    tax_id bigint NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.product_taxes OWNER TO "md.mostafijurrahman";

--
-- Name: product_taxes_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.product_taxes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_taxes_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: product_taxes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.product_taxes_id_seq OWNED BY public.product_taxes.id;


--
-- Name: product_variants; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.product_variants (
    id bigint NOT NULL,
    product_id bigint NOT NULL,
    name character varying(100),
    sku_suffix character varying(50),
    cost_price numeric(15,4),
    selling_price numeric(15,4),
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT product_variants_cost_price_check CHECK ((cost_price >= (0)::numeric)),
    CONSTRAINT product_variants_selling_price_check CHECK ((selling_price >= (0)::numeric))
);


ALTER TABLE public.product_variants OWNER TO "md.mostafijurrahman";

--
-- Name: product_variants_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.product_variants_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.product_variants_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: product_variants_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.product_variants_id_seq OWNED BY public.product_variants.id;


--
-- Name: products_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.products_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.products_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.products_id_seq OWNED BY public.products.id;


--
-- Name: promotion_categories; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.promotion_categories (
    id bigint NOT NULL,
    promotion_id bigint NOT NULL,
    category_id bigint NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.promotion_categories OWNER TO "md.mostafijurrahman";

--
-- Name: promotion_categories_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.promotion_categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.promotion_categories_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: promotion_categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.promotion_categories_id_seq OWNED BY public.promotion_categories.id;


--
-- Name: promotion_customer_groups; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.promotion_customer_groups (
    id bigint NOT NULL,
    promotion_id bigint NOT NULL,
    customer_group_id bigint NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.promotion_customer_groups OWNER TO "md.mostafijurrahman";

--
-- Name: promotion_customer_groups_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.promotion_customer_groups_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.promotion_customer_groups_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: promotion_customer_groups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.promotion_customer_groups_id_seq OWNED BY public.promotion_customer_groups.id;


--
-- Name: promotion_products; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.promotion_products (
    id bigint NOT NULL,
    promotion_id bigint NOT NULL,
    product_id bigint NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.promotion_products OWNER TO "md.mostafijurrahman";

--
-- Name: promotion_products_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.promotion_products_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.promotion_products_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: promotion_products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.promotion_products_id_seq OWNED BY public.promotion_products.id;


--
-- Name: promotions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.promotions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint,
    name character varying(255) NOT NULL,
    description text,
    type character varying(20) DEFAULT 'percentage'::character varying,
    value numeric(15,4) DEFAULT '0'::numeric,
    buy_quantity integer,
    get_quantity integer,
    get_discount_percent numeric(5,2),
    min_quantity integer,
    min_amount numeric(12,2),
    start_date date NOT NULL,
    end_date date NOT NULL,
    stackable boolean DEFAULT false,
    priority integer DEFAULT 0,
    max_uses_total integer,
    max_uses_per_customer integer,
    current_uses integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT promotions_end_date_check CHECK ((end_date >= start_date)),
    CONSTRAINT promotions_type_check CHECK (((type)::text = ANY ((ARRAY['percentage'::character varying, 'fixed'::character varying, 'bxgy'::character varying, 'promotional_price'::character varying])::text[])))
);


ALTER TABLE public.promotions OWNER TO "md.mostafijurrahman";

--
-- Name: promotions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.promotions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.promotions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: promotions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.promotions_id_seq OWNED BY public.promotions.id;


--
-- Name: purchase_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchase_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    purchase_id bigint NOT NULL,
    product_id bigint NOT NULL,
    variant_id bigint,
    unit_id bigint NOT NULL,
    batch_id bigint,
    quantity numeric(15,3) NOT NULL,
    received_quantity numeric(15,3) DEFAULT '0'::numeric,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    discount numeric(12,2) DEFAULT '0'::numeric,
    tax_rate numeric(15,4) DEFAULT '0'::numeric,
    tax_amount numeric(12,2) DEFAULT '0'::numeric,
    line_total numeric(12,2) DEFAULT '0'::numeric,
    expiry_date date,
    manufacturing_date date,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_purchase_items_discount CHECK ((discount >= (0)::numeric)),
    CONSTRAINT chk_purchase_items_line_total CHECK ((line_total >= (0)::numeric)),
    CONSTRAINT chk_purchase_items_received_lte_quantity CHECK ((received_quantity <= quantity)),
    CONSTRAINT chk_purchase_items_tax_amount CHECK ((tax_amount >= (0)::numeric)),
    CONSTRAINT chk_purchase_items_tax_amount_tbl CHECK ((tax_amount >= (0)::numeric))
);


ALTER TABLE public.purchase_items OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchase_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchase_items_id_seq OWNED BY public.purchase_items.id;


--
-- Name: purchase_order_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchase_order_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    purchase_order_id bigint NOT NULL,
    product_id bigint NOT NULL,
    quantity numeric(15,3) NOT NULL,
    received_quantity numeric(15,3) DEFAULT '0'::numeric,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    line_total numeric(12,2) DEFAULT '0'::numeric,
    note text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_purchase_order_items_quantity CHECK ((quantity > (0)::numeric)),
    CONSTRAINT chk_purchase_order_items_received_quantity CHECK ((received_quantity >= (0)::numeric)),
    CONSTRAINT chk_purchase_order_items_unit_cost CHECK ((unit_cost >= (0)::numeric))
);


ALTER TABLE public.purchase_order_items OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchase_order_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_order_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchase_order_items_id_seq OWNED BY public.purchase_order_items.id;


--
-- Name: purchase_orders; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchase_orders (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    po_no character varying(255) NOT NULL,
    order_date date NOT NULL,
    expected_date date,
    status character varying(20) DEFAULT 'draft'::character varying,
    subtotal numeric(12,2) DEFAULT '0'::numeric,
    discount numeric(12,2) DEFAULT '0'::numeric,
    tax numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2) DEFAULT '0'::numeric,
    note text,
    created_by bigint,
    approved_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT chk_purchase_orders_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'sent'::character varying, 'confirmed'::character varying, 'partially_received'::character varying, 'received'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.purchase_orders OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchase_orders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_orders_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchase_orders_id_seq OWNED BY public.purchase_orders.id;


--
-- Name: purchase_receiving_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchase_receiving_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    receiving_id bigint NOT NULL,
    purchase_item_id bigint NOT NULL,
    product_id bigint NOT NULL,
    batch_id bigint NOT NULL,
    received_quantity numeric(15,3) NOT NULL,
    unit_cost numeric(15,4) DEFAULT '0'::numeric
);


ALTER TABLE public.purchase_receiving_items OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_receiving_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchase_receiving_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_receiving_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_receiving_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchase_receiving_items_id_seq OWNED BY public.purchase_receiving_items.id;


--
-- Name: purchase_receivings; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchase_receivings (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    purchase_id bigint NOT NULL,
    received_date date NOT NULL,
    received_by bigint NOT NULL,
    status character varying(20) DEFAULT 'in_progress'::character varying,
    note text,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_purchase_receivings_status CHECK (((status)::text = ANY ((ARRAY['in_progress'::character varying, 'completed'::character varying])::text[])))
);


ALTER TABLE public.purchase_receivings OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_receivings_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchase_receivings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_receivings_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_receivings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchase_receivings_id_seq OWNED BY public.purchase_receivings.id;


--
-- Name: purchase_return_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchase_return_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    purchase_return_id bigint NOT NULL,
    purchase_item_id bigint NOT NULL,
    product_id bigint NOT NULL,
    quantity numeric(15,3) NOT NULL,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    tax_rate numeric(15,4) DEFAULT '0'::numeric,
    line_total numeric(12,2) DEFAULT '0'::numeric,
    reason text
);


ALTER TABLE public.purchase_return_items OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_return_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchase_return_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_return_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_return_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchase_return_items_id_seq OWNED BY public.purchase_return_items.id;


--
-- Name: purchase_returns; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchase_returns (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    purchase_id bigint NOT NULL,
    return_no character varying(255) NOT NULL,
    return_date date NOT NULL,
    reason text,
    subtotal numeric(12,2) DEFAULT '0'::numeric,
    tax numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2) DEFAULT '0'::numeric,
    refund_amount numeric(12,2) DEFAULT '0'::numeric,
    status character varying(20) DEFAULT 'completed'::character varying,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT chk_purchase_returns_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.purchase_returns OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_returns_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchase_returns_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchase_returns_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchase_returns_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchase_returns_id_seq OWNED BY public.purchase_returns.id;


--
-- Name: purchases; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.purchases (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    purchase_order_id bigint,
    purchase_no character varying(255) NOT NULL,
    reference_no character varying(255),
    purchase_date date NOT NULL,
    received_date date,
    currency_code character varying(3) DEFAULT 'USD'::character varying,
    currency_rate numeric(15,6) DEFAULT '1'::numeric,
    subtotal numeric(12,2) DEFAULT '0'::numeric,
    discount numeric(12,2) DEFAULT '0'::numeric,
    tax numeric(12,2) DEFAULT '0'::numeric,
    shipping_cost numeric(12,2) DEFAULT '0'::numeric,
    other_charges numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2) DEFAULT '0'::numeric,
    paid_amount numeric(12,2) DEFAULT '0'::numeric,
    due_amount numeric(12,2) DEFAULT '0'::numeric,
    due_date date,
    note text,
    created_by bigint,
    approved_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT chk_purchases_due_amount CHECK ((due_amount >= (0)::numeric))
);


ALTER TABLE public.purchases OWNER TO "md.mostafijurrahman";

--
-- Name: purchases_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.purchases_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.purchases_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: purchases_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.purchases_id_seq OWNED BY public.purchases.id;


--
-- Name: quotation_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.quotation_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    quotation_id bigint NOT NULL,
    product_id bigint NOT NULL,
    variant_id bigint,
    unit_id bigint NOT NULL,
    quantity numeric(15,3) NOT NULL,
    unit_price numeric(12,2) DEFAULT '0'::numeric,
    discount numeric(12,2) DEFAULT '0'::numeric,
    discount_type character varying(20),
    tax_rate numeric(8,4) DEFAULT '0'::numeric,
    tax_amount numeric(12,2) DEFAULT '0'::numeric,
    line_total numeric(12,2) DEFAULT '0'::numeric,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.quotation_items OWNER TO "md.mostafijurrahman";

--
-- Name: quotation_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.quotation_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quotation_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: quotation_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.quotation_items_id_seq OWNED BY public.quotation_items.id;


--
-- Name: quotations; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.quotations (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    customer_id bigint,
    quote_no character varying(255) NOT NULL,
    quote_date date NOT NULL,
    valid_until date,
    currency_code character varying(3) DEFAULT 'USD'::character varying,
    currency_rate numeric(15,6) DEFAULT '1'::numeric,
    status character varying(20) DEFAULT 'draft'::character varying,
    subtotal numeric(12,2) DEFAULT '0'::numeric,
    discount numeric(12,2) DEFAULT '0'::numeric,
    tax numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2) DEFAULT '0'::numeric,
    converted_sale_id bigint,
    note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT quotations_status_check CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'sent'::character varying, 'accepted'::character varying, 'expired'::character varying, 'converted'::character varying, 'cancelled'::character varying])::text[]))),
    CONSTRAINT quotations_valid_until_check CHECK (((valid_until IS NULL) OR (valid_until >= quote_date)))
);


ALTER TABLE public.quotations OWNER TO "md.mostafijurrahman";

--
-- Name: quotations_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.quotations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.quotations_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: quotations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.quotations_id_seq OWNED BY public.quotations.id;


--
-- Name: receipt_templates; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.receipt_templates (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint,
    name character varying(255) NOT NULL,
    type character varying(20) DEFAULT 'thermal_80mm'::character varying,
    header_text text,
    footer_text text,
    show_logo boolean DEFAULT true,
    show_tax_breakdown boolean DEFAULT true,
    custom_fields jsonb,
    is_default boolean DEFAULT false,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_receipt_templates_type CHECK (((type)::text = ANY ((ARRAY['thermal_58mm'::character varying, 'thermal_80mm'::character varying, 'A4'::character varying, 'digital'::character varying])::text[])))
);


ALTER TABLE public.receipt_templates OWNER TO "md.mostafijurrahman";

--
-- Name: receipt_templates_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.receipt_templates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.receipt_templates_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: receipt_templates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.receipt_templates_id_seq OWNED BY public.receipt_templates.id;


--
-- Name: register_transactions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.register_transactions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    session_id bigint NOT NULL,
    type character varying(20) NOT NULL,
    reference_id bigint,
    amount numeric(12,2) NOT NULL,
    note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT register_transactions_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT register_transactions_type_check CHECK (((type)::text = ANY ((ARRAY['sale_cash'::character varying, 'cash_in'::character varying, 'cash_out'::character varying, 'expense'::character varying, 'refund'::character varying, 'cash_drop'::character varying, 'cash_replenishment'::character varying])::text[])))
);


ALTER TABLE public.register_transactions OWNER TO "md.mostafijurrahman";

--
-- Name: register_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.register_transactions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.register_transactions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: register_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.register_transactions_id_seq OWNED BY public.register_transactions.id;


--
-- Name: return_reasons; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.return_reasons (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    category character varying(50),
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT return_reasons_category_check CHECK (((category)::text = ANY ((ARRAY['quality'::character varying, 'expiry'::character varying, 'wrong_item'::character varying, 'changed_mind'::character varying, 'damaged'::character varying, 'allergy'::character varying, 'other'::character varying])::text[])))
);


ALTER TABLE public.return_reasons OWNER TO "md.mostafijurrahman";

--
-- Name: return_reasons_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.return_reasons_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.return_reasons_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: return_reasons_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.return_reasons_id_seq OWNED BY public.return_reasons.id;


--
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.role_permissions (
    id bigint NOT NULL,
    role_id bigint NOT NULL,
    permission_id bigint NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.role_permissions OWNER TO "md.mostafijurrahman";

--
-- Name: role_permissions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.role_permissions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.role_permissions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: role_permissions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.role_permissions_id_seq OWNED BY public.role_permissions.id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.roles (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    guard character varying(50) DEFAULT 'web'::character varying,
    is_system boolean DEFAULT false,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.roles OWNER TO "md.mostafijurrahman";

--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;


--
-- Name: sale_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.sale_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sale_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: sale_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.sale_items_id_seq OWNED BY public.sale_items.id;


--
-- Name: sales_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.sales_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sales_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: sales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.sales_id_seq OWNED BY public.sales.id;


--
-- Name: sales_return_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.sales_return_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    sales_return_id bigint NOT NULL,
    sale_item_id bigint NOT NULL,
    product_id bigint NOT NULL,
    quantity numeric(15,3) NOT NULL,
    unit_price numeric(15,4) DEFAULT '0'::numeric,
    cost_price numeric(15,4) DEFAULT '0'::numeric,
    tax_rate numeric(15,4) DEFAULT '0'::numeric,
    line_total numeric(12,2) DEFAULT '0'::numeric,
    reason text
);


ALTER TABLE public.sales_return_items OWNER TO "md.mostafijurrahman";

--
-- Name: sales_return_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.sales_return_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sales_return_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: sales_return_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.sales_return_items_id_seq OWNED BY public.sales_return_items.id;


--
-- Name: sales_returns; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.sales_returns (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    sale_id bigint,
    customer_id bigint,
    store_credit_id bigint,
    return_reason_id bigint,
    return_no character varying(255) NOT NULL,
    return_date date NOT NULL,
    reason text,
    id_verified boolean DEFAULT false,
    subtotal numeric(12,2) DEFAULT '0'::numeric,
    tax numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2) DEFAULT '0'::numeric,
    refund_amount numeric(12,2) DEFAULT '0'::numeric,
    refund_method character varying(20) DEFAULT 'original'::character varying,
    status character varying(20) DEFAULT 'completed'::character varying,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone,
    CONSTRAINT sales_returns_refund_method_check CHECK (((refund_method)::text = ANY ((ARRAY['original'::character varying, 'cash'::character varying, 'store_credit'::character varying, 'gift_card'::character varying])::text[]))),
    CONSTRAINT sales_returns_status_check CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.sales_returns OWNER TO "md.mostafijurrahman";

--
-- Name: sales_returns_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.sales_returns_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.sales_returns_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: sales_returns_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.sales_returns_id_seq OWNED BY public.sales_returns.id;


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.sessions (
    id character varying(255) NOT NULL,
    user_id bigint,
    ip_address character varying(45),
    user_agent text,
    payload text NOT NULL,
    last_activity integer NOT NULL
);


ALTER TABLE public.sessions OWNER TO "md.mostafijurrahman";

--
-- Name: settings; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.settings (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    key character varying(255) NOT NULL,
    value jsonb,
    "group" character varying(100),
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.settings OWNER TO "md.mostafijurrahman";

--
-- Name: settings_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.settings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.settings_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.settings_id_seq OWNED BY public.settings.id;


--
-- Name: shift_assignments; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.shift_assignments (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    employee_id bigint NOT NULL,
    shift_id bigint NOT NULL,
    register_id bigint,
    assigned_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.shift_assignments OWNER TO "md.mostafijurrahman";

--
-- Name: shift_assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.shift_assignments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.shift_assignments_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: shift_assignments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.shift_assignments_id_seq OWNED BY public.shift_assignments.id;


--
-- Name: stock_adjustment_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_adjustment_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    stock_adjustment_id bigint NOT NULL,
    product_id bigint NOT NULL,
    batch_id bigint,
    quantity numeric(15,3) NOT NULL,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    reason text
);


ALTER TABLE public.stock_adjustment_items OWNER TO "md.mostafijurrahman";

--
-- Name: stock_adjustment_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_adjustment_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_adjustment_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_adjustment_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_adjustment_items_id_seq OWNED BY public.stock_adjustment_items.id;


--
-- Name: stock_adjustments; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_adjustments (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    reference_type character varying(20) DEFAULT 'manual'::character varying,
    reference_id bigint,
    reason text,
    status character varying(20) DEFAULT 'draft'::character varying,
    approved_by bigint,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_adjustments_reference_type CHECK (((reference_type)::text = ANY ((ARRAY['manual'::character varying, 'stock_take'::character varying, 'damaged'::character varying, 'expired'::character varying])::text[]))),
    CONSTRAINT chk_stock_adjustments_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'approved'::character varying])::text[])))
);


ALTER TABLE public.stock_adjustments OWNER TO "md.mostafijurrahman";

--
-- Name: stock_adjustments_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_adjustments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_adjustments_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_adjustments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_adjustments_id_seq OWNED BY public.stock_adjustments.id;


--
-- Name: stock_batch_allocations; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_batch_allocations (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    allocatable_type character varying(255) NOT NULL,
    allocatable_id bigint NOT NULL,
    batch_id bigint NOT NULL,
    quantity numeric(15,3) NOT NULL,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.stock_batch_allocations OWNER TO "md.mostafijurrahman";

--
-- Name: stock_batch_allocations_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_batch_allocations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_batch_allocations_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_batch_allocations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_batch_allocations_id_seq OWNED BY public.stock_batch_allocations.id;


--
-- Name: stock_count_schedules; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_count_schedules (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    frequency character varying(20),
    day_of_week integer,
    day_of_month integer,
    last_run_at timestamp(0) without time zone,
    next_run_at timestamp(0) without time zone,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_count_schedules_frequency CHECK (((frequency)::text = ANY ((ARRAY['daily'::character varying, 'weekly'::character varying, 'monthly'::character varying, 'quarterly'::character varying])::text[])))
);


ALTER TABLE public.stock_count_schedules OWNER TO "md.mostafijurrahman";

--
-- Name: stock_count_schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_count_schedules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_count_schedules_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_count_schedules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_count_schedules_id_seq OWNED BY public.stock_count_schedules.id;


--
-- Name: stock_levels_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_levels_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_levels_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_levels_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_levels_id_seq OWNED BY public.stock_levels.id;


--
-- Name: stock_movements; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_movements (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    product_id bigint NOT NULL,
    variant_id bigint,
    batch_id bigint,
    reference_type character varying(50) NOT NULL,
    reference_id bigint,
    reference_no character varying(255),
    movement_type character varying(10) NOT NULL,
    quantity numeric(15,3) NOT NULL,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    balance_after numeric(15,3) DEFAULT '0'::numeric,
    reason text,
    notes text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_movements_balance_after CHECK ((balance_after >= (0)::numeric)),
    CONSTRAINT chk_stock_movements_movement_type CHECK (((movement_type)::text = ANY ((ARRAY['IN'::character varying, 'OUT'::character varying, 'ADJUST'::character varying])::text[]))),
    CONSTRAINT chk_stock_movements_quantity CHECK ((quantity > (0)::numeric)),
    CONSTRAINT chk_stock_movements_unit_cost CHECK ((unit_cost >= (0)::numeric))
);


ALTER TABLE public.stock_movements OWNER TO "md.mostafijurrahman";

--
-- Name: stock_movements_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_movements_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_movements_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_movements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_movements_id_seq OWNED BY public.stock_movements.id;


--
-- Name: stock_take_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_take_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    stock_take_id bigint NOT NULL,
    product_id bigint NOT NULL,
    batch_id bigint,
    system_quantity numeric(15,3) DEFAULT '0'::numeric,
    physical_quantity numeric(15,3) DEFAULT '0'::numeric,
    difference numeric(15,3) DEFAULT '0'::numeric,
    CONSTRAINT chk_stock_take_items_physical_quantity CHECK ((physical_quantity >= (0)::numeric))
);


ALTER TABLE public.stock_take_items OWNER TO "md.mostafijurrahman";

--
-- Name: stock_take_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_take_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_take_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_take_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_take_items_id_seq OWNED BY public.stock_take_items.id;


--
-- Name: stock_takes; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_takes (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    status character varying(20) DEFAULT 'in_progress'::character varying,
    started_by bigint NOT NULL,
    approved_by bigint,
    started_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    approved_at timestamp(0) without time zone,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_takes_status CHECK (((status)::text = ANY ((ARRAY['in_progress'::character varying, 'pending_approval'::character varying, 'approved'::character varying])::text[])))
);


ALTER TABLE public.stock_takes OWNER TO "md.mostafijurrahman";

--
-- Name: stock_takes_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_takes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_takes_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_takes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_takes_id_seq OWNED BY public.stock_takes.id;


--
-- Name: stock_transfer_items; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_transfer_items (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    stock_transfer_id bigint NOT NULL,
    product_id bigint NOT NULL,
    batch_id bigint,
    quantity numeric(15,3) NOT NULL,
    received_quantity numeric(15,3) DEFAULT '0'::numeric,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    note text,
    CONSTRAINT chk_stock_transfer_items_quantity CHECK ((quantity > (0)::numeric)),
    CONSTRAINT chk_stock_transfer_items_received_lte_quantity CHECK ((received_quantity <= quantity)),
    CONSTRAINT chk_stock_transfer_items_received_quantity CHECK ((received_quantity >= (0)::numeric)),
    CONSTRAINT chk_stock_transfer_items_unit_cost CHECK ((unit_cost >= (0)::numeric))
);


ALTER TABLE public.stock_transfer_items OWNER TO "md.mostafijurrahman";

--
-- Name: stock_transfer_items_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_transfer_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_transfer_items_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_transfer_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_transfer_items_id_seq OWNED BY public.stock_transfer_items.id;


--
-- Name: stock_transfers; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.stock_transfers (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    transfer_no character varying(255) NOT NULL,
    from_branch_id bigint NOT NULL,
    from_warehouse_id bigint NOT NULL,
    to_branch_id bigint NOT NULL,
    to_warehouse_id bigint NOT NULL,
    transfer_date date NOT NULL,
    expected_receive_date date,
    received_date date,
    status character varying(20) DEFAULT 'draft'::character varying,
    note text,
    created_by bigint,
    received_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_stock_transfers_status CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'in_transit'::character varying, 'received'::character varying, 'partial'::character varying, 'cancelled'::character varying])::text[])))
);


ALTER TABLE public.stock_transfers OWNER TO "md.mostafijurrahman";

--
-- Name: stock_transfers_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.stock_transfers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.stock_transfers_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: stock_transfers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.stock_transfers_id_seq OWNED BY public.stock_transfers.id;


--
-- Name: store_credit_transactions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.store_credit_transactions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    store_credit_id bigint NOT NULL,
    sale_id bigint,
    type character varying(20) NOT NULL,
    amount numeric(12,2) NOT NULL,
    balance_before numeric(12,2) DEFAULT '0'::numeric,
    balance_after numeric(12,2) DEFAULT '0'::numeric,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT store_credit_transactions_type_check CHECK (((type)::text = ANY ((ARRAY['issue'::character varying, 'redeem'::character varying, 'expire'::character varying])::text[])))
);


ALTER TABLE public.store_credit_transactions OWNER TO "md.mostafijurrahman";

--
-- Name: store_credit_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.store_credit_transactions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.store_credit_transactions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: store_credit_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.store_credit_transactions_id_seq OWNED BY public.store_credit_transactions.id;


--
-- Name: store_credits; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.store_credits (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    customer_id bigint NOT NULL,
    code character varying(100) NOT NULL,
    initial_amount numeric(12,2) NOT NULL,
    current_amount numeric(12,2) NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying,
    reason text,
    issued_by bigint,
    issued_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamp(0) without time zone,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT store_credits_current_amount_check CHECK ((current_amount >= (0)::numeric)),
    CONSTRAINT store_credits_initial_amount_check CHECK ((initial_amount >= (0)::numeric)),
    CONSTRAINT store_credits_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'used'::character varying, 'expired'::character varying])::text[])))
);


ALTER TABLE public.store_credits OWNER TO "md.mostafijurrahman";

--
-- Name: store_credits_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.store_credits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.store_credits_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: store_credits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.store_credits_id_seq OWNED BY public.store_credits.id;


--
-- Name: supplier_ledger; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.supplier_ledger (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    type character varying(50) NOT NULL,
    reference_type character varying(50),
    reference_id bigint,
    amount numeric(12,2) NOT NULL,
    balance_before numeric(12,2) DEFAULT '0'::numeric,
    balance_after numeric(12,2) DEFAULT '0'::numeric,
    note text,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_supplier_ledger_type CHECK (((type)::text = ANY ((ARRAY['purchase'::character varying, 'payment'::character varying, 'credit'::character varying, 'debit'::character varying, 'adjustment'::character varying, 'opening'::character varying])::text[])))
);


ALTER TABLE public.supplier_ledger OWNER TO "md.mostafijurrahman";

--
-- Name: supplier_ledger_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.supplier_ledger_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.supplier_ledger_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: supplier_ledger_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.supplier_ledger_id_seq OWNED BY public.supplier_ledger.id;


--
-- Name: supplier_products; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.supplier_products (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    product_id bigint NOT NULL,
    supplier_product_code character varying(255),
    supplier_product_name character varying(255),
    pack_size numeric(15,3),
    pack_unit_id bigint,
    unit_cost numeric(15,4) DEFAULT '0'::numeric,
    lead_time_days integer,
    min_order_qty numeric(15,3),
    is_preferred boolean DEFAULT false,
    last_supplied_at date,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.supplier_products OWNER TO "md.mostafijurrahman";

--
-- Name: supplier_products_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.supplier_products_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.supplier_products_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: supplier_products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.supplier_products_id_seq OWNED BY public.supplier_products.id;


--
-- Name: suppliers; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.suppliers (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint,
    name character varying(255) NOT NULL,
    contact_name character varying(255),
    email character varying(255),
    phone character varying(50),
    tax_id character varying(100),
    address jsonb,
    opening_balance numeric(12,2) DEFAULT '0'::numeric,
    opening_balance_date date,
    current_balance numeric(12,2) DEFAULT '0'::numeric,
    credit_limit numeric(12,2),
    payment_terms_days integer DEFAULT 0,
    lead_time_days integer DEFAULT 0,
    minimum_order_amount numeric(12,2),
    quality_rating numeric(3,2),
    on_time_delivery_rate numeric(5,2),
    bank_name character varying(255),
    bank_account_number character varying(100),
    bank_routing_number character varying(100),
    payment_method_preference character varying(50),
    website character varying(500),
    notes text,
    is_active boolean DEFAULT true,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone
);


ALTER TABLE public.suppliers OWNER TO "md.mostafijurrahman";

--
-- Name: suppliers_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.suppliers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.suppliers_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: suppliers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.suppliers_id_seq OWNED BY public.suppliers.id;


--
-- Name: system_logs; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.system_logs (
    id bigint NOT NULL,
    level character varying(50) NOT NULL,
    message text NOT NULL,
    context jsonb,
    trace text,
    user_id bigint,
    company_id bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_system_logs_level CHECK (((level)::text = ANY ((ARRAY['error'::character varying, 'warning'::character varying, 'info'::character varying, 'debug'::character varying])::text[])))
);


ALTER TABLE public.system_logs OWNER TO "md.mostafijurrahman";

--
-- Name: system_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.system_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.system_logs_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: system_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.system_logs_id_seq OWNED BY public.system_logs.id;


--
-- Name: taxes; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.taxes (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    code character varying(50),
    rate numeric(15,4) DEFAULT '0'::numeric,
    type character varying(20) DEFAULT 'percentage'::character varying,
    is_compound boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT taxes_type_check CHECK (((type)::text = ANY ((ARRAY['percentage'::character varying, 'fixed'::character varying])::text[])))
);


ALTER TABLE public.taxes OWNER TO "md.mostafijurrahman";

--
-- Name: taxes_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.taxes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.taxes_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: taxes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.taxes_id_seq OWNED BY public.taxes.id;


--
-- Name: unit_conversions; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.unit_conversions (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    product_id bigint,
    from_unit_id bigint NOT NULL,
    to_unit_id bigint NOT NULL,
    factor numeric(15,4) NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unit_conversions_factor_check CHECK ((factor > (0)::numeric)),
    CONSTRAINT unit_conversions_from_to_check CHECK ((from_unit_id <> to_unit_id))
);


ALTER TABLE public.unit_conversions OWNER TO "md.mostafijurrahman";

--
-- Name: unit_conversions_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.unit_conversions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.unit_conversions_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: unit_conversions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.unit_conversions_id_seq OWNED BY public.unit_conversions.id;


--
-- Name: units; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.units (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    name character varying(255) NOT NULL,
    short_code character varying(50),
    base_type character varying(20) DEFAULT 'discrete'::character varying,
    decimal_places integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT units_base_type_check CHECK (((base_type)::text = ANY ((ARRAY['discrete'::character varying, 'weight'::character varying, 'volume'::character varying])::text[])))
);


ALTER TABLE public.units OWNER TO "md.mostafijurrahman";

--
-- Name: units_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.units_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.units_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: units_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.units_id_seq OWNED BY public.units.id;


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.user_roles (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    role_id bigint NOT NULL,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.user_roles OWNER TO "md.mostafijurrahman";

--
-- Name: user_roles_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.user_roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.user_roles_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: user_roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.user_roles_id_seq OWNED BY public.user_roles.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(50),
    avatar character varying(500),
    email_verified_at timestamp(0) without time zone,
    password character varying(255) NOT NULL,
    two_factor_secret text,
    two_factor_recovery_codes text,
    two_factor_confirmed_at timestamp(0) without time zone,
    remember_token character varying(100),
    company_id bigint NOT NULL,
    branch_id bigint,
    is_active boolean DEFAULT true,
    last_login_at timestamp(0) without time zone,
    created_by bigint,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamp(0) without time zone
);


ALTER TABLE public.users OWNER TO "md.mostafijurrahman";

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: warehouse_locations; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.warehouse_locations (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    warehouse_id bigint NOT NULL,
    zone character varying(50),
    aisle character varying(50),
    rack character varying(50),
    shelf character varying(50),
    bin character varying(50),
    location_code character varying(100) NOT NULL,
    capacity numeric(15,3),
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.warehouse_locations OWNER TO "md.mostafijurrahman";

--
-- Name: warehouse_locations_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.warehouse_locations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.warehouse_locations_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: warehouse_locations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.warehouse_locations_id_seq OWNED BY public.warehouse_locations.id;


--
-- Name: warehouses; Type: TABLE; Schema: public; Owner: md.mostafijurrahman
--

CREATE TABLE public.warehouses (
    id bigint NOT NULL,
    company_id bigint NOT NULL,
    branch_id bigint,
    name character varying(255) NOT NULL,
    code character varying(100) NOT NULL,
    type character varying(20) DEFAULT 'store'::character varying,
    address text,
    phone character varying(50),
    manager_id bigint,
    capacity numeric(15,3),
    temperature_zone character varying(50) DEFAULT 'ambient'::character varying,
    is_default boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp(0) without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_warehouses_temperature_zone CHECK (((temperature_zone)::text = ANY ((ARRAY['ambient'::character varying, 'refrigerated'::character varying, 'frozen'::character varying])::text[]))),
    CONSTRAINT chk_warehouses_type CHECK (((type)::text = ANY ((ARRAY['store'::character varying, 'cold'::character varying, 'central'::character varying])::text[])))
);


ALTER TABLE public.warehouses OWNER TO "md.mostafijurrahman";

--
-- Name: warehouses_id_seq; Type: SEQUENCE; Schema: public; Owner: md.mostafijurrahman
--

CREATE SEQUENCE public.warehouses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.warehouses_id_seq OWNER TO "md.mostafijurrahman";

--
-- Name: warehouses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: md.mostafijurrahman
--

ALTER SEQUENCE public.warehouses_id_seq OWNED BY public.warehouses.id;


--
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- Name: batches id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches ALTER COLUMN id SET DEFAULT nextval('public.batches_id_seq'::regclass);


--
-- Name: branches id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.branches ALTER COLUMN id SET DEFAULT nextval('public.branches_id_seq'::regclass);


--
-- Name: brands id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.brands ALTER COLUMN id SET DEFAULT nextval('public.brands_id_seq'::regclass);


--
-- Name: cash_register_sessions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_register_sessions ALTER COLUMN id SET DEFAULT nextval('public.cash_register_sessions_id_seq'::regclass);


--
-- Name: cash_registers id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_registers ALTER COLUMN id SET DEFAULT nextval('public.cash_registers_id_seq'::regclass);


--
-- Name: categories id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.categories ALTER COLUMN id SET DEFAULT nextval('public.categories_id_seq'::regclass);


--
-- Name: companies id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.companies ALTER COLUMN id SET DEFAULT nextval('public.companies_id_seq'::regclass);


--
-- Name: coupons id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.coupons ALTER COLUMN id SET DEFAULT nextval('public.coupons_id_seq'::regclass);


--
-- Name: currencies id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.currencies ALTER COLUMN id SET DEFAULT nextval('public.currencies_id_seq'::regclass);


--
-- Name: customer_addresses id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_addresses ALTER COLUMN id SET DEFAULT nextval('public.customer_addresses_id_seq'::regclass);


--
-- Name: customer_feedback id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_feedback ALTER COLUMN id SET DEFAULT nextval('public.customer_feedback_id_seq'::regclass);


--
-- Name: customer_groups id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_groups ALTER COLUMN id SET DEFAULT nextval('public.customer_groups_id_seq'::regclass);


--
-- Name: customer_ledger id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_ledger ALTER COLUMN id SET DEFAULT nextval('public.customer_ledger_id_seq'::regclass);


--
-- Name: customers id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers ALTER COLUMN id SET DEFAULT nextval('public.customers_id_seq'::regclass);


--
-- Name: dead_stock_reports id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports ALTER COLUMN id SET DEFAULT nextval('public.dead_stock_reports_id_seq'::regclass);


--
-- Name: delivery_slots id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.delivery_slots ALTER COLUMN id SET DEFAULT nextval('public.delivery_slots_id_seq'::regclass);


--
-- Name: discount_applicables id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discount_applicables ALTER COLUMN id SET DEFAULT nextval('public.discount_applicables_id_seq'::regclass);


--
-- Name: discounts id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discounts ALTER COLUMN id SET DEFAULT nextval('public.discounts_id_seq'::regclass);


--
-- Name: employee_commissions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions ALTER COLUMN id SET DEFAULT nextval('public.employee_commissions_id_seq'::regclass);


--
-- Name: employee_shifts id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_shifts ALTER COLUMN id SET DEFAULT nextval('public.employee_shifts_id_seq'::regclass);


--
-- Name: employees id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employees ALTER COLUMN id SET DEFAULT nextval('public.employees_id_seq'::regclass);


--
-- Name: exchange_rates id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.exchange_rates ALTER COLUMN id SET DEFAULT nextval('public.exchange_rates_id_seq'::regclass);


--
-- Name: expense_categories id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expense_categories ALTER COLUMN id SET DEFAULT nextval('public.expense_categories_id_seq'::regclass);


--
-- Name: expenses id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses ALTER COLUMN id SET DEFAULT nextval('public.expenses_id_seq'::regclass);


--
-- Name: failed_jobs id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.failed_jobs ALTER COLUMN id SET DEFAULT nextval('public.failed_jobs_id_seq'::regclass);


--
-- Name: gift_card_transactions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_card_transactions ALTER COLUMN id SET DEFAULT nextval('public.gift_card_transactions_id_seq'::regclass);


--
-- Name: gift_cards id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_cards ALTER COLUMN id SET DEFAULT nextval('public.gift_cards_id_seq'::regclass);


--
-- Name: home_deliveries id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries ALTER COLUMN id SET DEFAULT nextval('public.home_deliveries_id_seq'::regclass);


--
-- Name: jobs id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.jobs ALTER COLUMN id SET DEFAULT nextval('public.jobs_id_seq'::regclass);


--
-- Name: kitchen_order_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_order_items ALTER COLUMN id SET DEFAULT nextval('public.kitchen_order_items_id_seq'::regclass);


--
-- Name: kitchen_orders id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_orders ALTER COLUMN id SET DEFAULT nextval('public.kitchen_orders_id_seq'::regclass);


--
-- Name: loyalty_programs id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_programs ALTER COLUMN id SET DEFAULT nextval('public.loyalty_programs_id_seq'::regclass);


--
-- Name: loyalty_transactions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_transactions ALTER COLUMN id SET DEFAULT nextval('public.loyalty_transactions_id_seq'::regclass);


--
-- Name: manufacturers id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.manufacturers ALTER COLUMN id SET DEFAULT nextval('public.manufacturers_id_seq'::regclass);


--
-- Name: migrations id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.migrations ALTER COLUMN id SET DEFAULT nextval('public.migrations_id_seq'::regclass);


--
-- Name: notification_log id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_log ALTER COLUMN id SET DEFAULT nextval('public.notification_log_id_seq'::regclass);


--
-- Name: notification_rules id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_rules ALTER COLUMN id SET DEFAULT nextval('public.notification_rules_id_seq'::regclass);


--
-- Name: passkeys id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.passkeys ALTER COLUMN id SET DEFAULT nextval('public.passkeys_id_seq'::regclass);


--
-- Name: password_reset_otps id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.password_reset_otps ALTER COLUMN id SET DEFAULT nextval('public.password_reset_otps_id_seq'::regclass);


--
-- Name: payment_allocations id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payment_allocations ALTER COLUMN id SET DEFAULT nextval('public.payment_allocations_id_seq'::regclass);


--
-- Name: payments id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payments ALTER COLUMN id SET DEFAULT nextval('public.payments_id_seq'::regclass);


--
-- Name: permissions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.permissions ALTER COLUMN id SET DEFAULT nextval('public.permissions_id_seq'::regclass);


--
-- Name: personal_access_tokens id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.personal_access_tokens ALTER COLUMN id SET DEFAULT nextval('public.personal_access_tokens_id_seq'::regclass);


--
-- Name: pre_order_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_order_items ALTER COLUMN id SET DEFAULT nextval('public.pre_order_items_id_seq'::regclass);


--
-- Name: pre_orders id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_orders ALTER COLUMN id SET DEFAULT nextval('public.pre_orders_id_seq'::regclass);


--
-- Name: price_change_history id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.price_change_history ALTER COLUMN id SET DEFAULT nextval('public.price_change_history_id_seq'::regclass);


--
-- Name: product_barcodes id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_barcodes ALTER COLUMN id SET DEFAULT nextval('public.product_barcodes_id_seq'::regclass);


--
-- Name: product_locations id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_locations ALTER COLUMN id SET DEFAULT nextval('public.product_locations_id_seq'::regclass);


--
-- Name: product_prices id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_prices ALTER COLUMN id SET DEFAULT nextval('public.product_prices_id_seq'::regclass);


--
-- Name: product_relationships id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_relationships ALTER COLUMN id SET DEFAULT nextval('public.product_relationships_id_seq'::regclass);


--
-- Name: product_taxes id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_taxes ALTER COLUMN id SET DEFAULT nextval('public.product_taxes_id_seq'::regclass);


--
-- Name: product_variants id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_variants ALTER COLUMN id SET DEFAULT nextval('public.product_variants_id_seq'::regclass);


--
-- Name: products id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products ALTER COLUMN id SET DEFAULT nextval('public.products_id_seq'::regclass);


--
-- Name: promotion_categories id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_categories ALTER COLUMN id SET DEFAULT nextval('public.promotion_categories_id_seq'::regclass);


--
-- Name: promotion_customer_groups id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_customer_groups ALTER COLUMN id SET DEFAULT nextval('public.promotion_customer_groups_id_seq'::regclass);


--
-- Name: promotion_products id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_products ALTER COLUMN id SET DEFAULT nextval('public.promotion_products_id_seq'::regclass);


--
-- Name: promotions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotions ALTER COLUMN id SET DEFAULT nextval('public.promotions_id_seq'::regclass);


--
-- Name: purchase_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items ALTER COLUMN id SET DEFAULT nextval('public.purchase_items_id_seq'::regclass);


--
-- Name: purchase_order_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_order_items ALTER COLUMN id SET DEFAULT nextval('public.purchase_order_items_id_seq'::regclass);


--
-- Name: purchase_orders id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders ALTER COLUMN id SET DEFAULT nextval('public.purchase_orders_id_seq'::regclass);


--
-- Name: purchase_receiving_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items ALTER COLUMN id SET DEFAULT nextval('public.purchase_receiving_items_id_seq'::regclass);


--
-- Name: purchase_receivings id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receivings ALTER COLUMN id SET DEFAULT nextval('public.purchase_receivings_id_seq'::regclass);


--
-- Name: purchase_return_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_return_items ALTER COLUMN id SET DEFAULT nextval('public.purchase_return_items_id_seq'::regclass);


--
-- Name: purchase_returns id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns ALTER COLUMN id SET DEFAULT nextval('public.purchase_returns_id_seq'::regclass);


--
-- Name: purchases id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases ALTER COLUMN id SET DEFAULT nextval('public.purchases_id_seq'::regclass);


--
-- Name: quotation_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotation_items ALTER COLUMN id SET DEFAULT nextval('public.quotation_items_id_seq'::regclass);


--
-- Name: quotations id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations ALTER COLUMN id SET DEFAULT nextval('public.quotations_id_seq'::regclass);


--
-- Name: receipt_templates id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.receipt_templates ALTER COLUMN id SET DEFAULT nextval('public.receipt_templates_id_seq'::regclass);


--
-- Name: register_transactions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.register_transactions ALTER COLUMN id SET DEFAULT nextval('public.register_transactions_id_seq'::regclass);


--
-- Name: return_reasons id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.return_reasons ALTER COLUMN id SET DEFAULT nextval('public.return_reasons_id_seq'::regclass);


--
-- Name: role_permissions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.role_permissions ALTER COLUMN id SET DEFAULT nextval('public.role_permissions_id_seq'::regclass);


--
-- Name: roles id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: sale_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items ALTER COLUMN id SET DEFAULT nextval('public.sale_items_id_seq'::regclass);


--
-- Name: sales id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales ALTER COLUMN id SET DEFAULT nextval('public.sales_id_seq'::regclass);


--
-- Name: sales_return_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_return_items ALTER COLUMN id SET DEFAULT nextval('public.sales_return_items_id_seq'::regclass);


--
-- Name: sales_returns id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns ALTER COLUMN id SET DEFAULT nextval('public.sales_returns_id_seq'::regclass);


--
-- Name: settings id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.settings ALTER COLUMN id SET DEFAULT nextval('public.settings_id_seq'::regclass);


--
-- Name: shift_assignments id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments ALTER COLUMN id SET DEFAULT nextval('public.shift_assignments_id_seq'::regclass);


--
-- Name: stock_adjustment_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustment_items ALTER COLUMN id SET DEFAULT nextval('public.stock_adjustment_items_id_seq'::regclass);


--
-- Name: stock_adjustments id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustments ALTER COLUMN id SET DEFAULT nextval('public.stock_adjustments_id_seq'::regclass);


--
-- Name: stock_batch_allocations id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_batch_allocations ALTER COLUMN id SET DEFAULT nextval('public.stock_batch_allocations_id_seq'::regclass);


--
-- Name: stock_count_schedules id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_count_schedules ALTER COLUMN id SET DEFAULT nextval('public.stock_count_schedules_id_seq'::regclass);


--
-- Name: stock_levels id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels ALTER COLUMN id SET DEFAULT nextval('public.stock_levels_id_seq'::regclass);


--
-- Name: stock_movements id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements ALTER COLUMN id SET DEFAULT nextval('public.stock_movements_id_seq'::regclass);


--
-- Name: stock_take_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items ALTER COLUMN id SET DEFAULT nextval('public.stock_take_items_id_seq'::regclass);


--
-- Name: stock_takes id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_takes ALTER COLUMN id SET DEFAULT nextval('public.stock_takes_id_seq'::regclass);


--
-- Name: stock_transfer_items id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfer_items ALTER COLUMN id SET DEFAULT nextval('public.stock_transfer_items_id_seq'::regclass);


--
-- Name: stock_transfers id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers ALTER COLUMN id SET DEFAULT nextval('public.stock_transfers_id_seq'::regclass);


--
-- Name: store_credit_transactions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credit_transactions ALTER COLUMN id SET DEFAULT nextval('public.store_credit_transactions_id_seq'::regclass);


--
-- Name: store_credits id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credits ALTER COLUMN id SET DEFAULT nextval('public.store_credits_id_seq'::regclass);


--
-- Name: supplier_ledger id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_ledger ALTER COLUMN id SET DEFAULT nextval('public.supplier_ledger_id_seq'::regclass);


--
-- Name: supplier_products id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_products ALTER COLUMN id SET DEFAULT nextval('public.supplier_products_id_seq'::regclass);


--
-- Name: suppliers id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.suppliers ALTER COLUMN id SET DEFAULT nextval('public.suppliers_id_seq'::regclass);


--
-- Name: system_logs id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.system_logs ALTER COLUMN id SET DEFAULT nextval('public.system_logs_id_seq'::regclass);


--
-- Name: taxes id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.taxes ALTER COLUMN id SET DEFAULT nextval('public.taxes_id_seq'::regclass);


--
-- Name: unit_conversions id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.unit_conversions ALTER COLUMN id SET DEFAULT nextval('public.unit_conversions_id_seq'::regclass);


--
-- Name: units id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.units ALTER COLUMN id SET DEFAULT nextval('public.units_id_seq'::regclass);


--
-- Name: user_roles id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.user_roles ALTER COLUMN id SET DEFAULT nextval('public.user_roles_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: warehouse_locations id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouse_locations ALTER COLUMN id SET DEFAULT nextval('public.warehouse_locations_id_seq'::regclass);


--
-- Name: warehouses id; Type: DEFAULT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouses ALTER COLUMN id SET DEFAULT nextval('public.warehouses_id_seq'::regclass);


--
-- Data for Name: audit_logs; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.audit_logs (id, company_id, branch_id, user_id, action, entity_type, entity_id, old_data, new_data, ip_address, user_agent, created_at) FROM stdin;
\.


--
-- Data for Name: batches; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.batches (id, company_id, product_id, warehouse_id, supplier_id, purchase_item_id, batch_no, manufacturing_date, expiry_date, best_before_date, received_qty, remaining_qty, unit_cost, storage_location, qc_status, qc_checked_by, qc_checked_at, status, created_at, updated_at) FROM stdin;
15	1	33	7	\N	\N	B-0033	2026-07-12	2027-07-07	\N	63.000	43.000	780.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
16	1	34	7	\N	\N	B-0034	2026-07-12	2027-03-29	\N	64.000	44.000	240.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
17	1	35	7	\N	\N	B-0035	2026-07-12	2026-09-14	\N	65.000	45.000	85.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
18	1	36	7	\N	\N	B-0036	2026-07-12	2026-09-22	\N	66.000	46.000	130.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
19	1	37	7	\N	\N	B-0037	2026-07-12	2026-12-09	\N	67.000	47.000	180.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
20	1	38	7	\N	\N	B-0038	2026-07-12	2027-03-09	\N	68.000	48.000	110.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
21	1	39	7	\N	\N	B-0039	2026-07-12	2026-09-30	\N	69.000	49.000	95.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
22	1	41	7	\N	\N	B-0041	2026-07-12	2027-01-08	\N	71.000	51.000	45.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
23	1	42	7	\N	\N	B-0042	2026-07-12	2027-02-07	\N	72.000	52.000	110.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
24	1	43	7	\N	\N	B-0043	2026-07-12	2026-11-09	\N	73.000	53.000	70.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
25	1	44	7	\N	\N	B-0044	2026-07-12	2027-10-15	\N	74.000	54.000	150.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
26	1	46	7	\N	\N	B-0046	2026-07-12	2027-08-26	\N	76.000	56.000	90.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
27	1	56	7	\N	\N	B-0056	2026-07-12	2027-10-15	\N	86.000	66.000	380.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
28	1	57	7	\N	\N	B-0057	2026-07-12	2027-03-29	\N	87.000	67.000	150.0000	\N	passed	\N	\N	active	2026-09-10 04:27:41	2026-09-10 04:27:41
\.


--
-- Data for Name: branches; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.branches (id, company_id, name, code, address, phone, tax_registration_number, latitude, longitude, opening_hours, manager_id, is_main, is_active, created_at, updated_at) FROM stdin;
1	1	Downtown Main	MAIN	9746 Koepp Well Suite 283\nHaileyton, CO 97748	+1-727-671-8081	\N	\N	\N	\N	\N	t	t	2026-09-10 04:20:29	2026-09-10 04:20:29
2	1	Uptown Branch	WN-395	811 Macejkovic Trail\nAdityabury, IN 90255-3578	+1.804.982.8134	\N	\N	\N	\N	\N	f	t	2026-09-10 04:20:29	2026-09-10 04:20:29
\.


--
-- Data for Name: brands; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.brands (id, company_id, name, logo, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: cache; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.cache (key, value, expiration) FROM stdin;
smart-pos-cache-dc44958e29ffba8b810d21377ae366b5:timer	i:1789035984;	1789035984
smart-pos-cache-dc44958e29ffba8b810d21377ae366b5	i:1;	1789035984
\.


--
-- Data for Name: cache_locks; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.cache_locks (key, owner, expiration) FROM stdin;
\.


--
-- Data for Name: cash_register_sessions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.cash_register_sessions (id, company_id, branch_id, register_id, opened_by, opened_at, opening_cash, expected_cash, actual_cash, closing_cash, difference, total_card_sales, total_mobile_sales, total_bank_transfer, total_credit_sales, total_gift_card_redeemed, cash_drop_total, cash_replenishment, total_sales_count, total_returns_count, total_returns_amount, status, closed_at, closed_by, note, created_at, updated_at) FROM stdin;
3	1	1	3	1	2026-08-11 00:00:00	10000.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0	0	0.00	open	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41
4	1	2	4	1	2026-08-11 00:00:00	10000.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0.00	0	0	0.00	open	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41
\.


--
-- Data for Name: cash_registers; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.cash_registers (id, company_id, branch_id, name, code, location, is_active, assigned_user_id, created_at, updated_at) FROM stdin;
3	1	1	Counter-1	COUNTER1	\N	t	\N	2026-09-10 04:27:41	2026-09-10 04:27:41
4	1	2	Counter-2	COUNTER2	\N	t	\N	2026-09-10 04:27:41	2026-09-10 04:27:41
\.


--
-- Data for Name: categories; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.categories (id, company_id, parent_id, name, slug, image, icon, level, sort_order, tax_profile, require_expiry_entry, require_batch_entry, is_active, created_at, updated_at) FROM stdin;
25	1	\N	Rice & Grains	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
26	1	\N	Cooking Oil	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
27	1	\N	Dairy & Eggs	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
28	1	\N	Beverages	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
29	1	\N	Snacks	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
30	1	\N	Spices	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
31	1	\N	Fresh Vegetables	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
32	1	\N	Household	\N	\N	\N	0	0	\N	f	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
\.


--
-- Data for Name: companies; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.companies (id, name, legal_name, tax_id, email, phone, phone_2, website, address, currency, logo, registration_number, vat_number, timezone, date_format, fiscal_year_start_month, is_active, created_at, updated_at) FROM stdin;
1	Fresh Mart Grocery	Fresh Mart Grocery LLC	17-4885543	tyra.kuhlman@example.net	956-490-7758	\N	http://kassulke.com/sunt-iure-saepe-sed-quasi	\N	USD	\N	\N	\N	UTC	YYYY-MM-DD	1	t	2026-09-10 04:20:29	2026-09-10 04:20:29
\.


--
-- Data for Name: coupons; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.coupons (id, code, discount_id, company_id, is_used, used_on, used_by_customer_id, created_at) FROM stdin;
\.


--
-- Data for Name: currencies; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.currencies (id, code, name, symbol, decimal_places, is_base, is_active, created_at) FROM stdin;
\.


--
-- Data for Name: customer_addresses; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.customer_addresses (id, company_id, customer_id, label, address_line1, address_line2, city, state, postal_code, country, latitude, longitude, phone, contact_name, is_default, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: customer_feedback; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.customer_feedback (id, company_id, branch_id, sale_id, customer_id, rating, feedback_type, comment, response, responded_by, responded_at, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: customer_groups; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.customer_groups (id, company_id, name, discount_percent, is_default, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: customer_ledger; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.customer_ledger (id, company_id, customer_id, type, reference_type, reference_id, amount, balance_before, balance_after, note, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: customers; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.customers (id, company_id, branch_id, group_id, name, phone, email, address, loyalty_points, credit_limit, current_balance, total_spent, total_visits, last_visit_at, opening_balance, opening_balance_date, date_of_birth, gender, tax_number, vip_tier, preferred_branch_id, preferred_payment_method, credit_terms_days, referral_code, referred_by_customer_id, notes, is_active, created_at, updated_at, deleted_at) FROM stdin;
16	1	1	\N	Rahim Uddin	01800000000	\N	\N	0	\N	0.00	5000.00	3	2026-09-10 12:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-10 10:00:00	2026-09-10 04:27:41	\N
17	1	2	\N	Karim Sheikh	01807777777	\N	\N	0	\N	2500.00	7300.00	4	2026-09-09 13:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-09 10:00:00	2026-09-10 04:27:41	\N
18	1	1	\N	Nasrin Akter	01815555554	\N	\N	0	\N	0.00	9600.00	5	2026-09-08 14:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-08 10:00:00	2026-09-10 04:27:41	\N
19	1	2	\N	Hasan Ali	01823333331	\N	\N	0	\N	0.00	11900.00	6	2026-09-07 15:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-07 10:00:00	2026-09-10 04:27:41	\N
20	1	1	\N	Fatema Begum	01831111108	\N	\N	0	\N	2500.00	14200.00	7	2026-09-06 16:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-05 10:00:00	2026-09-10 04:27:41	\N
21	1	2	\N	Mizanur Rahman	01838888885	\N	\N	0	\N	0.00	16500.00	8	2026-09-05 17:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-03 10:00:00	2026-09-10 04:27:41	\N
22	1	1	\N	Sharmin Sultana	01846666662	\N	\N	0	\N	0.00	18800.00	9	2026-09-10 18:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-01 10:00:00	2026-09-10 04:27:41	\N
23	1	2	\N	Abdul Malek	01854444439	\N	\N	0	\N	3200.00	21100.00	10	2026-09-09 19:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-08-29 10:00:00	2026-09-10 04:27:41	\N
24	1	1	\N	Rina Das	01862222216	\N	\N	0	\N	0.00	23400.00	11	2026-09-08 12:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-08-26 10:00:00	2026-09-10 04:27:41	\N
25	1	2	\N	Kamal Hossain	01869999993	\N	\N	0	\N	0.00	25700.00	3	2026-09-07 13:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-08-23 10:00:00	2026-09-10 04:27:41	\N
26	1	1	\N	Salma Khatun	01877777770	\N	\N	0	\N	950.00	28000.00	4	2026-09-06 14:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-08-20 10:00:00	2026-09-10 04:27:41	\N
27	1	2	\N	Jamal Uddin	01885555547	\N	\N	0	\N	0.00	30300.00	5	2026-09-05 15:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-08-17 10:00:00	2026-09-10 04:27:41	\N
28	1	1	\N	Maya Rani	01893333324	\N	\N	0	\N	0.00	32600.00	6	2026-09-10 16:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-08-14 10:00:00	2026-09-10 04:27:41	\N
29	1	2	\N	Faruk Ahmed	01901111101	\N	\N	0	\N	0.00	34900.00	7	2026-09-09 17:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-08-12 10:00:00	2026-09-10 04:27:41	\N
30	1	1	\N	Walk-in Customer	01908888878	\N	\N	0	\N	0.00	37200.00	8	2026-09-08 18:15:00	0.00	\N	\N	\N	\N	standard	\N	\N	0	\N	\N	\N	t	2026-09-10 10:00:00	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: dead_stock_reports; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.dead_stock_reports (id, company_id, branch_id, warehouse_id, report_date, product_id, batch_id, last_sold_date, days_since_sale, current_stock, stock_value, status, action_taken, resolved_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: delivery_slots; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.delivery_slots (id, company_id, branch_id, day_of_week, start_time, end_time, max_orders, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: discount_applicables; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.discount_applicables (id, discount_id, applicable_id, applicable_type, created_at) FROM stdin;
\.


--
-- Data for Name: discounts; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.discounts (id, name, description, company_id, discount_type, discount_value, applicable_on, min_purchase_amount, max_discount_amount, valid_from, valid_until, usage_count, max_usage_count, is_active, created_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: employee_commissions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.employee_commissions (id, company_id, branch_id, employee_id, sale_id, product_id, category_id, commission_type, sale_amount, commission_rate, commission_amount, status, period_start, period_end, approved_by, paid_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: employee_shifts; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.employee_shifts (id, company_id, branch_id, employee_id, shift_date, scheduled_start, scheduled_end, actual_start, actual_end, status, break_minutes, notes, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: employees; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.employees (id, user_id, company_id, branch_id, employee_code, designation, department, hire_date, salary, bank_details, pin_code, commission_rate, photo, emergency_contact_name, emergency_contact_phone, national_id, max_discount_allowed, max_void_allowed, can_open_drawer, is_active, created_at, updated_at, deleted_at) FROM stdin;
\.


--
-- Data for Name: exchange_rates; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.exchange_rates (id, from_currency, to_currency, rate, effective_from, effective_to, source, created_at) FROM stdin;
\.


--
-- Data for Name: expense_categories; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.expense_categories (id, company_id, branch_id, name, type, is_active, created_at, updated_at) FROM stdin;
7	1	\N	Rent	operational	t	2026-09-10 04:27:41	2026-09-10 04:27:41
8	1	\N	Electricity	operational	t	2026-09-10 04:27:41	2026-09-10 04:27:41
9	1	\N	Salary	operational	t	2026-09-10 04:27:41	2026-09-10 04:27:41
10	1	\N	Transport	operational	t	2026-09-10 04:27:41	2026-09-10 04:27:41
11	1	\N	Maintenance	operational	t	2026-09-10 04:27:41	2026-09-10 04:27:41
12	1	\N	Other	operational	t	2026-09-10 04:27:41	2026-09-10 04:27:41
\.


--
-- Data for Name: expenses; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.expenses (id, company_id, branch_id, register_session_id, category_id, payment_method, amount, expense_date, reference, receipt_image, recurring, approved_by, status, note, created_by, created_at, updated_at, deleted_at) FROM stdin;
31	1	1	\N	7	cash	30000.00	2026-09-09	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
32	1	2	\N	7	cash	8400.00	2026-09-06	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
33	1	1	\N	7	cash	6300.00	2026-09-01	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
34	1	2	\N	7	cash	10200.00	2026-08-25	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
35	1	1	\N	7	cash	8100.00	2026-08-18	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
36	1	1	\N	8	cash	4500.00	2026-09-09	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
37	1	2	\N	8	cash	1260.00	2026-09-06	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
38	1	1	\N	8	cash	945.00	2026-09-01	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
39	1	2	\N	8	cash	1530.00	2026-08-25	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
40	1	1	\N	8	cash	1215.00	2026-08-18	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
41	1	1	\N	9	cash	25000.00	2026-09-09	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
42	1	2	\N	9	cash	7000.00	2026-09-06	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
43	1	1	\N	9	cash	5250.00	2026-09-01	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
44	1	2	\N	9	cash	8500.00	2026-08-25	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
45	1	1	\N	9	cash	6750.00	2026-08-18	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
46	1	1	\N	10	cash	1800.00	2026-09-09	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
47	1	2	\N	10	cash	504.00	2026-09-06	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
48	1	1	\N	10	cash	378.00	2026-09-01	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
49	1	2	\N	10	cash	612.00	2026-08-25	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
50	1	1	\N	10	cash	486.00	2026-08-18	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
51	1	1	\N	11	cash	2200.00	2026-09-09	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
52	1	2	\N	11	cash	616.00	2026-09-06	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
53	1	1	\N	11	cash	462.00	2026-09-01	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
54	1	2	\N	11	cash	748.00	2026-08-25	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
55	1	1	\N	11	cash	594.00	2026-08-18	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
56	1	1	\N	12	cash	900.00	2026-09-09	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
57	1	2	\N	12	cash	252.00	2026-09-06	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
58	1	1	\N	12	cash	189.00	2026-09-01	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
59	1	2	\N	12	cash	306.00	2026-08-25	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
60	1	1	\N	12	cash	243.00	2026-08-18	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
61	1	1	\N	10	cash	450.00	2026-09-10	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
62	1	1	\N	12	cash	320.00	2026-09-10	\N	\N	f	1	approved	\N	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: failed_jobs; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.failed_jobs (id, uuid, connection, queue, payload, exception, failed_at) FROM stdin;
\.


--
-- Data for Name: gift_card_transactions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.gift_card_transactions (id, company_id, gift_card_id, sale_id, type, amount, balance_before, balance_after, reference_note, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: gift_cards; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.gift_cards (id, company_id, card_number, pin_hash, initial_value, current_balance, issued_to_customer_id, issued_by_user_id, status, issued_at, expires_at, redeemed_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: home_deliveries; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.home_deliveries (id, company_id, branch_id, sale_id, customer_id, delivery_slot_id, driver_id, address_line1, address_line2, city, latitude, longitude, status, estimated_delivery_at, actual_delivery_at, delivery_fee, special_instructions, proof_of_delivery, created_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: job_batches; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.job_batches (id, name, total_jobs, pending_jobs, failed_jobs, failed_job_ids, options, cancelled_at, created_at, finished_at) FROM stdin;
\.


--
-- Data for Name: jobs; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.jobs (id, queue, payload, attempts, reserved_at, available_at, created_at) FROM stdin;
\.


--
-- Data for Name: kitchen_order_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.kitchen_order_items (id, kitchen_order_id, sale_item_id, product_id, quantity, cooking_notes, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: kitchen_orders; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.kitchen_orders (id, company_id, branch_id, sale_id, order_ticket_no, station, status, priority, estimated_ready_at, actual_ready_at, special_instructions, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: loyalty_programs; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.loyalty_programs (id, company_id, name, points_per_currency, redemption_rate, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: loyalty_transactions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.loyalty_transactions (id, company_id, customer_id, program_id, sale_id, points, type, balance_after, note, created_at) FROM stdin;
\.


--
-- Data for Name: manufacturers; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.manufacturers (id, company_id, name, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: migrations; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.migrations (id, migration, batch) FROM stdin;
1	2026_09_09_000001_enable_postgresql_extensions	1
2	2026_09_09_000002_create_companies_table	1
3	2026_09_09_000003_create_branches_table	1
4	2026_09_09_000004_create_warehouses_table	1
5	2026_09_09_000005_create_settings_table	1
6	2026_09_09_000006_create_users_table	1
7	2026_09_09_000007_create_permissions_table	1
8	2026_09_09_000008_create_roles_table	1
9	2026_09_09_000009_create_role_permissions_table	1
10	2026_09_09_000010_create_user_roles_table	1
11	2026_09_09_000011_create_employees_table	1
12	2026_09_09_000012_add_manager_foreign_keys_to_branches_and_warehouses	1
13	2026_09_09_000013_create_categories_table	1
14	2026_09_09_000014_create_brands_table	1
15	2026_09_09_000015_create_manufacturers_table	1
16	2026_09_09_000016_create_units_table	1
17	2026_09_09_000017_create_taxes_table	1
18	2026_09_09_000018_create_products_table	1
19	2026_09_09_000019_create_product_barcodes_table	1
20	2026_09_09_000020_create_product_prices_table	1
21	2026_09_09_000021_create_product_taxes_table	1
22	2026_09_09_000022_create_product_variants_table	1
23	2026_09_09_000023_create_unit_conversions_table	1
24	2026_09_09_000024_create_price_change_history_table	1
25	2026_09_09_000025_create_product_relationships_table	1
26	2026_09_09_000026_create_warehouse_locations_table	1
27	2026_09_09_000027_create_product_locations_table	1
28	2026_09_09_000028_create_suppliers_table	1
29	2026_09_09_000029_create_supplier_products_table	1
30	2026_09_09_000030_create_batches_table	1
31	2026_09_09_000031_create_stock_levels_table	1
32	2026_09_09_000032_create_stock_movements_table	1
33	2026_09_09_000033_create_stock_batch_allocations_table	1
34	2026_09_09_000034_create_stock_adjustments_table	1
35	2026_09_09_000035_create_stock_adjustment_items_table	1
36	2026_09_09_000036_create_stock_transfers_table	1
37	2026_09_09_000037_create_stock_transfer_items_table	1
38	2026_09_09_000038_create_stock_takes_table	1
39	2026_09_09_000039_create_stock_take_items_table	1
40	2026_09_09_000040_create_stock_count_schedules_table	1
41	2026_09_09_000041_create_purchase_orders_table	1
42	2026_09_09_000042_create_purchase_order_items_table	1
43	2026_09_09_000043_create_purchases_table	1
44	2026_09_09_000044_create_purchase_items_table	1
45	2026_09_09_000045_add_purchase_item_foreign_key_to_batches_table	1
46	2026_09_09_000046_create_purchase_receivings_table	1
47	2026_09_09_000047_create_purchase_receiving_items_table	1
48	2026_09_09_000048_create_purchase_returns_table	1
49	2026_09_09_000049_create_purchase_return_items_table	1
50	2026_09_09_000050_create_customer_groups_table	1
51	2026_09_09_000051_create_customers_table	1
52	2026_09_09_000052_create_customer_addresses_table	1
53	2026_09_09_000053_create_loyalty_programs_table	1
54	2026_09_09_000054_create_loyalty_transactions_table	1
55	2026_09_09_000055_create_customer_ledger_table	1
56	2026_09_09_000056_create_promotions_table	1
57	2026_09_09_000057_create_promotion_products_table	1
58	2026_09_09_000058_create_promotion_categories_table	1
59	2026_09_09_000059_create_promotion_customer_groups_table	1
60	2026_09_09_000060_create_discounts_table	1
61	2026_09_09_000061_create_discount_applicables_table	1
62	2026_09_09_000062_create_coupons_table	1
63	2026_09_09_000063_create_gift_cards_table	1
64	2026_09_09_000064_create_gift_card_transactions_table	1
65	2026_09_09_000065_create_store_credits_table	1
66	2026_09_09_000066_create_store_credit_transactions_table	1
67	2026_09_09_000067_create_cash_registers_table	1
68	2026_09_09_000068_create_cash_register_sessions_table	1
69	2026_09_09_000069_create_sales_table	1
70	2026_09_09_000070_add_sale_foreign_key_to_loyalty_transactions_table	1
71	2026_09_09_000071_create_sale_items_table	1
72	2026_09_09_000072_create_return_reasons_table	1
73	2026_09_09_000073_create_sales_returns_table	1
74	2026_09_09_000074_create_sales_return_items_table	1
75	2026_09_09_000075_create_payments_table	1
76	2026_09_09_000076_create_payment_allocations_table	1
77	2026_09_09_000077_create_register_transactions_table	1
78	2026_09_09_000078_create_delivery_slots_table	1
79	2026_09_09_000079_create_home_deliveries_table	1
80	2026_09_09_000080_create_pre_orders_table	1
81	2026_09_09_000081_create_pre_order_items_table	1
82	2026_09_09_000082_create_kitchen_orders_table	1
83	2026_09_09_000083_create_kitchen_order_items_table	1
84	2026_09_09_000084_create_employee_shifts_table	1
85	2026_09_09_000085_create_shift_assignments_table	1
86	2026_09_09_000086_create_employee_commissions_table	1
87	2026_09_09_000087_create_expense_categories_table	1
88	2026_09_09_000088_create_expenses_table	1
89	2026_09_09_000089_create_supplier_ledger_table	1
90	2026_09_09_000090_create_customer_feedback_table	1
91	2026_09_09_000091_create_notification_rules_table	1
92	2026_09_09_000092_create_notification_log_table	1
93	2026_09_09_000093_create_dead_stock_reports_table	1
94	2026_09_09_000094_create_receipt_templates_table	1
95	2026_09_09_000095_create_currencies_table	1
96	2026_09_09_000096_create_exchange_rates_table	1
97	2026_09_09_000097_create_audit_logs_table	1
98	2026_09_09_000098_create_system_logs_table	1
99	2026_09_09_000099_create_laravel_system_tables	1
100	2026_09_09_000100_create_inventory_functions	1
101	2026_09_09_000101_create_updated_at_triggers	1
102	2026_09_09_000102_enable_row_level_security	1
103	2026_09_09_000103_add_hardening_constraints_and_indexes	1
104	2026_09_09_000104_create_reporting_materialized_views	1
105	2026_09_09_000105_create_quotations_table	1
106	2026_09_09_000106_create_quotation_items_table	1
\.


--
-- Data for Name: notification_log; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.notification_log (id, company_id, rule_id, entity_type, entity_id, message, status, sent_at, read_at, created_at) FROM stdin;
\.


--
-- Data for Name: notification_rules; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.notification_rules (id, company_id, branch_id, type, channel, threshold_value, recipients, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: passkeys; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.passkeys (id, user_id, name, credential_id, credential, last_used_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: password_reset_otps; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.password_reset_otps (id, email, otp_hash, expires_at, verified_at, attempts, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: password_reset_tokens; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.password_reset_tokens (email, token, created_at) FROM stdin;
\.


--
-- Data for Name: payment_allocations; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.payment_allocations (id, company_id, branch_id, payment_id, allocatable_type, allocatable_id, amount, created_at) FROM stdin;
148	1	2	148	App\\Models\\Sale	148	2303.00	2026-09-10 04:27:41
149	1	1	149	App\\Models\\Sale	149	1510.00	2026-09-10 04:27:41
150	1	2	150	App\\Models\\Sale	150	5974.00	2026-09-10 04:27:41
151	1	1	151	App\\Models\\Sale	151	465.00	2026-09-10 04:27:41
152	1	2	152	App\\Models\\Sale	152	525.00	2026-09-10 04:27:41
153	1	1	153	App\\Models\\Sale	153	2498.00	2026-09-10 04:27:41
154	1	2	154	App\\Models\\Sale	154	1100.00	2026-09-10 04:27:41
155	1	1	155	App\\Models\\Sale	155	400.00	2026-09-10 04:27:41
156	1	2	156	App\\Models\\Sale	156	476.00	2026-09-10 04:27:41
157	1	2	157	App\\Models\\Sale	157	742.00	2026-09-10 04:27:41
158	1	1	158	App\\Models\\Sale	158	1050.00	2026-09-10 04:27:41
159	1	2	159	App\\Models\\Sale	159	1373.00	2026-09-10 04:27:41
160	1	1	160	App\\Models\\Sale	160	2080.00	2026-09-10 04:27:41
161	1	2	161	App\\Models\\Sale	161	1080.50	2026-09-10 04:27:41
162	1	1	162	App\\Models\\Sale	162	210.00	2026-09-10 04:27:41
163	1	2	163	App\\Models\\Sale	163	1320.00	2026-09-10 04:27:41
164	1	1	164	App\\Models\\Sale	164	4345.00	2026-09-10 04:27:41
165	1	2	165	App\\Models\\Sale	165	190.00	2026-09-10 04:27:41
166	1	1	166	App\\Models\\Sale	166	5200.00	2026-09-10 04:27:41
167	1	2	167	App\\Models\\Sale	167	765.00	2026-09-10 04:27:41
168	1	1	168	App\\Models\\Sale	168	1697.00	2026-09-10 04:27:41
169	1	1	169	App\\Models\\Sale	169	1248.00	2026-09-10 04:27:41
170	1	2	170	App\\Models\\Sale	170	6930.00	2026-09-10 04:27:41
171	1	1	171	App\\Models\\Sale	171	5326.00	2026-09-10 04:27:41
172	1	2	172	App\\Models\\Sale	172	2713.00	2026-09-10 04:27:41
173	1	1	173	App\\Models\\Sale	173	675.00	2026-09-10 04:27:41
174	1	2	174	App\\Models\\Sale	174	3210.00	2026-09-10 04:27:41
175	1	1	175	App\\Models\\Sale	175	628.00	2026-09-10 04:27:41
176	1	2	176	App\\Models\\Sale	176	1372.50	2026-09-10 04:27:41
177	1	1	177	App\\Models\\Sale	177	1345.00	2026-09-10 04:27:41
178	1	2	178	App\\Models\\Sale	178	1550.00	2026-09-10 04:27:41
179	1	1	179	App\\Models\\Sale	179	1979.00	2026-09-10 04:27:41
180	1	2	180	App\\Models\\Sale	180	3295.00	2026-09-10 04:27:41
181	1	2	181	App\\Models\\Sale	181	814.00	2026-09-10 04:27:41
182	1	1	182	App\\Models\\Sale	182	2083.00	2026-09-10 04:27:41
183	1	2	183	App\\Models\\Sale	183	360.00	2026-09-10 04:27:41
184	1	1	184	App\\Models\\Sale	184	180.00	2026-09-10 04:27:41
185	1	2	185	App\\Models\\Sale	185	236.00	2026-09-10 04:27:41
186	1	1	186	App\\Models\\Sale	186	1648.00	2026-09-10 04:27:41
187	1	2	187	App\\Models\\Sale	187	2694.00	2026-09-10 04:27:41
188	1	1	188	App\\Models\\Sale	188	1787.00	2026-09-10 04:27:41
189	1	2	189	App\\Models\\Sale	189	698.00	2026-09-10 04:27:41
190	1	1	190	App\\Models\\Sale	190	5690.00	2026-09-10 04:27:41
191	1	2	191	App\\Models\\Sale	191	4930.00	2026-09-10 04:27:41
192	1	1	192	App\\Models\\Sale	192	740.00	2026-09-10 04:27:41
193	1	1	193	App\\Models\\Sale	193	1215.00	2026-09-10 04:27:41
194	1	2	194	App\\Models\\Sale	194	1080.00	2026-09-10 04:27:41
195	1	1	195	App\\Models\\Sale	195	2275.00	2026-09-10 04:27:41
196	1	2	196	App\\Models\\Sale	196	950.00	2026-09-10 04:27:41
197	1	1	197	App\\Models\\Sale	197	668.50	2026-09-10 04:27:41
198	1	2	198	App\\Models\\Sale	198	1028.00	2026-09-10 04:27:41
199	1	1	199	App\\Models\\Sale	199	3790.00	2026-09-10 04:27:41
200	1	2	200	App\\Models\\Sale	200	1720.00	2026-09-10 04:27:41
201	1	1	201	App\\Models\\Sale	201	5206.00	2026-09-10 04:27:41
202	1	2	202	App\\Models\\Sale	202	2173.00	2026-09-10 04:27:41
203	1	1	203	App\\Models\\Sale	203	57.00	2026-09-10 04:27:41
204	1	2	204	App\\Models\\Sale	204	348.00	2026-09-10 04:27:41
205	1	2	205	App\\Models\\Sale	205	2760.00	2026-09-10 04:27:41
206	1	1	206	App\\Models\\Sale	206	570.00	2026-09-10 04:27:41
207	1	2	207	App\\Models\\Sale	207	2005.00	2026-09-10 04:27:41
208	1	1	208	App\\Models\\Sale	208	899.00	2026-09-10 04:27:41
209	1	2	209	App\\Models\\Sale	209	1495.00	2026-09-10 04:27:41
210	1	1	210	App\\Models\\Sale	210	3778.00	2026-09-10 04:27:41
211	1	2	211	App\\Models\\Sale	211	930.00	2026-09-10 04:27:41
212	1	1	212	App\\Models\\Sale	212	780.00	2026-09-10 04:27:41
213	1	2	213	App\\Models\\Sale	213	2612.00	2026-09-10 04:27:41
214	1	1	214	App\\Models\\Sale	214	275.00	2026-09-10 04:27:41
215	1	2	215	App\\Models\\Sale	215	910.00	2026-09-10 04:27:41
216	1	1	216	App\\Models\\Sale	216	890.00	2026-09-10 04:27:41
217	1	1	217	App\\Models\\Sale	217	1148.00	2026-09-10 04:27:41
218	1	2	218	App\\Models\\Sale	218	2580.00	2026-09-10 04:27:41
219	1	1	219	App\\Models\\Sale	219	1709.00	2026-09-10 04:27:41
220	1	2	220	App\\Models\\Sale	220	4750.00	2026-09-10 04:27:41
221	1	1	221	App\\Models\\Sale	221	1795.00	2026-09-10 04:27:41
222	1	2	222	App\\Models\\Sale	222	840.00	2026-09-10 04:27:41
223	1	1	223	App\\Models\\Sale	223	636.00	2026-09-10 04:27:41
224	1	2	224	App\\Models\\Sale	224	4780.00	2026-09-10 04:27:41
225	1	1	225	App\\Models\\Sale	225	475.00	2026-09-10 04:27:41
226	1	2	226	App\\Models\\Sale	226	2740.00	2026-09-10 04:27:41
227	1	1	227	App\\Models\\Sale	227	585.00	2026-09-10 04:27:41
228	1	2	228	App\\Models\\Sale	228	2228.00	2026-09-10 04:27:41
229	1	2	229	App\\Models\\Sale	229	376.50	2026-09-10 04:27:41
230	1	1	230	App\\Models\\Sale	230	3240.00	2026-09-10 04:27:41
231	1	2	231	App\\Models\\Sale	231	3160.00	2026-09-10 04:27:41
232	1	1	232	App\\Models\\Sale	232	2674.00	2026-09-10 04:27:41
233	1	2	233	App\\Models\\Sale	233	135.00	2026-09-10 04:27:41
234	1	1	234	App\\Models\\Sale	234	1590.00	2026-09-10 04:27:41
235	1	2	235	App\\Models\\Sale	235	1462.00	2026-09-10 04:27:41
236	1	1	236	App\\Models\\Sale	236	2421.00	2026-09-10 04:27:41
237	1	2	237	App\\Models\\Sale	237	445.00	2026-09-10 04:27:41
238	1	1	238	App\\Models\\Sale	238	2075.00	2026-09-10 04:27:41
239	1	2	239	App\\Models\\Sale	239	1421.50	2026-09-10 04:27:41
240	1	1	240	App\\Models\\Sale	240	1960.00	2026-09-10 04:27:41
241	1	1	241	App\\Models\\Sale	241	1198.00	2026-09-10 04:27:41
242	1	2	242	App\\Models\\Sale	242	3262.00	2026-09-10 04:27:41
243	1	1	243	App\\Models\\Sale	243	900.00	2026-09-10 04:27:41
244	1	2	244	App\\Models\\Sale	244	722.50	2026-09-10 04:27:41
245	1	1	245	App\\Models\\Sale	245	495.00	2026-09-10 04:27:41
246	1	2	246	App\\Models\\Sale	246	4776.00	2026-09-10 04:27:41
247	1	2	247	App\\Models\\Sale	247	360.00	2026-09-10 04:27:41
248	1	1	248	App\\Models\\Sale	248	770.00	2026-09-10 04:27:41
249	1	2	249	App\\Models\\Sale	249	1684.00	2026-09-10 04:27:41
250	1	1	250	App\\Models\\Sale	250	1278.00	2026-09-10 04:27:41
251	1	2	251	App\\Models\\Sale	251	842.50	2026-09-10 04:27:41
252	1	1	252	App\\Models\\Sale	252	110.00	2026-09-10 04:27:41
253	1	2	253	App\\Models\\Sale	253	920.00	2026-09-10 04:27:41
254	1	1	254	App\\Models\\Sale	254	1350.00	2026-09-10 04:27:41
255	1	1	255	App\\Models\\Sale	255	1439.00	2026-09-10 04:27:41
256	1	2	256	App\\Models\\Sale	256	2315.00	2026-09-10 04:27:41
257	1	1	257	App\\Models\\Sale	257	2530.00	2026-09-10 04:27:41
258	1	2	258	App\\Models\\Sale	258	296.00	2026-09-10 04:27:41
259	1	1	259	App\\Models\\Sale	259	1020.00	2026-09-10 04:27:41
260	1	2	260	App\\Models\\Sale	260	930.00	2026-09-10 04:27:41
261	1	1	261	App\\Models\\Sale	261	4645.00	2026-09-10 04:27:41
262	1	2	262	App\\Models\\Sale	262	2571.00	2026-09-10 04:27:41
263	1	1	263	App\\Models\\Sale	263	540.00	2026-09-10 04:27:41
264	1	2	264	App\\Models\\Sale	264	640.00	2026-09-10 04:27:41
265	1	1	265	App\\Models\\Sale	265	5850.00	2026-09-10 04:27:41
266	1	2	266	App\\Models\\Sale	266	1995.00	2026-09-10 04:27:41
267	1	1	267	App\\Models\\Sale	267	1862.00	2026-09-10 04:27:41
268	1	1	268	App\\Models\\Sale	268	440.00	2026-09-10 04:27:41
269	1	2	269	App\\Models\\Sale	269	1328.00	2026-09-10 04:27:41
270	1	1	270	App\\Models\\Sale	270	2348.00	2026-09-10 04:27:41
271	1	2	271	App\\Models\\Sale	271	7150.00	2026-09-10 04:27:41
272	1	1	272	App\\Models\\Sale	272	4300.00	2026-09-10 04:27:41
273	1	2	273	App\\Models\\Sale	273	715.00	2026-09-10 04:27:41
274	1	1	274	App\\Models\\Sale	274	634.00	2026-09-10 04:27:41
275	1	2	275	App\\Models\\Sale	275	1286.50	2026-09-10 04:27:41
276	1	2	276	App\\Models\\Sale	276	2680.00	2026-09-10 04:27:41
277	1	1	277	App\\Models\\Sale	277	3199.00	2026-09-10 04:27:41
278	1	2	278	App\\Models\\Sale	278	228.00	2026-09-10 04:27:41
279	1	1	279	App\\Models\\Sale	279	987.00	2026-09-10 04:27:41
280	1	2	280	App\\Models\\Sale	280	3330.00	2026-09-10 04:27:41
281	1	1	281	App\\Models\\Sale	281	1348.00	2026-09-10 04:27:41
282	1	2	282	App\\Models\\Sale	282	3145.00	2026-09-10 04:27:41
283	1	1	283	App\\Models\\Sale	283	345.00	2026-09-10 04:27:41
284	1	2	284	App\\Models\\Sale	284	1230.00	2026-09-10 04:27:41
285	1	1	285	App\\Models\\Sale	285	2125.00	2026-09-10 04:27:41
286	1	2	286	App\\Models\\Sale	286	1760.00	2026-09-10 04:27:41
287	1	1	287	App\\Models\\Sale	287	2219.00	2026-09-10 04:27:41
288	1	2	288	App\\Models\\Sale	288	300.00	2026-09-10 04:27:41
289	1	1	289	App\\Models\\Sale	289	438.00	2026-09-10 04:27:41
290	1	2	290	App\\Models\\Sale	290	2822.00	2026-09-10 04:27:41
291	1	1	291	App\\Models\\Sale	291	2460.00	2026-09-10 04:27:41
292	1	2	292	App\\Models\\Sale	292	1331.50	2026-09-10 04:27:41
293	1	1	293	App\\Models\\Sale	293	180.00	2026-09-10 04:27:41
294	1	2	294	App\\Models\\Sale	294	236.00	2026-09-10 04:27:41
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.payments (id, company_id, branch_id, register_session_id, party_type, party_id, payment_method, amount, direction, currency_code, exchange_rate, reference_no, paid_by, paid_at, status, card_last_four, card_type, gateway_transaction_id, wallet_provider, split_group_id, cheque_number, bank_name, received_from, note, created_at, updated_at, deleted_at) FROM stdin;
148	1	2	4	customer	30	cash	2303.00	in	USD	1.000000	\N	6	2026-08-12 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
149	1	1	3	customer	18	cash	1510.00	in	USD	1.000000	\N	7	2026-08-12 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
150	1	2	4	customer	21	card	5974.00	in	USD	1.000000	\N	8	2026-08-12 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
151	1	1	3	customer	\N	card	465.00	in	USD	1.000000	\N	9	2026-08-12 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
152	1	2	4	customer	27	mobile	525.00	in	USD	1.000000	\N	10	2026-08-12 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
153	1	1	3	customer	\N	cash	2498.00	in	USD	1.000000	\N	5	2026-08-13 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
154	1	2	4	customer	17	cash	1100.00	in	USD	1.000000	\N	6	2026-08-13 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
155	1	1	3	customer	20	cash	400.00	in	USD	1.000000	\N	7	2026-08-13 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
156	1	2	4	customer	23	card	476.00	in	USD	1.000000	\N	8	2026-08-13 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
157	1	2	4	customer	28	cash	742.00	in	USD	1.000000	\N	4	2026-08-14 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
158	1	1	3	customer	\N	cash	1050.00	in	USD	1.000000	\N	5	2026-08-14 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
159	1	2	4	customer	19	cash	1373.00	in	USD	1.000000	\N	6	2026-08-14 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
160	1	1	3	customer	27	mobile	2080.00	in	USD	1.000000	\N	3	2026-08-15 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
161	1	2	4	customer	30	bank	1080.50	in	USD	1.000000	\N	4	2026-08-15 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
162	1	1	3	customer	\N	cash	210.00	in	USD	1.000000	\N	5	2026-08-15 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
163	1	2	4	customer	21	cash	1320.00	in	USD	1.000000	\N	6	2026-08-15 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
164	1	1	3	customer	24	cash	4345.00	in	USD	1.000000	\N	7	2026-08-15 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
165	1	2	4	customer	26	card	190.00	in	USD	1.000000	\N	2	2026-08-16 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
166	1	1	3	customer	29	mobile	5200.00	in	USD	1.000000	\N	3	2026-08-16 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
167	1	2	4	customer	17	cash	765.00	in	USD	1.000000	\N	4	2026-08-16 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
168	1	1	3	customer	\N	cash	1697.00	in	USD	1.000000	\N	5	2026-08-16 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
169	1	1	3	customer	\N	card	1248.00	in	USD	1.000000	\N	1	2026-08-17 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
170	1	2	4	customer	28	card	6930.00	in	USD	1.000000	\N	2	2026-08-17 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
171	1	1	3	customer	16	mobile	5326.00	in	USD	1.000000	\N	3	2026-08-17 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
172	1	2	4	customer	24	cash	2713.00	in	USD	1.000000	\N	12	2026-08-18 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
173	1	1	3	customer	\N	card	675.00	in	USD	1.000000	\N	1	2026-08-18 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
174	1	2	4	customer	30	card	3210.00	in	USD	1.000000	\N	2	2026-08-18 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
175	1	1	3	customer	18	mobile	628.00	in	USD	1.000000	\N	3	2026-08-18 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
176	1	2	4	customer	21	cash	1372.50	in	USD	1.000000	\N	4	2026-08-18 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
177	1	1	3	customer	23	cash	1345.00	in	USD	1.000000	\N	11	2026-08-19 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
178	1	2	4	customer	26	cash	1550.00	in	USD	1.000000	\N	12	2026-08-19 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
179	1	1	3	customer	\N	card	1979.00	in	USD	1.000000	\N	1	2026-08-19 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
180	1	2	4	customer	17	card	3295.00	in	USD	1.000000	\N	2	2026-08-19 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
181	1	2	4	customer	22	cash	814.00	in	USD	1.000000	\N	10	2026-08-20 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
182	1	1	3	customer	25	cash	2083.00	in	USD	1.000000	\N	11	2026-08-20 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
183	1	2	4	customer	28	cash	360.00	in	USD	1.000000	\N	12	2026-08-20 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
184	1	1	3	customer	\N	bank	180.00	in	USD	1.000000	\N	9	2026-08-21 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
185	1	2	4	customer	24	cash	236.00	in	USD	1.000000	\N	10	2026-08-21 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
186	1	1	3	customer	27	cash	1648.00	in	USD	1.000000	\N	11	2026-08-21 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
187	1	2	4	customer	30	cash	2694.00	in	USD	1.000000	\N	12	2026-08-21 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
188	1	1	3	customer	\N	card	1787.00	in	USD	1.000000	\N	1	2026-08-21 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
189	1	2	4	customer	20	mobile	698.00	in	USD	1.000000	\N	8	2026-08-22 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
190	1	1	3	customer	\N	bank	5690.00	in	USD	1.000000	\N	9	2026-08-22 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
191	1	2	4	customer	26	cash	4930.00	in	USD	1.000000	\N	10	2026-08-22 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
192	1	1	3	customer	29	cash	740.00	in	USD	1.000000	\N	11	2026-08-22 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
193	1	1	3	customer	19	cash	1215.00	in	USD	1.000000	\N	7	2026-08-23 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
194	1	2	4	customer	22	mobile	1080.00	in	USD	1.000000	\N	8	2026-08-23 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
195	1	1	3	customer	\N	bank	2275.00	in	USD	1.000000	\N	9	2026-08-23 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
196	1	2	4	customer	18	card	950.00	in	USD	1.000000	\N	6	2026-08-24 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
197	1	1	3	customer	21	card	668.50	in	USD	1.000000	\N	7	2026-08-24 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
198	1	2	4	customer	24	mobile	1028.00	in	USD	1.000000	\N	8	2026-08-24 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
199	1	1	3	customer	\N	bank	3790.00	in	USD	1.000000	\N	9	2026-08-24 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
200	1	2	4	customer	30	cash	1720.00	in	USD	1.000000	\N	10	2026-08-24 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
201	1	1	3	customer	\N	cash	5206.00	in	USD	1.000000	\N	5	2026-08-25 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
202	1	2	4	customer	20	card	2173.00	in	USD	1.000000	\N	6	2026-08-25 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
203	1	1	3	customer	23	cash	57.00	in	USD	1.000000	\N	7	2026-08-25 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
204	1	2	4	customer	26	mobile	348.00	in	USD	1.000000	\N	8	2026-08-25 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
205	1	2	4	customer	16	cash	2760.00	in	USD	1.000000	\N	4	2026-08-26 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
206	1	1	3	customer	\N	cash	570.00	in	USD	1.000000	\N	5	2026-08-26 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
207	1	2	4	customer	22	card	2005.00	in	USD	1.000000	\N	6	2026-08-26 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
208	1	1	3	customer	30	cash	899.00	in	USD	1.000000	\N	3	2026-08-27 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
209	1	2	4	customer	18	cash	1495.00	in	USD	1.000000	\N	4	2026-08-27 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
210	1	1	3	customer	\N	cash	3778.00	in	USD	1.000000	\N	5	2026-08-27 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
211	1	2	4	customer	24	card	930.00	in	USD	1.000000	\N	6	2026-08-27 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
212	1	1	3	customer	27	cash	780.00	in	USD	1.000000	\N	7	2026-08-27 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
213	1	2	4	customer	29	bank	2612.00	in	USD	1.000000	\N	2	2026-08-28 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
214	1	1	3	customer	17	cash	275.00	in	USD	1.000000	\N	3	2026-08-28 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
215	1	2	4	customer	20	cash	910.00	in	USD	1.000000	\N	4	2026-08-28 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
216	1	1	3	customer	\N	cash	890.00	in	USD	1.000000	\N	5	2026-08-28 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
217	1	1	3	customer	\N	mobile	1148.00	in	USD	1.000000	\N	1	2026-08-29 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
218	1	2	4	customer	16	bank	2580.00	in	USD	1.000000	\N	2	2026-08-29 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
219	1	1	3	customer	19	cash	1709.00	in	USD	1.000000	\N	3	2026-08-29 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
220	1	2	4	customer	27	card	4750.00	in	USD	1.000000	\N	12	2026-08-30 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
221	1	1	3	customer	\N	mobile	1795.00	in	USD	1.000000	\N	1	2026-08-30 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
222	1	2	4	customer	18	bank	840.00	in	USD	1.000000	\N	2	2026-08-30 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
223	1	1	3	customer	21	cash	636.00	in	USD	1.000000	\N	3	2026-08-30 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
224	1	2	4	customer	24	cash	4780.00	in	USD	1.000000	\N	4	2026-08-30 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
225	1	1	3	customer	26	card	475.00	in	USD	1.000000	\N	11	2026-08-31 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
226	1	2	4	customer	29	card	2740.00	in	USD	1.000000	\N	12	2026-08-31 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
227	1	1	3	customer	\N	mobile	585.00	in	USD	1.000000	\N	1	2026-08-31 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
228	1	2	4	customer	20	bank	2228.00	in	USD	1.000000	\N	2	2026-08-31 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
229	1	2	4	customer	25	cash	376.50	in	USD	1.000000	\N	10	2026-09-01 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
230	1	1	3	customer	28	card	3240.00	in	USD	1.000000	\N	11	2026-09-01 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
231	1	2	4	customer	16	card	3160.00	in	USD	1.000000	\N	12	2026-09-01 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
232	1	1	3	customer	\N	cash	2674.00	in	USD	1.000000	\N	9	2026-09-02 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
233	1	2	4	customer	27	cash	135.00	in	USD	1.000000	\N	10	2026-09-02 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
234	1	1	3	customer	30	card	1590.00	in	USD	1.000000	\N	11	2026-09-02 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
235	1	2	4	customer	18	card	1462.00	in	USD	1.000000	\N	12	2026-09-02 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
236	1	1	3	customer	\N	mobile	2421.00	in	USD	1.000000	\N	1	2026-09-02 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
237	1	2	4	customer	23	cash	445.00	in	USD	1.000000	\N	8	2026-09-03 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
238	1	1	3	customer	\N	cash	2075.00	in	USD	1.000000	\N	9	2026-09-03 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
239	1	2	4	customer	29	cash	1421.50	in	USD	1.000000	\N	10	2026-09-03 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
240	1	1	3	customer	17	card	1960.00	in	USD	1.000000	\N	11	2026-09-03 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
241	1	1	3	customer	22	bank	1198.00	in	USD	1.000000	\N	7	2026-09-04 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
242	1	2	4	customer	25	cash	3262.00	in	USD	1.000000	\N	8	2026-09-04 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
243	1	1	3	customer	\N	cash	900.00	in	USD	1.000000	\N	9	2026-09-04 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
244	1	2	4	customer	16	cash	722.50	in	USD	1.000000	\N	10	2026-09-04 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
245	1	1	3	customer	19	card	495.00	in	USD	1.000000	\N	11	2026-09-04 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
246	1	2	4	customer	22	card	4776.00	in	USD	1.000000	\N	12	2026-09-04 19:25:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
247	1	2	4	customer	21	mobile	360.00	in	USD	1.000000	\N	6	2026-09-05 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
248	1	1	3	customer	24	bank	770.00	in	USD	1.000000	\N	7	2026-09-05 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
249	1	2	4	customer	27	cash	1684.00	in	USD	1.000000	\N	8	2026-09-05 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
250	1	1	3	customer	\N	cash	1278.00	in	USD	1.000000	\N	9	2026-09-05 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
251	1	2	4	customer	18	cash	842.50	in	USD	1.000000	\N	10	2026-09-05 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
252	1	1	3	customer	21	card	110.00	in	USD	1.000000	\N	11	2026-09-05 19:25:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
253	1	2	4	customer	24	card	920.00	in	USD	1.000000	\N	12	2026-09-05 09:42:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
254	1	1	3	customer	\N	mobile	1350.00	in	USD	1.000000	\N	1	2026-09-05 11:59:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
255	1	1	3	customer	\N	card	1439.00	in	USD	1.000000	\N	5	2026-09-06 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
256	1	2	4	customer	23	mobile	2315.00	in	USD	1.000000	\N	6	2026-09-06 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
257	1	1	3	customer	26	bank	2530.00	in	USD	1.000000	\N	7	2026-09-06 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
258	1	2	4	customer	29	cash	296.00	in	USD	1.000000	\N	8	2026-09-06 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
259	1	1	3	customer	\N	cash	1020.00	in	USD	1.000000	\N	9	2026-09-06 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
260	1	2	4	customer	20	cash	930.00	in	USD	1.000000	\N	10	2026-09-06 19:25:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
261	1	1	3	customer	23	card	4645.00	in	USD	1.000000	\N	11	2026-09-06 09:42:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
262	1	2	4	customer	19	card	2571.00	in	USD	1.000000	\N	4	2026-09-07 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
263	1	1	3	customer	\N	card	540.00	in	USD	1.000000	\N	5	2026-09-07 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
264	1	2	4	customer	25	mobile	640.00	in	USD	1.000000	\N	6	2026-09-07 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
265	1	1	3	customer	28	bank	5850.00	in	USD	1.000000	\N	7	2026-09-07 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
266	1	2	4	customer	16	cash	1995.00	in	USD	1.000000	\N	8	2026-09-07 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
267	1	1	3	customer	\N	cash	1862.00	in	USD	1.000000	\N	9	2026-09-07 19:25:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
268	1	1	3	customer	18	cash	440.00	in	USD	1.000000	\N	3	2026-09-08 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
269	1	2	4	customer	21	card	1328.00	in	USD	1.000000	\N	4	2026-09-08 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
270	1	1	3	customer	\N	card	2348.00	in	USD	1.000000	\N	5	2026-09-08 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
271	1	2	4	customer	27	mobile	7150.00	in	USD	1.000000	\N	6	2026-09-08 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
272	1	1	3	customer	30	bank	4300.00	in	USD	1.000000	\N	7	2026-09-08 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
273	1	2	4	customer	18	cash	715.00	in	USD	1.000000	\N	8	2026-09-08 19:25:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
274	1	1	3	customer	\N	cash	634.00	in	USD	1.000000	\N	9	2026-09-08 09:42:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
275	1	2	4	customer	24	cash	1286.50	in	USD	1.000000	\N	10	2026-09-08 11:59:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
276	1	2	4	customer	17	cash	2680.00	in	USD	1.000000	\N	2	2026-09-09 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
277	1	1	3	customer	20	cash	3199.00	in	USD	1.000000	\N	3	2026-09-09 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
278	1	2	4	customer	23	card	228.00	in	USD	1.000000	\N	4	2026-09-09 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
279	1	1	3	customer	\N	card	987.00	in	USD	1.000000	\N	5	2026-09-09 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
280	1	2	4	customer	29	mobile	3330.00	in	USD	1.000000	\N	6	2026-09-09 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
281	1	1	3	customer	17	bank	1348.00	in	USD	1.000000	\N	7	2026-09-09 19:25:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
282	1	2	4	customer	20	cash	3145.00	in	USD	1.000000	\N	8	2026-09-09 09:42:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
283	1	1	3	customer	\N	cash	345.00	in	USD	1.000000	\N	1	2026-09-10 09:00:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
284	1	2	4	customer	19	cash	1230.00	in	USD	1.000000	\N	2	2026-09-10 11:17:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
285	1	1	3	customer	22	cash	2125.00	in	USD	1.000000	\N	3	2026-09-10 13:34:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
286	1	2	4	customer	25	card	1760.00	in	USD	1.000000	\N	4	2026-09-10 15:51:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
287	1	1	3	customer	\N	card	2219.00	in	USD	1.000000	\N	5	2026-09-10 17:08:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
288	1	2	4	customer	16	mobile	300.00	in	USD	1.000000	\N	6	2026-09-10 19:25:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
289	1	1	3	customer	19	bank	438.00	in	USD	1.000000	\N	7	2026-09-10 09:42:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
290	1	2	4	customer	22	cash	2822.00	in	USD	1.000000	\N	8	2026-09-10 11:59:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
291	1	1	3	customer	\N	cash	2460.00	in	USD	1.000000	\N	9	2026-09-10 13:16:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
292	1	2	4	customer	28	cash	1331.50	in	USD	1.000000	\N	10	2026-09-10 15:33:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
293	1	1	3	customer	16	card	180.00	in	USD	1.000000	\N	11	2026-09-10 17:50:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
294	1	2	4	customer	19	card	236.00	in	USD	1.000000	\N	12	2026-09-10 19:07:00	completed	\N	\N	\N	\N	\N	\N	\N	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: permissions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.permissions (id, name, slug, "group", created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: personal_access_tokens; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.personal_access_tokens (id, tokenable_type, tokenable_id, name, token, abilities, last_used_at, expires_at, created_at) FROM stdin;
\.


--
-- Data for Name: pre_order_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.pre_order_items (id, company_id, pre_order_id, product_id, quantity, unit_price, line_total, fulfilled_quantity, batch_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: pre_orders; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.pre_orders (id, company_id, branch_id, customer_id, pre_order_no, scheduled_date, requested_delivery_date, status, subtotal, total_discount, total_tax, total, paid_amount, due_amount, deposit_amount, note, created_by, created_at, updated_at, deleted_at) FROM stdin;
\.


--
-- Data for Name: price_change_history; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.price_change_history (id, company_id, product_id, price_type, old_price, new_price, change_reason, effective_date, changed_by, created_at) FROM stdin;
\.


--
-- Data for Name: product_barcodes; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.product_barcodes (id, product_id, code, type, unit_id, is_primary, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: product_locations; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.product_locations (id, company_id, product_id, location_id, is_primary, created_at) FROM stdin;
\.


--
-- Data for Name: product_prices; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.product_prices (id, product_id, price_type, branch_id, effective_from, effective_to, price, status, approved_by, approved_at, created_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: product_relationships; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.product_relationships (id, company_id, product_id, related_product_id, relationship_type, priority, is_active, created_at) FROM stdin;
\.


--
-- Data for Name: product_taxes; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.product_taxes (id, product_id, tax_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: product_variants; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.product_variants (id, product_id, name, sku_suffix, cost_price, selling_price, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: products; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.products (id, company_id, category_id, brand_id, manufacturer_id, parent_product_id, code, sku, name, slug, unit_id, purchase_unit_id, tax_id, cost_price, price, wholesale_price, discount_price, min_stock, reorder_level, track_batch, has_expiry, is_weighable, tare_weight, shelf_life_days, min_selling_quantity, max_discount_percent, weight, image, gallery, description, barcode_format, is_serialized, tax_inclusive, print_barcode_on_label, min_age_required, restricted_sale_hours, storage_temp_min, storage_temp_max, origin_country, organic_certified, halal_certified, contains_allergens, nutrition_info, seasonal, season_start, season_end, is_active, featured, created_by, updated_by, created_at, updated_at, deleted_at) FROM stdin;
31	1	25	\N	\N	\N	P-0001	RICE-001	Miniket Rice 5kg	\N	20	\N	\N	620.0000	690.0000	0.0000	\N	10.000	20.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
32	1	25	\N	\N	\N	P-0002	RICE-002	Basmati Rice 1kg	\N	20	\N	\N	145.0000	165.0000	0.0000	\N	15.000	30.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
33	1	26	\N	\N	\N	P-0003	OIL-001	Soybean Oil 5L	\N	19	\N	\N	780.0000	860.0000	0.0000	\N	8.000	15.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
34	1	26	\N	\N	\N	P-0004	OIL-002	Mustard Oil 1L	\N	19	\N	\N	240.0000	275.0000	0.0000	\N	10.000	20.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
35	1	27	\N	\N	\N	P-0005	DAIRY-001	Fresh Milk 1L	\N	19	\N	\N	85.0000	100.0000	0.0000	\N	20.000	40.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
36	1	27	\N	\N	\N	P-0006	DAIRY-002	Farm Eggs 12pcs	\N	20	\N	\N	130.0000	150.0000	0.0000	\N	15.000	30.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
37	1	27	\N	\N	\N	P-0007	DAIRY-003	Butter 200g	\N	18	\N	\N	180.0000	210.0000	0.0000	\N	8.000	15.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
38	1	28	\N	\N	\N	P-0008	BEV-001	Cola 2L	\N	19	\N	\N	110.0000	130.0000	0.0000	\N	12.000	25.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
39	1	28	\N	\N	\N	P-0009	BEV-002	Mango Juice 1L	\N	19	\N	\N	95.0000	115.0000	0.0000	\N	12.000	25.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
40	1	28	\N	\N	\N	P-0010	BEV-003	Mineral Water 5L	\N	19	\N	\N	55.0000	70.0000	0.0000	\N	15.000	30.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
41	1	29	\N	\N	\N	P-0011	SNK-001	Potato Chips 150g	\N	20	\N	\N	45.0000	60.0000	0.0000	\N	25.000	50.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
42	1	29	\N	\N	\N	P-0012	SNK-002	Chanachur 500g	\N	20	\N	\N	110.0000	135.0000	0.0000	\N	15.000	30.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
43	1	29	\N	\N	\N	P-0013	SNK-003	Biscuits 400g	\N	20	\N	\N	70.0000	90.0000	0.0000	\N	20.000	40.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
44	1	30	\N	\N	\N	P-0014	SPC-001	Turmeric Powder 500g	\N	20	\N	\N	150.0000	180.0000	0.0000	\N	10.000	20.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
45	1	30	\N	\N	\N	P-0015	SPC-002	Chili Powder 250g	\N	20	\N	\N	120.0000	145.0000	0.0000	\N	10.000	20.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
46	1	30	\N	\N	\N	P-0016	SPC-003	Cumin Seeds 100g	\N	20	\N	\N	90.0000	110.0000	0.0000	\N	8.000	15.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
47	1	31	\N	\N	\N	P-0017	VEG-001	Potato 1kg	\N	17	\N	\N	28.0000	38.0000	0.0000	\N	30.000	60.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
48	1	31	\N	\N	\N	P-0018	VEG-002	Onion 1kg	\N	17	\N	\N	45.0000	58.0000	0.0000	\N	30.000	60.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
49	1	31	\N	\N	\N	P-0019	VEG-003	Tomato 1kg	\N	17	\N	\N	35.0000	48.0000	0.0000	\N	20.000	40.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
50	1	32	\N	\N	\N	P-0020	HH-001	Detergent Powder 1kg	\N	20	\N	\N	130.0000	155.0000	0.0000	\N	12.000	25.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
51	1	32	\N	\N	\N	P-0021	HH-002	Dish Soap 500ml	\N	19	\N	\N	75.0000	95.0000	0.0000	\N	10.000	20.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
52	1	32	\N	\N	\N	P-0022	HH-003	Toilet Tissue 4 Rolls	\N	20	\N	\N	140.0000	170.0000	0.0000	\N	8.000	15.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
53	1	25	\N	\N	\N	P-0023	RICE-003	Sugar 1kg	\N	17	\N	\N	105.0000	120.0000	0.0000	\N	20.000	40.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
54	1	25	\N	\N	\N	P-0024	RICE-004	Lentils (Masoor) 1kg	\N	17	\N	\N	115.0000	135.0000	0.0000	\N	15.000	30.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
55	1	28	\N	\N	\N	P-0025	BEV-004	Tea Leaves 500g	\N	20	\N	\N	220.0000	260.0000	0.0000	\N	8.000	15.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
56	1	28	\N	\N	\N	P-0026	BEV-005	Coffee 200g	\N	20	\N	\N	380.0000	450.0000	0.0000	\N	5.000	10.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
57	1	29	\N	\N	\N	P-0027	SNK-004	Noodles 8 Pack	\N	20	\N	\N	150.0000	180.0000	0.0000	\N	12.000	25.000	f	t	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
58	1	30	\N	\N	\N	P-0028	SPC-004	Salt 1kg	\N	17	\N	\N	32.0000	40.0000	0.0000	\N	25.000	50.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
59	1	31	\N	\N	\N	P-0029	VEG-004	Garlic 500g	\N	18	\N	\N	60.0000	78.0000	0.0000	\N	15.000	30.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
60	1	32	\N	\N	\N	P-0030	HH-004	Floor Cleaner 1L	\N	19	\N	\N	120.0000	148.0000	0.0000	\N	8.000	15.000	f	f	f	0.000	\N	1.000	\N	\N	\N	\N	\N	\N	f	f	f	\N	\N	\N	\N	\N	f	f	\N	\N	f	\N	\N	t	f	\N	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: promotion_categories; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.promotion_categories (id, promotion_id, category_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: promotion_customer_groups; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.promotion_customer_groups (id, promotion_id, customer_group_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: promotion_products; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.promotion_products (id, promotion_id, product_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: promotions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.promotions (id, company_id, branch_id, name, description, type, value, buy_quantity, get_quantity, get_discount_percent, min_quantity, min_amount, start_date, end_date, stackable, priority, max_uses_total, max_uses_per_customer, current_uses, is_active, created_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: purchase_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchase_items (id, company_id, purchase_id, product_id, variant_id, unit_id, batch_id, quantity, received_quantity, unit_cost, discount, tax_rate, tax_amount, line_total, expiry_date, manufacturing_date, created_at) FROM stdin;
49	1	13	31	\N	20	\N	20.000	20.000	620.0000	0.00	0.0000	0.00	12400.00	\N	\N	2026-09-10 04:27:41
50	1	13	34	\N	19	\N	33.000	33.000	240.0000	0.00	0.0000	0.00	7920.00	\N	\N	2026-09-10 04:27:41
51	1	13	37	\N	18	\N	46.000	46.000	180.0000	0.00	0.0000	0.00	8280.00	\N	\N	2026-09-10 04:27:41
52	1	14	36	\N	20	\N	27.000	27.000	130.0000	0.00	0.0000	0.00	3510.00	\N	\N	2026-09-10 04:27:41
53	1	14	39	\N	19	\N	40.000	40.000	95.0000	0.00	0.0000	0.00	3800.00	\N	\N	2026-09-10 04:27:41
54	1	14	42	\N	20	\N	53.000	53.000	110.0000	0.00	0.0000	0.00	5830.00	\N	\N	2026-09-10 04:27:41
55	1	14	45	\N	20	\N	66.000	66.000	120.0000	0.00	0.0000	0.00	7920.00	\N	\N	2026-09-10 04:27:41
56	1	15	41	\N	20	\N	34.000	34.000	45.0000	0.00	0.0000	0.00	1530.00	\N	\N	2026-09-10 04:27:41
57	1	15	44	\N	20	\N	47.000	47.000	150.0000	0.00	0.0000	0.00	7050.00	\N	\N	2026-09-10 04:27:41
58	1	15	47	\N	17	\N	60.000	60.000	28.0000	0.00	0.0000	0.00	1680.00	\N	\N	2026-09-10 04:27:41
59	1	15	50	\N	20	\N	73.000	73.000	130.0000	0.00	0.0000	0.00	9490.00	\N	\N	2026-09-10 04:27:41
60	1	15	53	\N	17	\N	86.000	86.000	105.0000	0.00	0.0000	0.00	9030.00	\N	\N	2026-09-10 04:27:41
61	1	16	46	\N	20	\N	41.000	41.000	90.0000	0.00	0.0000	0.00	3690.00	\N	\N	2026-09-10 04:27:41
62	1	16	49	\N	17	\N	54.000	54.000	35.0000	0.00	0.0000	0.00	1890.00	\N	\N	2026-09-10 04:27:41
63	1	16	52	\N	20	\N	67.000	67.000	140.0000	0.00	0.0000	0.00	9380.00	\N	\N	2026-09-10 04:27:41
64	1	17	51	\N	19	\N	48.000	48.000	75.0000	0.00	0.0000	0.00	3600.00	\N	\N	2026-09-10 04:27:41
65	1	17	54	\N	17	\N	61.000	61.000	115.0000	0.00	0.0000	0.00	7015.00	\N	\N	2026-09-10 04:27:41
66	1	17	57	\N	20	\N	74.000	74.000	150.0000	0.00	0.0000	0.00	11100.00	\N	\N	2026-09-10 04:27:41
67	1	17	60	\N	19	\N	87.000	87.000	120.0000	0.00	0.0000	0.00	10440.00	\N	\N	2026-09-10 04:27:41
68	1	18	56	\N	20	\N	55.000	55.000	380.0000	0.00	0.0000	0.00	20900.00	\N	\N	2026-09-10 04:27:41
69	1	18	59	\N	18	\N	68.000	68.000	60.0000	0.00	0.0000	0.00	4080.00	\N	\N	2026-09-10 04:27:41
70	1	18	32	\N	20	\N	81.000	81.000	145.0000	0.00	0.0000	0.00	11745.00	\N	\N	2026-09-10 04:27:41
71	1	18	35	\N	19	\N	94.000	94.000	85.0000	0.00	0.0000	0.00	7990.00	\N	\N	2026-09-10 04:27:41
72	1	18	38	\N	19	\N	27.000	27.000	110.0000	0.00	0.0000	0.00	2970.00	\N	\N	2026-09-10 04:27:41
73	1	19	31	\N	20	\N	62.000	62.000	620.0000	0.00	0.0000	0.00	38440.00	\N	\N	2026-09-10 04:27:41
74	1	19	34	\N	19	\N	75.000	75.000	240.0000	0.00	0.0000	0.00	18000.00	\N	\N	2026-09-10 04:27:41
75	1	19	37	\N	18	\N	88.000	88.000	180.0000	0.00	0.0000	0.00	15840.00	\N	\N	2026-09-10 04:27:41
76	1	20	36	\N	20	\N	69.000	69.000	130.0000	0.00	0.0000	0.00	8970.00	\N	\N	2026-09-10 04:27:41
77	1	20	39	\N	19	\N	82.000	82.000	95.0000	0.00	0.0000	0.00	7790.00	\N	\N	2026-09-10 04:27:41
78	1	20	42	\N	20	\N	95.000	95.000	110.0000	0.00	0.0000	0.00	10450.00	\N	\N	2026-09-10 04:27:41
79	1	20	45	\N	20	\N	28.000	28.000	120.0000	0.00	0.0000	0.00	3360.00	\N	\N	2026-09-10 04:27:41
80	1	21	41	\N	20	\N	76.000	76.000	45.0000	0.00	0.0000	0.00	3420.00	\N	\N	2026-09-10 04:27:41
81	1	21	44	\N	20	\N	89.000	89.000	150.0000	0.00	0.0000	0.00	13350.00	\N	\N	2026-09-10 04:27:41
82	1	21	47	\N	17	\N	22.000	22.000	28.0000	0.00	0.0000	0.00	616.00	\N	\N	2026-09-10 04:27:41
83	1	21	50	\N	20	\N	35.000	35.000	130.0000	0.00	0.0000	0.00	4550.00	\N	\N	2026-09-10 04:27:41
84	1	21	53	\N	17	\N	48.000	48.000	105.0000	0.00	0.0000	0.00	5040.00	\N	\N	2026-09-10 04:27:41
85	1	22	46	\N	20	\N	83.000	83.000	90.0000	0.00	0.0000	0.00	7470.00	\N	\N	2026-09-10 04:27:41
86	1	22	49	\N	17	\N	96.000	96.000	35.0000	0.00	0.0000	0.00	3360.00	\N	\N	2026-09-10 04:27:41
87	1	22	52	\N	20	\N	29.000	29.000	140.0000	0.00	0.0000	0.00	4060.00	\N	\N	2026-09-10 04:27:41
88	1	23	51	\N	19	\N	90.000	90.000	75.0000	0.00	0.0000	0.00	6750.00	\N	\N	2026-09-10 04:27:41
89	1	23	54	\N	17	\N	23.000	23.000	115.0000	0.00	0.0000	0.00	2645.00	\N	\N	2026-09-10 04:27:41
90	1	23	57	\N	20	\N	36.000	36.000	150.0000	0.00	0.0000	0.00	5400.00	\N	\N	2026-09-10 04:27:41
91	1	23	60	\N	19	\N	49.000	49.000	120.0000	0.00	0.0000	0.00	5880.00	\N	\N	2026-09-10 04:27:41
92	1	24	56	\N	20	\N	97.000	97.000	380.0000	0.00	0.0000	0.00	36860.00	\N	\N	2026-09-10 04:27:41
93	1	24	59	\N	18	\N	30.000	30.000	60.0000	0.00	0.0000	0.00	1800.00	\N	\N	2026-09-10 04:27:41
94	1	24	32	\N	20	\N	43.000	43.000	145.0000	0.00	0.0000	0.00	6235.00	\N	\N	2026-09-10 04:27:41
95	1	24	35	\N	19	\N	56.000	56.000	85.0000	0.00	0.0000	0.00	4760.00	\N	\N	2026-09-10 04:27:41
96	1	24	38	\N	19	\N	69.000	69.000	110.0000	0.00	0.0000	0.00	7590.00	\N	\N	2026-09-10 04:27:41
\.


--
-- Data for Name: purchase_order_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchase_order_items (id, company_id, purchase_order_id, product_id, quantity, received_quantity, unit_cost, line_total, note, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: purchase_orders; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchase_orders (id, company_id, branch_id, supplier_id, po_no, order_date, expected_date, status, subtotal, discount, tax, total, note, created_by, approved_by, created_at, updated_at, deleted_at) FROM stdin;
\.


--
-- Data for Name: purchase_receiving_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchase_receiving_items (id, company_id, branch_id, warehouse_id, receiving_id, purchase_item_id, product_id, batch_id, received_quantity, unit_cost) FROM stdin;
\.


--
-- Data for Name: purchase_receivings; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchase_receivings (id, company_id, branch_id, warehouse_id, purchase_id, received_date, received_by, status, note, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: purchase_return_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchase_return_items (id, company_id, purchase_return_id, purchase_item_id, product_id, quantity, unit_cost, tax_rate, line_total, reason) FROM stdin;
\.


--
-- Data for Name: purchase_returns; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchase_returns (id, company_id, branch_id, warehouse_id, supplier_id, purchase_id, return_no, return_date, reason, subtotal, tax, total, refund_amount, status, created_by, created_at, updated_at, deleted_at) FROM stdin;
\.


--
-- Data for Name: purchases; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.purchases (id, company_id, branch_id, warehouse_id, supplier_id, purchase_order_id, purchase_no, reference_no, purchase_date, received_date, currency_code, currency_rate, subtotal, discount, tax, shipping_cost, other_charges, total, paid_amount, due_amount, due_date, note, created_by, approved_by, created_at, updated_at, deleted_at) FROM stdin;
13	1	1	7	6	\N	PO-00001	\N	2026-09-10	\N	USD	1.000000	28600.00	0.00	0.00	0.00	0.00	28600.00	28600.00	0.00	\N	\N	1	\N	2026-09-10 11:00:00	2026-09-10 04:27:41	\N
14	1	2	8	7	\N	PO-00002	\N	2026-09-09	\N	USD	1.000000	21060.00	0.00	0.00	0.00	0.00	21060.00	21060.00	0.00	\N	\N	1	\N	2026-09-09 11:00:00	2026-09-10 04:27:41	\N
15	1	1	7	8	\N	PO-00003	\N	2026-09-08	\N	USD	1.000000	28780.00	0.00	0.00	0.00	0.00	28780.00	17268.00	11512.00	\N	\N	1	\N	2026-09-08 11:00:00	2026-09-10 04:27:41	\N
16	1	2	8	9	\N	PO-00004	\N	2026-09-06	\N	USD	1.000000	14960.00	0.00	0.00	0.00	0.00	14960.00	14960.00	0.00	\N	\N	1	\N	2026-09-06 11:00:00	2026-09-10 04:27:41	\N
17	1	1	7	10	\N	PO-00005	\N	2026-09-04	\N	USD	1.000000	32155.00	0.00	0.00	0.00	0.00	32155.00	32155.00	0.00	\N	\N	1	\N	2026-09-04 11:00:00	2026-09-10 04:27:41	\N
18	1	2	8	6	\N	PO-00006	\N	2026-09-02	\N	USD	1.000000	47685.00	0.00	0.00	0.00	0.00	47685.00	28611.00	19074.00	\N	\N	1	\N	2026-09-02 11:00:00	2026-09-10 04:27:41	\N
19	1	1	7	7	\N	PO-00007	\N	2026-08-30	\N	USD	1.000000	72280.00	0.00	0.00	0.00	0.00	72280.00	72280.00	0.00	\N	\N	1	\N	2026-08-30 11:00:00	2026-09-10 04:27:41	\N
20	1	2	8	8	\N	PO-00008	\N	2026-08-27	\N	USD	1.000000	30570.00	0.00	0.00	0.00	0.00	30570.00	30570.00	0.00	\N	\N	1	\N	2026-08-27 11:00:00	2026-09-10 04:27:41	\N
21	1	1	7	9	\N	PO-00009	\N	2026-08-23	\N	USD	1.000000	26976.00	0.00	0.00	0.00	0.00	26976.00	16185.60	10790.40	\N	\N	1	\N	2026-08-23 11:00:00	2026-09-10 04:27:41	\N
22	1	2	8	10	\N	PO-00010	\N	2026-08-19	\N	USD	1.000000	14890.00	0.00	0.00	0.00	0.00	14890.00	14890.00	0.00	\N	\N	1	\N	2026-08-19 11:00:00	2026-09-10 04:27:41	\N
23	1	1	7	6	\N	PO-00011	\N	2026-08-15	\N	USD	1.000000	20675.00	0.00	0.00	0.00	0.00	20675.00	20675.00	0.00	\N	\N	1	\N	2026-08-15 11:00:00	2026-09-10 04:27:41	\N
24	1	2	8	7	\N	PO-00012	\N	2026-08-12	\N	USD	1.000000	57245.00	0.00	0.00	0.00	0.00	57245.00	34347.00	22898.00	\N	\N	1	\N	2026-08-12 11:00:00	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: quotation_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.quotation_items (id, company_id, quotation_id, product_id, variant_id, unit_id, quantity, unit_price, discount, discount_type, tax_rate, tax_amount, line_total, created_at) FROM stdin;
\.


--
-- Data for Name: quotations; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.quotations (id, company_id, branch_id, customer_id, quote_no, quote_date, valid_until, currency_code, currency_rate, status, subtotal, discount, tax, total, converted_sale_id, note, created_by, created_at, updated_at, deleted_at) FROM stdin;
\.


--
-- Data for Name: receipt_templates; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.receipt_templates (id, company_id, branch_id, name, type, header_text, footer_text, show_logo, show_tax_breakdown, custom_fields, is_default, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: register_transactions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.register_transactions (id, company_id, branch_id, session_id, type, reference_id, amount, note, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: return_reasons; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.return_reasons (id, company_id, name, category, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: role_permissions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.role_permissions (id, role_id, permission_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.roles (id, company_id, name, slug, guard, is_system, created_at, updated_at) FROM stdin;
1	1	Admin	admin	web	t	2026-09-10 04:20:29	2026-09-10 04:20:29
2	1	Manager	manager	web	t	2026-09-10 04:20:29	2026-09-10 04:20:29
3	1	Cashier	cashier	web	t	2026-09-10 04:20:29	2026-09-10 04:20:29
\.


--
-- Data for Name: sale_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.sale_items (id, company_id, sale_id, product_id, variant_id, unit_id, batch_id, quantity, weight, tare_weight, unit_price, original_unit_price, cost_price, discount, discount_type, discount_id, tax_rate, tax_amount, line_total, promotion_id, is_returned, returned_quantity, void_reason, created_at) FROM stdin;
445	1	148	59	\N	18	\N	6.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	468.00	\N	f	0.000	\N	2026-09-10 04:27:41
446	1	148	34	\N	19	\N	5.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	1375.00	\N	f	0.000	\N	2026-09-10 04:27:41
447	1	148	39	\N	19	\N	4.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	460.00	\N	f	0.000	\N	2026-09-10 04:27:41
448	1	149	36	\N	20	\N	5.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	750.00	\N	f	0.000	\N	2026-09-10 04:27:41
449	1	149	41	\N	20	\N	4.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
450	1	149	46	\N	20	\N	3.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	330.00	\N	f	0.000	\N	2026-09-10 04:27:41
451	1	149	51	\N	19	\N	2.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	190.00	\N	f	0.000	\N	2026-09-10 04:27:41
452	1	150	43	\N	20	\N	4.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
453	1	150	48	\N	17	\N	3.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	174.00	\N	f	0.000	\N	2026-09-10 04:27:41
454	1	150	53	\N	17	\N	2.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
455	1	150	58	\N	17	\N	1.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	40.00	\N	f	0.000	\N	2026-09-10 04:27:41
456	1	150	33	\N	19	\N	6.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	5160.00	\N	f	0.000	\N	2026-09-10 04:27:41
457	1	151	50	\N	20	\N	3.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	465.00	\N	f	0.000	\N	2026-09-10 04:27:41
458	1	152	57	\N	20	\N	2.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
459	1	152	32	\N	20	\N	1.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	165.00	\N	f	0.000	\N	2026-09-10 04:27:41
460	1	153	57	\N	20	\N	5.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	900.00	\N	f	0.000	\N	2026-09-10 04:27:41
461	1	153	32	\N	20	\N	4.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	660.00	\N	f	0.000	\N	2026-09-10 04:27:41
462	1	153	37	\N	18	\N	3.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	630.00	\N	f	0.000	\N	2026-09-10 04:27:41
463	1	153	42	\N	20	\N	2.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
464	1	153	47	\N	17	\N	1.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	38.00	\N	f	0.000	\N	2026-09-10 04:27:41
465	1	154	34	\N	19	\N	4.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	1100.00	\N	f	0.000	\N	2026-09-10 04:27:41
466	1	155	41	\N	20	\N	3.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
467	1	155	46	\N	20	\N	2.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	220.00	\N	f	0.000	\N	2026-09-10 04:27:41
468	1	156	48	\N	17	\N	2.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	116.00	\N	f	0.000	\N	2026-09-10 04:27:41
469	1	156	53	\N	17	\N	1.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	120.00	\N	f	0.000	\N	2026-09-10 04:27:41
470	1	156	58	\N	17	\N	6.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
471	1	157	55	\N	20	\N	4.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1040.00	\N	f	0.000	\N	2026-09-10 04:27:41
472	1	157	60	\N	19	\N	3.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	444.00	\N	f	0.000	\N	2026-09-10 04:27:41
473	1	158	32	\N	20	\N	3.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	495.00	\N	f	0.000	\N	2026-09-10 04:27:41
474	1	158	37	\N	18	\N	2.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	420.00	\N	f	0.000	\N	2026-09-10 04:27:41
475	1	158	42	\N	20	\N	1.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	135.00	\N	f	0.000	\N	2026-09-10 04:27:41
476	1	159	39	\N	19	\N	2.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	230.00	\N	f	0.000	\N	2026-09-10 04:27:41
477	1	159	44	\N	20	\N	1.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
478	1	159	49	\N	17	\N	6.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	288.00	\N	f	0.000	\N	2026-09-10 04:27:41
479	1	159	54	\N	17	\N	5.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
480	1	160	53	\N	17	\N	3.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
481	1	160	58	\N	17	\N	2.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	80.00	\N	f	0.000	\N	2026-09-10 04:27:41
482	1	160	33	\N	19	\N	1.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	860.00	\N	f	0.000	\N	2026-09-10 04:27:41
483	1	160	38	\N	19	\N	6.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	780.00	\N	f	0.000	\N	2026-09-10 04:27:41
484	1	161	60	\N	19	\N	2.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	296.00	\N	f	0.000	\N	2026-09-10 04:27:41
485	1	161	35	\N	19	\N	1.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	100.00	\N	f	0.000	\N	2026-09-10 04:27:41
486	1	161	40	\N	19	\N	6.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	420.00	\N	f	0.000	\N	2026-09-10 04:27:41
487	1	161	45	\N	20	\N	5.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	725.00	\N	f	0.000	\N	2026-09-10 04:27:41
488	1	161	50	\N	20	\N	4.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	620.00	\N	f	0.000	\N	2026-09-10 04:27:41
489	1	162	37	\N	18	\N	1.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	210.00	\N	f	0.000	\N	2026-09-10 04:27:41
490	1	163	44	\N	20	\N	6.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	1080.00	\N	f	0.000	\N	2026-09-10 04:27:41
491	1	163	49	\N	17	\N	5.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
492	1	164	51	\N	19	\N	5.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	475.00	\N	f	0.000	\N	2026-09-10 04:27:41
493	1	164	56	\N	20	\N	4.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	1800.00	\N	f	0.000	\N	2026-09-10 04:27:41
494	1	164	31	\N	20	\N	3.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	2070.00	\N	f	0.000	\N	2026-09-10 04:27:41
495	1	165	51	\N	19	\N	2.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	190.00	\N	f	0.000	\N	2026-09-10 04:27:41
496	1	166	58	\N	17	\N	1.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	40.00	\N	f	0.000	\N	2026-09-10 04:27:41
497	1	166	33	\N	19	\N	6.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	5160.00	\N	f	0.000	\N	2026-09-10 04:27:41
498	1	167	35	\N	19	\N	6.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
499	1	167	40	\N	19	\N	5.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	350.00	\N	f	0.000	\N	2026-09-10 04:27:41
500	1	167	45	\N	20	\N	4.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	580.00	\N	f	0.000	\N	2026-09-10 04:27:41
501	1	168	42	\N	20	\N	5.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
502	1	168	47	\N	17	\N	4.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	152.00	\N	f	0.000	\N	2026-09-10 04:27:41
503	1	168	52	\N	20	\N	3.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	510.00	\N	f	0.000	\N	2026-09-10 04:27:41
504	1	168	57	\N	20	\N	2.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
505	1	169	49	\N	17	\N	1.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	48.00	\N	f	0.000	\N	2026-09-10 04:27:41
506	1	169	54	\N	17	\N	6.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	810.00	\N	f	0.000	\N	2026-09-10 04:27:41
507	1	169	59	\N	18	\N	5.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	390.00	\N	f	0.000	\N	2026-09-10 04:27:41
508	1	170	56	\N	20	\N	6.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	2700.00	\N	f	0.000	\N	2026-09-10 04:27:41
509	1	170	31	\N	20	\N	5.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	3450.00	\N	f	0.000	\N	2026-09-10 04:27:41
510	1	170	36	\N	20	\N	4.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
511	1	170	41	\N	20	\N	3.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
512	1	171	33	\N	19	\N	5.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	4300.00	\N	f	0.000	\N	2026-09-10 04:27:41
513	1	171	38	\N	19	\N	4.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	520.00	\N	f	0.000	\N	2026-09-10 04:27:41
514	1	171	43	\N	20	\N	3.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
515	1	171	48	\N	17	\N	2.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	116.00	\N	f	0.000	\N	2026-09-10 04:27:41
516	1	171	53	\N	17	\N	1.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	120.00	\N	f	0.000	\N	2026-09-10 04:27:41
517	1	172	47	\N	17	\N	6.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	228.00	\N	f	0.000	\N	2026-09-10 04:27:41
518	1	172	52	\N	20	\N	5.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	850.00	\N	f	0.000	\N	2026-09-10 04:27:41
519	1	172	57	\N	20	\N	4.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
520	1	172	32	\N	20	\N	3.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	495.00	\N	f	0.000	\N	2026-09-10 04:27:41
521	1	172	37	\N	18	\N	2.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	420.00	\N	f	0.000	\N	2026-09-10 04:27:41
522	1	173	54	\N	17	\N	5.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
523	1	174	31	\N	20	\N	4.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	2760.00	\N	f	0.000	\N	2026-09-10 04:27:41
524	1	174	36	\N	20	\N	3.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
525	1	175	38	\N	19	\N	3.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	390.00	\N	f	0.000	\N	2026-09-10 04:27:41
526	1	175	43	\N	20	\N	2.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
527	1	175	48	\N	17	\N	1.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	58.00	\N	f	0.000	\N	2026-09-10 04:27:41
528	1	176	45	\N	20	\N	2.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
529	1	176	50	\N	20	\N	1.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	155.00	\N	f	0.000	\N	2026-09-10 04:27:41
530	1	176	55	\N	20	\N	6.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1560.00	\N	f	0.000	\N	2026-09-10 04:27:41
531	1	176	60	\N	19	\N	5.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	740.00	\N	f	0.000	\N	2026-09-10 04:27:41
532	1	177	45	\N	20	\N	5.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	725.00	\N	f	0.000	\N	2026-09-10 04:27:41
533	1	177	50	\N	20	\N	4.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	620.00	\N	f	0.000	\N	2026-09-10 04:27:41
534	1	178	52	\N	20	\N	4.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	680.00	\N	f	0.000	\N	2026-09-10 04:27:41
535	1	178	57	\N	20	\N	3.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
536	1	178	32	\N	20	\N	2.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	330.00	\N	f	0.000	\N	2026-09-10 04:27:41
537	1	179	59	\N	18	\N	3.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	234.00	\N	f	0.000	\N	2026-09-10 04:27:41
538	1	179	34	\N	19	\N	2.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	550.00	\N	f	0.000	\N	2026-09-10 04:27:41
539	1	179	39	\N	19	\N	1.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	115.00	\N	f	0.000	\N	2026-09-10 04:27:41
540	1	179	44	\N	20	\N	6.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	1080.00	\N	f	0.000	\N	2026-09-10 04:27:41
541	1	180	36	\N	20	\N	2.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	300.00	\N	f	0.000	\N	2026-09-10 04:27:41
542	1	180	41	\N	20	\N	1.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	60.00	\N	f	0.000	\N	2026-09-10 04:27:41
543	1	180	46	\N	20	\N	6.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	660.00	\N	f	0.000	\N	2026-09-10 04:27:41
544	1	180	51	\N	19	\N	5.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	475.00	\N	f	0.000	\N	2026-09-10 04:27:41
545	1	180	56	\N	20	\N	4.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	1800.00	\N	f	0.000	\N	2026-09-10 04:27:41
546	1	181	43	\N	20	\N	4.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
547	1	181	48	\N	17	\N	3.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	174.00	\N	f	0.000	\N	2026-09-10 04:27:41
548	1	181	53	\N	17	\N	2.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
549	1	181	58	\N	17	\N	1.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	40.00	\N	f	0.000	\N	2026-09-10 04:27:41
550	1	182	50	\N	20	\N	3.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	465.00	\N	f	0.000	\N	2026-09-10 04:27:41
551	1	182	55	\N	20	\N	2.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	520.00	\N	f	0.000	\N	2026-09-10 04:27:41
552	1	182	60	\N	19	\N	1.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	148.00	\N	f	0.000	\N	2026-09-10 04:27:41
553	1	182	35	\N	19	\N	6.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
554	1	182	40	\N	19	\N	5.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	350.00	\N	f	0.000	\N	2026-09-10 04:27:41
555	1	183	57	\N	20	\N	2.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
556	1	184	41	\N	20	\N	3.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
557	1	185	48	\N	17	\N	2.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	116.00	\N	f	0.000	\N	2026-09-10 04:27:41
558	1	185	53	\N	17	\N	1.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	120.00	\N	f	0.000	\N	2026-09-10 04:27:41
559	1	186	55	\N	20	\N	1.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	260.00	\N	f	0.000	\N	2026-09-10 04:27:41
560	1	186	60	\N	19	\N	6.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	888.00	\N	f	0.000	\N	2026-09-10 04:27:41
561	1	186	35	\N	19	\N	5.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	500.00	\N	f	0.000	\N	2026-09-10 04:27:41
562	1	187	32	\N	20	\N	6.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	990.00	\N	f	0.000	\N	2026-09-10 04:27:41
563	1	187	37	\N	18	\N	5.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	1050.00	\N	f	0.000	\N	2026-09-10 04:27:41
564	1	187	42	\N	20	\N	4.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
565	1	187	47	\N	17	\N	3.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	114.00	\N	f	0.000	\N	2026-09-10 04:27:41
566	1	188	39	\N	19	\N	5.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	575.00	\N	f	0.000	\N	2026-09-10 04:27:41
567	1	188	44	\N	20	\N	4.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
568	1	188	49	\N	17	\N	3.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	144.00	\N	f	0.000	\N	2026-09-10 04:27:41
569	1	188	54	\N	17	\N	2.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
570	1	188	59	\N	18	\N	1.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	78.00	\N	f	0.000	\N	2026-09-10 04:27:41
571	1	189	39	\N	19	\N	2.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	230.00	\N	f	0.000	\N	2026-09-10 04:27:41
572	1	189	44	\N	20	\N	1.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
573	1	189	49	\N	17	\N	6.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	288.00	\N	f	0.000	\N	2026-09-10 04:27:41
574	1	190	46	\N	20	\N	1.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	110.00	\N	f	0.000	\N	2026-09-10 04:27:41
575	1	190	51	\N	19	\N	6.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	570.00	\N	f	0.000	\N	2026-09-10 04:27:41
576	1	190	56	\N	20	\N	5.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	2250.00	\N	f	0.000	\N	2026-09-10 04:27:41
577	1	190	31	\N	20	\N	4.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	2760.00	\N	f	0.000	\N	2026-09-10 04:27:41
578	1	191	53	\N	17	\N	6.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
579	1	191	58	\N	17	\N	5.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	200.00	\N	f	0.000	\N	2026-09-10 04:27:41
580	1	191	33	\N	19	\N	4.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	3440.00	\N	f	0.000	\N	2026-09-10 04:27:41
581	1	191	38	\N	19	\N	3.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	390.00	\N	f	0.000	\N	2026-09-10 04:27:41
582	1	191	43	\N	20	\N	2.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
583	1	192	60	\N	19	\N	5.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	740.00	\N	f	0.000	\N	2026-09-10 04:27:41
584	1	193	37	\N	18	\N	1.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	210.00	\N	f	0.000	\N	2026-09-10 04:27:41
585	1	193	42	\N	20	\N	6.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	810.00	\N	f	0.000	\N	2026-09-10 04:27:41
586	1	193	47	\N	17	\N	5.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	190.00	\N	f	0.000	\N	2026-09-10 04:27:41
587	1	193	52	\N	20	\N	4.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	680.00	\N	f	0.000	\N	2026-09-10 04:27:41
588	1	193	57	\N	20	\N	3.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
589	1	194	44	\N	20	\N	6.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	1080.00	\N	f	0.000	\N	2026-09-10 04:27:41
590	1	195	51	\N	19	\N	5.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	475.00	\N	f	0.000	\N	2026-09-10 04:27:41
591	1	195	56	\N	20	\N	4.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	1800.00	\N	f	0.000	\N	2026-09-10 04:27:41
592	1	196	35	\N	19	\N	6.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
593	1	196	40	\N	19	\N	5.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	350.00	\N	f	0.000	\N	2026-09-10 04:27:41
594	1	197	42	\N	20	\N	5.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
595	1	197	47	\N	17	\N	4.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	152.00	\N	f	0.000	\N	2026-09-10 04:27:41
596	1	197	52	\N	20	\N	3.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	510.00	\N	f	0.000	\N	2026-09-10 04:27:41
597	1	198	49	\N	17	\N	4.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	192.00	\N	f	0.000	\N	2026-09-10 04:27:41
598	1	198	54	\N	17	\N	3.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	405.00	\N	f	0.000	\N	2026-09-10 04:27:41
599	1	198	59	\N	18	\N	2.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	156.00	\N	f	0.000	\N	2026-09-10 04:27:41
600	1	198	34	\N	19	\N	1.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	275.00	\N	f	0.000	\N	2026-09-10 04:27:41
601	1	199	56	\N	20	\N	3.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	1350.00	\N	f	0.000	\N	2026-09-10 04:27:41
602	1	199	31	\N	20	\N	2.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	1380.00	\N	f	0.000	\N	2026-09-10 04:27:41
603	1	199	36	\N	20	\N	1.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	150.00	\N	f	0.000	\N	2026-09-10 04:27:41
604	1	199	41	\N	20	\N	6.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
605	1	199	46	\N	20	\N	5.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	550.00	\N	f	0.000	\N	2026-09-10 04:27:41
606	1	200	33	\N	19	\N	2.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	1720.00	\N	f	0.000	\N	2026-09-10 04:27:41
607	1	201	33	\N	19	\N	5.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	4300.00	\N	f	0.000	\N	2026-09-10 04:27:41
608	1	201	38	\N	19	\N	4.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	520.00	\N	f	0.000	\N	2026-09-10 04:27:41
609	1	201	43	\N	20	\N	3.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
610	1	201	48	\N	17	\N	2.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	116.00	\N	f	0.000	\N	2026-09-10 04:27:41
611	1	202	40	\N	19	\N	4.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	280.00	\N	f	0.000	\N	2026-09-10 04:27:41
612	1	202	45	\N	20	\N	3.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	435.00	\N	f	0.000	\N	2026-09-10 04:27:41
613	1	202	50	\N	20	\N	2.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	310.00	\N	f	0.000	\N	2026-09-10 04:27:41
614	1	202	55	\N	20	\N	1.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	260.00	\N	f	0.000	\N	2026-09-10 04:27:41
615	1	202	60	\N	19	\N	6.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	888.00	\N	f	0.000	\N	2026-09-10 04:27:41
616	1	203	47	\N	17	\N	3.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	114.00	\N	f	0.000	\N	2026-09-10 04:27:41
617	1	204	54	\N	17	\N	2.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
618	1	204	59	\N	18	\N	1.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	78.00	\N	f	0.000	\N	2026-09-10 04:27:41
619	1	205	31	\N	20	\N	4.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	2760.00	\N	f	0.000	\N	2026-09-10 04:27:41
620	1	206	38	\N	19	\N	3.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	390.00	\N	f	0.000	\N	2026-09-10 04:27:41
621	1	206	43	\N	20	\N	2.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
622	1	207	45	\N	20	\N	2.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
623	1	207	50	\N	20	\N	1.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	155.00	\N	f	0.000	\N	2026-09-10 04:27:41
624	1	207	55	\N	20	\N	6.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1560.00	\N	f	0.000	\N	2026-09-10 04:27:41
625	1	208	59	\N	18	\N	3.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	234.00	\N	f	0.000	\N	2026-09-10 04:27:41
626	1	208	34	\N	19	\N	2.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	550.00	\N	f	0.000	\N	2026-09-10 04:27:41
627	1	208	39	\N	19	\N	1.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	115.00	\N	f	0.000	\N	2026-09-10 04:27:41
628	1	209	36	\N	20	\N	2.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	300.00	\N	f	0.000	\N	2026-09-10 04:27:41
629	1	209	41	\N	20	\N	1.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	60.00	\N	f	0.000	\N	2026-09-10 04:27:41
630	1	209	46	\N	20	\N	6.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	660.00	\N	f	0.000	\N	2026-09-10 04:27:41
631	1	209	51	\N	19	\N	5.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	475.00	\N	f	0.000	\N	2026-09-10 04:27:41
632	1	210	43	\N	20	\N	1.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	90.00	\N	f	0.000	\N	2026-09-10 04:27:41
633	1	210	48	\N	17	\N	6.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	348.00	\N	f	0.000	\N	2026-09-10 04:27:41
634	1	210	53	\N	17	\N	5.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
635	1	210	58	\N	17	\N	4.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	160.00	\N	f	0.000	\N	2026-09-10 04:27:41
636	1	210	33	\N	19	\N	3.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	2580.00	\N	f	0.000	\N	2026-09-10 04:27:41
637	1	211	50	\N	20	\N	6.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	930.00	\N	f	0.000	\N	2026-09-10 04:27:41
638	1	212	57	\N	20	\N	5.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	900.00	\N	f	0.000	\N	2026-09-10 04:27:41
639	1	212	32	\N	20	\N	4.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	660.00	\N	f	0.000	\N	2026-09-10 04:27:41
640	1	213	57	\N	20	\N	2.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
641	1	213	32	\N	20	\N	1.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	165.00	\N	f	0.000	\N	2026-09-10 04:27:41
642	1	213	37	\N	18	\N	6.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	1260.00	\N	f	0.000	\N	2026-09-10 04:27:41
643	1	213	42	\N	20	\N	5.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
644	1	213	47	\N	17	\N	4.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	152.00	\N	f	0.000	\N	2026-09-10 04:27:41
645	1	214	34	\N	19	\N	1.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	275.00	\N	f	0.000	\N	2026-09-10 04:27:41
646	1	215	41	\N	20	\N	6.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
647	1	215	46	\N	20	\N	5.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	550.00	\N	f	0.000	\N	2026-09-10 04:27:41
648	1	216	48	\N	17	\N	5.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
649	1	216	53	\N	17	\N	4.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	480.00	\N	f	0.000	\N	2026-09-10 04:27:41
650	1	216	58	\N	17	\N	3.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	120.00	\N	f	0.000	\N	2026-09-10 04:27:41
651	1	217	55	\N	20	\N	1.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	260.00	\N	f	0.000	\N	2026-09-10 04:27:41
652	1	217	60	\N	19	\N	6.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	888.00	\N	f	0.000	\N	2026-09-10 04:27:41
653	1	218	32	\N	20	\N	6.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	990.00	\N	f	0.000	\N	2026-09-10 04:27:41
654	1	218	37	\N	18	\N	5.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	1050.00	\N	f	0.000	\N	2026-09-10 04:27:41
655	1	218	42	\N	20	\N	4.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
656	1	219	39	\N	19	\N	5.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	575.00	\N	f	0.000	\N	2026-09-10 04:27:41
657	1	219	44	\N	20	\N	4.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
658	1	219	49	\N	17	\N	3.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	144.00	\N	f	0.000	\N	2026-09-10 04:27:41
659	1	219	54	\N	17	\N	2.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
660	1	220	53	\N	17	\N	6.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
661	1	220	58	\N	17	\N	5.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	200.00	\N	f	0.000	\N	2026-09-10 04:27:41
662	1	220	33	\N	19	\N	4.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	3440.00	\N	f	0.000	\N	2026-09-10 04:27:41
663	1	220	38	\N	19	\N	3.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	390.00	\N	f	0.000	\N	2026-09-10 04:27:41
664	1	221	60	\N	19	\N	5.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	740.00	\N	f	0.000	\N	2026-09-10 04:27:41
665	1	221	35	\N	19	\N	4.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	400.00	\N	f	0.000	\N	2026-09-10 04:27:41
666	1	221	40	\N	19	\N	3.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	210.00	\N	f	0.000	\N	2026-09-10 04:27:41
667	1	221	45	\N	20	\N	2.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
668	1	221	50	\N	20	\N	1.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	155.00	\N	f	0.000	\N	2026-09-10 04:27:41
669	1	222	37	\N	18	\N	4.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	840.00	\N	f	0.000	\N	2026-09-10 04:27:41
670	1	223	44	\N	20	\N	3.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
671	1	223	49	\N	17	\N	2.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	96.00	\N	f	0.000	\N	2026-09-10 04:27:41
672	1	224	51	\N	19	\N	2.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	190.00	\N	f	0.000	\N	2026-09-10 04:27:41
673	1	224	56	\N	20	\N	1.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
674	1	224	31	\N	20	\N	6.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	4140.00	\N	f	0.000	\N	2026-09-10 04:27:41
675	1	225	51	\N	19	\N	5.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	475.00	\N	f	0.000	\N	2026-09-10 04:27:41
676	1	226	58	\N	17	\N	4.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	160.00	\N	f	0.000	\N	2026-09-10 04:27:41
677	1	226	33	\N	19	\N	3.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	2580.00	\N	f	0.000	\N	2026-09-10 04:27:41
678	1	227	35	\N	19	\N	3.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	300.00	\N	f	0.000	\N	2026-09-10 04:27:41
679	1	227	40	\N	19	\N	2.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	140.00	\N	f	0.000	\N	2026-09-10 04:27:41
680	1	227	45	\N	20	\N	1.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	145.00	\N	f	0.000	\N	2026-09-10 04:27:41
681	1	228	42	\N	20	\N	2.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
682	1	228	47	\N	17	\N	1.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	38.00	\N	f	0.000	\N	2026-09-10 04:27:41
683	1	228	52	\N	20	\N	6.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	1020.00	\N	f	0.000	\N	2026-09-10 04:27:41
684	1	228	57	\N	20	\N	5.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	900.00	\N	f	0.000	\N	2026-09-10 04:27:41
685	1	229	49	\N	17	\N	4.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	192.00	\N	f	0.000	\N	2026-09-10 04:27:41
686	1	229	54	\N	17	\N	3.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	405.00	\N	f	0.000	\N	2026-09-10 04:27:41
687	1	229	59	\N	18	\N	2.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	156.00	\N	f	0.000	\N	2026-09-10 04:27:41
688	1	230	56	\N	20	\N	3.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	1350.00	\N	f	0.000	\N	2026-09-10 04:27:41
689	1	230	31	\N	20	\N	2.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	1380.00	\N	f	0.000	\N	2026-09-10 04:27:41
690	1	230	36	\N	20	\N	1.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	150.00	\N	f	0.000	\N	2026-09-10 04:27:41
691	1	230	41	\N	20	\N	6.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
692	1	231	33	\N	19	\N	2.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	1720.00	\N	f	0.000	\N	2026-09-10 04:27:41
693	1	231	38	\N	19	\N	1.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	130.00	\N	f	0.000	\N	2026-09-10 04:27:41
694	1	231	43	\N	20	\N	6.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
695	1	231	48	\N	17	\N	5.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
696	1	231	53	\N	17	\N	4.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	480.00	\N	f	0.000	\N	2026-09-10 04:27:41
697	1	232	47	\N	17	\N	3.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	114.00	\N	f	0.000	\N	2026-09-10 04:27:41
698	1	232	52	\N	20	\N	2.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	340.00	\N	f	0.000	\N	2026-09-10 04:27:41
699	1	232	57	\N	20	\N	1.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
700	1	232	32	\N	20	\N	6.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	990.00	\N	f	0.000	\N	2026-09-10 04:27:41
701	1	232	37	\N	18	\N	5.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	1050.00	\N	f	0.000	\N	2026-09-10 04:27:41
702	1	233	54	\N	17	\N	2.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
703	1	234	31	\N	20	\N	1.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	690.00	\N	f	0.000	\N	2026-09-10 04:27:41
704	1	234	36	\N	20	\N	6.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	900.00	\N	f	0.000	\N	2026-09-10 04:27:41
705	1	235	38	\N	19	\N	6.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	780.00	\N	f	0.000	\N	2026-09-10 04:27:41
706	1	235	43	\N	20	\N	5.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
707	1	235	48	\N	17	\N	4.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	232.00	\N	f	0.000	\N	2026-09-10 04:27:41
708	1	236	45	\N	20	\N	5.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	725.00	\N	f	0.000	\N	2026-09-10 04:27:41
709	1	236	50	\N	20	\N	4.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	620.00	\N	f	0.000	\N	2026-09-10 04:27:41
710	1	236	55	\N	20	\N	3.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	780.00	\N	f	0.000	\N	2026-09-10 04:27:41
711	1	236	60	\N	19	\N	2.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	296.00	\N	f	0.000	\N	2026-09-10 04:27:41
712	1	237	45	\N	20	\N	2.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
713	1	237	50	\N	20	\N	1.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	155.00	\N	f	0.000	\N	2026-09-10 04:27:41
714	1	238	52	\N	20	\N	1.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	170.00	\N	f	0.000	\N	2026-09-10 04:27:41
715	1	238	57	\N	20	\N	6.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	1080.00	\N	f	0.000	\N	2026-09-10 04:27:41
716	1	238	32	\N	20	\N	5.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	825.00	\N	f	0.000	\N	2026-09-10 04:27:41
717	1	239	59	\N	18	\N	6.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	468.00	\N	f	0.000	\N	2026-09-10 04:27:41
718	1	239	34	\N	19	\N	5.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	1375.00	\N	f	0.000	\N	2026-09-10 04:27:41
719	1	239	39	\N	19	\N	4.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	460.00	\N	f	0.000	\N	2026-09-10 04:27:41
720	1	239	44	\N	20	\N	3.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
721	1	240	36	\N	20	\N	5.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	750.00	\N	f	0.000	\N	2026-09-10 04:27:41
722	1	240	41	\N	20	\N	4.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
723	1	240	46	\N	20	\N	3.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	330.00	\N	f	0.000	\N	2026-09-10 04:27:41
724	1	240	51	\N	19	\N	2.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	190.00	\N	f	0.000	\N	2026-09-10 04:27:41
725	1	240	56	\N	20	\N	1.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
726	1	241	43	\N	20	\N	1.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	90.00	\N	f	0.000	\N	2026-09-10 04:27:41
727	1	241	48	\N	17	\N	6.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	348.00	\N	f	0.000	\N	2026-09-10 04:27:41
728	1	241	53	\N	17	\N	5.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
729	1	241	58	\N	17	\N	4.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	160.00	\N	f	0.000	\N	2026-09-10 04:27:41
730	1	242	50	\N	20	\N	6.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	930.00	\N	f	0.000	\N	2026-09-10 04:27:41
731	1	242	55	\N	20	\N	5.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1300.00	\N	f	0.000	\N	2026-09-10 04:27:41
732	1	242	60	\N	19	\N	4.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	592.00	\N	f	0.000	\N	2026-09-10 04:27:41
733	1	242	35	\N	19	\N	3.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	300.00	\N	f	0.000	\N	2026-09-10 04:27:41
734	1	242	40	\N	19	\N	2.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	140.00	\N	f	0.000	\N	2026-09-10 04:27:41
735	1	243	57	\N	20	\N	5.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	900.00	\N	f	0.000	\N	2026-09-10 04:27:41
736	1	244	34	\N	19	\N	4.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	1100.00	\N	f	0.000	\N	2026-09-10 04:27:41
737	1	244	39	\N	19	\N	3.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	345.00	\N	f	0.000	\N	2026-09-10 04:27:41
738	1	245	41	\N	20	\N	3.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
739	1	245	46	\N	20	\N	2.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	220.00	\N	f	0.000	\N	2026-09-10 04:27:41
740	1	245	51	\N	19	\N	1.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	95.00	\N	f	0.000	\N	2026-09-10 04:27:41
741	1	246	48	\N	17	\N	2.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	116.00	\N	f	0.000	\N	2026-09-10 04:27:41
742	1	246	53	\N	17	\N	1.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	120.00	\N	f	0.000	\N	2026-09-10 04:27:41
743	1	246	58	\N	17	\N	6.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
744	1	246	33	\N	19	\N	5.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	4300.00	\N	f	0.000	\N	2026-09-10 04:27:41
745	1	247	41	\N	20	\N	6.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
746	1	248	48	\N	17	\N	5.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
747	1	248	53	\N	17	\N	4.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	480.00	\N	f	0.000	\N	2026-09-10 04:27:41
748	1	249	55	\N	20	\N	4.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1040.00	\N	f	0.000	\N	2026-09-10 04:27:41
749	1	249	60	\N	19	\N	3.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	444.00	\N	f	0.000	\N	2026-09-10 04:27:41
750	1	249	35	\N	19	\N	2.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	200.00	\N	f	0.000	\N	2026-09-10 04:27:41
751	1	250	32	\N	20	\N	3.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	495.00	\N	f	0.000	\N	2026-09-10 04:27:41
752	1	250	37	\N	18	\N	2.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	420.00	\N	f	0.000	\N	2026-09-10 04:27:41
753	1	250	42	\N	20	\N	1.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	135.00	\N	f	0.000	\N	2026-09-10 04:27:41
754	1	250	47	\N	17	\N	6.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	228.00	\N	f	0.000	\N	2026-09-10 04:27:41
755	1	251	39	\N	19	\N	2.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	230.00	\N	f	0.000	\N	2026-09-10 04:27:41
756	1	251	44	\N	20	\N	1.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
757	1	251	49	\N	17	\N	6.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	288.00	\N	f	0.000	\N	2026-09-10 04:27:41
758	1	251	54	\N	17	\N	5.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
759	1	251	59	\N	18	\N	4.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	312.00	\N	f	0.000	\N	2026-09-10 04:27:41
760	1	252	46	\N	20	\N	1.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	110.00	\N	f	0.000	\N	2026-09-10 04:27:41
761	1	253	53	\N	17	\N	6.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
762	1	253	58	\N	17	\N	5.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	200.00	\N	f	0.000	\N	2026-09-10 04:27:41
763	1	254	60	\N	19	\N	5.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	740.00	\N	f	0.000	\N	2026-09-10 04:27:41
764	1	254	35	\N	19	\N	4.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	400.00	\N	f	0.000	\N	2026-09-10 04:27:41
765	1	254	40	\N	19	\N	3.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	210.00	\N	f	0.000	\N	2026-09-10 04:27:41
766	1	255	39	\N	19	\N	5.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	575.00	\N	f	0.000	\N	2026-09-10 04:27:41
767	1	255	44	\N	20	\N	4.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
768	1	255	49	\N	17	\N	3.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	144.00	\N	f	0.000	\N	2026-09-10 04:27:41
769	1	256	46	\N	20	\N	4.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	440.00	\N	f	0.000	\N	2026-09-10 04:27:41
770	1	256	51	\N	19	\N	3.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	285.00	\N	f	0.000	\N	2026-09-10 04:27:41
771	1	256	56	\N	20	\N	2.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	900.00	\N	f	0.000	\N	2026-09-10 04:27:41
772	1	256	31	\N	20	\N	1.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	690.00	\N	f	0.000	\N	2026-09-10 04:27:41
773	1	257	53	\N	17	\N	3.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
774	1	257	58	\N	17	\N	2.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	80.00	\N	f	0.000	\N	2026-09-10 04:27:41
775	1	257	33	\N	19	\N	1.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	860.00	\N	f	0.000	\N	2026-09-10 04:27:41
776	1	257	38	\N	19	\N	6.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	780.00	\N	f	0.000	\N	2026-09-10 04:27:41
777	1	257	43	\N	20	\N	5.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
778	1	258	60	\N	19	\N	2.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	296.00	\N	f	0.000	\N	2026-09-10 04:27:41
779	1	259	37	\N	18	\N	1.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	210.00	\N	f	0.000	\N	2026-09-10 04:27:41
780	1	259	42	\N	20	\N	6.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	810.00	\N	f	0.000	\N	2026-09-10 04:27:41
781	1	260	44	\N	20	\N	6.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	1080.00	\N	f	0.000	\N	2026-09-10 04:27:41
782	1	260	49	\N	17	\N	5.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
783	1	260	54	\N	17	\N	4.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
784	1	261	51	\N	19	\N	5.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	475.00	\N	f	0.000	\N	2026-09-10 04:27:41
785	1	261	56	\N	20	\N	4.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	1800.00	\N	f	0.000	\N	2026-09-10 04:27:41
786	1	261	31	\N	20	\N	3.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	2070.00	\N	f	0.000	\N	2026-09-10 04:27:41
787	1	261	36	\N	20	\N	2.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	300.00	\N	f	0.000	\N	2026-09-10 04:27:41
788	1	262	37	\N	18	\N	4.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	840.00	\N	f	0.000	\N	2026-09-10 04:27:41
789	1	262	42	\N	20	\N	3.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	405.00	\N	f	0.000	\N	2026-09-10 04:27:41
790	1	262	47	\N	17	\N	2.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	76.00	\N	f	0.000	\N	2026-09-10 04:27:41
791	1	262	52	\N	20	\N	1.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	170.00	\N	f	0.000	\N	2026-09-10 04:27:41
792	1	262	57	\N	20	\N	6.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	1080.00	\N	f	0.000	\N	2026-09-10 04:27:41
793	1	263	44	\N	20	\N	3.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
794	1	264	51	\N	19	\N	2.000	\N	0.000	95.0000	95.0000	75.0000	0.00	\N	\N	0.0000	0.00	190.00	\N	f	0.000	\N	2026-09-10 04:27:41
795	1	264	56	\N	20	\N	1.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
796	1	265	58	\N	17	\N	1.000	\N	0.000	40.0000	40.0000	32.0000	0.00	\N	\N	0.0000	0.00	40.00	\N	f	0.000	\N	2026-09-10 04:27:41
797	1	265	33	\N	19	\N	6.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	5160.00	\N	f	0.000	\N	2026-09-10 04:27:41
798	1	265	38	\N	19	\N	5.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	650.00	\N	f	0.000	\N	2026-09-10 04:27:41
799	1	266	35	\N	19	\N	6.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
800	1	266	40	\N	19	\N	5.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	350.00	\N	f	0.000	\N	2026-09-10 04:27:41
801	1	266	45	\N	20	\N	4.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	580.00	\N	f	0.000	\N	2026-09-10 04:27:41
802	1	266	50	\N	20	\N	3.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	465.00	\N	f	0.000	\N	2026-09-10 04:27:41
803	1	267	42	\N	20	\N	5.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
804	1	267	47	\N	17	\N	4.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	152.00	\N	f	0.000	\N	2026-09-10 04:27:41
805	1	267	52	\N	20	\N	3.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	510.00	\N	f	0.000	\N	2026-09-10 04:27:41
806	1	267	57	\N	20	\N	2.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
807	1	267	32	\N	20	\N	1.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	165.00	\N	f	0.000	\N	2026-09-10 04:27:41
808	1	268	35	\N	19	\N	3.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	300.00	\N	f	0.000	\N	2026-09-10 04:27:41
809	1	268	40	\N	19	\N	2.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	140.00	\N	f	0.000	\N	2026-09-10 04:27:41
810	1	269	42	\N	20	\N	2.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
811	1	269	47	\N	17	\N	1.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	38.00	\N	f	0.000	\N	2026-09-10 04:27:41
812	1	269	52	\N	20	\N	6.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	1020.00	\N	f	0.000	\N	2026-09-10 04:27:41
813	1	270	49	\N	17	\N	1.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	48.00	\N	f	0.000	\N	2026-09-10 04:27:41
814	1	270	54	\N	17	\N	6.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	810.00	\N	f	0.000	\N	2026-09-10 04:27:41
815	1	270	59	\N	18	\N	5.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	390.00	\N	f	0.000	\N	2026-09-10 04:27:41
816	1	270	34	\N	19	\N	4.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	1100.00	\N	f	0.000	\N	2026-09-10 04:27:41
817	1	271	56	\N	20	\N	6.000	\N	0.000	450.0000	450.0000	380.0000	0.00	\N	\N	0.0000	0.00	2700.00	\N	f	0.000	\N	2026-09-10 04:27:41
818	1	271	31	\N	20	\N	5.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	3450.00	\N	f	0.000	\N	2026-09-10 04:27:41
819	1	271	36	\N	20	\N	4.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	600.00	\N	f	0.000	\N	2026-09-10 04:27:41
820	1	271	41	\N	20	\N	3.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
821	1	271	46	\N	20	\N	2.000	\N	0.000	110.0000	110.0000	90.0000	0.00	\N	\N	0.0000	0.00	220.00	\N	f	0.000	\N	2026-09-10 04:27:41
822	1	272	33	\N	19	\N	5.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	4300.00	\N	f	0.000	\N	2026-09-10 04:27:41
823	1	273	40	\N	19	\N	4.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	280.00	\N	f	0.000	\N	2026-09-10 04:27:41
824	1	273	45	\N	20	\N	3.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	435.00	\N	f	0.000	\N	2026-09-10 04:27:41
825	1	274	47	\N	17	\N	3.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	114.00	\N	f	0.000	\N	2026-09-10 04:27:41
826	1	274	52	\N	20	\N	2.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	340.00	\N	f	0.000	\N	2026-09-10 04:27:41
827	1	274	57	\N	20	\N	1.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
828	1	275	54	\N	17	\N	2.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
829	1	275	59	\N	18	\N	1.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	78.00	\N	f	0.000	\N	2026-09-10 04:27:41
830	1	275	34	\N	19	\N	6.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	1650.00	\N	f	0.000	\N	2026-09-10 04:27:41
831	1	275	39	\N	19	\N	5.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	575.00	\N	f	0.000	\N	2026-09-10 04:27:41
832	1	276	33	\N	19	\N	2.000	\N	0.000	860.0000	860.0000	780.0000	0.00	\N	\N	0.0000	0.00	1720.00	\N	f	0.000	\N	2026-09-10 04:27:41
833	1	276	38	\N	19	\N	1.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	130.00	\N	f	0.000	\N	2026-09-10 04:27:41
834	1	276	43	\N	20	\N	6.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
835	1	276	48	\N	17	\N	5.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
836	1	277	40	\N	19	\N	1.000	\N	0.000	70.0000	70.0000	55.0000	0.00	\N	\N	0.0000	0.00	70.00	\N	f	0.000	\N	2026-09-10 04:27:41
837	1	277	45	\N	20	\N	6.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	870.00	\N	f	0.000	\N	2026-09-10 04:27:41
838	1	277	50	\N	20	\N	5.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	775.00	\N	f	0.000	\N	2026-09-10 04:27:41
839	1	277	55	\N	20	\N	4.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1040.00	\N	f	0.000	\N	2026-09-10 04:27:41
840	1	277	60	\N	19	\N	3.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	444.00	\N	f	0.000	\N	2026-09-10 04:27:41
841	1	278	47	\N	17	\N	6.000	\N	0.000	38.0000	38.0000	28.0000	0.00	\N	\N	0.0000	0.00	228.00	\N	f	0.000	\N	2026-09-10 04:27:41
842	1	279	54	\N	17	\N	5.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	675.00	\N	f	0.000	\N	2026-09-10 04:27:41
843	1	279	59	\N	18	\N	4.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	312.00	\N	f	0.000	\N	2026-09-10 04:27:41
844	1	280	31	\N	20	\N	4.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	2760.00	\N	f	0.000	\N	2026-09-10 04:27:41
845	1	280	36	\N	20	\N	3.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
846	1	280	41	\N	20	\N	2.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	120.00	\N	f	0.000	\N	2026-09-10 04:27:41
847	1	281	38	\N	19	\N	3.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	390.00	\N	f	0.000	\N	2026-09-10 04:27:41
848	1	281	43	\N	20	\N	2.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
849	1	281	48	\N	17	\N	1.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	58.00	\N	f	0.000	\N	2026-09-10 04:27:41
850	1	281	53	\N	17	\N	6.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	720.00	\N	f	0.000	\N	2026-09-10 04:27:41
851	1	282	45	\N	20	\N	2.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	290.00	\N	f	0.000	\N	2026-09-10 04:27:41
852	1	282	50	\N	20	\N	1.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	155.00	\N	f	0.000	\N	2026-09-10 04:27:41
853	1	282	55	\N	20	\N	6.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1560.00	\N	f	0.000	\N	2026-09-10 04:27:41
854	1	282	60	\N	19	\N	5.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	740.00	\N	f	0.000	\N	2026-09-10 04:27:41
855	1	282	35	\N	19	\N	4.000	\N	0.000	100.0000	100.0000	85.0000	0.00	\N	\N	0.0000	0.00	400.00	\N	f	0.000	\N	2026-09-10 04:27:41
857	1	284	38	\N	19	\N	6.000	\N	0.000	130.0000	130.0000	110.0000	0.00	\N	\N	0.0000	0.00	780.00	\N	f	0.000	\N	2026-09-10 04:27:41
858	1	284	43	\N	20	\N	5.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	450.00	\N	f	0.000	\N	2026-09-10 04:27:41
859	1	285	45	\N	20	\N	5.000	\N	0.000	145.0000	145.0000	120.0000	0.00	\N	\N	0.0000	0.00	725.00	\N	f	0.000	\N	2026-09-10 04:27:41
860	1	285	50	\N	20	\N	4.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	620.00	\N	f	0.000	\N	2026-09-10 04:27:41
861	1	285	55	\N	20	\N	3.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	780.00	\N	f	0.000	\N	2026-09-10 04:27:41
862	1	286	52	\N	20	\N	4.000	\N	0.000	170.0000	170.0000	140.0000	0.00	\N	\N	0.0000	0.00	680.00	\N	f	0.000	\N	2026-09-10 04:27:41
863	1	286	57	\N	20	\N	3.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	540.00	\N	f	0.000	\N	2026-09-10 04:27:41
864	1	286	32	\N	20	\N	2.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	330.00	\N	f	0.000	\N	2026-09-10 04:27:41
865	1	286	37	\N	18	\N	1.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	210.00	\N	f	0.000	\N	2026-09-10 04:27:41
866	1	287	59	\N	18	\N	3.000	\N	0.000	78.0000	78.0000	60.0000	0.00	\N	\N	0.0000	0.00	234.00	\N	f	0.000	\N	2026-09-10 04:27:41
867	1	287	34	\N	19	\N	2.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	550.00	\N	f	0.000	\N	2026-09-10 04:27:41
868	1	287	39	\N	19	\N	1.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	115.00	\N	f	0.000	\N	2026-09-10 04:27:41
869	1	287	44	\N	20	\N	6.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	1080.00	\N	f	0.000	\N	2026-09-10 04:27:41
870	1	287	49	\N	17	\N	5.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	240.00	\N	f	0.000	\N	2026-09-10 04:27:41
871	1	288	36	\N	20	\N	2.000	\N	0.000	150.0000	150.0000	130.0000	0.00	\N	\N	0.0000	0.00	300.00	\N	f	0.000	\N	2026-09-10 04:27:41
872	1	289	43	\N	20	\N	1.000	\N	0.000	90.0000	90.0000	70.0000	0.00	\N	\N	0.0000	0.00	90.00	\N	f	0.000	\N	2026-09-10 04:27:41
873	1	289	48	\N	17	\N	6.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	348.00	\N	f	0.000	\N	2026-09-10 04:27:41
874	1	290	50	\N	20	\N	6.000	\N	0.000	155.0000	155.0000	130.0000	0.00	\N	\N	0.0000	0.00	930.00	\N	f	0.000	\N	2026-09-10 04:27:41
875	1	290	55	\N	20	\N	5.000	\N	0.000	260.0000	260.0000	220.0000	0.00	\N	\N	0.0000	0.00	1300.00	\N	f	0.000	\N	2026-09-10 04:27:41
876	1	290	60	\N	19	\N	4.000	\N	0.000	148.0000	148.0000	120.0000	0.00	\N	\N	0.0000	0.00	592.00	\N	f	0.000	\N	2026-09-10 04:27:41
877	1	291	57	\N	20	\N	5.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	900.00	\N	f	0.000	\N	2026-09-10 04:27:41
878	1	291	32	\N	20	\N	4.000	\N	0.000	165.0000	165.0000	145.0000	0.00	\N	\N	0.0000	0.00	660.00	\N	f	0.000	\N	2026-09-10 04:27:41
879	1	291	37	\N	18	\N	3.000	\N	0.000	210.0000	210.0000	180.0000	0.00	\N	\N	0.0000	0.00	630.00	\N	f	0.000	\N	2026-09-10 04:27:41
880	1	291	42	\N	20	\N	2.000	\N	0.000	135.0000	135.0000	110.0000	0.00	\N	\N	0.0000	0.00	270.00	\N	f	0.000	\N	2026-09-10 04:27:41
881	1	292	34	\N	19	\N	4.000	\N	0.000	275.0000	275.0000	240.0000	0.00	\N	\N	0.0000	0.00	1100.00	\N	f	0.000	\N	2026-09-10 04:27:41
882	1	292	39	\N	19	\N	3.000	\N	0.000	115.0000	115.0000	95.0000	0.00	\N	\N	0.0000	0.00	345.00	\N	f	0.000	\N	2026-09-10 04:27:41
883	1	292	44	\N	20	\N	2.000	\N	0.000	180.0000	180.0000	150.0000	0.00	\N	\N	0.0000	0.00	360.00	\N	f	0.000	\N	2026-09-10 04:27:41
884	1	292	49	\N	17	\N	1.000	\N	0.000	48.0000	48.0000	35.0000	0.00	\N	\N	0.0000	0.00	48.00	\N	f	0.000	\N	2026-09-10 04:27:41
885	1	292	54	\N	17	\N	6.000	\N	0.000	135.0000	135.0000	115.0000	0.00	\N	\N	0.0000	0.00	810.00	\N	f	0.000	\N	2026-09-10 04:27:41
886	1	293	41	\N	20	\N	3.000	\N	0.000	60.0000	60.0000	45.0000	0.00	\N	\N	0.0000	0.00	180.00	\N	f	0.000	\N	2026-09-10 04:27:41
887	1	294	48	\N	17	\N	2.000	\N	0.000	58.0000	58.0000	45.0000	0.00	\N	\N	0.0000	0.00	116.00	\N	f	0.000	\N	2026-09-10 04:27:41
888	1	294	53	\N	17	\N	1.000	\N	0.000	120.0000	120.0000	105.0000	0.00	\N	\N	0.0000	0.00	120.00	\N	f	0.000	\N	2026-09-10 04:27:41
856	1	283	31	\N	20	\N	1.000	\N	0.000	690.0000	690.0000	620.0000	0.00	\N	\N	0.0000	0.00	690.00	\N	t	1.000	\N	2026-09-10 04:27:41
\.


--
-- Data for Name: sales; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.sales (id, company_id, branch_id, warehouse_id, register_session_id, cashier_id, customer_id, sale_no, sale_date, currency_code, currency_rate, status, payment_status, subtotal, total_discount, total_tax, total, paid_amount, due_amount, change_amount, total_items_count, total_weight, held_at, held_by, hold_reason, channel, original_sale_id, return_allowed_until, device_id, ip_address, note, created_by, created_at, updated_at, deleted_at) FROM stdin;
148	1	2	8	4	6	30	S-20260812-0001	2026-08-12	USD	1.000000	completed	paid	2303.00	0.00	0.00	2303.00	2303.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-12 09:00:00	2026-09-10 04:27:41	\N
149	1	1	7	3	7	18	S-20260812-0002	2026-08-12	USD	1.000000	completed	paid	1510.00	0.00	0.00	1510.00	1510.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-08-12 11:17:00	2026-09-10 04:27:41	\N
150	1	2	8	4	8	21	S-20260812-0003	2026-08-12	USD	1.000000	completed	paid	5974.00	0.00	0.00	5974.00	5974.00	0.00	0.00	16	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-08-12 13:34:00	2026-09-10 04:27:41	\N
151	1	1	7	3	9	\N	S-20260812-0004	2026-08-12	USD	1.000000	completed	paid	465.00	0.00	0.00	465.00	465.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-08-12 15:51:00	2026-09-10 04:27:41	\N
152	1	2	8	4	10	27	S-20260812-0005	2026-08-12	USD	1.000000	completed	paid	525.00	0.00	0.00	525.00	525.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-08-12 17:08:00	2026-09-10 04:27:41	\N
153	1	1	7	3	5	\N	S-20260813-0006	2026-08-13	USD	1.000000	completed	paid	2498.00	0.00	0.00	2498.00	2498.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-13 09:00:00	2026-09-10 04:27:41	\N
154	1	2	8	4	6	17	S-20260813-0007	2026-08-13	USD	1.000000	completed	paid	1100.00	0.00	0.00	1100.00	1100.00	0.00	0.00	4	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-13 11:17:00	2026-09-10 04:27:41	\N
155	1	1	7	3	7	20	S-20260813-0008	2026-08-13	USD	1.000000	completed	paid	400.00	0.00	0.00	400.00	400.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-08-13 13:34:00	2026-09-10 04:27:41	\N
156	1	2	8	4	8	23	S-20260813-0009	2026-08-13	USD	1.000000	completed	paid	476.00	0.00	0.00	476.00	476.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-08-13 15:51:00	2026-09-10 04:27:41	\N
157	1	2	8	4	4	28	S-20260814-0010	2026-08-14	USD	1.000000	completed	partial	1484.00	0.00	0.00	1484.00	742.00	742.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-14 09:00:00	2026-09-10 04:27:41	\N
158	1	1	7	3	5	\N	S-20260814-0011	2026-08-14	USD	1.000000	completed	paid	1050.00	0.00	0.00	1050.00	1050.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-14 11:17:00	2026-09-10 04:27:41	\N
159	1	2	8	4	6	19	S-20260814-0012	2026-08-14	USD	1.000000	completed	paid	1373.00	0.00	0.00	1373.00	1373.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-14 13:34:00	2026-09-10 04:27:41	\N
160	1	1	7	3	3	27	S-20260815-0013	2026-08-15	USD	1.000000	completed	paid	2080.00	0.00	0.00	2080.00	2080.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-15 09:00:00	2026-09-10 04:27:41	\N
161	1	2	8	4	4	30	S-20260815-0014	2026-08-15	USD	1.000000	completed	partial	2161.00	0.00	0.00	2161.00	1080.50	1080.50	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-15 11:17:00	2026-09-10 04:27:41	\N
162	1	1	7	3	5	\N	S-20260815-0015	2026-08-15	USD	1.000000	completed	paid	210.00	0.00	0.00	210.00	210.00	0.00	0.00	1	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-15 13:34:00	2026-09-10 04:27:41	\N
163	1	2	8	4	6	21	S-20260815-0016	2026-08-15	USD	1.000000	completed	paid	1320.00	0.00	0.00	1320.00	1320.00	0.00	0.00	11	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-15 15:51:00	2026-09-10 04:27:41	\N
164	1	1	7	3	7	24	S-20260815-0017	2026-08-15	USD	1.000000	completed	paid	4345.00	0.00	0.00	4345.00	4345.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-08-15 17:08:00	2026-09-10 04:27:41	\N
165	1	2	8	4	2	26	S-20260816-0018	2026-08-16	USD	1.000000	completed	paid	190.00	0.00	0.00	190.00	190.00	0.00	0.00	2	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-16 09:00:00	2026-09-10 04:27:41	\N
166	1	1	7	3	3	29	S-20260816-0019	2026-08-16	USD	1.000000	completed	paid	5200.00	0.00	0.00	5200.00	5200.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-16 11:17:00	2026-09-10 04:27:41	\N
167	1	2	8	4	4	17	S-20260816-0020	2026-08-16	USD	1.000000	completed	partial	1530.00	0.00	0.00	1530.00	765.00	765.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-16 13:34:00	2026-09-10 04:27:41	\N
168	1	1	7	3	5	\N	S-20260816-0021	2026-08-16	USD	1.000000	completed	paid	1697.00	0.00	0.00	1697.00	1697.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-16 15:51:00	2026-09-10 04:27:41	\N
169	1	1	7	3	1	\N	S-20260817-0022	2026-08-17	USD	1.000000	completed	paid	1248.00	0.00	0.00	1248.00	1248.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-08-17 09:00:00	2026-09-10 04:27:41	\N
170	1	2	8	4	2	28	S-20260817-0023	2026-08-17	USD	1.000000	completed	paid	6930.00	0.00	0.00	6930.00	6930.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-17 11:17:00	2026-09-10 04:27:41	\N
171	1	1	7	3	3	16	S-20260817-0024	2026-08-17	USD	1.000000	completed	paid	5326.00	0.00	0.00	5326.00	5326.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-17 13:34:00	2026-09-10 04:27:41	\N
172	1	2	8	4	12	24	S-20260818-0025	2026-08-18	USD	1.000000	completed	paid	2713.00	0.00	0.00	2713.00	2713.00	0.00	0.00	20	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-08-18 09:00:00	2026-09-10 04:27:41	\N
173	1	1	7	3	1	\N	S-20260818-0026	2026-08-18	USD	1.000000	completed	paid	675.00	0.00	0.00	675.00	675.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-08-18 11:17:00	2026-09-10 04:27:41	\N
174	1	2	8	4	2	30	S-20260818-0027	2026-08-18	USD	1.000000	completed	paid	3210.00	0.00	0.00	3210.00	3210.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-18 13:34:00	2026-09-10 04:27:41	\N
175	1	1	7	3	3	18	S-20260818-0028	2026-08-18	USD	1.000000	completed	paid	628.00	0.00	0.00	628.00	628.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-18 15:51:00	2026-09-10 04:27:41	\N
176	1	2	8	4	4	21	S-20260818-0029	2026-08-18	USD	1.000000	completed	partial	2745.00	0.00	0.00	2745.00	1372.50	1372.50	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-18 17:08:00	2026-09-10 04:27:41	\N
177	1	1	7	3	11	23	S-20260819-0030	2026-08-19	USD	1.000000	completed	paid	1345.00	0.00	0.00	1345.00	1345.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-08-19 09:00:00	2026-09-10 04:27:41	\N
178	1	2	8	4	12	26	S-20260819-0031	2026-08-19	USD	1.000000	completed	paid	1550.00	0.00	0.00	1550.00	1550.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-08-19 11:17:00	2026-09-10 04:27:41	\N
179	1	1	7	3	1	\N	S-20260819-0032	2026-08-19	USD	1.000000	completed	paid	1979.00	0.00	0.00	1979.00	1979.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-08-19 13:34:00	2026-09-10 04:27:41	\N
180	1	2	8	4	2	17	S-20260819-0033	2026-08-19	USD	1.000000	completed	paid	3295.00	0.00	0.00	3295.00	3295.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-19 15:51:00	2026-09-10 04:27:41	\N
181	1	2	8	4	10	22	S-20260820-0034	2026-08-20	USD	1.000000	completed	paid	814.00	0.00	0.00	814.00	814.00	0.00	0.00	10	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-08-20 09:00:00	2026-09-10 04:27:41	\N
182	1	1	7	3	11	25	S-20260820-0035	2026-08-20	USD	1.000000	completed	paid	2083.00	0.00	0.00	2083.00	2083.00	0.00	0.00	17	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-08-20 11:17:00	2026-09-10 04:27:41	\N
183	1	2	8	4	12	28	S-20260820-0036	2026-08-20	USD	1.000000	completed	paid	360.00	0.00	0.00	360.00	360.00	0.00	0.00	2	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-08-20 13:34:00	2026-09-10 04:27:41	\N
184	1	1	7	3	9	\N	S-20260821-0037	2026-08-21	USD	1.000000	completed	paid	180.00	0.00	0.00	180.00	180.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-08-21 09:00:00	2026-09-10 04:27:41	\N
185	1	2	8	4	10	24	S-20260821-0038	2026-08-21	USD	1.000000	completed	paid	236.00	0.00	0.00	236.00	236.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-08-21 11:17:00	2026-09-10 04:27:41	\N
186	1	1	7	3	11	27	S-20260821-0039	2026-08-21	USD	1.000000	completed	paid	1648.00	0.00	0.00	1648.00	1648.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-08-21 13:34:00	2026-09-10 04:27:41	\N
187	1	2	8	4	12	30	S-20260821-0040	2026-08-21	USD	1.000000	completed	paid	2694.00	0.00	0.00	2694.00	2694.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-08-21 15:51:00	2026-09-10 04:27:41	\N
188	1	1	7	3	1	\N	S-20260821-0041	2026-08-21	USD	1.000000	completed	paid	1787.00	0.00	0.00	1787.00	1787.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-08-21 17:08:00	2026-09-10 04:27:41	\N
189	1	2	8	4	8	20	S-20260822-0042	2026-08-22	USD	1.000000	completed	paid	698.00	0.00	0.00	698.00	698.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-08-22 09:00:00	2026-09-10 04:27:41	\N
190	1	1	7	3	9	\N	S-20260822-0043	2026-08-22	USD	1.000000	completed	paid	5690.00	0.00	0.00	5690.00	5690.00	0.00	0.00	16	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-08-22 11:17:00	2026-09-10 04:27:41	\N
191	1	2	8	4	10	26	S-20260822-0044	2026-08-22	USD	1.000000	completed	paid	4930.00	0.00	0.00	4930.00	4930.00	0.00	0.00	20	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-08-22 13:34:00	2026-09-10 04:27:41	\N
192	1	1	7	3	11	29	S-20260822-0045	2026-08-22	USD	1.000000	completed	paid	740.00	0.00	0.00	740.00	740.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-08-22 15:51:00	2026-09-10 04:27:41	\N
193	1	1	7	3	7	19	S-20260823-0046	2026-08-23	USD	1.000000	completed	partial	2430.00	0.00	0.00	2430.00	1215.00	1215.00	0.00	19	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-08-23 09:00:00	2026-09-10 04:27:41	\N
194	1	2	8	4	8	22	S-20260823-0047	2026-08-23	USD	1.000000	completed	paid	1080.00	0.00	0.00	1080.00	1080.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-08-23 11:17:00	2026-09-10 04:27:41	\N
195	1	1	7	3	9	\N	S-20260823-0048	2026-08-23	USD	1.000000	completed	paid	2275.00	0.00	0.00	2275.00	2275.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-08-23 13:34:00	2026-09-10 04:27:41	\N
196	1	2	8	4	6	18	S-20260824-0049	2026-08-24	USD	1.000000	completed	paid	950.00	0.00	0.00	950.00	950.00	0.00	0.00	11	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-24 09:00:00	2026-09-10 04:27:41	\N
197	1	1	7	3	7	21	S-20260824-0050	2026-08-24	USD	1.000000	completed	partial	1337.00	0.00	0.00	1337.00	668.50	668.50	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-08-24 11:17:00	2026-09-10 04:27:41	\N
198	1	2	8	4	8	24	S-20260824-0051	2026-08-24	USD	1.000000	completed	paid	1028.00	0.00	0.00	1028.00	1028.00	0.00	0.00	10	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-08-24 13:34:00	2026-09-10 04:27:41	\N
199	1	1	7	3	9	\N	S-20260824-0052	2026-08-24	USD	1.000000	completed	paid	3790.00	0.00	0.00	3790.00	3790.00	0.00	0.00	17	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-08-24 15:51:00	2026-09-10 04:27:41	\N
200	1	2	8	4	10	30	S-20260824-0053	2026-08-24	USD	1.000000	completed	paid	1720.00	0.00	0.00	1720.00	1720.00	0.00	0.00	2	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-08-24 17:08:00	2026-09-10 04:27:41	\N
201	1	1	7	3	5	\N	S-20260825-0054	2026-08-25	USD	1.000000	completed	paid	5206.00	0.00	0.00	5206.00	5206.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-25 09:00:00	2026-09-10 04:27:41	\N
202	1	2	8	4	6	20	S-20260825-0055	2026-08-25	USD	1.000000	completed	paid	2173.00	0.00	0.00	2173.00	2173.00	0.00	0.00	16	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-25 11:17:00	2026-09-10 04:27:41	\N
203	1	1	7	3	7	23	S-20260825-0056	2026-08-25	USD	1.000000	completed	partial	114.00	0.00	0.00	114.00	57.00	57.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-08-25 13:34:00	2026-09-10 04:27:41	\N
204	1	2	8	4	8	26	S-20260825-0057	2026-08-25	USD	1.000000	completed	paid	348.00	0.00	0.00	348.00	348.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-08-25 15:51:00	2026-09-10 04:27:41	\N
205	1	2	8	4	4	16	S-20260826-0058	2026-08-26	USD	1.000000	completed	paid	2760.00	0.00	0.00	2760.00	2760.00	0.00	0.00	4	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-26 09:00:00	2026-09-10 04:27:41	\N
206	1	1	7	3	5	\N	S-20260826-0059	2026-08-26	USD	1.000000	completed	paid	570.00	0.00	0.00	570.00	570.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-26 11:17:00	2026-09-10 04:27:41	\N
207	1	2	8	4	6	22	S-20260826-0060	2026-08-26	USD	1.000000	completed	paid	2005.00	0.00	0.00	2005.00	2005.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-26 13:34:00	2026-09-10 04:27:41	\N
208	1	1	7	3	3	30	S-20260827-0061	2026-08-27	USD	1.000000	completed	paid	899.00	0.00	0.00	899.00	899.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-27 09:00:00	2026-09-10 04:27:41	\N
209	1	2	8	4	4	18	S-20260827-0062	2026-08-27	USD	1.000000	completed	paid	1495.00	0.00	0.00	1495.00	1495.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-27 11:17:00	2026-09-10 04:27:41	\N
210	1	1	7	3	5	\N	S-20260827-0063	2026-08-27	USD	1.000000	completed	paid	3778.00	0.00	0.00	3778.00	3778.00	0.00	0.00	19	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-27 13:34:00	2026-09-10 04:27:41	\N
211	1	2	8	4	6	24	S-20260827-0064	2026-08-27	USD	1.000000	completed	paid	930.00	0.00	0.00	930.00	930.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-08-27 15:51:00	2026-09-10 04:27:41	\N
212	1	1	7	3	7	27	S-20260827-0065	2026-08-27	USD	1.000000	completed	partial	1560.00	0.00	0.00	1560.00	780.00	780.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-08-27 17:08:00	2026-09-10 04:27:41	\N
213	1	2	8	4	2	29	S-20260828-0066	2026-08-28	USD	1.000000	completed	paid	2612.00	0.00	0.00	2612.00	2612.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-28 09:00:00	2026-09-10 04:27:41	\N
214	1	1	7	3	3	17	S-20260828-0067	2026-08-28	USD	1.000000	completed	paid	275.00	0.00	0.00	275.00	275.00	0.00	0.00	1	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-28 11:17:00	2026-09-10 04:27:41	\N
215	1	2	8	4	4	20	S-20260828-0068	2026-08-28	USD	1.000000	completed	paid	910.00	0.00	0.00	910.00	910.00	0.00	0.00	11	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-28 13:34:00	2026-09-10 04:27:41	\N
216	1	1	7	3	5	\N	S-20260828-0069	2026-08-28	USD	1.000000	completed	paid	890.00	0.00	0.00	890.00	890.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-08-28 15:51:00	2026-09-10 04:27:41	\N
217	1	1	7	3	1	\N	S-20260829-0070	2026-08-29	USD	1.000000	completed	paid	1148.00	0.00	0.00	1148.00	1148.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-08-29 09:00:00	2026-09-10 04:27:41	\N
218	1	2	8	4	2	16	S-20260829-0071	2026-08-29	USD	1.000000	completed	paid	2580.00	0.00	0.00	2580.00	2580.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-29 11:17:00	2026-09-10 04:27:41	\N
219	1	1	7	3	3	19	S-20260829-0072	2026-08-29	USD	1.000000	completed	paid	1709.00	0.00	0.00	1709.00	1709.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-29 13:34:00	2026-09-10 04:27:41	\N
220	1	2	8	4	12	27	S-20260830-0073	2026-08-30	USD	1.000000	completed	paid	4750.00	0.00	0.00	4750.00	4750.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-08-30 09:00:00	2026-09-10 04:27:41	\N
221	1	1	7	3	1	\N	S-20260830-0074	2026-08-30	USD	1.000000	completed	paid	1795.00	0.00	0.00	1795.00	1795.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-08-30 11:17:00	2026-09-10 04:27:41	\N
222	1	2	8	4	2	18	S-20260830-0075	2026-08-30	USD	1.000000	completed	paid	840.00	0.00	0.00	840.00	840.00	0.00	0.00	4	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-30 13:34:00	2026-09-10 04:27:41	\N
223	1	1	7	3	3	21	S-20260830-0076	2026-08-30	USD	1.000000	completed	paid	636.00	0.00	0.00	636.00	636.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-08-30 15:51:00	2026-09-10 04:27:41	\N
224	1	2	8	4	4	24	S-20260830-0077	2026-08-30	USD	1.000000	completed	paid	4780.00	0.00	0.00	4780.00	4780.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-08-30 17:08:00	2026-09-10 04:27:41	\N
225	1	1	7	3	11	26	S-20260831-0078	2026-08-31	USD	1.000000	completed	paid	475.00	0.00	0.00	475.00	475.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-08-31 09:00:00	2026-09-10 04:27:41	\N
226	1	2	8	4	12	29	S-20260831-0079	2026-08-31	USD	1.000000	completed	paid	2740.00	0.00	0.00	2740.00	2740.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-08-31 11:17:00	2026-09-10 04:27:41	\N
227	1	1	7	3	1	\N	S-20260831-0080	2026-08-31	USD	1.000000	completed	paid	585.00	0.00	0.00	585.00	585.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-08-31 13:34:00	2026-09-10 04:27:41	\N
228	1	2	8	4	2	20	S-20260831-0081	2026-08-31	USD	1.000000	completed	paid	2228.00	0.00	0.00	2228.00	2228.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-08-31 15:51:00	2026-09-10 04:27:41	\N
229	1	2	8	4	10	25	S-20260901-0082	2026-09-01	USD	1.000000	completed	partial	753.00	0.00	0.00	753.00	376.50	376.50	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-01 09:00:00	2026-09-10 04:27:41	\N
230	1	1	7	3	11	28	S-20260901-0083	2026-09-01	USD	1.000000	completed	paid	3240.00	0.00	0.00	3240.00	3240.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-09-01 11:17:00	2026-09-10 04:27:41	\N
231	1	2	8	4	12	16	S-20260901-0084	2026-09-01	USD	1.000000	completed	paid	3160.00	0.00	0.00	3160.00	3160.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-09-01 13:34:00	2026-09-10 04:27:41	\N
232	1	1	7	3	9	\N	S-20260902-0085	2026-09-02	USD	1.000000	completed	paid	2674.00	0.00	0.00	2674.00	2674.00	0.00	0.00	17	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-02 09:00:00	2026-09-10 04:27:41	\N
233	1	2	8	4	10	27	S-20260902-0086	2026-09-02	USD	1.000000	completed	partial	270.00	0.00	0.00	270.00	135.00	135.00	0.00	2	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-02 11:17:00	2026-09-10 04:27:41	\N
234	1	1	7	3	11	30	S-20260902-0087	2026-09-02	USD	1.000000	completed	paid	1590.00	0.00	0.00	1590.00	1590.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-09-02 13:34:00	2026-09-10 04:27:41	\N
235	1	2	8	4	12	18	S-20260902-0088	2026-09-02	USD	1.000000	completed	paid	1462.00	0.00	0.00	1462.00	1462.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-09-02 15:51:00	2026-09-10 04:27:41	\N
236	1	1	7	3	1	\N	S-20260902-0089	2026-09-02	USD	1.000000	completed	paid	2421.00	0.00	0.00	2421.00	2421.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-09-02 17:08:00	2026-09-10 04:27:41	\N
237	1	2	8	4	8	23	S-20260903-0090	2026-09-03	USD	1.000000	completed	paid	445.00	0.00	0.00	445.00	445.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-03 09:00:00	2026-09-10 04:27:41	\N
238	1	1	7	3	9	\N	S-20260903-0091	2026-09-03	USD	1.000000	completed	paid	2075.00	0.00	0.00	2075.00	2075.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-03 11:17:00	2026-09-10 04:27:41	\N
239	1	2	8	4	10	29	S-20260903-0092	2026-09-03	USD	1.000000	completed	partial	2843.00	0.00	0.00	2843.00	1421.50	1421.50	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-03 13:34:00	2026-09-10 04:27:41	\N
240	1	1	7	3	11	17	S-20260903-0093	2026-09-03	USD	1.000000	completed	paid	1960.00	0.00	0.00	1960.00	1960.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-09-03 15:51:00	2026-09-10 04:27:41	\N
241	1	1	7	3	7	22	S-20260904-0094	2026-09-04	USD	1.000000	completed	paid	1198.00	0.00	0.00	1198.00	1198.00	0.00	0.00	16	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-09-04 09:00:00	2026-09-10 04:27:41	\N
242	1	2	8	4	8	25	S-20260904-0095	2026-09-04	USD	1.000000	completed	paid	3262.00	0.00	0.00	3262.00	3262.00	0.00	0.00	20	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-04 11:17:00	2026-09-10 04:27:41	\N
243	1	1	7	3	9	\N	S-20260904-0096	2026-09-04	USD	1.000000	completed	paid	900.00	0.00	0.00	900.00	900.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-04 13:34:00	2026-09-10 04:27:41	\N
244	1	2	8	4	10	16	S-20260904-0097	2026-09-04	USD	1.000000	completed	partial	1445.00	0.00	0.00	1445.00	722.50	722.50	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-04 15:51:00	2026-09-10 04:27:41	\N
245	1	1	7	3	11	19	S-20260904-0098	2026-09-04	USD	1.000000	completed	paid	495.00	0.00	0.00	495.00	495.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-09-04 17:08:00	2026-09-10 04:27:41	\N
246	1	2	8	4	12	22	S-20260904-0099	2026-09-04	USD	1.000000	completed	paid	4776.00	0.00	0.00	4776.00	4776.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-09-04 19:25:00	2026-09-10 04:27:41	\N
247	1	2	8	4	6	21	S-20260905-0100	2026-09-05	USD	1.000000	completed	paid	360.00	0.00	0.00	360.00	360.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-09-05 09:00:00	2026-09-10 04:27:41	\N
248	1	1	7	3	7	24	S-20260905-0101	2026-09-05	USD	1.000000	completed	paid	770.00	0.00	0.00	770.00	770.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-09-05 11:17:00	2026-09-10 04:27:41	\N
249	1	2	8	4	8	27	S-20260905-0102	2026-09-05	USD	1.000000	completed	paid	1684.00	0.00	0.00	1684.00	1684.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-05 13:34:00	2026-09-10 04:27:41	\N
250	1	1	7	3	9	\N	S-20260905-0103	2026-09-05	USD	1.000000	completed	paid	1278.00	0.00	0.00	1278.00	1278.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-05 15:51:00	2026-09-10 04:27:41	\N
251	1	2	8	4	10	18	S-20260905-0104	2026-09-05	USD	1.000000	completed	partial	1685.00	0.00	0.00	1685.00	842.50	842.50	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-05 17:08:00	2026-09-10 04:27:41	\N
252	1	1	7	3	11	21	S-20260905-0105	2026-09-05	USD	1.000000	completed	paid	110.00	0.00	0.00	110.00	110.00	0.00	0.00	1	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-09-05 19:25:00	2026-09-10 04:27:41	\N
253	1	2	8	4	12	24	S-20260905-0106	2026-09-05	USD	1.000000	completed	paid	920.00	0.00	0.00	920.00	920.00	0.00	0.00	11	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-09-05 09:42:00	2026-09-10 04:27:41	\N
254	1	1	7	3	1	\N	S-20260905-0107	2026-09-05	USD	1.000000	completed	paid	1350.00	0.00	0.00	1350.00	1350.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-09-05 11:59:00	2026-09-10 04:27:41	\N
255	1	1	7	3	5	\N	S-20260906-0108	2026-09-06	USD	1.000000	completed	paid	1439.00	0.00	0.00	1439.00	1439.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-09-06 09:00:00	2026-09-10 04:27:41	\N
256	1	2	8	4	6	23	S-20260906-0109	2026-09-06	USD	1.000000	completed	paid	2315.00	0.00	0.00	2315.00	2315.00	0.00	0.00	10	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-09-06 11:17:00	2026-09-10 04:27:41	\N
257	1	1	7	3	7	26	S-20260906-0110	2026-09-06	USD	1.000000	completed	paid	2530.00	0.00	0.00	2530.00	2530.00	0.00	0.00	17	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-09-06 13:34:00	2026-09-10 04:27:41	\N
258	1	2	8	4	8	29	S-20260906-0111	2026-09-06	USD	1.000000	completed	paid	296.00	0.00	0.00	296.00	296.00	0.00	0.00	2	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-06 15:51:00	2026-09-10 04:27:41	\N
259	1	1	7	3	9	\N	S-20260906-0112	2026-09-06	USD	1.000000	completed	paid	1020.00	0.00	0.00	1020.00	1020.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-06 17:08:00	2026-09-10 04:27:41	\N
260	1	2	8	4	10	20	S-20260906-0113	2026-09-06	USD	1.000000	completed	partial	1860.00	0.00	0.00	1860.00	930.00	930.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-06 19:25:00	2026-09-10 04:27:41	\N
261	1	1	7	3	11	23	S-20260906-0114	2026-09-06	USD	1.000000	completed	paid	4645.00	0.00	0.00	4645.00	4645.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-09-06 09:42:00	2026-09-10 04:27:41	\N
262	1	2	8	4	4	19	S-20260907-0115	2026-09-07	USD	1.000000	completed	paid	2571.00	0.00	0.00	2571.00	2571.00	0.00	0.00	16	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-09-07 09:00:00	2026-09-10 04:27:41	\N
263	1	1	7	3	5	\N	S-20260907-0116	2026-09-07	USD	1.000000	completed	paid	540.00	0.00	0.00	540.00	540.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-09-07 11:17:00	2026-09-10 04:27:41	\N
264	1	2	8	4	6	25	S-20260907-0117	2026-09-07	USD	1.000000	completed	paid	640.00	0.00	0.00	640.00	640.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-09-07 13:34:00	2026-09-10 04:27:41	\N
265	1	1	7	3	7	28	S-20260907-0118	2026-09-07	USD	1.000000	completed	paid	5850.00	0.00	0.00	5850.00	5850.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-09-07 15:51:00	2026-09-10 04:27:41	\N
266	1	2	8	4	8	16	S-20260907-0119	2026-09-07	USD	1.000000	completed	paid	1995.00	0.00	0.00	1995.00	1995.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-07 17:08:00	2026-09-10 04:27:41	\N
267	1	1	7	3	9	\N	S-20260907-0120	2026-09-07	USD	1.000000	completed	paid	1862.00	0.00	0.00	1862.00	1862.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-07 19:25:00	2026-09-10 04:27:41	\N
268	1	1	7	3	3	18	S-20260908-0121	2026-09-08	USD	1.000000	completed	paid	440.00	0.00	0.00	440.00	440.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-09-08 09:00:00	2026-09-10 04:27:41	\N
269	1	2	8	4	4	21	S-20260908-0122	2026-09-08	USD	1.000000	completed	paid	1328.00	0.00	0.00	1328.00	1328.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-09-08 11:17:00	2026-09-10 04:27:41	\N
270	1	1	7	3	5	\N	S-20260908-0123	2026-09-08	USD	1.000000	completed	paid	2348.00	0.00	0.00	2348.00	2348.00	0.00	0.00	16	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-09-08 13:34:00	2026-09-10 04:27:41	\N
271	1	2	8	4	6	27	S-20260908-0124	2026-09-08	USD	1.000000	completed	paid	7150.00	0.00	0.00	7150.00	7150.00	0.00	0.00	20	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-09-08 15:51:00	2026-09-10 04:27:41	\N
272	1	1	7	3	7	30	S-20260908-0125	2026-09-08	USD	1.000000	completed	paid	4300.00	0.00	0.00	4300.00	4300.00	0.00	0.00	5	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-09-08 17:08:00	2026-09-10 04:27:41	\N
273	1	2	8	4	8	18	S-20260908-0126	2026-09-08	USD	1.000000	completed	paid	715.00	0.00	0.00	715.00	715.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-08 19:25:00	2026-09-10 04:27:41	\N
274	1	1	7	3	9	\N	S-20260908-0127	2026-09-08	USD	1.000000	completed	paid	634.00	0.00	0.00	634.00	634.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-08 09:42:00	2026-09-10 04:27:41	\N
275	1	2	8	4	10	24	S-20260908-0128	2026-09-08	USD	1.000000	completed	partial	2573.00	0.00	0.00	2573.00	1286.50	1286.50	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-08 11:59:00	2026-09-10 04:27:41	\N
276	1	2	8	4	2	17	S-20260909-0129	2026-09-09	USD	1.000000	completed	paid	2680.00	0.00	0.00	2680.00	2680.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-09-09 09:00:00	2026-09-10 04:27:41	\N
277	1	1	7	3	3	20	S-20260909-0130	2026-09-09	USD	1.000000	completed	paid	3199.00	0.00	0.00	3199.00	3199.00	0.00	0.00	19	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-09-09 11:17:00	2026-09-10 04:27:41	\N
278	1	2	8	4	4	23	S-20260909-0131	2026-09-09	USD	1.000000	completed	paid	228.00	0.00	0.00	228.00	228.00	0.00	0.00	6	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-09-09 13:34:00	2026-09-10 04:27:41	\N
279	1	1	7	3	5	\N	S-20260909-0132	2026-09-09	USD	1.000000	completed	paid	987.00	0.00	0.00	987.00	987.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-09-09 15:51:00	2026-09-10 04:27:41	\N
280	1	2	8	4	6	29	S-20260909-0133	2026-09-09	USD	1.000000	completed	paid	3330.00	0.00	0.00	3330.00	3330.00	0.00	0.00	9	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-09-09 17:08:00	2026-09-10 04:27:41	\N
281	1	1	7	3	7	17	S-20260909-0134	2026-09-09	USD	1.000000	completed	paid	1348.00	0.00	0.00	1348.00	1348.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-09-09 19:25:00	2026-09-10 04:27:41	\N
282	1	2	8	4	8	20	S-20260909-0135	2026-09-09	USD	1.000000	completed	paid	3145.00	0.00	0.00	3145.00	3145.00	0.00	0.00	18	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-09 09:42:00	2026-09-10 04:27:41	\N
283	1	1	7	3	1	\N	S-20260910-0136	2026-09-10	USD	1.000000	completed	partial	690.00	0.00	0.00	690.00	345.00	345.00	0.00	1	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	1	2026-09-10 09:00:00	2026-09-10 04:27:41	\N
284	1	2	8	4	2	19	S-20260910-0137	2026-09-10	USD	1.000000	completed	paid	1230.00	0.00	0.00	1230.00	1230.00	0.00	0.00	11	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	2	2026-09-10 11:17:00	2026-09-10 04:27:41	\N
285	1	1	7	3	3	22	S-20260910-0138	2026-09-10	USD	1.000000	completed	paid	2125.00	0.00	0.00	2125.00	2125.00	0.00	0.00	12	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	3	2026-09-10 13:34:00	2026-09-10 04:27:41	\N
286	1	2	8	4	4	25	S-20260910-0139	2026-09-10	USD	1.000000	completed	paid	1760.00	0.00	0.00	1760.00	1760.00	0.00	0.00	10	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	4	2026-09-10 15:51:00	2026-09-10 04:27:41	\N
287	1	1	7	3	5	\N	S-20260910-0140	2026-09-10	USD	1.000000	completed	paid	2219.00	0.00	0.00	2219.00	2219.00	0.00	0.00	17	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	5	2026-09-10 17:08:00	2026-09-10 04:27:41	\N
288	1	2	8	4	6	16	S-20260910-0141	2026-09-10	USD	1.000000	completed	paid	300.00	0.00	0.00	300.00	300.00	0.00	0.00	2	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	6	2026-09-10 19:25:00	2026-09-10 04:27:41	\N
289	1	1	7	3	7	19	S-20260910-0142	2026-09-10	USD	1.000000	completed	paid	438.00	0.00	0.00	438.00	438.00	0.00	0.00	7	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	7	2026-09-10 09:42:00	2026-09-10 04:27:41	\N
290	1	2	8	4	8	22	S-20260910-0143	2026-09-10	USD	1.000000	completed	paid	2822.00	0.00	0.00	2822.00	2822.00	0.00	0.00	15	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	8	2026-09-10 11:59:00	2026-09-10 04:27:41	\N
291	1	1	7	3	9	\N	S-20260910-0144	2026-09-10	USD	1.000000	completed	paid	2460.00	0.00	0.00	2460.00	2460.00	0.00	0.00	14	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	9	2026-09-10 13:16:00	2026-09-10 04:27:41	\N
292	1	2	8	4	10	28	S-20260910-0145	2026-09-10	USD	1.000000	completed	partial	2663.00	0.00	0.00	2663.00	1331.50	1331.50	0.00	16	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	10	2026-09-10 15:33:00	2026-09-10 04:27:41	\N
293	1	1	7	3	11	16	S-20260910-0146	2026-09-10	USD	1.000000	completed	paid	180.00	0.00	0.00	180.00	180.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	11	2026-09-10 17:50:00	2026-09-10 04:27:41	\N
294	1	2	8	4	12	19	S-20260910-0147	2026-09-10	USD	1.000000	completed	paid	236.00	0.00	0.00	236.00	236.00	0.00	0.00	3	0.000	\N	\N	\N	pos	\N	\N	\N	\N	\N	12	2026-09-10 19:07:00	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: sales_return_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.sales_return_items (id, company_id, sales_return_id, sale_item_id, product_id, quantity, unit_price, cost_price, tax_rate, line_total, reason) FROM stdin;
2	1	2	856	31	1.000	690.0000	0.0000	0.0000	690.00	\N
\.


--
-- Data for Name: sales_returns; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.sales_returns (id, company_id, branch_id, sale_id, customer_id, store_credit_id, return_reason_id, return_no, return_date, reason, id_verified, subtotal, tax, total, refund_amount, refund_method, status, created_by, created_at, updated_at, deleted_at) FROM stdin;
2	1	1	283	\N	\N	\N	SR-00001	2026-09-10	\N	f	690.00	0.00	690.00	690.00	cash	completed	1	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: sessions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.sessions (id, user_id, ip_address, user_agent, payload, last_activity) FROM stdin;
zaTuCdFGBJHSaQFjFeRfUIc2AYzWrBds15HDXhlq	\N	127.0.0.1	Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	eyJfdG9rZW4iOiJDOTBNMnRSZGo3cEM4NmNlelhqSEpkT1BkZEE0ck9jTnFjTDd4dnBpIiwiX2ZsYXNoIjp7Im9sZCI6W10sIm5ldyI6W119LCJfcHJldmlvdXMiOnsidXJsIjoiaHR0cDpcL1wvcm0tZ3JvY2VyeS1wb3MudGVzdFwvbG9naW4iLCJyb3V0ZSI6ImxvZ2luIn19	1789025087
HGxB3I5UNp9CbYd9eTHC1euyoHVHBelpKQs9UXnp	1	127.0.0.1	Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36	eyJfdG9rZW4iOiJPeGI2dThUQ1NrQU9NTHVOMEI0d0thckFiWGhtOG5GTWlQTm5ud1pyIiwiX3ByZXZpb3VzIjp7InVybCI6Imh0dHA6XC9cL3JtLWdyb2NlcnktcG9zLnRlc3RcL2Rhc2hib2FyZCIsInJvdXRlIjoiZGFzaGJvYXJkIn0sIl9mbGFzaCI6eyJvbGQiOltdLCJuZXciOltdfSwibG9naW5fd2ViXzU5YmEzNmFkZGMyYjJmOTQwMTU4MGYwMTRjN2Y1OGVhNGUzMDk4OWQiOjF9	1789047494
\.


--
-- Data for Name: settings; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.settings (id, company_id, key, value, "group", created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: shift_assignments; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.shift_assignments (id, company_id, branch_id, employee_id, shift_id, register_id, assigned_by, created_at) FROM stdin;
\.


--
-- Data for Name: stock_adjustment_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_adjustment_items (id, company_id, stock_adjustment_id, product_id, batch_id, quantity, unit_cost, reason) FROM stdin;
\.


--
-- Data for Name: stock_adjustments; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_adjustments (id, company_id, branch_id, warehouse_id, reference_type, reference_id, reason, status, approved_by, created_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: stock_batch_allocations; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_batch_allocations (id, company_id, branch_id, warehouse_id, allocatable_type, allocatable_id, batch_id, quantity, unit_cost, created_at) FROM stdin;
\.


--
-- Data for Name: stock_count_schedules; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_count_schedules (id, company_id, branch_id, warehouse_id, name, frequency, day_of_week, day_of_month, last_run_at, next_run_at, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: stock_levels; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_levels (id, company_id, branch_id, warehouse_id, product_id, variant_id, batch_id, quantity, reserved_quantity, avg_cost, last_counted_at, last_sold_at, last_received_at, reorder_suggested, updated_at) FROM stdin;
54	1	2	8	31	\N	\N	110.000	0.000	620.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
55	1	1	7	32	\N	\N	114.000	0.000	145.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
56	1	2	8	32	\N	\N	121.000	0.000	145.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
57	1	1	7	33	\N	\N	89.000	0.000	780.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
58	1	2	8	33	\N	\N	96.000	0.000	780.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
59	1	1	7	34	\N	\N	9.000	0.000	240.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
60	1	2	8	34	\N	\N	9.000	0.000	240.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
61	1	1	7	35	\N	\N	116.000	0.000	85.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
62	1	2	8	35	\N	\N	123.000	0.000	85.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
63	1	1	7	36	\N	\N	14.000	0.000	130.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
64	1	2	8	36	\N	\N	14.000	0.000	130.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
65	1	1	7	37	\N	\N	93.000	0.000	180.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
66	1	2	8	37	\N	\N	100.000	0.000	180.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
67	1	1	7	38	\N	\N	104.000	0.000	110.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
68	1	2	8	38	\N	\N	111.000	0.000	110.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
69	1	1	7	39	\N	\N	105.000	0.000	95.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
70	1	2	8	39	\N	\N	112.000	0.000	95.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
71	1	1	7	40	\N	\N	14.000	0.000	55.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
72	1	2	8	40	\N	\N	14.000	0.000	55.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
73	1	1	7	41	\N	\N	132.000	0.000	45.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
74	1	2	8	41	\N	\N	139.000	0.000	45.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
75	1	1	7	42	\N	\N	113.000	0.000	110.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
76	1	2	8	42	\N	\N	120.000	0.000	110.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
77	1	1	7	43	\N	\N	19.000	0.000	70.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
78	1	2	8	43	\N	\N	19.000	0.000	70.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
79	1	1	7	44	\N	\N	94.000	0.000	150.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
80	1	2	8	44	\N	\N	101.000	0.000	150.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
81	1	1	7	46	\N	\N	91.000	0.000	90.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
82	1	2	8	46	\N	\N	98.000	0.000	90.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
83	1	1	7	47	\N	\N	137.000	0.000	28.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
84	1	2	8	47	\N	\N	144.000	0.000	28.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
85	1	1	7	48	\N	\N	29.000	0.000	45.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
86	1	2	8	48	\N	\N	29.000	0.000	45.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
87	1	1	7	50	\N	\N	105.000	0.000	130.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
88	1	2	8	50	\N	\N	112.000	0.000	130.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
89	1	1	7	51	\N	\N	101.000	0.000	75.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
90	1	2	8	51	\N	\N	108.000	0.000	75.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
91	1	1	7	52	\N	\N	6.000	0.000	140.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
92	1	2	8	52	\N	\N	7.000	0.000	140.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
93	1	1	7	53	\N	\N	123.000	0.000	105.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
94	1	2	8	53	\N	\N	130.000	0.000	105.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
95	1	1	7	54	\N	\N	114.000	0.000	115.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
96	1	2	8	54	\N	\N	121.000	0.000	115.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
97	1	1	7	56	\N	\N	85.000	0.000	380.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
98	1	2	8	56	\N	\N	92.000	0.000	380.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
99	1	1	7	57	\N	\N	101.000	0.000	150.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
100	1	2	8	57	\N	\N	108.000	0.000	150.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
101	1	1	7	58	\N	\N	127.000	0.000	32.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
102	1	2	8	58	\N	\N	134.000	0.000	32.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
103	1	1	7	59	\N	\N	14.000	0.000	60.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
104	1	2	8	59	\N	\N	14.000	0.000	60.0000	\N	2026-09-09 00:00:00	2026-09-08 00:00:00	f	2026-09-10 04:27:41
53	1	1	7	31	\N	\N	103.000	0.000	620.0000	\N	2026-05-13 00:00:00	2026-09-08 00:00:00	f	2026-09-10 10:27:41
\.


--
-- Data for Name: stock_movements; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_movements (id, company_id, branch_id, warehouse_id, product_id, variant_id, batch_id, reference_type, reference_id, reference_no, movement_type, quantity, unit_cost, balance_after, reason, notes, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: stock_take_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_take_items (id, company_id, branch_id, warehouse_id, stock_take_id, product_id, batch_id, system_quantity, physical_quantity, difference) FROM stdin;
\.


--
-- Data for Name: stock_takes; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_takes (id, company_id, branch_id, warehouse_id, status, started_by, approved_by, started_at, approved_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: stock_transfer_items; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_transfer_items (id, company_id, stock_transfer_id, product_id, batch_id, quantity, received_quantity, unit_cost, note) FROM stdin;
\.


--
-- Data for Name: stock_transfers; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.stock_transfers (id, company_id, transfer_no, from_branch_id, from_warehouse_id, to_branch_id, to_warehouse_id, transfer_date, expected_receive_date, received_date, status, note, created_by, received_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: store_credit_transactions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.store_credit_transactions (id, company_id, store_credit_id, sale_id, type, amount, balance_before, balance_after, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: store_credits; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.store_credits (id, company_id, customer_id, code, initial_amount, current_amount, status, reason, issued_by, issued_at, expires_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: supplier_ledger; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.supplier_ledger (id, company_id, supplier_id, type, reference_type, reference_id, amount, balance_before, balance_after, note, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: supplier_products; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.supplier_products (id, company_id, supplier_id, product_id, supplier_product_code, supplier_product_name, pack_size, pack_unit_id, unit_cost, lead_time_days, min_order_qty, is_preferred, last_supplied_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: suppliers; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.suppliers (id, company_id, branch_id, name, contact_name, email, phone, tax_id, address, opening_balance, opening_balance_date, current_balance, credit_limit, payment_terms_days, lead_time_days, minimum_order_amount, quality_rating, on_time_delivery_rate, bank_name, bank_account_number, bank_routing_number, payment_method_preference, website, notes, is_active, created_by, created_at, updated_at, deleted_at) FROM stdin;
6	1	1	Fresh Agro Suppliers	\N	\N	01700000000	\N	\N	0.00	\N	0.00	\N	0	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	t	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
7	1	1	City Wholesale Ltd	\N	\N	01711111111	\N	\N	0.00	\N	45000.00	\N	0	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	t	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
8	1	1	Dairy Farm Co	\N	\N	01722222222	\N	\N	0.00	\N	12500.00	\N	0	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	t	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
9	1	1	Spice Traders	\N	\N	01733333333	\N	\N	0.00	\N	0.00	\N	0	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	t	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
10	1	1	Packaging & Household Inc	\N	\N	01744444444	\N	\N	0.00	\N	8200.00	\N	0	0	\N	\N	\N	\N	\N	\N	\N	\N	\N	t	\N	2026-09-10 04:27:41	2026-09-10 04:27:41	\N
\.


--
-- Data for Name: system_logs; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.system_logs (id, level, message, context, trace, user_id, company_id, created_at) FROM stdin;
\.


--
-- Data for Name: taxes; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.taxes (id, company_id, name, code, rate, type, is_compound, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: unit_conversions; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.unit_conversions (id, company_id, product_id, from_unit_id, to_unit_id, factor, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: units; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.units (id, company_id, name, short_code, base_type, decimal_places, is_active, created_at, updated_at) FROM stdin;
16	1	Piece	pcs	discrete	0	t	2026-09-10 04:27:41	2026-09-10 04:27:41
17	1	Kilogram	kg	discrete	0	t	2026-09-10 04:27:41	2026-09-10 04:27:41
18	1	Gram	g	discrete	0	t	2026-09-10 04:27:41	2026-09-10 04:27:41
19	1	Liter	L	discrete	0	t	2026-09-10 04:27:41	2026-09-10 04:27:41
20	1	Pack	pack	discrete	0	t	2026-09-10 04:27:41	2026-09-10 04:27:41
\.


--
-- Data for Name: user_roles; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.user_roles (id, user_id, role_id, created_at, updated_at) FROM stdin;
1	1	1	2026-09-10 10:20:30	2026-09-10 10:20:30
2	2	2	2026-09-10 10:20:31	2026-09-10 10:20:31
3	3	3	2026-09-10 10:20:31	2026-09-10 10:20:31
4	5	3	2026-09-10 10:20:31	2026-09-10 10:20:31
5	6	3	2026-09-10 10:20:31	2026-09-10 10:20:31
6	7	3	2026-09-10 10:20:31	2026-09-10 10:20:31
7	8	3	2026-09-10 10:20:31	2026-09-10 10:20:31
8	9	3	2026-09-10 10:20:31	2026-09-10 10:20:31
9	10	3	2026-09-10 10:20:31	2026-09-10 10:20:31
10	11	3	2026-09-10 10:20:31	2026-09-10 10:20:31
11	12	3	2026-09-10 10:20:31	2026-09-10 10:20:31
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.users (id, name, email, phone, avatar, email_verified_at, password, two_factor_secret, two_factor_recovery_codes, two_factor_confirmed_at, remember_token, company_id, branch_id, is_active, last_login_at, created_by, created_at, updated_at, deleted_at) FROM stdin;
2	Manager User	manager@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$WpJ1.O/a375lU6TepH1K7eTaYl/lKasSFWqZeSO.XkDTRhZ5sFs1G	\N	\N	\N	WNJS2XU2tV	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
3	Cashier User	cashier@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$QbwH0MXg4S31tncc.Cr7ieKqrqgliLZ61N4EVIWvOxnPab3bUwVoy	\N	\N	\N	UHrQEb6vxc	1	2	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
4	Test User	test@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$Yz0a5QgVRfhwS7zCyx8xd.VNqMZF36dnRY2jrKCtPO2zkRFGYruSW	\N	\N	\N	w9jGYEIuvi	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
5	Belle Koelpin III	klocko.macie@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	BsLtEOM42i	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
6	Dr. Lillian Robel	robb.becker@example.net	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	yxErZLbLu5	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
7	Dr. Cooper Graham MD	kreiger.elvera@example.net	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	zUYyhDdDzZ	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
8	Nina Tillman Sr.	kunze.veda@example.org	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	8SHLD8YHGP	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
9	Dustin Hoeger	okeefe.dallas@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	RAkAADxnN1	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
10	Lamar Gulgowski	sherman88@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	GMZtaqqLrw	1	2	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
11	Briana Watsica	elijah88@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	LtbHj89CIg	1	2	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
12	Fannie Gleichner	blanda.kyle@example.com	\N	\N	2026-09-10 04:20:30	$2y$12$1dy0hGhkWjFvS1965TJyBe7CZXNKtrC48qbtzVN5CWrwE7CLvH/52	\N	\N	\N	PxkS2zhzHM	1	2	t	\N	\N	2026-09-10 04:20:30	2026-09-10 04:20:30	\N
1	Admin User	admin@example.com	\N	\N	2026-09-10 04:20:29	$2y$12$5/qksPsZgtvnTtHHAfbYsenKQSKIZluI/erWLjFhlt1l.ZuaT.OeO	\N	\N	\N	bekKI1WQGTw3d8YRJeZzQD2K0TlCPGC7ojAtVRFiAF7ZpwQnKQQSmioAT7Pc	1	1	t	\N	\N	2026-09-10 04:20:30	2026-09-10 10:38:52	\N
\.


--
-- Data for Name: warehouse_locations; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.warehouse_locations (id, company_id, warehouse_id, zone, aisle, rack, shelf, bin, location_code, capacity, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: warehouses; Type: TABLE DATA; Schema: public; Owner: md.mostafijurrahman
--

COPY public.warehouses (id, company_id, branch_id, name, code, type, address, phone, manager_id, capacity, temperature_zone, is_default, is_active, created_at, updated_at) FROM stdin;
7	1	1	Main Store	WH-01	store	\N	\N	\N	\N	ambient	t	t	2026-09-10 04:27:41	2026-09-10 04:27:41
8	1	2	Uptown Storage	WH-02	central	\N	\N	\N	\N	ambient	f	t	2026-09-10 04:27:41	2026-09-10 04:27:41
\.


--
-- Name: audit_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.audit_logs_id_seq', 1, false);


--
-- Name: batches_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.batches_id_seq', 28, true);


--
-- Name: branches_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.branches_id_seq', 2, true);


--
-- Name: brands_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.brands_id_seq', 1, false);


--
-- Name: cash_register_sessions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.cash_register_sessions_id_seq', 4, true);


--
-- Name: cash_registers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.cash_registers_id_seq', 4, true);


--
-- Name: categories_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.categories_id_seq', 32, true);


--
-- Name: companies_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.companies_id_seq', 1, true);


--
-- Name: coupons_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.coupons_id_seq', 1, false);


--
-- Name: currencies_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.currencies_id_seq', 1, false);


--
-- Name: customer_addresses_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.customer_addresses_id_seq', 1, false);


--
-- Name: customer_feedback_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.customer_feedback_id_seq', 1, false);


--
-- Name: customer_groups_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.customer_groups_id_seq', 1, false);


--
-- Name: customer_ledger_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.customer_ledger_id_seq', 1, false);


--
-- Name: customers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.customers_id_seq', 30, true);


--
-- Name: dead_stock_reports_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.dead_stock_reports_id_seq', 1, false);


--
-- Name: delivery_slots_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.delivery_slots_id_seq', 1, false);


--
-- Name: discount_applicables_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.discount_applicables_id_seq', 1, false);


--
-- Name: discounts_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.discounts_id_seq', 1, false);


--
-- Name: employee_commissions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.employee_commissions_id_seq', 1, false);


--
-- Name: employee_shifts_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.employee_shifts_id_seq', 1, false);


--
-- Name: employees_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.employees_id_seq', 1, false);


--
-- Name: exchange_rates_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.exchange_rates_id_seq', 1, false);


--
-- Name: expense_categories_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.expense_categories_id_seq', 12, true);


--
-- Name: expenses_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.expenses_id_seq', 62, true);


--
-- Name: failed_jobs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.failed_jobs_id_seq', 1, false);


--
-- Name: gift_card_transactions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.gift_card_transactions_id_seq', 1, false);


--
-- Name: gift_cards_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.gift_cards_id_seq', 1, false);


--
-- Name: home_deliveries_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.home_deliveries_id_seq', 1, false);


--
-- Name: jobs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.jobs_id_seq', 1, false);


--
-- Name: kitchen_order_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.kitchen_order_items_id_seq', 1, false);


--
-- Name: kitchen_orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.kitchen_orders_id_seq', 1, false);


--
-- Name: loyalty_programs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.loyalty_programs_id_seq', 1, false);


--
-- Name: loyalty_transactions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.loyalty_transactions_id_seq', 1, false);


--
-- Name: manufacturers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.manufacturers_id_seq', 1, false);


--
-- Name: migrations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.migrations_id_seq', 106, true);


--
-- Name: notification_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.notification_log_id_seq', 1, false);


--
-- Name: notification_rules_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.notification_rules_id_seq', 1, false);


--
-- Name: passkeys_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.passkeys_id_seq', 1, false);


--
-- Name: password_reset_otps_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.password_reset_otps_id_seq', 1, false);


--
-- Name: payment_allocations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.payment_allocations_id_seq', 294, true);


--
-- Name: payments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.payments_id_seq', 294, true);


--
-- Name: permissions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.permissions_id_seq', 1, false);


--
-- Name: personal_access_tokens_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.personal_access_tokens_id_seq', 1, false);


--
-- Name: pre_order_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.pre_order_items_id_seq', 1, false);


--
-- Name: pre_orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.pre_orders_id_seq', 1, false);


--
-- Name: price_change_history_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.price_change_history_id_seq', 1, false);


--
-- Name: product_barcodes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.product_barcodes_id_seq', 1, false);


--
-- Name: product_locations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.product_locations_id_seq', 1, false);


--
-- Name: product_prices_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.product_prices_id_seq', 1, false);


--
-- Name: product_relationships_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.product_relationships_id_seq', 1, false);


--
-- Name: product_taxes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.product_taxes_id_seq', 1, false);


--
-- Name: product_variants_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.product_variants_id_seq', 1, false);


--
-- Name: products_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.products_id_seq', 60, true);


--
-- Name: promotion_categories_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.promotion_categories_id_seq', 1, false);


--
-- Name: promotion_customer_groups_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.promotion_customer_groups_id_seq', 1, false);


--
-- Name: promotion_products_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.promotion_products_id_seq', 1, false);


--
-- Name: promotions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.promotions_id_seq', 1, false);


--
-- Name: purchase_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchase_items_id_seq', 96, true);


--
-- Name: purchase_order_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchase_order_items_id_seq', 1, false);


--
-- Name: purchase_orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchase_orders_id_seq', 1, false);


--
-- Name: purchase_receiving_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchase_receiving_items_id_seq', 1, false);


--
-- Name: purchase_receivings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchase_receivings_id_seq', 1, false);


--
-- Name: purchase_return_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchase_return_items_id_seq', 1, false);


--
-- Name: purchase_returns_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchase_returns_id_seq', 1, false);


--
-- Name: purchases_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.purchases_id_seq', 24, true);


--
-- Name: quotation_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.quotation_items_id_seq', 1, false);


--
-- Name: quotations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.quotations_id_seq', 1, false);


--
-- Name: receipt_templates_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.receipt_templates_id_seq', 1, false);


--
-- Name: register_transactions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.register_transactions_id_seq', 1, false);


--
-- Name: return_reasons_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.return_reasons_id_seq', 1, false);


--
-- Name: role_permissions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.role_permissions_id_seq', 1, false);


--
-- Name: roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.roles_id_seq', 3, true);


--
-- Name: sale_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.sale_items_id_seq', 888, true);


--
-- Name: sales_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.sales_id_seq', 294, true);


--
-- Name: sales_return_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.sales_return_items_id_seq', 2, true);


--
-- Name: sales_returns_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.sales_returns_id_seq', 2, true);


--
-- Name: settings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.settings_id_seq', 1, false);


--
-- Name: shift_assignments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.shift_assignments_id_seq', 1, false);


--
-- Name: stock_adjustment_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_adjustment_items_id_seq', 1, false);


--
-- Name: stock_adjustments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_adjustments_id_seq', 1, false);


--
-- Name: stock_batch_allocations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_batch_allocations_id_seq', 1, false);


--
-- Name: stock_count_schedules_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_count_schedules_id_seq', 1, false);


--
-- Name: stock_levels_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_levels_id_seq', 104, true);


--
-- Name: stock_movements_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_movements_id_seq', 1, false);


--
-- Name: stock_take_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_take_items_id_seq', 1, false);


--
-- Name: stock_takes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_takes_id_seq', 1, false);


--
-- Name: stock_transfer_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_transfer_items_id_seq', 1, false);


--
-- Name: stock_transfers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.stock_transfers_id_seq', 1, false);


--
-- Name: store_credit_transactions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.store_credit_transactions_id_seq', 1, false);


--
-- Name: store_credits_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.store_credits_id_seq', 1, false);


--
-- Name: supplier_ledger_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.supplier_ledger_id_seq', 1, false);


--
-- Name: supplier_products_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.supplier_products_id_seq', 1, false);


--
-- Name: suppliers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.suppliers_id_seq', 10, true);


--
-- Name: system_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.system_logs_id_seq', 1, false);


--
-- Name: taxes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.taxes_id_seq', 1, false);


--
-- Name: unit_conversions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.unit_conversions_id_seq', 1, false);


--
-- Name: units_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.units_id_seq', 20, true);


--
-- Name: user_roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.user_roles_id_seq', 11, true);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.users_id_seq', 12, true);


--
-- Name: warehouse_locations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.warehouse_locations_id_seq', 1, false);


--
-- Name: warehouses_id_seq; Type: SEQUENCE SET; Schema: public; Owner: md.mostafijurrahman
--

SELECT pg_catalog.setval('public.warehouses_id_seq', 8, true);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: batches batches_company_id_product_id_warehouse_id_batch_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_company_id_product_id_warehouse_id_batch_no_unique UNIQUE (company_id, product_id, warehouse_id, batch_no);


--
-- Name: batches batches_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_pkey PRIMARY KEY (id);


--
-- Name: branches branches_company_id_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT branches_company_id_code_unique UNIQUE (company_id, code);


--
-- Name: branches branches_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT branches_pkey PRIMARY KEY (id);


--
-- Name: brands brands_company_id_name_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.brands
    ADD CONSTRAINT brands_company_id_name_unique UNIQUE (company_id, name);


--
-- Name: brands brands_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.brands
    ADD CONSTRAINT brands_pkey PRIMARY KEY (id);


--
-- Name: cache_locks cache_locks_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cache_locks
    ADD CONSTRAINT cache_locks_pkey PRIMARY KEY (key);


--
-- Name: cache cache_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cache
    ADD CONSTRAINT cache_pkey PRIMARY KEY (key);


--
-- Name: cash_register_sessions cash_register_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_register_sessions
    ADD CONSTRAINT cash_register_sessions_pkey PRIMARY KEY (id);


--
-- Name: cash_registers cash_registers_branch_id_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_registers
    ADD CONSTRAINT cash_registers_branch_id_code_unique UNIQUE (branch_id, code);


--
-- Name: cash_registers cash_registers_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_registers
    ADD CONSTRAINT cash_registers_pkey PRIMARY KEY (id);


--
-- Name: categories categories_company_id_parent_id_name_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_company_id_parent_id_name_unique UNIQUE (company_id, parent_id, name);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);


--
-- Name: companies companies_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);


--
-- Name: coupons coupons_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_code_unique UNIQUE (code);


--
-- Name: coupons coupons_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_pkey PRIMARY KEY (id);


--
-- Name: currencies currencies_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.currencies
    ADD CONSTRAINT currencies_code_unique UNIQUE (code);


--
-- Name: currencies currencies_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.currencies
    ADD CONSTRAINT currencies_pkey PRIMARY KEY (id);


--
-- Name: customer_addresses customer_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_pkey PRIMARY KEY (id);


--
-- Name: customer_feedback customer_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_feedback
    ADD CONSTRAINT customer_feedback_pkey PRIMARY KEY (id);


--
-- Name: customer_groups customer_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_groups
    ADD CONSTRAINT customer_groups_pkey PRIMARY KEY (id);


--
-- Name: customer_ledger customer_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_ledger
    ADD CONSTRAINT customer_ledger_pkey PRIMARY KEY (id);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: customers customers_referral_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_referral_code_unique UNIQUE (referral_code);


--
-- Name: dead_stock_reports dead_stock_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports
    ADD CONSTRAINT dead_stock_reports_pkey PRIMARY KEY (id);


--
-- Name: delivery_slots delivery_slots_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.delivery_slots
    ADD CONSTRAINT delivery_slots_pkey PRIMARY KEY (id);


--
-- Name: discount_applicables discount_applicables_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discount_applicables
    ADD CONSTRAINT discount_applicables_pkey PRIMARY KEY (id);


--
-- Name: discounts discounts_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discounts
    ADD CONSTRAINT discounts_pkey PRIMARY KEY (id);


--
-- Name: employee_commissions employee_commissions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_pkey PRIMARY KEY (id);


--
-- Name: employee_shifts employee_shifts_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_shifts
    ADD CONSTRAINT employee_shifts_pkey PRIMARY KEY (id);


--
-- Name: employees employees_company_id_employee_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_company_id_employee_code_unique UNIQUE (company_id, employee_code);


--
-- Name: employees employees_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_pkey PRIMARY KEY (id);


--
-- Name: exchange_rates exchange_rates_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.exchange_rates
    ADD CONSTRAINT exchange_rates_pkey PRIMARY KEY (id);


--
-- Name: expense_categories expense_categories_company_id_name_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expense_categories
    ADD CONSTRAINT expense_categories_company_id_name_unique UNIQUE (company_id, name);


--
-- Name: expense_categories expense_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expense_categories
    ADD CONSTRAINT expense_categories_pkey PRIMARY KEY (id);


--
-- Name: expenses expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_pkey PRIMARY KEY (id);


--
-- Name: failed_jobs failed_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.failed_jobs
    ADD CONSTRAINT failed_jobs_pkey PRIMARY KEY (id);


--
-- Name: failed_jobs failed_jobs_uuid_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.failed_jobs
    ADD CONSTRAINT failed_jobs_uuid_unique UNIQUE (uuid);


--
-- Name: gift_card_transactions gift_card_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_pkey PRIMARY KEY (id);


--
-- Name: gift_cards gift_cards_card_number_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_cards
    ADD CONSTRAINT gift_cards_card_number_unique UNIQUE (card_number);


--
-- Name: gift_cards gift_cards_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_cards
    ADD CONSTRAINT gift_cards_pkey PRIMARY KEY (id);


--
-- Name: home_deliveries home_deliveries_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_pkey PRIMARY KEY (id);


--
-- Name: job_batches job_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.job_batches
    ADD CONSTRAINT job_batches_pkey PRIMARY KEY (id);


--
-- Name: jobs jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_pkey PRIMARY KEY (id);


--
-- Name: kitchen_order_items kitchen_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_order_items
    ADD CONSTRAINT kitchen_order_items_pkey PRIMARY KEY (id);


--
-- Name: kitchen_orders kitchen_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_orders
    ADD CONSTRAINT kitchen_orders_pkey PRIMARY KEY (id);


--
-- Name: loyalty_programs loyalty_programs_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_programs
    ADD CONSTRAINT loyalty_programs_pkey PRIMARY KEY (id);


--
-- Name: loyalty_transactions loyalty_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_transactions
    ADD CONSTRAINT loyalty_transactions_pkey PRIMARY KEY (id);


--
-- Name: manufacturers manufacturers_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.manufacturers
    ADD CONSTRAINT manufacturers_pkey PRIMARY KEY (id);


--
-- Name: migrations migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.migrations
    ADD CONSTRAINT migrations_pkey PRIMARY KEY (id);


--
-- Name: notification_log notification_log_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_log
    ADD CONSTRAINT notification_log_pkey PRIMARY KEY (id);


--
-- Name: notification_rules notification_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_rules
    ADD CONSTRAINT notification_rules_pkey PRIMARY KEY (id);


--
-- Name: passkeys passkeys_credential_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.passkeys
    ADD CONSTRAINT passkeys_credential_id_unique UNIQUE (credential_id);


--
-- Name: passkeys passkeys_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.passkeys
    ADD CONSTRAINT passkeys_pkey PRIMARY KEY (id);


--
-- Name: password_reset_otps password_reset_otps_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.password_reset_otps
    ADD CONSTRAINT password_reset_otps_pkey PRIMARY KEY (id);


--
-- Name: password_reset_tokens password_reset_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (email);


--
-- Name: payment_allocations payment_allocations_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payment_allocations
    ADD CONSTRAINT payment_allocations_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (id);


--
-- Name: permissions permissions_slug_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_slug_unique UNIQUE (slug);


--
-- Name: personal_access_tokens personal_access_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.personal_access_tokens
    ADD CONSTRAINT personal_access_tokens_pkey PRIMARY KEY (id);


--
-- Name: personal_access_tokens personal_access_tokens_token_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.personal_access_tokens
    ADD CONSTRAINT personal_access_tokens_token_unique UNIQUE (token);


--
-- Name: pre_order_items pre_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_order_items
    ADD CONSTRAINT pre_order_items_pkey PRIMARY KEY (id);


--
-- Name: pre_orders pre_orders_company_id_branch_id_pre_order_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_orders
    ADD CONSTRAINT pre_orders_company_id_branch_id_pre_order_no_unique UNIQUE (company_id, branch_id, pre_order_no);


--
-- Name: pre_orders pre_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_orders
    ADD CONSTRAINT pre_orders_pkey PRIMARY KEY (id);


--
-- Name: price_change_history price_change_history_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.price_change_history
    ADD CONSTRAINT price_change_history_pkey PRIMARY KEY (id);


--
-- Name: product_barcodes product_barcodes_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_barcodes
    ADD CONSTRAINT product_barcodes_pkey PRIMARY KEY (id);


--
-- Name: product_barcodes product_barcodes_product_id_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_barcodes
    ADD CONSTRAINT product_barcodes_product_id_code_unique UNIQUE (product_id, code);


--
-- Name: product_locations product_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_locations
    ADD CONSTRAINT product_locations_pkey PRIMARY KEY (id);


--
-- Name: product_locations product_locations_product_id_location_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_locations
    ADD CONSTRAINT product_locations_product_id_location_id_unique UNIQUE (product_id, location_id);


--
-- Name: product_prices product_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_prices
    ADD CONSTRAINT product_prices_pkey PRIMARY KEY (id);


--
-- Name: product_relationships product_relationships_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_relationships
    ADD CONSTRAINT product_relationships_pkey PRIMARY KEY (id);


--
-- Name: product_taxes product_taxes_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_taxes
    ADD CONSTRAINT product_taxes_pkey PRIMARY KEY (id);


--
-- Name: product_taxes product_taxes_product_id_tax_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_taxes
    ADD CONSTRAINT product_taxes_product_id_tax_id_unique UNIQUE (product_id, tax_id);


--
-- Name: product_variants product_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (id);


--
-- Name: products products_company_id_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_company_id_code_unique UNIQUE (company_id, code);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: promotion_categories promotion_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_categories
    ADD CONSTRAINT promotion_categories_pkey PRIMARY KEY (id);


--
-- Name: promotion_categories promotion_categories_promotion_id_category_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_categories
    ADD CONSTRAINT promotion_categories_promotion_id_category_id_unique UNIQUE (promotion_id, category_id);


--
-- Name: promotion_customer_groups promotion_customer_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_customer_groups
    ADD CONSTRAINT promotion_customer_groups_pkey PRIMARY KEY (id);


--
-- Name: promotion_customer_groups promotion_customer_groups_promotion_id_customer_group_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_customer_groups
    ADD CONSTRAINT promotion_customer_groups_promotion_id_customer_group_id_unique UNIQUE (promotion_id, customer_group_id);


--
-- Name: promotion_products promotion_products_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_products
    ADD CONSTRAINT promotion_products_pkey PRIMARY KEY (id);


--
-- Name: promotion_products promotion_products_promotion_id_product_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_products
    ADD CONSTRAINT promotion_products_promotion_id_product_id_unique UNIQUE (promotion_id, product_id);


--
-- Name: promotions promotions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotions
    ADD CONSTRAINT promotions_pkey PRIMARY KEY (id);


--
-- Name: purchase_items purchase_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT purchase_items_pkey PRIMARY KEY (id);


--
-- Name: purchase_order_items purchase_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_pkey PRIMARY KEY (id);


--
-- Name: purchase_orders purchase_orders_company_id_branch_id_po_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_company_id_branch_id_po_no_unique UNIQUE (company_id, branch_id, po_no);


--
-- Name: purchase_orders purchase_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_pkey PRIMARY KEY (id);


--
-- Name: purchase_receiving_items purchase_receiving_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_pkey PRIMARY KEY (id);


--
-- Name: purchase_receivings purchase_receivings_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receivings
    ADD CONSTRAINT purchase_receivings_pkey PRIMARY KEY (id);


--
-- Name: purchase_return_items purchase_return_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_return_items
    ADD CONSTRAINT purchase_return_items_pkey PRIMARY KEY (id);


--
-- Name: purchase_returns purchase_returns_company_id_branch_id_return_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_company_id_branch_id_return_no_unique UNIQUE (company_id, branch_id, return_no);


--
-- Name: purchase_returns purchase_returns_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_pkey PRIMARY KEY (id);


--
-- Name: purchases purchases_company_id_branch_id_purchase_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_company_id_branch_id_purchase_no_unique UNIQUE (company_id, branch_id, purchase_no);


--
-- Name: purchases purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_pkey PRIMARY KEY (id);


--
-- Name: quotation_items quotation_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_pkey PRIMARY KEY (id);


--
-- Name: quotations quotations_company_id_branch_id_quote_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_company_id_branch_id_quote_no_unique UNIQUE (company_id, branch_id, quote_no);


--
-- Name: quotations quotations_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_pkey PRIMARY KEY (id);


--
-- Name: receipt_templates receipt_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.receipt_templates
    ADD CONSTRAINT receipt_templates_pkey PRIMARY KEY (id);


--
-- Name: register_transactions register_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.register_transactions
    ADD CONSTRAINT register_transactions_pkey PRIMARY KEY (id);


--
-- Name: return_reasons return_reasons_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.return_reasons
    ADD CONSTRAINT return_reasons_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (id);


--
-- Name: role_permissions role_permissions_role_id_permission_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_id_permission_id_unique UNIQUE (role_id, permission_id);


--
-- Name: roles roles_company_id_slug_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_company_id_slug_unique UNIQUE (company_id, slug);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: sale_items sale_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_pkey PRIMARY KEY (id);


--
-- Name: sales sales_company_id_branch_id_sale_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_company_id_branch_id_sale_no_unique UNIQUE (company_id, branch_id, sale_no);


--
-- Name: sales sales_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (id);


--
-- Name: sales_return_items sales_return_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT sales_return_items_pkey PRIMARY KEY (id);


--
-- Name: sales_returns sales_returns_company_id_branch_id_return_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_company_id_branch_id_return_no_unique UNIQUE (company_id, branch_id, return_no);


--
-- Name: sales_returns sales_returns_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: settings settings_company_id_key_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_company_id_key_unique UNIQUE (company_id, key);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (id);


--
-- Name: shift_assignments shift_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments
    ADD CONSTRAINT shift_assignments_pkey PRIMARY KEY (id);


--
-- Name: stock_adjustment_items stock_adjustment_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustment_items
    ADD CONSTRAINT stock_adjustment_items_pkey PRIMARY KEY (id);


--
-- Name: stock_adjustments stock_adjustments_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustments
    ADD CONSTRAINT stock_adjustments_pkey PRIMARY KEY (id);


--
-- Name: stock_batch_allocations stock_batch_allocations_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_batch_allocations
    ADD CONSTRAINT stock_batch_allocations_pkey PRIMARY KEY (id);


--
-- Name: stock_count_schedules stock_count_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_count_schedules
    ADD CONSTRAINT stock_count_schedules_pkey PRIMARY KEY (id);


--
-- Name: stock_levels stock_levels_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT stock_levels_pkey PRIMARY KEY (id);


--
-- Name: stock_movements stock_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_pkey PRIMARY KEY (id);


--
-- Name: stock_take_items stock_take_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items
    ADD CONSTRAINT stock_take_items_pkey PRIMARY KEY (id);


--
-- Name: stock_takes stock_takes_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_takes
    ADD CONSTRAINT stock_takes_pkey PRIMARY KEY (id);


--
-- Name: stock_transfer_items stock_transfer_items_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_pkey PRIMARY KEY (id);


--
-- Name: stock_transfers stock_transfers_company_id_transfer_no_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_company_id_transfer_no_unique UNIQUE (company_id, transfer_no);


--
-- Name: stock_transfers stock_transfers_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_pkey PRIMARY KEY (id);


--
-- Name: store_credit_transactions store_credit_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credit_transactions
    ADD CONSTRAINT store_credit_transactions_pkey PRIMARY KEY (id);


--
-- Name: store_credits store_credits_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credits
    ADD CONSTRAINT store_credits_code_unique UNIQUE (code);


--
-- Name: store_credits store_credits_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credits
    ADD CONSTRAINT store_credits_pkey PRIMARY KEY (id);


--
-- Name: supplier_ledger supplier_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_ledger
    ADD CONSTRAINT supplier_ledger_pkey PRIMARY KEY (id);


--
-- Name: supplier_products supplier_products_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_pkey PRIMARY KEY (id);


--
-- Name: supplier_products supplier_products_supplier_id_product_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_supplier_id_product_id_unique UNIQUE (supplier_id, product_id);


--
-- Name: suppliers suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_pkey PRIMARY KEY (id);


--
-- Name: system_logs system_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.system_logs
    ADD CONSTRAINT system_logs_pkey PRIMARY KEY (id);


--
-- Name: taxes taxes_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.taxes
    ADD CONSTRAINT taxes_pkey PRIMARY KEY (id);


--
-- Name: unit_conversions unit_conversions_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.unit_conversions
    ADD CONSTRAINT unit_conversions_pkey PRIMARY KEY (id);


--
-- Name: units units_company_id_short_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_company_id_short_code_unique UNIQUE (company_id, short_code);


--
-- Name: units units_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_pkey PRIMARY KEY (id);


--
-- Name: discount_applicables uq_discount_applicables_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discount_applicables
    ADD CONSTRAINT uq_discount_applicables_unique UNIQUE (discount_id, applicable_id, applicable_type);


--
-- Name: product_relationships uq_product_relationships_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_relationships
    ADD CONSTRAINT uq_product_relationships_unique UNIQUE (product_id, related_product_id, relationship_type);


--
-- Name: stock_levels uq_stock_levels_identity; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT uq_stock_levels_identity UNIQUE NULLS NOT DISTINCT (company_id, warehouse_id, product_id, variant_id, batch_id);


--
-- Name: unit_conversions uq_unit_conversions_prod_units; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.unit_conversions
    ADD CONSTRAINT uq_unit_conversions_prod_units UNIQUE (company_id, product_id, from_unit_id, to_unit_id);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);


--
-- Name: user_roles user_roles_user_id_role_id_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_role_id_unique UNIQUE (user_id, role_id);


--
-- Name: users users_company_id_email_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_company_id_email_unique UNIQUE (company_id, email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: warehouse_locations warehouse_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouse_locations
    ADD CONSTRAINT warehouse_locations_pkey PRIMARY KEY (id);


--
-- Name: warehouse_locations warehouse_locations_warehouse_id_location_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouse_locations
    ADD CONSTRAINT warehouse_locations_warehouse_id_location_code_unique UNIQUE (warehouse_id, location_code);


--
-- Name: warehouses warehouses_company_id_code_unique; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_company_id_code_unique UNIQUE (company_id, code);


--
-- Name: warehouses warehouses_pkey; Type: CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_pkey PRIMARY KEY (id);


--
-- Name: idx_audit_logs_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_audit_logs_date ON public.audit_logs USING btree (company_id, created_at);


--
-- Name: idx_audit_logs_entity; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_audit_logs_entity ON public.audit_logs USING btree (entity_type, entity_id);


--
-- Name: idx_audit_logs_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_audit_logs_lookup ON public.audit_logs USING btree (company_id, branch_id, user_id);


--
-- Name: idx_batches_active_fefo; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_batches_active_fefo ON public.batches USING btree (product_id, warehouse_id, expiry_date, id) WHERE (((status)::text = 'active'::text) AND (remaining_qty > (0)::numeric));


--
-- Name: idx_batches_expiry; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_batches_expiry ON public.batches USING btree (expiry_date);


--
-- Name: idx_batches_fefo; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_batches_fefo ON public.batches USING btree (product_id, warehouse_id, expiry_date, remaining_qty) WHERE ((status)::text = 'active'::text);


--
-- Name: idx_batches_product_warehouse; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_batches_product_warehouse ON public.batches USING btree (product_id, warehouse_id, expiry_date);


--
-- Name: idx_batches_warehouse; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_batches_warehouse ON public.batches USING btree (warehouse_id);


--
-- Name: idx_branches_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_branches_company ON public.branches USING btree (company_id);


--
-- Name: idx_branches_company_active; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_branches_company_active ON public.branches USING btree (company_id, is_active);


--
-- Name: idx_brands_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_brands_company ON public.brands USING btree (company_id);


--
-- Name: idx_cash_reg_sessions_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_cash_reg_sessions_lookup ON public.cash_register_sessions USING btree (company_id, branch_id, register_id, status);


--
-- Name: idx_cash_registers_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_cash_registers_company ON public.cash_registers USING btree (company_id, branch_id);


--
-- Name: idx_categories_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_categories_company ON public.categories USING btree (company_id);


--
-- Name: idx_categories_company_active; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_categories_company_active ON public.categories USING btree (company_id, parent_id, is_active);


--
-- Name: idx_coupons_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_coupons_company ON public.coupons USING btree (company_id);


--
-- Name: idx_customer_addresses_customer; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customer_addresses_customer ON public.customer_addresses USING btree (customer_id);


--
-- Name: idx_customer_feedback_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customer_feedback_lookup ON public.customer_feedback USING btree (company_id, branch_id, status);


--
-- Name: idx_customer_feedback_rating; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customer_feedback_rating ON public.customer_feedback USING btree (company_id, rating);


--
-- Name: idx_customer_groups_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customer_groups_company ON public.customer_groups USING btree (company_id);


--
-- Name: idx_customer_ledger_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customer_ledger_company ON public.customer_ledger USING btree (company_id, customer_id, created_at);


--
-- Name: idx_customer_ledger_customer; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customer_ledger_customer ON public.customer_ledger USING btree (customer_id);


--
-- Name: idx_customers_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customers_company ON public.customers USING btree (company_id);


--
-- Name: idx_customers_last_visit; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customers_last_visit ON public.customers USING btree (company_id, last_visit_at);


--
-- Name: idx_customers_name_trgm; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customers_name_trgm ON public.customers USING gin (name public.gin_trgm_ops);


--
-- Name: idx_customers_phone; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customers_phone ON public.customers USING btree (company_id, phone);


--
-- Name: idx_customers_vip; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_customers_vip ON public.customers USING btree (company_id, vip_tier);


--
-- Name: idx_dead_stock_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_dead_stock_lookup ON public.dead_stock_reports USING btree (company_id, branch_id, report_date, status);


--
-- Name: idx_dead_stock_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_dead_stock_product ON public.dead_stock_reports USING btree (product_id);


--
-- Name: idx_delivery_slots_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_delivery_slots_lookup ON public.delivery_slots USING btree (company_id, branch_id, is_active);


--
-- Name: idx_discount_applicables_discount; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_discount_applicables_discount ON public.discount_applicables USING btree (discount_id);


--
-- Name: idx_discounts_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_discounts_company ON public.discounts USING btree (company_id);


--
-- Name: idx_discounts_validity; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_discounts_validity ON public.discounts USING btree (valid_from, valid_until);


--
-- Name: idx_employee_commissions_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_employee_commissions_lookup ON public.employee_commissions USING btree (company_id, branch_id, employee_id, status);


--
-- Name: idx_employee_commissions_period; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_employee_commissions_period ON public.employee_commissions USING btree (period_start, period_end);


--
-- Name: idx_employee_shifts_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_employee_shifts_lookup ON public.employee_shifts USING btree (company_id, branch_id, employee_id, shift_date);


--
-- Name: idx_employees_branch; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_employees_branch ON public.employees USING btree (branch_id);


--
-- Name: idx_employees_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_employees_company ON public.employees USING btree (company_id);


--
-- Name: idx_exchange_rates_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_exchange_rates_lookup ON public.exchange_rates USING btree (from_currency, to_currency, effective_from);


--
-- Name: idx_expense_categories_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_expense_categories_company ON public.expense_categories USING btree (company_id);


--
-- Name: idx_expenses_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_expenses_lookup ON public.expenses USING btree (company_id, branch_id, category_id, expense_date);


--
-- Name: idx_gift_card_tx_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_gift_card_tx_company ON public.gift_card_transactions USING btree (company_id, created_at);


--
-- Name: idx_gift_card_tx_gift_card; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_gift_card_tx_gift_card ON public.gift_card_transactions USING btree (gift_card_id);


--
-- Name: idx_gift_cards_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_gift_cards_company ON public.gift_cards USING btree (company_id);


--
-- Name: idx_gift_cards_customer; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_gift_cards_customer ON public.gift_cards USING btree (issued_to_customer_id);


--
-- Name: idx_gift_cards_number; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_gift_cards_number ON public.gift_cards USING btree (card_number);


--
-- Name: idx_home_deliveries_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_home_deliveries_date ON public.home_deliveries USING btree (company_id, estimated_delivery_at);


--
-- Name: idx_home_deliveries_driver; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_home_deliveries_driver ON public.home_deliveries USING btree (driver_id, status);


--
-- Name: idx_home_deliveries_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_home_deliveries_lookup ON public.home_deliveries USING btree (company_id, branch_id, status);


--
-- Name: idx_jobs_queue; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_jobs_queue ON public.jobs USING btree (queue);


--
-- Name: idx_kitchen_order_items_order; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_kitchen_order_items_order ON public.kitchen_order_items USING btree (kitchen_order_id);


--
-- Name: idx_kitchen_orders_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_kitchen_orders_lookup ON public.kitchen_orders USING btree (company_id, branch_id, station, status);


--
-- Name: idx_loyalty_programs_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_loyalty_programs_company ON public.loyalty_programs USING btree (company_id);


--
-- Name: idx_loyalty_tx_customer_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_loyalty_tx_customer_date ON public.loyalty_transactions USING btree (customer_id, created_at);


--
-- Name: idx_loyalty_tx_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_loyalty_tx_lookup ON public.loyalty_transactions USING btree (company_id, customer_id, program_id);


--
-- Name: idx_manufacturers_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_manufacturers_company ON public.manufacturers USING btree (company_id);


--
-- Name: idx_mv_customer_clv; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE UNIQUE INDEX idx_mv_customer_clv ON public.mv_customer_lifetime_value USING btree (company_id, customer_id);


--
-- Name: idx_mv_daily_sales; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE UNIQUE INDEX idx_mv_daily_sales ON public.mv_daily_sales_summary USING btree (sale_date, company_id, branch_id);


--
-- Name: idx_mv_expiry_alerts; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_mv_expiry_alerts ON public.mv_expiry_alerts USING btree (company_id, days_until_expiry);


--
-- Name: idx_mv_product_perf; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE UNIQUE INDEX idx_mv_product_perf ON public.mv_product_performance USING btree (product_id, company_id, branch_id, sale_month);


--
-- Name: idx_mv_stock_health; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_mv_stock_health ON public.mv_stock_health USING btree (company_id, stock_status);


--
-- Name: idx_notification_log_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_notification_log_company ON public.notification_log USING btree (company_id, created_at);


--
-- Name: idx_notification_log_entity; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_notification_log_entity ON public.notification_log USING btree (entity_type, entity_id);


--
-- Name: idx_notification_rules_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_notification_rules_company ON public.notification_rules USING btree (company_id);


--
-- Name: idx_passkeys_user; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_passkeys_user ON public.passkeys USING btree (user_id);


--
-- Name: idx_password_reset_otps_email; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_password_reset_otps_email ON public.password_reset_otps USING btree (email);


--
-- Name: idx_payment_alloc_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_payment_alloc_lookup ON public.payment_allocations USING btree (payment_id, allocatable_type, allocatable_id);


--
-- Name: idx_payments_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_payments_lookup ON public.payments USING btree (company_id, branch_id, party_type, party_id, payment_method, paid_at);


--
-- Name: idx_payments_session; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_payments_session ON public.payments USING btree (register_session_id);


--
-- Name: idx_payments_split; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_payments_split ON public.payments USING btree (split_group_id) WHERE (split_group_id IS NOT NULL);


--
-- Name: idx_payments_status; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_payments_status ON public.payments USING btree (company_id, status, paid_at);


--
-- Name: idx_permissions_group; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_permissions_group ON public.permissions USING btree ("group");


--
-- Name: idx_personal_access_tokens_tokenable; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_personal_access_tokens_tokenable ON public.personal_access_tokens USING btree (tokenable_type, tokenable_id);


--
-- Name: idx_pre_order_items_order; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_pre_order_items_order ON public.pre_order_items USING btree (pre_order_id);


--
-- Name: idx_pre_orders_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_pre_orders_date ON public.pre_orders USING btree (company_id, scheduled_date);


--
-- Name: idx_pre_orders_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_pre_orders_lookup ON public.pre_orders USING btree (company_id, branch_id, customer_id, status);


--
-- Name: idx_price_history_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_price_history_company ON public.price_change_history USING btree (company_id, created_at);


--
-- Name: idx_price_history_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_price_history_product ON public.price_change_history USING btree (product_id);


--
-- Name: idx_product_barcodes_active_code; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_barcodes_active_code ON public.product_barcodes USING btree (code) WHERE (is_active = true);


--
-- Name: idx_product_barcodes_code_trgm; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_barcodes_code_trgm ON public.product_barcodes USING gin (code public.gin_trgm_ops);


--
-- Name: idx_product_barcodes_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_barcodes_product ON public.product_barcodes USING btree (product_id);


--
-- Name: idx_product_locations_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_locations_product ON public.product_locations USING btree (product_id);


--
-- Name: idx_product_prices_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_prices_lookup ON public.product_prices USING btree (product_id, price_type, branch_id);


--
-- Name: idx_product_prices_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_prices_product ON public.product_prices USING btree (product_id);


--
-- Name: idx_product_rel_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_rel_product ON public.product_relationships USING btree (product_id);


--
-- Name: idx_product_rel_related; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_rel_related ON public.product_relationships USING btree (related_product_id);


--
-- Name: idx_product_variants_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_product_variants_product ON public.product_variants USING btree (product_id);


--
-- Name: idx_products_active; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_active ON public.products USING btree (company_id, is_active) WHERE (is_active = true);


--
-- Name: idx_products_brand; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_brand ON public.products USING btree (brand_id);


--
-- Name: idx_products_category; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_category ON public.products USING btree (category_id);


--
-- Name: idx_products_code_trgm; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_code_trgm ON public.products USING gin (code public.gin_trgm_ops);


--
-- Name: idx_products_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_company ON public.products USING btree (company_id);


--
-- Name: idx_products_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_lookup ON public.products USING btree (company_id, category_id, brand_id, is_active, code, name);


--
-- Name: idx_products_name_trgm; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_name_trgm ON public.products USING gin (name public.gin_trgm_ops);


--
-- Name: idx_products_slug; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_slug ON public.products USING btree (company_id, slug);


--
-- Name: idx_products_unit; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_products_unit ON public.products USING btree (unit_id);


--
-- Name: idx_promotions_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_promotions_lookup ON public.promotions USING btree (company_id, branch_id, is_active, start_date, end_date);


--
-- Name: idx_purchase_items_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_items_product ON public.purchase_items USING btree (product_id);


--
-- Name: idx_purchase_items_purchase; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_items_purchase ON public.purchase_items USING btree (purchase_id);


--
-- Name: idx_purchase_order_items_order; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_order_items_order ON public.purchase_order_items USING btree (purchase_order_id);


--
-- Name: idx_purchase_orders_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_orders_lookup ON public.purchase_orders USING btree (company_id, branch_id, supplier_id, status);


--
-- Name: idx_purchase_receivings_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_receivings_lookup ON public.purchase_receivings USING btree (company_id, branch_id, warehouse_id, purchase_id);


--
-- Name: idx_purchase_recv_items_receiving; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_recv_items_receiving ON public.purchase_receiving_items USING btree (receiving_id);


--
-- Name: idx_purchase_return_items_return; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_return_items_return ON public.purchase_return_items USING btree (purchase_return_id);


--
-- Name: idx_purchase_returns_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchase_returns_lookup ON public.purchase_returns USING btree (company_id, branch_id, supplier_id, purchase_id);


--
-- Name: idx_purchases_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_purchases_lookup ON public.purchases USING btree (company_id, branch_id, supplier_id, purchase_date);


--
-- Name: idx_quotation_items_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_quotation_items_lookup ON public.quotation_items USING btree (quotation_id, product_id);


--
-- Name: idx_quotation_items_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_quotation_items_product ON public.quotation_items USING btree (product_id);


--
-- Name: idx_quotation_items_quotation; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_quotation_items_quotation ON public.quotation_items USING btree (quotation_id);


--
-- Name: idx_quotations_customer; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_quotations_customer ON public.quotations USING btree (customer_id);


--
-- Name: idx_quotations_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_quotations_lookup ON public.quotations USING btree (company_id, branch_id, quote_no, quote_date, customer_id, status);


--
-- Name: idx_quotations_status; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_quotations_status ON public.quotations USING btree (company_id, status);


--
-- Name: idx_receipt_templates_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_receipt_templates_company ON public.receipt_templates USING btree (company_id);


--
-- Name: idx_register_tx_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_register_tx_lookup ON public.register_transactions USING btree (company_id, branch_id, session_id, type);


--
-- Name: idx_return_reasons_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_return_reasons_company ON public.return_reasons USING btree (company_id);


--
-- Name: idx_role_permissions_role; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_role_permissions_role ON public.role_permissions USING btree (role_id);


--
-- Name: idx_roles_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_roles_company ON public.roles USING btree (company_id);


--
-- Name: idx_sale_items_batch; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sale_items_batch ON public.sale_items USING btree (batch_id);


--
-- Name: idx_sale_items_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sale_items_lookup ON public.sale_items USING btree (sale_id, product_id);


--
-- Name: idx_sale_items_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sale_items_product ON public.sale_items USING btree (product_id);


--
-- Name: idx_sale_items_product_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sale_items_product_date ON public.sale_items USING btree (product_id, created_at);


--
-- Name: idx_sale_items_sale; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sale_items_sale ON public.sale_items USING btree (sale_id);


--
-- Name: idx_sales_cashier; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_cashier ON public.sales USING btree (cashier_id);


--
-- Name: idx_sales_company_branch_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_company_branch_date ON public.sales USING btree (company_id, branch_id, sale_date);


--
-- Name: idx_sales_customer; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_customer ON public.sales USING btree (customer_id);


--
-- Name: idx_sales_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_date ON public.sales USING btree (sale_date);


--
-- Name: idx_sales_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_lookup ON public.sales USING btree (company_id, branch_id, sale_no, sale_date, customer_id, cashier_id, status);


--
-- Name: idx_sales_return_items_return; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_return_items_return ON public.sales_return_items USING btree (sales_return_id);


--
-- Name: idx_sales_returns_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_returns_lookup ON public.sales_returns USING btree (company_id, branch_id, sale_id, customer_id);


--
-- Name: idx_sales_status; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sales_status ON public.sales USING btree (company_id, status);


--
-- Name: idx_sessions_last_activity; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sessions_last_activity ON public.sessions USING btree (last_activity);


--
-- Name: idx_sessions_user; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_sessions_user ON public.sessions USING btree (user_id);


--
-- Name: idx_settings_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_settings_company ON public.settings USING btree (company_id);


--
-- Name: idx_shift_assignments_shift; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_shift_assignments_shift ON public.shift_assignments USING btree (shift_id);


--
-- Name: idx_stock_adj_items_adjustment; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_adj_items_adjustment ON public.stock_adjustment_items USING btree (stock_adjustment_id);


--
-- Name: idx_stock_adjustments_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_adjustments_lookup ON public.stock_adjustments USING btree (company_id, branch_id, warehouse_id, status);


--
-- Name: idx_stock_batch_alloc_batch; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_batch_alloc_batch ON public.stock_batch_allocations USING btree (batch_id);


--
-- Name: idx_stock_batch_alloc_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_batch_alloc_lookup ON public.stock_batch_allocations USING btree (allocatable_type, allocatable_id, batch_id);


--
-- Name: idx_stock_count_schedules_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_count_schedules_lookup ON public.stock_count_schedules USING btree (company_id, branch_id, next_run_at);


--
-- Name: idx_stock_levels_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_levels_company ON public.stock_levels USING btree (company_id, warehouse_id, product_id);


--
-- Name: idx_stock_levels_pos_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_levels_pos_product ON public.stock_levels USING btree (company_id, warehouse_id, product_id) WHERE (quantity > (0)::numeric);


--
-- Name: idx_stock_levels_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_levels_product ON public.stock_levels USING btree (product_id);


--
-- Name: idx_stock_levels_warehouse_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_levels_warehouse_product ON public.stock_levels USING btree (warehouse_id, product_id);


--
-- Name: idx_stock_movements_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_movements_date ON public.stock_movements USING btree (company_id, created_at);


--
-- Name: idx_stock_movements_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_movements_lookup ON public.stock_movements USING btree (company_id, warehouse_id, product_id, reference_type, reference_id, created_at);


--
-- Name: idx_stock_movements_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_movements_product ON public.stock_movements USING btree (product_id);


--
-- Name: idx_stock_movements_product_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_movements_product_date ON public.stock_movements USING btree (company_id, warehouse_id, product_id, created_at DESC, id DESC);


--
-- Name: idx_stock_movements_warehouse; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_movements_warehouse ON public.stock_movements USING btree (warehouse_id);


--
-- Name: idx_stock_take_items_take; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_take_items_take ON public.stock_take_items USING btree (stock_take_id);


--
-- Name: idx_stock_takes_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_takes_lookup ON public.stock_takes USING btree (company_id, branch_id, warehouse_id, status);


--
-- Name: idx_stock_transfer_items_transfer; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_transfer_items_transfer ON public.stock_transfer_items USING btree (stock_transfer_id);


--
-- Name: idx_stock_transfers_lookup; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_stock_transfers_lookup ON public.stock_transfers USING btree (company_id, from_warehouse_id, to_warehouse_id, status);


--
-- Name: idx_store_credit_tx_store_credit; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_store_credit_tx_store_credit ON public.store_credit_transactions USING btree (store_credit_id);


--
-- Name: idx_store_credits_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_store_credits_company ON public.store_credits USING btree (company_id);


--
-- Name: idx_store_credits_customer; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_store_credits_customer ON public.store_credits USING btree (customer_id);


--
-- Name: idx_supplier_ledger_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_supplier_ledger_company ON public.supplier_ledger USING btree (company_id, supplier_id, created_at);


--
-- Name: idx_supplier_ledger_supplier; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_supplier_ledger_supplier ON public.supplier_ledger USING btree (supplier_id);


--
-- Name: idx_supplier_products_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_supplier_products_product ON public.supplier_products USING btree (product_id);


--
-- Name: idx_supplier_products_supplier; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_supplier_products_supplier ON public.supplier_products USING btree (supplier_id);


--
-- Name: idx_suppliers_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_suppliers_company ON public.suppliers USING btree (company_id);


--
-- Name: idx_suppliers_company_active; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_suppliers_company_active ON public.suppliers USING btree (company_id, is_active);


--
-- Name: idx_suppliers_name_trgm; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_suppliers_name_trgm ON public.suppliers USING gin (name public.gin_trgm_ops);


--
-- Name: idx_system_logs_date; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_system_logs_date ON public.system_logs USING btree (company_id, created_at);


--
-- Name: idx_system_logs_level; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_system_logs_level ON public.system_logs USING btree (level);


--
-- Name: idx_taxes_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_taxes_company ON public.taxes USING btree (company_id);


--
-- Name: idx_unit_conversions_product; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_unit_conversions_product ON public.unit_conversions USING btree (product_id);


--
-- Name: idx_units_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_units_company ON public.units USING btree (company_id);


--
-- Name: idx_user_roles_user; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_user_roles_user ON public.user_roles USING btree (user_id);


--
-- Name: idx_users_branch; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_users_branch ON public.users USING btree (branch_id);


--
-- Name: idx_users_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_users_company ON public.users USING btree (company_id);


--
-- Name: idx_warehouse_locations_warehouse; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_warehouse_locations_warehouse ON public.warehouse_locations USING btree (warehouse_id);


--
-- Name: idx_warehouses_branch; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_warehouses_branch ON public.warehouses USING btree (branch_id);


--
-- Name: idx_warehouses_company; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE INDEX idx_warehouses_company ON public.warehouses USING btree (company_id);


--
-- Name: uq_product_barcodes_active_code; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE UNIQUE INDEX uq_product_barcodes_active_code ON public.product_barcodes USING btree (code) WHERE (is_active = true);


--
-- Name: uq_product_barcodes_primary; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE UNIQUE INDEX uq_product_barcodes_primary ON public.product_barcodes USING btree (product_id) WHERE ((is_primary = true) AND (is_active = true));


--
-- Name: uq_product_variants_product_sku_suffix; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE UNIQUE INDEX uq_product_variants_product_sku_suffix ON public.product_variants USING btree (product_id, sku_suffix) WHERE (sku_suffix IS NOT NULL);


--
-- Name: uq_products_company_sku_active; Type: INDEX; Schema: public; Owner: md.mostafijurrahman
--

CREATE UNIQUE INDEX uq_products_company_sku_active ON public.products USING btree (company_id, sku) WHERE ((sku IS NOT NULL) AND (deleted_at IS NULL));


--
-- Name: batches update_batches_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_batches_updated_at BEFORE UPDATE ON public.batches FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: branches update_branches_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_branches_updated_at BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: brands update_brands_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_brands_updated_at BEFORE UPDATE ON public.brands FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: cash_register_sessions update_cash_register_sessions_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_cash_register_sessions_updated_at BEFORE UPDATE ON public.cash_register_sessions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: cash_registers update_cash_registers_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_cash_registers_updated_at BEFORE UPDATE ON public.cash_registers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: categories update_categories_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_categories_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: companies update_companies_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_companies_updated_at BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: customer_addresses update_customer_addresses_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_customer_addresses_updated_at BEFORE UPDATE ON public.customer_addresses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: customer_feedback update_customer_feedback_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_customer_feedback_updated_at BEFORE UPDATE ON public.customer_feedback FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: customer_groups update_customer_groups_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_customer_groups_updated_at BEFORE UPDATE ON public.customer_groups FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: customers update_customers_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: dead_stock_reports update_dead_stock_reports_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_dead_stock_reports_updated_at BEFORE UPDATE ON public.dead_stock_reports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: delivery_slots update_delivery_slots_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_delivery_slots_updated_at BEFORE UPDATE ON public.delivery_slots FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: discounts update_discounts_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_discounts_updated_at BEFORE UPDATE ON public.discounts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: employee_commissions update_employee_commissions_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_employee_commissions_updated_at BEFORE UPDATE ON public.employee_commissions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: employee_shifts update_employee_shifts_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_employee_shifts_updated_at BEFORE UPDATE ON public.employee_shifts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: employees update_employees_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_employees_updated_at BEFORE UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: expense_categories update_expense_categories_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_expense_categories_updated_at BEFORE UPDATE ON public.expense_categories FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: expenses update_expenses_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_expenses_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: gift_cards update_gift_cards_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_gift_cards_updated_at BEFORE UPDATE ON public.gift_cards FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: home_deliveries update_home_deliveries_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_home_deliveries_updated_at BEFORE UPDATE ON public.home_deliveries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: kitchen_order_items update_kitchen_order_items_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_kitchen_order_items_updated_at BEFORE UPDATE ON public.kitchen_order_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: kitchen_orders update_kitchen_orders_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_kitchen_orders_updated_at BEFORE UPDATE ON public.kitchen_orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: loyalty_programs update_loyalty_programs_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_loyalty_programs_updated_at BEFORE UPDATE ON public.loyalty_programs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: manufacturers update_manufacturers_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_manufacturers_updated_at BEFORE UPDATE ON public.manufacturers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: notification_rules update_notification_rules_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_notification_rules_updated_at BEFORE UPDATE ON public.notification_rules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: passkeys update_passkeys_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_passkeys_updated_at BEFORE UPDATE ON public.passkeys FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: password_reset_otps update_password_reset_otps_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_password_reset_otps_updated_at BEFORE UPDATE ON public.password_reset_otps FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: payments update_payments_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: permissions update_permissions_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_permissions_updated_at BEFORE UPDATE ON public.permissions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: pre_order_items update_pre_order_items_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_pre_order_items_updated_at BEFORE UPDATE ON public.pre_order_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: pre_orders update_pre_orders_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_pre_orders_updated_at BEFORE UPDATE ON public.pre_orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: product_barcodes update_product_barcodes_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_product_barcodes_updated_at BEFORE UPDATE ON public.product_barcodes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: product_prices update_product_prices_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_product_prices_updated_at BEFORE UPDATE ON public.product_prices FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: product_taxes update_product_taxes_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_product_taxes_updated_at BEFORE UPDATE ON public.product_taxes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: product_variants update_product_variants_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_product_variants_updated_at BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: products update_products_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: promotions update_promotions_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_promotions_updated_at BEFORE UPDATE ON public.promotions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: purchase_order_items update_purchase_order_items_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_purchase_order_items_updated_at BEFORE UPDATE ON public.purchase_order_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: purchase_orders update_purchase_orders_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_purchase_orders_updated_at BEFORE UPDATE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: purchase_receivings update_purchase_receivings_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_purchase_receivings_updated_at BEFORE UPDATE ON public.purchase_receivings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: purchase_returns update_purchase_returns_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_purchase_returns_updated_at BEFORE UPDATE ON public.purchase_returns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: purchases update_purchases_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_purchases_updated_at BEFORE UPDATE ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: quotations update_quotations_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_quotations_updated_at BEFORE UPDATE ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: receipt_templates update_receipt_templates_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_receipt_templates_updated_at BEFORE UPDATE ON public.receipt_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: return_reasons update_return_reasons_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_return_reasons_updated_at BEFORE UPDATE ON public.return_reasons FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: role_permissions update_role_permissions_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_role_permissions_updated_at BEFORE UPDATE ON public.role_permissions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: roles update_roles_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_roles_updated_at BEFORE UPDATE ON public.roles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: sales_returns update_sales_returns_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_sales_returns_updated_at BEFORE UPDATE ON public.sales_returns FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: sales update_sales_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_sales_updated_at BEFORE UPDATE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: settings update_settings_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_adjustments update_stock_adjustments_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_stock_adjustments_updated_at BEFORE UPDATE ON public.stock_adjustments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_count_schedules update_stock_count_schedules_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_stock_count_schedules_updated_at BEFORE UPDATE ON public.stock_count_schedules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_levels update_stock_levels_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_stock_levels_updated_at BEFORE UPDATE ON public.stock_levels FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_takes update_stock_takes_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_stock_takes_updated_at BEFORE UPDATE ON public.stock_takes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: stock_transfers update_stock_transfers_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_stock_transfers_updated_at BEFORE UPDATE ON public.stock_transfers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: store_credits update_store_credits_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_store_credits_updated_at BEFORE UPDATE ON public.store_credits FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: supplier_products update_supplier_products_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_supplier_products_updated_at BEFORE UPDATE ON public.supplier_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: suppliers update_suppliers_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_suppliers_updated_at BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: taxes update_taxes_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_taxes_updated_at BEFORE UPDATE ON public.taxes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: unit_conversions update_unit_conversions_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_unit_conversions_updated_at BEFORE UPDATE ON public.unit_conversions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: units update_units_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_units_updated_at BEFORE UPDATE ON public.units FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: user_roles update_user_roles_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_user_roles_updated_at BEFORE UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: users update_users_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: warehouse_locations update_warehouse_locations_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_warehouse_locations_updated_at BEFORE UPDATE ON public.warehouse_locations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: warehouses update_warehouses_updated_at; Type: TRIGGER; Schema: public; Owner: md.mostafijurrahman
--

CREATE TRIGGER update_warehouses_updated_at BEFORE UPDATE ON public.warehouses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: audit_logs audit_logs_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: audit_logs audit_logs_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: audit_logs audit_logs_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: batches batches_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: batches batches_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: batches batches_qc_checked_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_qc_checked_by_foreign FOREIGN KEY (qc_checked_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: batches batches_supplier_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_supplier_id_foreign FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;


--
-- Name: batches batches_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT batches_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: branches branches_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT branches_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: brands brands_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.brands
    ADD CONSTRAINT brands_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: cash_register_sessions cash_register_sessions_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_register_sessions
    ADD CONSTRAINT cash_register_sessions_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: cash_register_sessions cash_register_sessions_closed_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_register_sessions
    ADD CONSTRAINT cash_register_sessions_closed_by_foreign FOREIGN KEY (closed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: cash_register_sessions cash_register_sessions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_register_sessions
    ADD CONSTRAINT cash_register_sessions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: cash_register_sessions cash_register_sessions_opened_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_register_sessions
    ADD CONSTRAINT cash_register_sessions_opened_by_foreign FOREIGN KEY (opened_by) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: cash_register_sessions cash_register_sessions_register_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_register_sessions
    ADD CONSTRAINT cash_register_sessions_register_id_foreign FOREIGN KEY (register_id) REFERENCES public.cash_registers(id) ON DELETE RESTRICT;


--
-- Name: cash_registers cash_registers_assigned_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_registers
    ADD CONSTRAINT cash_registers_assigned_user_id_foreign FOREIGN KEY (assigned_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: cash_registers cash_registers_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_registers
    ADD CONSTRAINT cash_registers_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: cash_registers cash_registers_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.cash_registers
    ADD CONSTRAINT cash_registers_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: categories categories_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: categories categories_parent_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_parent_id_foreign FOREIGN KEY (parent_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: coupons coupons_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: coupons coupons_discount_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_discount_id_foreign FOREIGN KEY (discount_id) REFERENCES public.discounts(id) ON DELETE CASCADE;


--
-- Name: coupons coupons_used_by_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.coupons
    ADD CONSTRAINT coupons_used_by_customer_id_foreign FOREIGN KEY (used_by_customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: customer_addresses customer_addresses_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: customer_addresses customer_addresses_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customer_feedback customer_feedback_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_feedback
    ADD CONSTRAINT customer_feedback_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: customer_feedback customer_feedback_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_feedback
    ADD CONSTRAINT customer_feedback_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: customer_feedback customer_feedback_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_feedback
    ADD CONSTRAINT customer_feedback_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: customer_feedback customer_feedback_responded_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_feedback
    ADD CONSTRAINT customer_feedback_responded_by_foreign FOREIGN KEY (responded_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: customer_feedback customer_feedback_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_feedback
    ADD CONSTRAINT customer_feedback_sale_id_foreign FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;


--
-- Name: customer_groups customer_groups_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_groups
    ADD CONSTRAINT customer_groups_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: customer_ledger customer_ledger_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_ledger
    ADD CONSTRAINT customer_ledger_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: customer_ledger customer_ledger_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_ledger
    ADD CONSTRAINT customer_ledger_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: customer_ledger customer_ledger_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customer_ledger
    ADD CONSTRAINT customer_ledger_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: customers customers_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: customers customers_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: customers customers_group_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_group_id_foreign FOREIGN KEY (group_id) REFERENCES public.customer_groups(id) ON DELETE SET NULL;


--
-- Name: customers customers_preferred_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_preferred_branch_id_foreign FOREIGN KEY (preferred_branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: customers customers_referred_by_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_referred_by_customer_id_foreign FOREIGN KEY (referred_by_customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: dead_stock_reports dead_stock_reports_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports
    ADD CONSTRAINT dead_stock_reports_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: dead_stock_reports dead_stock_reports_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports
    ADD CONSTRAINT dead_stock_reports_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: dead_stock_reports dead_stock_reports_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports
    ADD CONSTRAINT dead_stock_reports_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: dead_stock_reports dead_stock_reports_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports
    ADD CONSTRAINT dead_stock_reports_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: dead_stock_reports dead_stock_reports_resolved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports
    ADD CONSTRAINT dead_stock_reports_resolved_by_foreign FOREIGN KEY (resolved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: dead_stock_reports dead_stock_reports_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.dead_stock_reports
    ADD CONSTRAINT dead_stock_reports_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: delivery_slots delivery_slots_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.delivery_slots
    ADD CONSTRAINT delivery_slots_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: delivery_slots delivery_slots_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.delivery_slots
    ADD CONSTRAINT delivery_slots_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: discount_applicables discount_applicables_discount_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discount_applicables
    ADD CONSTRAINT discount_applicables_discount_id_foreign FOREIGN KEY (discount_id) REFERENCES public.discounts(id) ON DELETE CASCADE;


--
-- Name: discounts discounts_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discounts
    ADD CONSTRAINT discounts_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: discounts discounts_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.discounts
    ADD CONSTRAINT discounts_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: employee_commissions employee_commissions_approved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_approved_by_foreign FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: employee_commissions employee_commissions_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: employee_commissions employee_commissions_category_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_category_id_foreign FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: employee_commissions employee_commissions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: employee_commissions employee_commissions_employee_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_employee_id_foreign FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON DELETE CASCADE;


--
-- Name: employee_commissions employee_commissions_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: employee_commissions employee_commissions_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_commissions
    ADD CONSTRAINT employee_commissions_sale_id_foreign FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;


--
-- Name: employee_shifts employee_shifts_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_shifts
    ADD CONSTRAINT employee_shifts_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: employee_shifts employee_shifts_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_shifts
    ADD CONSTRAINT employee_shifts_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: employee_shifts employee_shifts_employee_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employee_shifts
    ADD CONSTRAINT employee_shifts_employee_id_foreign FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON DELETE CASCADE;


--
-- Name: employees employees_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: employees employees_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: employees employees_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: expense_categories expense_categories_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expense_categories
    ADD CONSTRAINT expense_categories_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: expense_categories expense_categories_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expense_categories
    ADD CONSTRAINT expense_categories_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: expenses expenses_approved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_approved_by_foreign FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: expenses expenses_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: expenses expenses_category_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_category_id_foreign FOREIGN KEY (category_id) REFERENCES public.expense_categories(id) ON DELETE RESTRICT;


--
-- Name: expenses expenses_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: expenses expenses_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: expenses expenses_register_session_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.expenses
    ADD CONSTRAINT expenses_register_session_id_foreign FOREIGN KEY (register_session_id) REFERENCES public.cash_register_sessions(id) ON DELETE SET NULL;


--
-- Name: batches fk_batches_purchase_item; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.batches
    ADD CONSTRAINT fk_batches_purchase_item FOREIGN KEY (purchase_item_id) REFERENCES public.purchase_items(id) ON DELETE SET NULL;


--
-- Name: branches fk_branches_manager; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT fk_branches_manager FOREIGN KEY (manager_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: loyalty_transactions fk_loyalty_tx_sale; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_transactions
    ADD CONSTRAINT fk_loyalty_tx_sale FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;


--
-- Name: warehouses fk_warehouses_manager; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT fk_warehouses_manager FOREIGN KEY (manager_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: gift_card_transactions gift_card_transactions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: gift_card_transactions gift_card_transactions_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: gift_card_transactions gift_card_transactions_gift_card_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_card_transactions
    ADD CONSTRAINT gift_card_transactions_gift_card_id_foreign FOREIGN KEY (gift_card_id) REFERENCES public.gift_cards(id) ON DELETE CASCADE;


--
-- Name: gift_cards gift_cards_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_cards
    ADD CONSTRAINT gift_cards_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: gift_cards gift_cards_issued_by_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_cards
    ADD CONSTRAINT gift_cards_issued_by_user_id_foreign FOREIGN KEY (issued_by_user_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: gift_cards gift_cards_issued_to_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.gift_cards
    ADD CONSTRAINT gift_cards_issued_to_customer_id_foreign FOREIGN KEY (issued_to_customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: home_deliveries home_deliveries_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: home_deliveries home_deliveries_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: home_deliveries home_deliveries_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: home_deliveries home_deliveries_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;


--
-- Name: home_deliveries home_deliveries_delivery_slot_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_delivery_slot_id_foreign FOREIGN KEY (delivery_slot_id) REFERENCES public.delivery_slots(id) ON DELETE SET NULL;


--
-- Name: home_deliveries home_deliveries_driver_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_driver_id_foreign FOREIGN KEY (driver_id) REFERENCES public.employees(id) ON DELETE SET NULL;


--
-- Name: home_deliveries home_deliveries_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.home_deliveries
    ADD CONSTRAINT home_deliveries_sale_id_foreign FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;


--
-- Name: kitchen_order_items kitchen_order_items_kitchen_order_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_order_items
    ADD CONSTRAINT kitchen_order_items_kitchen_order_id_foreign FOREIGN KEY (kitchen_order_id) REFERENCES public.kitchen_orders(id) ON DELETE CASCADE;


--
-- Name: kitchen_order_items kitchen_order_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_order_items
    ADD CONSTRAINT kitchen_order_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: kitchen_order_items kitchen_order_items_sale_item_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_order_items
    ADD CONSTRAINT kitchen_order_items_sale_item_id_foreign FOREIGN KEY (sale_item_id) REFERENCES public.sale_items(id) ON DELETE CASCADE;


--
-- Name: kitchen_orders kitchen_orders_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_orders
    ADD CONSTRAINT kitchen_orders_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: kitchen_orders kitchen_orders_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_orders
    ADD CONSTRAINT kitchen_orders_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: kitchen_orders kitchen_orders_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.kitchen_orders
    ADD CONSTRAINT kitchen_orders_sale_id_foreign FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE;


--
-- Name: loyalty_programs loyalty_programs_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_programs
    ADD CONSTRAINT loyalty_programs_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: loyalty_transactions loyalty_transactions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_transactions
    ADD CONSTRAINT loyalty_transactions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: loyalty_transactions loyalty_transactions_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_transactions
    ADD CONSTRAINT loyalty_transactions_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: loyalty_transactions loyalty_transactions_program_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.loyalty_transactions
    ADD CONSTRAINT loyalty_transactions_program_id_foreign FOREIGN KEY (program_id) REFERENCES public.loyalty_programs(id) ON DELETE RESTRICT;


--
-- Name: manufacturers manufacturers_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.manufacturers
    ADD CONSTRAINT manufacturers_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: notification_log notification_log_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_log
    ADD CONSTRAINT notification_log_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: notification_log notification_log_rule_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_log
    ADD CONSTRAINT notification_log_rule_id_foreign FOREIGN KEY (rule_id) REFERENCES public.notification_rules(id) ON DELETE SET NULL;


--
-- Name: notification_rules notification_rules_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_rules
    ADD CONSTRAINT notification_rules_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: notification_rules notification_rules_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.notification_rules
    ADD CONSTRAINT notification_rules_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: passkeys passkeys_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.passkeys
    ADD CONSTRAINT passkeys_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: payment_allocations payment_allocations_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payment_allocations
    ADD CONSTRAINT payment_allocations_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: payment_allocations payment_allocations_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payment_allocations
    ADD CONSTRAINT payment_allocations_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: payment_allocations payment_allocations_payment_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payment_allocations
    ADD CONSTRAINT payment_allocations_payment_id_foreign FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE CASCADE;


--
-- Name: payments payments_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: payments payments_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: payments payments_paid_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_paid_by_foreign FOREIGN KEY (paid_by) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: payments payments_register_session_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_register_session_id_foreign FOREIGN KEY (register_session_id) REFERENCES public.cash_register_sessions(id) ON DELETE SET NULL;


--
-- Name: pre_order_items pre_order_items_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_order_items
    ADD CONSTRAINT pre_order_items_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: pre_order_items pre_order_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_order_items
    ADD CONSTRAINT pre_order_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: pre_order_items pre_order_items_pre_order_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_order_items
    ADD CONSTRAINT pre_order_items_pre_order_id_foreign FOREIGN KEY (pre_order_id) REFERENCES public.pre_orders(id) ON DELETE CASCADE;


--
-- Name: pre_order_items pre_order_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_order_items
    ADD CONSTRAINT pre_order_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: pre_orders pre_orders_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_orders
    ADD CONSTRAINT pre_orders_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: pre_orders pre_orders_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_orders
    ADD CONSTRAINT pre_orders_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: pre_orders pre_orders_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_orders
    ADD CONSTRAINT pre_orders_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: pre_orders pre_orders_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.pre_orders
    ADD CONSTRAINT pre_orders_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE RESTRICT;


--
-- Name: price_change_history price_change_history_changed_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.price_change_history
    ADD CONSTRAINT price_change_history_changed_by_foreign FOREIGN KEY (changed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: price_change_history price_change_history_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.price_change_history
    ADD CONSTRAINT price_change_history_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: price_change_history price_change_history_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.price_change_history
    ADD CONSTRAINT price_change_history_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: product_barcodes product_barcodes_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_barcodes
    ADD CONSTRAINT product_barcodes_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_barcodes product_barcodes_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_barcodes
    ADD CONSTRAINT product_barcodes_unit_id_foreign FOREIGN KEY (unit_id) REFERENCES public.units(id) ON DELETE SET NULL;


--
-- Name: product_locations product_locations_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_locations
    ADD CONSTRAINT product_locations_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: product_locations product_locations_location_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_locations
    ADD CONSTRAINT product_locations_location_id_foreign FOREIGN KEY (location_id) REFERENCES public.warehouse_locations(id) ON DELETE CASCADE;


--
-- Name: product_locations product_locations_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_locations
    ADD CONSTRAINT product_locations_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_prices product_prices_approved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_prices
    ADD CONSTRAINT product_prices_approved_by_foreign FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: product_prices product_prices_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_prices
    ADD CONSTRAINT product_prices_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: product_prices product_prices_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_prices
    ADD CONSTRAINT product_prices_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: product_prices product_prices_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_prices
    ADD CONSTRAINT product_prices_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_relationships product_relationships_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_relationships
    ADD CONSTRAINT product_relationships_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: product_relationships product_relationships_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_relationships
    ADD CONSTRAINT product_relationships_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_relationships product_relationships_related_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_relationships
    ADD CONSTRAINT product_relationships_related_product_id_foreign FOREIGN KEY (related_product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_taxes product_taxes_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_taxes
    ADD CONSTRAINT product_taxes_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: product_taxes product_taxes_tax_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_taxes
    ADD CONSTRAINT product_taxes_tax_id_foreign FOREIGN KEY (tax_id) REFERENCES public.taxes(id) ON DELETE CASCADE;


--
-- Name: product_variants product_variants_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: products products_brand_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_brand_id_foreign FOREIGN KEY (brand_id) REFERENCES public.brands(id) ON DELETE SET NULL;


--
-- Name: products products_category_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_category_id_foreign FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE RESTRICT;


--
-- Name: products products_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: products products_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: products products_manufacturer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_manufacturer_id_foreign FOREIGN KEY (manufacturer_id) REFERENCES public.manufacturers(id) ON DELETE SET NULL;


--
-- Name: products products_parent_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_parent_product_id_foreign FOREIGN KEY (parent_product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: products products_purchase_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_purchase_unit_id_foreign FOREIGN KEY (purchase_unit_id) REFERENCES public.units(id) ON DELETE SET NULL;


--
-- Name: products products_tax_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_tax_id_foreign FOREIGN KEY (tax_id) REFERENCES public.taxes(id) ON DELETE SET NULL;


--
-- Name: products products_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_unit_id_foreign FOREIGN KEY (unit_id) REFERENCES public.units(id) ON DELETE RESTRICT;


--
-- Name: products products_updated_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_updated_by_foreign FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: promotion_categories promotion_categories_category_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_categories
    ADD CONSTRAINT promotion_categories_category_id_foreign FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE CASCADE;


--
-- Name: promotion_categories promotion_categories_promotion_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_categories
    ADD CONSTRAINT promotion_categories_promotion_id_foreign FOREIGN KEY (promotion_id) REFERENCES public.promotions(id) ON DELETE CASCADE;


--
-- Name: promotion_customer_groups promotion_customer_groups_customer_group_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_customer_groups
    ADD CONSTRAINT promotion_customer_groups_customer_group_id_foreign FOREIGN KEY (customer_group_id) REFERENCES public.customer_groups(id) ON DELETE CASCADE;


--
-- Name: promotion_customer_groups promotion_customer_groups_promotion_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_customer_groups
    ADD CONSTRAINT promotion_customer_groups_promotion_id_foreign FOREIGN KEY (promotion_id) REFERENCES public.promotions(id) ON DELETE CASCADE;


--
-- Name: promotion_products promotion_products_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_products
    ADD CONSTRAINT promotion_products_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: promotion_products promotion_products_promotion_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotion_products
    ADD CONSTRAINT promotion_products_promotion_id_foreign FOREIGN KEY (promotion_id) REFERENCES public.promotions(id) ON DELETE CASCADE;


--
-- Name: promotions promotions_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotions
    ADD CONSTRAINT promotions_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: promotions promotions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotions
    ADD CONSTRAINT promotions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: promotions promotions_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.promotions
    ADD CONSTRAINT promotions_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: purchase_items purchase_items_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT purchase_items_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: purchase_items purchase_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT purchase_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchase_items purchase_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT purchase_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: purchase_items purchase_items_purchase_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT purchase_items_purchase_id_foreign FOREIGN KEY (purchase_id) REFERENCES public.purchases(id) ON DELETE CASCADE;


--
-- Name: purchase_items purchase_items_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT purchase_items_unit_id_foreign FOREIGN KEY (unit_id) REFERENCES public.units(id) ON DELETE RESTRICT;


--
-- Name: purchase_items purchase_items_variant_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_items
    ADD CONSTRAINT purchase_items_variant_id_foreign FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;


--
-- Name: purchase_order_items purchase_order_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchase_order_items purchase_order_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: purchase_order_items purchase_order_items_purchase_order_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_purchase_order_id_foreign FOREIGN KEY (purchase_order_id) REFERENCES public.purchase_orders(id) ON DELETE CASCADE;


--
-- Name: purchase_orders purchase_orders_approved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_approved_by_foreign FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: purchase_orders purchase_orders_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: purchase_orders purchase_orders_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchase_orders purchase_orders_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: purchase_orders purchase_orders_supplier_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_supplier_id_foreign FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE RESTRICT;


--
-- Name: purchase_receiving_items purchase_receiving_items_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE RESTRICT;


--
-- Name: purchase_receiving_items purchase_receiving_items_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: purchase_receiving_items purchase_receiving_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchase_receiving_items purchase_receiving_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: purchase_receiving_items purchase_receiving_items_purchase_item_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_purchase_item_id_foreign FOREIGN KEY (purchase_item_id) REFERENCES public.purchase_items(id) ON DELETE CASCADE;


--
-- Name: purchase_receiving_items purchase_receiving_items_receiving_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_receiving_id_foreign FOREIGN KEY (receiving_id) REFERENCES public.purchase_receivings(id) ON DELETE CASCADE;


--
-- Name: purchase_receiving_items purchase_receiving_items_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receiving_items
    ADD CONSTRAINT purchase_receiving_items_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: purchase_receivings purchase_receivings_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receivings
    ADD CONSTRAINT purchase_receivings_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: purchase_receivings purchase_receivings_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receivings
    ADD CONSTRAINT purchase_receivings_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchase_receivings purchase_receivings_purchase_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receivings
    ADD CONSTRAINT purchase_receivings_purchase_id_foreign FOREIGN KEY (purchase_id) REFERENCES public.purchases(id) ON DELETE CASCADE;


--
-- Name: purchase_receivings purchase_receivings_received_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receivings
    ADD CONSTRAINT purchase_receivings_received_by_foreign FOREIGN KEY (received_by) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: purchase_receivings purchase_receivings_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_receivings
    ADD CONSTRAINT purchase_receivings_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: purchase_return_items purchase_return_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_return_items
    ADD CONSTRAINT purchase_return_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchase_return_items purchase_return_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_return_items
    ADD CONSTRAINT purchase_return_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: purchase_return_items purchase_return_items_purchase_item_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_return_items
    ADD CONSTRAINT purchase_return_items_purchase_item_id_foreign FOREIGN KEY (purchase_item_id) REFERENCES public.purchase_items(id) ON DELETE RESTRICT;


--
-- Name: purchase_return_items purchase_return_items_purchase_return_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_return_items
    ADD CONSTRAINT purchase_return_items_purchase_return_id_foreign FOREIGN KEY (purchase_return_id) REFERENCES public.purchase_returns(id) ON DELETE CASCADE;


--
-- Name: purchase_returns purchase_returns_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: purchase_returns purchase_returns_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchase_returns purchase_returns_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: purchase_returns purchase_returns_purchase_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_purchase_id_foreign FOREIGN KEY (purchase_id) REFERENCES public.purchases(id) ON DELETE RESTRICT;


--
-- Name: purchase_returns purchase_returns_supplier_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_supplier_id_foreign FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE RESTRICT;


--
-- Name: purchase_returns purchase_returns_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchase_returns
    ADD CONSTRAINT purchase_returns_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: purchases purchases_approved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_approved_by_foreign FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: purchases purchases_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: purchases purchases_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: purchases purchases_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: purchases purchases_purchase_order_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_purchase_order_id_foreign FOREIGN KEY (purchase_order_id) REFERENCES public.purchase_orders(id) ON DELETE SET NULL;


--
-- Name: purchases purchases_supplier_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_supplier_id_foreign FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE RESTRICT;


--
-- Name: purchases purchases_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.purchases
    ADD CONSTRAINT purchases_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: quotation_items quotation_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: quotation_items quotation_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: quotation_items quotation_items_quotation_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_quotation_id_foreign FOREIGN KEY (quotation_id) REFERENCES public.quotations(id) ON DELETE CASCADE;


--
-- Name: quotation_items quotation_items_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_unit_id_foreign FOREIGN KEY (unit_id) REFERENCES public.units(id) ON DELETE RESTRICT;


--
-- Name: quotation_items quotation_items_variant_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotation_items
    ADD CONSTRAINT quotation_items_variant_id_foreign FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;


--
-- Name: quotations quotations_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: quotations quotations_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: quotations quotations_converted_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_converted_sale_id_foreign FOREIGN KEY (converted_sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;


--
-- Name: quotations quotations_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: quotations quotations_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.quotations
    ADD CONSTRAINT quotations_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: receipt_templates receipt_templates_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.receipt_templates
    ADD CONSTRAINT receipt_templates_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: receipt_templates receipt_templates_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.receipt_templates
    ADD CONSTRAINT receipt_templates_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: register_transactions register_transactions_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.register_transactions
    ADD CONSTRAINT register_transactions_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: register_transactions register_transactions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.register_transactions
    ADD CONSTRAINT register_transactions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: register_transactions register_transactions_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.register_transactions
    ADD CONSTRAINT register_transactions_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: register_transactions register_transactions_session_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.register_transactions
    ADD CONSTRAINT register_transactions_session_id_foreign FOREIGN KEY (session_id) REFERENCES public.cash_register_sessions(id) ON DELETE CASCADE;


--
-- Name: return_reasons return_reasons_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.return_reasons
    ADD CONSTRAINT return_reasons_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: role_permissions role_permissions_permission_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_permission_id_foreign FOREIGN KEY (permission_id) REFERENCES public.permissions(id) ON DELETE CASCADE;


--
-- Name: role_permissions role_permissions_role_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_role_id_foreign FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- Name: roles roles_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: sale_items sale_items_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: sale_items sale_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: sale_items sale_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: sale_items sale_items_promotion_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_promotion_id_foreign FOREIGN KEY (promotion_id) REFERENCES public.promotions(id) ON DELETE SET NULL;


--
-- Name: sale_items sale_items_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_sale_id_foreign FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE;


--
-- Name: sale_items sale_items_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_unit_id_foreign FOREIGN KEY (unit_id) REFERENCES public.units(id) ON DELETE RESTRICT;


--
-- Name: sale_items sale_items_variant_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_variant_id_foreign FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;


--
-- Name: sales sales_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: sales sales_cashier_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_cashier_id_foreign FOREIGN KEY (cashier_id) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: sales sales_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: sales sales_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: sales sales_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: sales sales_held_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_held_by_foreign FOREIGN KEY (held_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: sales sales_original_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_original_sale_id_foreign FOREIGN KEY (original_sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;


--
-- Name: sales sales_register_session_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_register_session_id_foreign FOREIGN KEY (register_session_id) REFERENCES public.cash_register_sessions(id) ON DELETE RESTRICT;


--
-- Name: sales_return_items sales_return_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT sales_return_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: sales_return_items sales_return_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT sales_return_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: sales_return_items sales_return_items_sale_item_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT sales_return_items_sale_item_id_foreign FOREIGN KEY (sale_item_id) REFERENCES public.sale_items(id) ON DELETE RESTRICT;


--
-- Name: sales_return_items sales_return_items_sales_return_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_return_items
    ADD CONSTRAINT sales_return_items_sales_return_id_foreign FOREIGN KEY (sales_return_id) REFERENCES public.sales_returns(id) ON DELETE CASCADE;


--
-- Name: sales_returns sales_returns_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: sales_returns sales_returns_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: sales_returns sales_returns_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: sales_returns sales_returns_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;


--
-- Name: sales_returns sales_returns_sale_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_sale_id_foreign FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE SET NULL;


--
-- Name: sales_returns sales_returns_store_credit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales_returns
    ADD CONSTRAINT sales_returns_store_credit_id_foreign FOREIGN KEY (store_credit_id) REFERENCES public.store_credits(id) ON DELETE SET NULL;


--
-- Name: sales sales_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: sessions sessions_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: settings settings_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: shift_assignments shift_assignments_assigned_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments
    ADD CONSTRAINT shift_assignments_assigned_by_foreign FOREIGN KEY (assigned_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: shift_assignments shift_assignments_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments
    ADD CONSTRAINT shift_assignments_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: shift_assignments shift_assignments_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments
    ADD CONSTRAINT shift_assignments_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: shift_assignments shift_assignments_employee_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments
    ADD CONSTRAINT shift_assignments_employee_id_foreign FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON DELETE CASCADE;


--
-- Name: shift_assignments shift_assignments_register_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments
    ADD CONSTRAINT shift_assignments_register_id_foreign FOREIGN KEY (register_id) REFERENCES public.cash_registers(id) ON DELETE SET NULL;


--
-- Name: shift_assignments shift_assignments_shift_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.shift_assignments
    ADD CONSTRAINT shift_assignments_shift_id_foreign FOREIGN KEY (shift_id) REFERENCES public.employee_shifts(id) ON DELETE CASCADE;


--
-- Name: stock_adjustment_items stock_adjustment_items_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustment_items
    ADD CONSTRAINT stock_adjustment_items_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: stock_adjustment_items stock_adjustment_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustment_items
    ADD CONSTRAINT stock_adjustment_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_adjustment_items stock_adjustment_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustment_items
    ADD CONSTRAINT stock_adjustment_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: stock_adjustment_items stock_adjustment_items_stock_adjustment_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustment_items
    ADD CONSTRAINT stock_adjustment_items_stock_adjustment_id_foreign FOREIGN KEY (stock_adjustment_id) REFERENCES public.stock_adjustments(id) ON DELETE CASCADE;


--
-- Name: stock_adjustments stock_adjustments_approved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustments
    ADD CONSTRAINT stock_adjustments_approved_by_foreign FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: stock_adjustments stock_adjustments_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustments
    ADD CONSTRAINT stock_adjustments_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_adjustments stock_adjustments_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustments
    ADD CONSTRAINT stock_adjustments_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_adjustments stock_adjustments_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustments
    ADD CONSTRAINT stock_adjustments_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: stock_adjustments stock_adjustments_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_adjustments
    ADD CONSTRAINT stock_adjustments_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_batch_allocations stock_batch_allocations_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_batch_allocations
    ADD CONSTRAINT stock_batch_allocations_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE RESTRICT;


--
-- Name: stock_batch_allocations stock_batch_allocations_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_batch_allocations
    ADD CONSTRAINT stock_batch_allocations_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_batch_allocations stock_batch_allocations_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_batch_allocations
    ADD CONSTRAINT stock_batch_allocations_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_batch_allocations stock_batch_allocations_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_batch_allocations
    ADD CONSTRAINT stock_batch_allocations_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_count_schedules stock_count_schedules_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_count_schedules
    ADD CONSTRAINT stock_count_schedules_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_count_schedules stock_count_schedules_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_count_schedules
    ADD CONSTRAINT stock_count_schedules_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_count_schedules stock_count_schedules_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_count_schedules
    ADD CONSTRAINT stock_count_schedules_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_levels stock_levels_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT stock_levels_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: stock_levels stock_levels_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT stock_levels_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_levels stock_levels_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT stock_levels_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_levels stock_levels_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT stock_levels_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: stock_levels stock_levels_variant_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT stock_levels_variant_id_foreign FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;


--
-- Name: stock_levels stock_levels_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_levels
    ADD CONSTRAINT stock_levels_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_movements stock_movements_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: stock_movements stock_movements_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_movements stock_movements_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_movements stock_movements_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: stock_movements stock_movements_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: stock_movements stock_movements_variant_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_variant_id_foreign FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;


--
-- Name: stock_movements stock_movements_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_take_items stock_take_items_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items
    ADD CONSTRAINT stock_take_items_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: stock_take_items stock_take_items_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items
    ADD CONSTRAINT stock_take_items_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_take_items stock_take_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items
    ADD CONSTRAINT stock_take_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_take_items stock_take_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items
    ADD CONSTRAINT stock_take_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: stock_take_items stock_take_items_stock_take_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items
    ADD CONSTRAINT stock_take_items_stock_take_id_foreign FOREIGN KEY (stock_take_id) REFERENCES public.stock_takes(id) ON DELETE CASCADE;


--
-- Name: stock_take_items stock_take_items_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_take_items
    ADD CONSTRAINT stock_take_items_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_takes stock_takes_approved_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_takes
    ADD CONSTRAINT stock_takes_approved_by_foreign FOREIGN KEY (approved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: stock_takes stock_takes_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_takes
    ADD CONSTRAINT stock_takes_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_takes stock_takes_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_takes
    ADD CONSTRAINT stock_takes_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_takes stock_takes_started_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_takes
    ADD CONSTRAINT stock_takes_started_by_foreign FOREIGN KEY (started_by) REFERENCES public.users(id) ON DELETE RESTRICT;


--
-- Name: stock_takes stock_takes_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_takes
    ADD CONSTRAINT stock_takes_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_transfer_items stock_transfer_items_batch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_batch_id_foreign FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE SET NULL;


--
-- Name: stock_transfer_items stock_transfer_items_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_transfer_items stock_transfer_items_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE RESTRICT;


--
-- Name: stock_transfer_items stock_transfer_items_stock_transfer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfer_items
    ADD CONSTRAINT stock_transfer_items_stock_transfer_id_foreign FOREIGN KEY (stock_transfer_id) REFERENCES public.stock_transfers(id) ON DELETE CASCADE;


--
-- Name: stock_transfers stock_transfers_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: stock_transfers stock_transfers_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: stock_transfers stock_transfers_from_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_from_branch_id_foreign FOREIGN KEY (from_branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_transfers stock_transfers_from_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_from_warehouse_id_foreign FOREIGN KEY (from_warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: stock_transfers stock_transfers_received_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_received_by_foreign FOREIGN KEY (received_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: stock_transfers stock_transfers_to_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_to_branch_id_foreign FOREIGN KEY (to_branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: stock_transfers stock_transfers_to_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.stock_transfers
    ADD CONSTRAINT stock_transfers_to_warehouse_id_foreign FOREIGN KEY (to_warehouse_id) REFERENCES public.warehouses(id) ON DELETE RESTRICT;


--
-- Name: store_credit_transactions store_credit_transactions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credit_transactions
    ADD CONSTRAINT store_credit_transactions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: store_credit_transactions store_credit_transactions_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credit_transactions
    ADD CONSTRAINT store_credit_transactions_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: store_credit_transactions store_credit_transactions_store_credit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credit_transactions
    ADD CONSTRAINT store_credit_transactions_store_credit_id_foreign FOREIGN KEY (store_credit_id) REFERENCES public.store_credits(id) ON DELETE CASCADE;


--
-- Name: store_credits store_credits_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credits
    ADD CONSTRAINT store_credits_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: store_credits store_credits_customer_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credits
    ADD CONSTRAINT store_credits_customer_id_foreign FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE CASCADE;


--
-- Name: store_credits store_credits_issued_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.store_credits
    ADD CONSTRAINT store_credits_issued_by_foreign FOREIGN KEY (issued_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: supplier_ledger supplier_ledger_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_ledger
    ADD CONSTRAINT supplier_ledger_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: supplier_ledger supplier_ledger_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_ledger
    ADD CONSTRAINT supplier_ledger_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: supplier_ledger supplier_ledger_supplier_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_ledger
    ADD CONSTRAINT supplier_ledger_supplier_id_foreign FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE CASCADE;


--
-- Name: supplier_products supplier_products_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: supplier_products supplier_products_pack_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_pack_unit_id_foreign FOREIGN KEY (pack_unit_id) REFERENCES public.units(id) ON DELETE SET NULL;


--
-- Name: supplier_products supplier_products_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: supplier_products supplier_products_supplier_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_supplier_id_foreign FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE CASCADE;


--
-- Name: suppliers suppliers_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: suppliers suppliers_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: suppliers suppliers_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: system_logs system_logs_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.system_logs
    ADD CONSTRAINT system_logs_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;


--
-- Name: system_logs system_logs_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.system_logs
    ADD CONSTRAINT system_logs_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: taxes taxes_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.taxes
    ADD CONSTRAINT taxes_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: unit_conversions unit_conversions_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.unit_conversions
    ADD CONSTRAINT unit_conversions_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: unit_conversions unit_conversions_from_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.unit_conversions
    ADD CONSTRAINT unit_conversions_from_unit_id_foreign FOREIGN KEY (from_unit_id) REFERENCES public.units(id) ON DELETE RESTRICT;


--
-- Name: unit_conversions unit_conversions_product_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.unit_conversions
    ADD CONSTRAINT unit_conversions_product_id_foreign FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: unit_conversions unit_conversions_to_unit_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.unit_conversions
    ADD CONSTRAINT unit_conversions_to_unit_id_foreign FOREIGN KEY (to_unit_id) REFERENCES public.units(id) ON DELETE RESTRICT;


--
-- Name: units units_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.units
    ADD CONSTRAINT units_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: user_roles user_roles_role_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_foreign FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_foreign FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: users users_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- Name: users users_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: users users_created_by_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_created_by_foreign FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: warehouse_locations warehouse_locations_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouse_locations
    ADD CONSTRAINT warehouse_locations_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: warehouse_locations warehouse_locations_warehouse_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouse_locations
    ADD CONSTRAINT warehouse_locations_warehouse_id_foreign FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE CASCADE;


--
-- Name: warehouses warehouses_branch_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_branch_id_foreign FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- Name: warehouses warehouses_company_id_foreign; Type: FK CONSTRAINT; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_company_id_foreign FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE RESTRICT;


--
-- Name: audit_logs; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_logs audit_logs_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY audit_logs_company_isolation ON public.audit_logs USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: batches; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;

--
-- Name: batches batches_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY batches_company_isolation ON public.batches USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: branches; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

--
-- Name: branches branches_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY branches_company_isolation ON public.branches USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: brands; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;

--
-- Name: brands brands_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY brands_company_isolation ON public.brands USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: cash_register_sessions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.cash_register_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: cash_register_sessions cash_register_sessions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY cash_register_sessions_company_isolation ON public.cash_register_sessions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: cash_registers; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.cash_registers ENABLE ROW LEVEL SECURITY;

--
-- Name: cash_registers cash_registers_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY cash_registers_company_isolation ON public.cash_registers USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: categories; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

--
-- Name: categories categories_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY categories_company_isolation ON public.categories USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: customer_addresses; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_addresses customer_addresses_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY customer_addresses_company_isolation ON public.customer_addresses USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: customer_feedback; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.customer_feedback ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_feedback customer_feedback_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY customer_feedback_company_isolation ON public.customer_feedback USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: customer_ledger; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.customer_ledger ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_ledger customer_ledger_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY customer_ledger_company_isolation ON public.customer_ledger USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: customers; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

--
-- Name: customers customers_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY customers_company_isolation ON public.customers USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: dead_stock_reports; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.dead_stock_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: dead_stock_reports dead_stock_reports_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY dead_stock_reports_company_isolation ON public.dead_stock_reports USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: delivery_slots; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.delivery_slots ENABLE ROW LEVEL SECURITY;

--
-- Name: delivery_slots delivery_slots_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY delivery_slots_company_isolation ON public.delivery_slots USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: discounts; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.discounts ENABLE ROW LEVEL SECURITY;

--
-- Name: discounts discounts_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY discounts_company_isolation ON public.discounts USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: employee_commissions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.employee_commissions ENABLE ROW LEVEL SECURITY;

--
-- Name: employee_commissions employee_commissions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY employee_commissions_company_isolation ON public.employee_commissions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: employee_shifts; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.employee_shifts ENABLE ROW LEVEL SECURITY;

--
-- Name: employee_shifts employee_shifts_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY employee_shifts_company_isolation ON public.employee_shifts USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: employees; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

--
-- Name: employees employees_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY employees_company_isolation ON public.employees USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: expense_categories; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: expense_categories expense_categories_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY expense_categories_company_isolation ON public.expense_categories USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: expenses; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

--
-- Name: expenses expenses_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY expenses_company_isolation ON public.expenses USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: gift_card_transactions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.gift_card_transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: gift_card_transactions gift_card_transactions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY gift_card_transactions_company_isolation ON public.gift_card_transactions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: gift_cards; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.gift_cards ENABLE ROW LEVEL SECURITY;

--
-- Name: gift_cards gift_cards_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY gift_cards_company_isolation ON public.gift_cards USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: home_deliveries; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.home_deliveries ENABLE ROW LEVEL SECURITY;

--
-- Name: home_deliveries home_deliveries_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY home_deliveries_company_isolation ON public.home_deliveries USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: kitchen_orders; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.kitchen_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: kitchen_orders kitchen_orders_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY kitchen_orders_company_isolation ON public.kitchen_orders USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: loyalty_transactions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: loyalty_transactions loyalty_transactions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY loyalty_transactions_company_isolation ON public.loyalty_transactions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: manufacturers; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.manufacturers ENABLE ROW LEVEL SECURITY;

--
-- Name: manufacturers manufacturers_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY manufacturers_company_isolation ON public.manufacturers USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: notification_log; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_log notification_log_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY notification_log_company_isolation ON public.notification_log USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: payment_allocations; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_allocations payment_allocations_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY payment_allocations_company_isolation ON public.payment_allocations USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: pre_order_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.pre_order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: pre_order_items pre_order_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY pre_order_items_company_isolation ON public.pre_order_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: pre_orders; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.pre_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: pre_orders pre_orders_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY pre_orders_company_isolation ON public.pre_orders USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: price_change_history; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.price_change_history ENABLE ROW LEVEL SECURITY;

--
-- Name: price_change_history price_change_history_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY price_change_history_company_isolation ON public.price_change_history USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: product_locations; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.product_locations ENABLE ROW LEVEL SECURITY;

--
-- Name: product_locations product_locations_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY product_locations_company_isolation ON public.product_locations USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: products products_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY products_company_isolation ON public.products USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: promotions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

--
-- Name: promotions promotions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY promotions_company_isolation ON public.promotions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchase_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_items purchase_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchase_items_company_isolation ON public.purchase_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchase_order_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_order_items purchase_order_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchase_order_items_company_isolation ON public.purchase_order_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchase_orders; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_orders purchase_orders_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchase_orders_company_isolation ON public.purchase_orders USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchase_receiving_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchase_receiving_items ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_receiving_items purchase_receiving_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchase_receiving_items_company_isolation ON public.purchase_receiving_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchase_receivings; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchase_receivings ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_receivings purchase_receivings_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchase_receivings_company_isolation ON public.purchase_receivings USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchase_return_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchase_return_items ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_return_items purchase_return_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchase_return_items_company_isolation ON public.purchase_return_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchase_returns; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchase_returns ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_returns purchase_returns_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchase_returns_company_isolation ON public.purchase_returns USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: purchases; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;

--
-- Name: purchases purchases_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY purchases_company_isolation ON public.purchases USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: quotation_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;

--
-- Name: quotation_items quotation_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY quotation_items_company_isolation ON public.quotation_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: quotations; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;

--
-- Name: quotations quotations_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY quotations_company_isolation ON public.quotations USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: receipt_templates; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.receipt_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: receipt_templates receipt_templates_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY receipt_templates_company_isolation ON public.receipt_templates USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: register_transactions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.register_transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: register_transactions register_transactions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY register_transactions_company_isolation ON public.register_transactions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: return_reasons; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.return_reasons ENABLE ROW LEVEL SECURITY;

--
-- Name: return_reasons return_reasons_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY return_reasons_company_isolation ON public.return_reasons USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: sale_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;

--
-- Name: sale_items sale_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY sale_items_company_isolation ON public.sale_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: sales; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

--
-- Name: sales sales_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY sales_company_isolation ON public.sales USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: sales_return_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.sales_return_items ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_return_items sales_return_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY sales_return_items_company_isolation ON public.sales_return_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: sales_returns; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.sales_returns ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_returns sales_returns_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY sales_returns_company_isolation ON public.sales_returns USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: shift_assignments; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.shift_assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: shift_assignments shift_assignments_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY shift_assignments_company_isolation ON public.shift_assignments USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_adjustment_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_adjustment_items ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_adjustment_items stock_adjustment_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_adjustment_items_company_isolation ON public.stock_adjustment_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_adjustments; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_adjustments ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_adjustments stock_adjustments_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_adjustments_company_isolation ON public.stock_adjustments USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_count_schedules; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_count_schedules ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_count_schedules stock_count_schedules_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_count_schedules_company_isolation ON public.stock_count_schedules USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_levels; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_levels ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_levels stock_levels_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_levels_company_isolation ON public.stock_levels USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_movements; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_movements stock_movements_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_movements_company_isolation ON public.stock_movements USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_take_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_take_items ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_take_items stock_take_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_take_items_company_isolation ON public.stock_take_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_takes; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_takes ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_takes stock_takes_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_takes_company_isolation ON public.stock_takes USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_transfer_items; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_transfer_items ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_transfer_items stock_transfer_items_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_transfer_items_company_isolation ON public.stock_transfer_items USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: stock_transfers; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;

--
-- Name: stock_transfers stock_transfers_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY stock_transfers_company_isolation ON public.stock_transfers USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: store_credit_transactions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.store_credit_transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: store_credit_transactions store_credit_transactions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY store_credit_transactions_company_isolation ON public.store_credit_transactions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: store_credits; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.store_credits ENABLE ROW LEVEL SECURITY;

--
-- Name: store_credits store_credits_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY store_credits_company_isolation ON public.store_credits USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: supplier_ledger; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.supplier_ledger ENABLE ROW LEVEL SECURITY;

--
-- Name: supplier_ledger supplier_ledger_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY supplier_ledger_company_isolation ON public.supplier_ledger USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: supplier_products; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;

--
-- Name: supplier_products supplier_products_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY supplier_products_company_isolation ON public.supplier_products USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: suppliers; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

--
-- Name: suppliers suppliers_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY suppliers_company_isolation ON public.suppliers USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: system_logs; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: system_logs system_logs_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY system_logs_company_isolation ON public.system_logs USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: taxes; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.taxes ENABLE ROW LEVEL SECURITY;

--
-- Name: taxes taxes_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY taxes_company_isolation ON public.taxes USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: unit_conversions; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.unit_conversions ENABLE ROW LEVEL SECURITY;

--
-- Name: unit_conversions unit_conversions_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY unit_conversions_company_isolation ON public.unit_conversions USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: units; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;

--
-- Name: units units_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY units_company_isolation ON public.units USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- Name: users users_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY users_company_isolation ON public.users USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: warehouse_locations; Type: ROW SECURITY; Schema: public; Owner: md.mostafijurrahman
--

ALTER TABLE public.warehouse_locations ENABLE ROW LEVEL SECURITY;

--
-- Name: warehouse_locations warehouse_locations_company_isolation; Type: POLICY; Schema: public; Owner: md.mostafijurrahman
--

CREATE POLICY warehouse_locations_company_isolation ON public.warehouse_locations USING ((company_id = (NULLIF(current_setting('app.current_company_id'::text, true), ''::text))::bigint));


--
-- Name: mv_customer_lifetime_value; Type: MATERIALIZED VIEW DATA; Schema: public; Owner: md.mostafijurrahman
--

REFRESH MATERIALIZED VIEW public.mv_customer_lifetime_value;


--
-- Name: mv_daily_sales_summary; Type: MATERIALIZED VIEW DATA; Schema: public; Owner: md.mostafijurrahman
--

REFRESH MATERIALIZED VIEW public.mv_daily_sales_summary;


--
-- Name: mv_expiry_alerts; Type: MATERIALIZED VIEW DATA; Schema: public; Owner: md.mostafijurrahman
--

REFRESH MATERIALIZED VIEW public.mv_expiry_alerts;


--
-- Name: mv_product_performance; Type: MATERIALIZED VIEW DATA; Schema: public; Owner: md.mostafijurrahman
--

REFRESH MATERIALIZED VIEW public.mv_product_performance;


--
-- Name: mv_stock_health; Type: MATERIALIZED VIEW DATA; Schema: public; Owner: md.mostafijurrahman
--

REFRESH MATERIALIZED VIEW public.mv_stock_health;


--
-- PostgreSQL database dump complete
--

\unrestrict lkZBlC0aTjthBhrY5I9ZJTn1iKAeOCCP2JOGEbhqDern3mvxDclsRb5VzWLsUWG
