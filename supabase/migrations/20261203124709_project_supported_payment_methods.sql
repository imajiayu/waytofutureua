-- Per-project donation payment methods.
--
-- Values are the donor-facing options in lib/payment-method.ts (PAYMENT_METHODS),
-- NOT the gateway labels stored in donations.payment_method.
-- Existing projects get all three, so behaviour is unchanged until an admin edits.

BEGIN;

-- cardinality() rather than array_length(): the latter returns NULL for '{}',
-- and a NULL CHECK result passes, which would let an empty list through.
ALTER TABLE public.projects
  ADD COLUMN supported_payment_methods text[] NOT NULL
    DEFAULT ARRAY['card', 'wechatAlipay', 'crypto']::text[],
  ADD CONSTRAINT valid_supported_payment_methods CHECK (
    cardinality(supported_payment_methods) >= 1
    AND supported_payment_methods <@ ARRAY['card', 'wechatAlipay', 'crypto']::text[]
  );

COMMENT ON COLUMN public.projects.supported_payment_methods IS
'Payment methods donors can choose for this project: card, wechatAlipay, crypto. At least one is required.';

-- Expose the column to the public site. CREATE OR REPLACE VIEW can only append
-- columns, so it goes last; everything else matches
-- 20260505000000_drop_legacy_project_text_columns.sql. Owner and grants are kept.
CREATE OR REPLACE VIEW public.project_stats AS
SELECT p.id,
    p.project_name_i18n,
    p.location_i18n,
    p.status,
    p.target_units,
    p.current_units,
    p.unit_name_i18n,
    p.unit_price,
    p.start_date,
    p.end_date,
    p.is_long_term,
    p.aggregate_donations,
    COALESCE(sum(
        CASE
            WHEN d.donation_status::text = ANY (ARRAY['paid'::character varying, 'confirmed'::character varying, 'delivering'::character varying, 'completed'::character varying]::text[])
            THEN d.amount
            ELSE 0::numeric
        END), 0::numeric) AS total_raised,
    count(DISTINCT
        CASE
            WHEN d.donation_status::text = ANY (ARRAY['paid'::character varying, 'confirmed'::character varying, 'delivering'::character varying, 'completed'::character varying]::text[])
            THEN d.order_reference
            ELSE NULL::character varying
        END) AS donation_count,
    p.supported_payment_methods
FROM public.projects p
LEFT JOIN public.donations d ON p.id = d.project_id
GROUP BY p.id;

COMMIT;
