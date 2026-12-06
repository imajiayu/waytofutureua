-- ============================================================================
-- 捐赠者评论（全站评论墙）
-- ============================================================================
-- 生成日期：2026-12-06
-- 设计文档：docs/superpowers/specs/2026-12-06-donor-comments-design.md
--
-- 身份校验：只核对「邮箱 + 捐赠编号」且该捐赠已支付成功（paid / confirmed /
-- delivering / completed）。不发验证码，评论者不会成为 Supabase auth 用户。
--
-- 写入：仅经 SECURITY DEFINER 函数 submit_donor_comment()，anon 对表无任何直接权限。
-- 公开读取：仅经视图 public_donor_comments（不含任何邮箱字段、不含捐赠编号）。
-- 管理：admin（is_admin()）可读全部、仅可改 is_hidden / is_featured、可删除。
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. 表
-- ----------------------------------------------------------------------------

CREATE TABLE public.donor_comments (
  id BIGSERIAL PRIMARY KEY,
  -- 规范化后的邮箱（lower + trim），只在后台可见
  donor_email TEXT NOT NULL CHECK (length(donor_email) BETWEEN 3 AND 255),
  -- 发评论时用于校验的那笔捐赠；捐赠被删除时保留评论
  verified_donation_id BIGINT REFERENCES public.donations(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 50),
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 1000),
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.donor_comments IS
'Site-wide donor comments. Written only via submit_donor_comment() (email + paid donation_public_id).
Public reads go through public_donor_comments (no email). Admin moderates is_hidden / is_featured.';

CREATE INDEX idx_donor_comments_visible_created
  ON public.donor_comments (created_at DESC)
  WHERE NOT is_hidden;

CREATE INDEX idx_donor_comments_email_created
  ON public.donor_comments (donor_email, created_at DESC);

-- 视图按 lower(donor_email) 实时聚合捐赠项目；现有 idx_donations_email 是原值索引，覆盖不到
CREATE INDEX IF NOT EXISTS idx_donations_lower_email
  ON public.donations (lower(donor_email));

CREATE TRIGGER update_donor_comments_updated_at
  BEFORE UPDATE ON public.donor_comments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 2. 权限 + RLS
-- ----------------------------------------------------------------------------
-- Supabase 的默认权限会把新表 ALL 授给 anon / authenticated，这里显式收回。
-- anon：无任何权限（写入只能走函数，读取只能走视图）。
-- authenticated：只为 admin 保留 SELECT / DELETE + 两列 UPDATE，再由 RLS 限定 is_admin()。
-- （义卖买家也是 authenticated，但过不了 is_admin()。）

ALTER TABLE public.donor_comments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.donor_comments FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON TABLE public.donor_comments TO authenticated;
GRANT UPDATE (is_hidden, is_featured) ON TABLE public.donor_comments TO authenticated;
GRANT ALL ON TABLE public.donor_comments TO service_role;
REVOKE ALL ON SEQUENCE public.donor_comments_id_seq FROM PUBLIC, anon, authenticated;

CREATE POLICY "Admins can view all donor comments"
  ON public.donor_comments
  FOR SELECT
  TO authenticated
  USING (is_admin());

CREATE POLICY "Admins can moderate donor comments"
  ON public.donor_comments
  FOR UPDATE
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "Admins can delete donor comments"
  ON public.donor_comments
  FOR DELETE
  TO authenticated
  USING (is_admin());

-- ----------------------------------------------------------------------------
-- 3. 提交函数
-- ----------------------------------------------------------------------------
-- 失败时 RAISE EXCEPTION，message 即错误码（Server Action 据此映射文案）：
--   invalid_input        名字 / 内容为空或超长
--   verification_failed  邮箱错、编号错、捐赠未支付成功——统一一个错误，防枚举
--   daily_limit          同一邮箱 24 小时内已发 3 条

CREATE OR REPLACE FUNCTION public.submit_donor_comment(
  p_email text,
  p_donation_public_id text,
  p_display_name text,
  p_content text
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_public_id text := trim(coalesce(p_donation_public_id, ''));
  v_name text := trim(coalesce(p_display_name, ''));
  v_content text := trim(coalesce(p_content, ''));
  v_donation_id bigint;
  v_recent_count integer;
  v_comment_id bigint;
BEGIN
  IF length(v_name) NOT BETWEEN 1 AND 50
     OR length(v_content) NOT BETWEEN 1 AND 1000
     OR length(v_email) NOT BETWEEN 3 AND 255
     OR v_public_id = '' THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;

  SELECT d.id INTO v_donation_id
  FROM donations d
  WHERE d.donation_public_id = v_public_id
    AND lower(d.donor_email) = v_email
    AND d.donation_status IN ('paid', 'confirmed', 'delivering', 'completed')
  LIMIT 1;

  IF v_donation_id IS NULL THEN
    RAISE EXCEPTION 'verification_failed';
  END IF;

  -- 同一邮箱串行化，避免并发提交绕过每日上限
  PERFORM pg_advisory_xact_lock(hashtext('donor_comments:' || v_email));

  SELECT count(*) INTO v_recent_count
  FROM donor_comments c
  WHERE c.donor_email = v_email
    AND c.created_at > now() - interval '24 hours';

  IF v_recent_count >= 3 THEN
    RAISE EXCEPTION 'daily_limit';
  END IF;

  INSERT INTO donor_comments (donor_email, verified_donation_id, display_name, content)
  VALUES (v_email, v_donation_id, v_name, v_content)
  RETURNING id INTO v_comment_id;

  RETURN v_comment_id;
END;
$function$;

ALTER FUNCTION public.submit_donor_comment(text, text, text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.submit_donor_comment(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_donor_comment(text, text, text, text)
  TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.submit_donor_comment(text, text, text, text) IS
'Posts a donor comment after verifying email + donation_public_id against a paid donation.
Errors (exception message): invalid_input / verification_failed / daily_limit (3 per email per 24h).';

-- ----------------------------------------------------------------------------
-- 4. 公开视图
-- ----------------------------------------------------------------------------
-- security_invoker = false：以 owner 身份读 donor_comments / donations（anon 对两表都没有读权限）。
-- 不输出任何邮箱、donor_name、捐赠编号。
-- projects 实时计算：退款后对应项目标签消失；该邮箱已无成功捐赠时整条评论不再公开。
--
-- 注意：单表视图在 Postgres 中可自动更新，且以 owner 身份执行。默认权限会把 ALL 授给
-- anon / authenticated，必须收回成只读，否则可经 REST 直接改写评论。

CREATE VIEW public.public_donor_comments
WITH (security_invoker = false)
AS
SELECT
  c.id,
  c.display_name,
  c.content,
  c.is_featured,
  c.created_at,
  COALESCE(
    (
      SELECT jsonb_agg(
               jsonb_build_object('id', p.id, 'name_i18n', p.project_name_i18n)
               ORDER BY p.id
             )
      FROM projects p
      WHERE p.id IN (
        SELECT d.project_id
        FROM donations d
        WHERE lower(d.donor_email) = c.donor_email
          AND d.donation_status IN ('paid', 'confirmed', 'delivering', 'completed')
      )
    ),
    '[]'::jsonb
  ) AS projects
FROM donor_comments c
WHERE NOT c.is_hidden
  AND EXISTS (
    SELECT 1
    FROM donations d
    WHERE lower(d.donor_email) = c.donor_email
      AND d.donation_status IN ('paid', 'confirmed', 'delivering', 'completed')
  );

ALTER VIEW public.public_donor_comments OWNER TO postgres;
REVOKE ALL ON TABLE public.public_donor_comments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_donor_comments TO anon, authenticated, service_role;

COMMENT ON VIEW public.public_donor_comments IS
'Public donor comments: display name, content, time and the projects the author has paid donations to.
No email, donor_name or donation_public_id. Hidden comments and authors without any paid donation are excluded.';

COMMIT;
