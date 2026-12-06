-- ============================================================================
-- 捐赠写入链路加固（2026-12-06 全链路审计）
-- ============================================================================
--
-- 审计在生产上确认的问题（不落库探测，均可用公开的 anon key 复现）：
--
--   1. RLS 策略 "Allow anonymous insert pending donations" 只校验状态与格式，
--      donor_email / donation_public_id / order_reference / project_id / id 全由插入方指定：
--      - 插一条「受害人邮箱 + 自造编号」的 pending 行，就能通过
--        get_donations_by_email_verified 拿到对方全部捐赠，再凭真实编号发起退款；
--      - 往自己的订单号里塞高额 pending 行，支付 webhook 按订单号整单改 paid，筹款额被虚增；
--      - 自定 id 占住序列前方，之后所有正常下单都撞主键。
--   2. order_donations_secure 以 owner 身份执行且无行过滤，anon 可整表读出全部原始 order_reference。
--   3. generate_donation_public_id 是 SECURITY INVOKER，由 anon 调用时读不到 donations，查重形同虚设。
--   4. donation_status 可为 NULL（默认值还是 'paid'），状态触发器用 != 比较，NULL 能绕过白名单；
--      service_role 的状态转换在数据库层完全不受约束。
--   5. 删除项目会级联删除其全部捐赠；删除捐赠会连带删除状态历史，事后无从察觉。
--
-- 修复后的写入模型：
--   - 线上 pending 行只由服务端（service_role，Server Action 完成全部校验后）写入；
--   - 线下录入仍走 admin 的 authenticated 会话 + "Admins can insert offline donations" 策略；
--   - 追踪页的邮箱校验 RPC 只给 service_role，由 Server Action 限流后调用，
--     且「用来证明身份的那笔捐赠」必须是真实到账过的状态。
--
-- 配套代码改动（必须先于本迁移上线，否则线上下单会失败）：
--   app/actions/donation/_shared.ts  —— pending 行改用 service_role 写入
--   app/actions/track-donation.ts     —— 校验 RPC 改用 service_role
--   app/api/donations/order/[orderReference]/route.ts —— 改调 get_order_donations()
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. 前台角色不再直接写 donations
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Allow anonymous insert pending donations" ON public.donations;

-- anon 不需要对表的任何直接权限：公开读取走 owner 视图 / SECURITY DEFINER 函数。
REVOKE ALL ON TABLE public.donations FROM PUBLIC, anon;
-- authenticated 保留 SELECT / INSERT / UPDATE，只有 admin 策略能命中
-- （查看全部、线下录入、状态推进）。DELETE / TRUNCATE 等一律收回。
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.donations FROM authenticated;

REVOKE ALL ON SEQUENCE public.donations_id_seq FROM PUBLIC, anon;

-- 状态历史只由 SECURITY DEFINER 触发器写入；客户端角色最多需要读（admin 策略）。
REVOKE ALL ON TABLE public.donation_status_history FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.donation_status_history FROM authenticated;

-- 默认值曾是 'paid'：任何漏写状态的插入都会直接计入筹款额。
ALTER TABLE public.donations ALTER COLUMN donation_status SET DEFAULT 'pending';
ALTER TABLE public.donations ALTER COLUMN donation_status SET NOT NULL;
ALTER TABLE public.donations ALTER COLUMN order_reference SET NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. generate_donation_public_id：只给服务端和 admin
-- ----------------------------------------------------------------------------
-- 函数保持 SECURITY INVOKER：调用方是 service_role（绕过 RLS）或 admin（有 SELECT 策略），
-- 两者都能看到全部已有编号，查重恢复有效。anon 不再需要它。

REVOKE EXECUTE ON FUNCTION public.generate_donation_public_id(bigint) FROM PUBLIC, anon;

-- ----------------------------------------------------------------------------
-- 3. 追踪页校验 RPC：证明身份的那笔捐赠必须真实到账过；只给 service_role
-- ----------------------------------------------------------------------------
-- 只要求「邮箱 + 编号」匹配时，pending / 失败的行谁都造得出来（任何人都能用别人的邮箱下单，
-- 等它过期即可）。收紧到到账过的状态后，冒用者至少得真付一笔钱；退款另需邮件确认（见
-- app/actions/track-donation.ts）。返回结构与 20260802000000 版本逐字相同。

CREATE OR REPLACE FUNCTION public.get_donations_by_email_verified(p_email text, p_donation_id text)
RETURNS TABLE(
  id bigint,
  donation_public_id character varying,
  order_reference character varying,
  project_id bigint,
  donor_email character varying,
  amount numeric,
  currency character varying,
  donation_status character varying,
  payment_method character varying,
  donated_at timestamp with time zone,
  updated_at timestamp with time zone,
  project_name_i18n jsonb,
  location_i18n jsonb,
  unit_name_i18n jsonb,
  aggregate_donations boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Step 1: the donation ID must belong to the email AND money must actually have arrived for it
  IF NOT EXISTS (
    SELECT 1
    FROM donations verify
    WHERE verify.donation_public_id = p_donation_id
      AND LOWER(verify.donor_email) = LOWER(p_email)
      AND verify.donation_status IN (
        'paid', 'confirmed', 'delivering', 'completed',
        'refunding', 'refund_processing', 'refunded'
      )
  ) THEN
    RETURN;
  END IF;

  -- Step 2: Return all donations for this email
  RETURN QUERY
  SELECT
    d.id,
    d.donation_public_id,
    d.order_reference,
    d.project_id,
    d.donor_email,
    d.amount,
    d.currency,
    d.donation_status,
    d.payment_method,
    d.donated_at,
    d.updated_at,
    p.project_name_i18n,
    p.location_i18n,
    p.unit_name_i18n,
    p.aggregate_donations
  FROM donations d
  INNER JOIN projects p ON d.project_id = p.id
  WHERE LOWER(d.donor_email) = LOWER(p_email)
  ORDER BY d.donated_at DESC;
END;
$function$;

ALTER FUNCTION public.get_donations_by_email_verified(text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_donations_by_email_verified(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_donations_by_email_verified(text, text) TO service_role;

COMMENT ON FUNCTION public.get_donations_by_email_verified(text, text) IS 'Retrieves all donations for an email address after verifying ownership:
the given donation ID must belong to the email and be in a money-received status.
service_role only: called from rate-limited Server Actions (app/actions/track-donation.ts).';

-- ----------------------------------------------------------------------------
-- 4. 按订单查询：视图不再对外，改为必须给出订单号的函数
-- ----------------------------------------------------------------------------

REVOKE ALL ON TABLE public.order_donations_secure FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_order_donations(p_order_reference text)
RETURNS SETOF public.order_donations_secure
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT *
  FROM public.order_donations_secure o
  WHERE p_order_reference IS NOT NULL
    AND length(p_order_reference) BETWEEN 1 AND 255
    AND o.order_reference = p_order_reference
  ORDER BY o.id;
$function$;

ALTER FUNCTION public.get_order_donations(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_order_donations(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_order_donations(text) TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.get_order_donations(text) IS 'Donations of one order (obfuscated email, no donor name), exact order_reference match only.
Replaces direct SELECT on order_donations_secure, which let anyone list every order reference.';

-- ----------------------------------------------------------------------------
-- 5. 不可变字段 + 状态转换白名单（NULL 安全，service_role 也受约束）
-- ----------------------------------------------------------------------------
-- 调用方分三类：
--   - admin（auth.uid() 非空）：paid→confirmed→delivering→completed，以及人工退款后 refunding→refunded
--   - service_role（webhook / 退款 Server Action）：只允许代码里真实存在的转换，见下方白名单
--   - 其他（postgres：pg_cron 过期清理、SECURITY DEFINER 函数、SQL 编辑器人工修正）：不限制
-- 白名单与 lib/donation-status.ts 中的 webhook 源状态、退款流程一一对应，改一处要同步另一处。

CREATE OR REPLACE FUNCTION public.prevent_donation_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_from text := OLD.donation_status;
  v_to   text := NEW.donation_status;
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Cannot modify donation id';
  END IF;
  IF NEW.donation_public_id IS DISTINCT FROM OLD.donation_public_id THEN
    RAISE EXCEPTION 'Cannot modify donation_public_id';
  END IF;
  IF NEW.project_id IS DISTINCT FROM OLD.project_id THEN
    RAISE EXCEPTION 'Cannot modify project_id';
  END IF;
  IF NEW.donor_name IS DISTINCT FROM OLD.donor_name THEN
    RAISE EXCEPTION 'Cannot modify donor_name';
  END IF;
  IF NEW.donor_email IS DISTINCT FROM OLD.donor_email THEN
    RAISE EXCEPTION 'Cannot modify donor_email';
  END IF;
  IF NEW.amount IS DISTINCT FROM OLD.amount THEN
    RAISE EXCEPTION 'Cannot modify amount';
  END IF;
  IF NEW.currency IS DISTINCT FROM OLD.currency THEN
    RAISE EXCEPTION 'Cannot modify currency';
  END IF;
  IF NEW.order_reference IS DISTINCT FROM OLD.order_reference THEN
    RAISE EXCEPTION 'Cannot modify order_reference';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify created_at';
  END IF;

  IF v_from IS DISTINCT FROM v_to THEN
    IF auth.uid() IS NOT NULL THEN
      IF NOT (
        (v_from = 'paid'       AND v_to = 'confirmed') OR
        (v_from = 'confirmed'  AND v_to = 'delivering') OR
        (v_from = 'delivering' AND v_to = 'completed') OR
        (v_from = 'refunding'  AND v_to = 'refunded')
      ) THEN
        RAISE EXCEPTION 'Invalid status transition: % → %. Admins can only update: paid→confirmed, confirmed→delivering, delivering→completed, refunding→refunded.',
          v_from, v_to;
      END IF;
    ELSIF current_user = 'service_role' THEN
      IF NOT (
        -- 支付回调：支付前 / 处理中之间流转，或落到终态
        (v_from IN ('pending', 'widget_load_failed', 'processing', 'fraud_check')
          AND v_to IN ('widget_load_failed', 'processing', 'fraud_check', 'paid', 'expired', 'declined', 'failed'))
        -- 失败后到账（换卡重试、加密货币补足、过期后才付款）
        OR (v_from IN ('expired', 'declined', 'failed') AND v_to = 'paid')
        -- 退款：申请锁定 / 回调 / 同步退款结果
        OR (v_from IN ('paid', 'confirmed', 'delivering')
          AND v_to IN ('refunding', 'refund_processing', 'refunded'))
        -- 退款中：出结果，或网关明确拒绝后回到原状态
        OR (v_from = 'refunding'
          AND v_to IN ('refund_processing', 'refunded', 'paid', 'confirmed', 'delivering'))
        OR (v_from = 'refund_processing' AND v_to = 'refunded')
      ) THEN
        RAISE EXCEPTION 'Invalid status transition for service role: % → %', v_from, v_to;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.prevent_donation_immutable_fields() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.prevent_donation_immutable_fields() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.prevent_donation_immutable_fields() IS 'Protects immutable donation fields (NULL-safe) and enforces status transitions:
- admin (auth.uid() set): paid→confirmed→delivering→completed, refunding→refunded
- service_role (webhooks, refund actions): only the transitions those code paths perform
- other roles (postgres: pg_cron, SECURITY DEFINER functions, manual SQL): unrestricted';

-- ----------------------------------------------------------------------------
-- 6. 删除项目不再级联删除捐赠
-- ----------------------------------------------------------------------------

ALTER TABLE public.donations DROP CONSTRAINT fk_project;
ALTER TABLE public.donations
  ADD CONSTRAINT fk_project FOREIGN KEY (project_id)
  REFERENCES public.projects(id) ON DELETE RESTRICT;

-- ----------------------------------------------------------------------------
-- 7. 删除捐赠留痕
-- ----------------------------------------------------------------------------
-- 线下录错的处理方式是「删掉重录」，状态历史随之级联删除；没有这张表就无法发现被删的行。
-- BEFORE DELETE 时历史还在，一并快照。

CREATE TABLE IF NOT EXISTS public.donation_deletions (
  id bigserial PRIMARY KEY,
  donation_id bigint NOT NULL,
  donation jsonb NOT NULL,
  status_history jsonb,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  deleted_by text NOT NULL
);

ALTER TABLE public.donation_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.donation_deletions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.donation_deletions_id_seq FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.donation_deletions IS 'Audit snapshot of every deleted donation row and its status history. No client access.';

CREATE OR REPLACE FUNCTION public.log_donation_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.donation_deletions (donation_id, donation, status_history, deleted_by)
  VALUES (
    OLD.id,
    to_jsonb(OLD),
    (SELECT jsonb_agg(to_jsonb(h) ORDER BY h.changed_at)
       FROM public.donation_status_history h
      WHERE h.donation_id = OLD.id),
    -- SECURITY DEFINER 下 current_user 恒为 postgres；PostgREST 用 SET ROLE 切换的角色留在 'role' 里
    coalesce(nullif(current_setting('role', true), 'none'), session_user::text)
  );
  RETURN OLD;
END;
$function$;

ALTER FUNCTION public.log_donation_deletion() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.log_donation_deletion() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS log_donation_deletion_trigger ON public.donations;
CREATE TRIGGER log_donation_deletion_trigger
  BEFORE DELETE ON public.donations
  FOR EACH ROW EXECUTE FUNCTION public.log_donation_deletion();

-- ----------------------------------------------------------------------------
-- 8. 自检：任何一项不满足就让迁移失败
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'donations'
      AND (roles @> ARRAY['anon']::name[] OR roles @> ARRAY['public']::name[])
  ) THEN
    RAISE EXCEPTION 'donations still has a policy for anon/public';
  END IF;

  IF has_table_privilege('anon', 'public.donations', 'INSERT')
     OR has_table_privilege('anon', 'public.donations', 'UPDATE')
     OR has_table_privilege('anon', 'public.donations', 'DELETE')
     OR has_table_privilege('anon', 'public.donations', 'SELECT') THEN
    RAISE EXCEPTION 'anon still has privileges on donations';
  END IF;

  IF has_table_privilege('anon', 'public.order_donations_secure', 'SELECT')
     OR has_table_privilege('authenticated', 'public.order_donations_secure', 'SELECT') THEN
    RAISE EXCEPTION 'order_donations_secure is still directly readable';
  END IF;

  IF has_function_privilege('anon', 'public.get_donations_by_email_verified(text, text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.get_donations_by_email_verified(text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'get_donations_by_email_verified is still callable by client roles';
  END IF;

  IF has_function_privilege('anon', 'public.generate_donation_public_id(bigint)', 'EXECUTE') THEN
    RAISE EXCEPTION 'generate_donation_public_id is still callable by anon';
  END IF;

  IF has_table_privilege('anon', 'public.donation_deletions', 'SELECT')
     OR has_table_privilege('authenticated', 'public.donation_deletions', 'SELECT') THEN
    RAISE EXCEPTION 'donation_deletions is readable by client roles';
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
