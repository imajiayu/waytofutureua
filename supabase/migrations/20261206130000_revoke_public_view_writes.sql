-- ============================================================================
-- 安全修复：收回公开视图对 anon / authenticated 的写权限
-- ============================================================================
-- 生成日期：2026-12-06
--
-- 问题：Supabase 的默认权限会把 public 下新建视图的 ALL（含 INSERT / UPDATE / DELETE）
-- 授给 anon 和 authenticated，此前的迁移从未收回。其中：
--   - public_project_donations（单表 donations）
--   - market_orders_public（单表 market_orders）
-- 是 Postgres 可自动更新的视图，且以 owner（postgres）身份执行（security_invoker = false），
-- 写操作会绕过底层表的 RLS 直接落到表上。本地按迁移重建的库上实测：仅凭 anon key，
-- 经 REST 即可修改捐赠状态（paid → completed）、删除捐赠行；market_orders_public 同样接受匿名 UPDATE。
--
-- order_donations_secure（多表 JOIN）和 project_stats（聚合）不可自动更新，目前写不进去，
-- 但同样持有多余的 ALL，一并收回，避免以后改成单表视图时重新暴露。
--
-- 影响面：应用代码对这四个视图只有 SELECT（项目页捐赠列表、支付成功页、项目进度、义卖购买记录）；
-- 所有写操作（建单、支付回调、退款、后台推进、线下录入）都直接写 donations / market_orders 表，
-- 不经过视图，不受本迁移影响。service_role 的权限不动。
--
-- 约定：今后新建视图一律先 REVOKE ALL ... FROM PUBLIC, anon, authenticated，再只 GRANT SELECT。
-- 末尾的检查块会在任何 public 视图仍对 anon / authenticated 开放写权限时让迁移失败。
-- ============================================================================

BEGIN;

REVOKE ALL ON TABLE public.public_project_donations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_project_donations TO anon, authenticated;

REVOKE ALL ON TABLE public.market_orders_public FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.market_orders_public TO anon, authenticated;

REVOKE ALL ON TABLE public.order_donations_secure FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.order_donations_secure TO anon, authenticated;

REVOKE ALL ON TABLE public.project_stats FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.project_stats TO anon, authenticated;

-- 兜底检查：public schema 下任何视图都不应再对 anon / authenticated 开放写权限
DO $$
DECLARE
  v_offenders text;
BEGIN
  SELECT string_agg(DISTINCT format('%s (%s: %s)', c.relname, r.rolname, p.privilege_type), ', ')
  INTO v_offenders
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(rolname)
  CROSS JOIN (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) AS p(privilege_type)
  WHERE n.nspname = 'public'
    AND c.relkind IN ('v', 'm')
    AND has_table_privilege(r.rolname, c.oid, p.privilege_type);

  IF v_offenders IS NOT NULL THEN
    RAISE EXCEPTION 'Public views still writable by client roles: %', v_offenders;
  END IF;
END
$$;

COMMIT;
