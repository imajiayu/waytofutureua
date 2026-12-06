-- ============================================================================
-- 修复：支付组件加载失败时无法把捐赠标记为 widget_load_failed
-- ============================================================================
-- 生成日期：2026-12-06
--
-- 问题：markDonationWidgetFailed() 用 anon 客户端执行
--   UPDATE donations SET donation_status = 'widget_load_failed'
--   WHERE order_reference = ? AND donation_status = 'pending'
-- 依赖 RLS 策略 "Allow anonymous update pending to widget_load_failed"。
-- 但 20260331000000 为修复 PII 泄露删除了 anon 对 donations 的 SELECT 策略；
-- Postgres 中带 WHERE 的 UPDATE 还要求行能通过 SELECT 策略，于是该更新静默命中 0 行
-- （PostgREST 仍返回 204）。生产数据印证：widget_load_failed 记录全部早于 2026-03-31。
--
-- 修复：改为 SECURITY DEFINER 函数，语义与原策略一致——只能把指定订单下 pending 的捐赠
-- 改成 widget_load_failed，不能改其它状态、不能改其它字段、不返回任何行数据（不重新暴露 PII）。
-- 原 anon UPDATE 策略已无用（且是今后误用的入口），一并删除。
--
-- 不影响支付恢复：WayForPay 支付 webhook 的可更新源状态包含 widget_load_failed
-- （lib/donation-status.ts PAYMENT_WEBHOOK_SOURCE_STATUSES），之后真实付款仍会被记为 paid。
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.mark_donation_widget_failed(p_order_reference text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF p_order_reference IS NULL OR length(p_order_reference) NOT BETWEEN 1 AND 255 THEN
    RETURN 0;
  END IF;

  UPDATE donations
     SET donation_status = 'widget_load_failed'
   WHERE order_reference = p_order_reference
     AND donation_status = 'pending';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

ALTER FUNCTION public.mark_donation_widget_failed(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.mark_donation_widget_failed(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_donation_widget_failed(text)
  TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.mark_donation_widget_failed(text) IS
'Marks the pending donations of one order as widget_load_failed (payment widget failed to load).
Returns the number of rows updated. Replaces the anon UPDATE policy, which stopped matching rows
once anon lost SELECT on donations (20260331000000).';

DROP POLICY IF EXISTS "Allow anonymous update pending to widget_load_failed" ON public.donations;

COMMIT;

-- 新函数需进入 PostgREST schema cache 才能经 /rpc 调用；DDL 事件触发器通常会自动刷新，这里显式兜底
NOTIFY pgrst, 'reload schema';
