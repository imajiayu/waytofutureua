# 捐赠者留言（全站评论）设计 + 实施计划

## Context

网站目前没有任何评论/留言功能。用户希望加一个**全站维度**的评论区：无需登录，捐赠者用「邮箱 + 捐赠编号」证明身份即可发言；展示时在评论旁列出此人捐过的项目，可点击进入项目页。

用途三者兼有（用户确认）：
1. 给潜在捐赠者看真实捐赠者的声音（社会证明）→ 首页精选区块
2. 捐赠者留言墙 → 独立页面
3. 收集反馈 → 管理员在后台统一查看

## 已确认的决策（用户选定）

| 问题 | 决定 |
|------|------|
| 身份验证 | 只核对邮箱 + 捐赠编号是否匹配（与追踪页一致），**不发验证码** |
| 审核 | **发布即显示**，管理员事后可隐藏 |
| 回复 | **不做回复功能** |
| 显示名 | **只显示自定义名字 + 「已验证捐赠者」标记**，不展示任何形式的邮箱（最初选了打码邮箱，审阅发现会助长猜邮箱 → 冒名退款，用户改选此项） |
| 实现方式 | **A. 数据库 SECURITY DEFINER 函数校验 + 插入**，anon 客户端调用 |
| 隐藏开关 | **只有管理员的隐藏开关**；评论者没有「不公开」选项，所有评论发出即公开 |

**我的判断（审阅后补充，用户可在审批时纠正）**
- 捐赠表单已有的「给受助者的留言」（`donations.donor_message`）**保持独立，不导入**——那是写给受助者的私人留言，未经同意不公开。为避免混淆，新功能中文界面统一叫「**评论**」，不叫「留言」。
- 评论者的捐赠**全部退款/不再是成功状态后，其评论不再公开显示**（视图 `EXISTS` 过滤），后台仍可见。防止「先捐 → 评论 → 退款」绕过「只有真实捐赠者才能发言」。

## 目标 / 非目标 / 反目标

**目标**
- 真实捐赠者（有已支付成功的捐赠）能在 1 步表单内发表评论，提交后立即在留言墙看到
- 每条评论展示：名字、「已验证捐赠者」标记、时间、内容、捐过的项目标签（可点击）
- 管理员可隐藏/取消隐藏、标精选、删除
- 首页展示精选评论

**非目标（本期不做）**
- 回复 / 楼中楼 / 点赞
- 评论者自行编辑或删除评论（验证强度不足以支撑「自删」，需要时联系团队）
- 按项目筛选留言、评论翻译、新评论邮件通知管理员
- 验证码 / 人机验证

**反目标（技术上能跑但算失败）**
- 公开接口泄露任何形式的邮箱（含打码）、捐赠者真实姓名（donor_name）或捐赠编号——追踪页的退款申请只需「邮箱 + 编号」（`app/actions/track-donation.ts:111`），评论墙不能成为猜邮箱的线索
- 未支付（pending/failed/expired/refunded 等）捐赠也能拿来发评论
- 能绕过 Server Action 直接调 Supabase REST 写入未经校验的评论
- 评论者变成 Supabase auth 用户（会触发 `/admin` 布局只判断「已登录」的问题）

## 约束（来自现有代码）

- 「捐赠 key」= `donations.donation_public_id`（格式 `{project_id}-{6位大写hex}`），**本身是公开的**（`public_project_donations` 视图对 anon 暴露）。所以安全性实际靠邮箱不被他人知道——用户已知悉并接受该风险，靠「发布即显示 + 管理员隐藏」兜底。
- 现有追踪 RPC `get_donations_by_email_verified`（`supabase/migrations/20260802000000_admin_offline_donations.sql:55-111`）不检查状态；评论校验必须额外限定 `SUCCESS_STATUSES`（`lib/donation-status.ts:43-48`：paid/confirmed/delivering/completed）。
- 邮箱比较统一 `LOWER(TRIM())`；现有 `idx_donations_email` 是原值索引，不覆盖 `lower()`。
- `lib/rate-limit.ts` 是单实例内存限流（与义卖 OTP 相同的局限），跨实例上限要靠数据库层兜底。
- 项目链接只对 `SUPPORTED_PROJECT_IDS`（`lib/projects/supported.ts`）生效，其余 `/donate/{id}` 会 404。
- 前台禁止硬编码文案（en/zh/ua 三语）；admin 全英文硬编码。中文文案用平实书面语。
- 页面导航用 `GlobalLoadingSpinner` 模式，不用 `loading.tsx`。
- `page_views.page_type` CHECK 已有 `'other'`，新页面用它即可，无需改约束。

## 设计

### 1. 数据库（新迁移 `supabase/migrations/20261206xxxxxx_donor_comments.sql`）

**表 `donor_comments`**
- `id bigserial PK`
- `donor_email text NOT NULL`（存规范化后的 `lower(trim())`，≤255）
- `verified_donation_id bigint NULL REFERENCES donations(id) ON DELETE SET NULL`（发评论时用来验证的那条捐赠，仅后台可见）
- `display_name text NOT NULL CHECK (length BETWEEN 1 AND 50)`
- `content text NOT NULL CHECK (length BETWEEN 1 AND 1000)`
- `is_hidden boolean NOT NULL DEFAULT false`
- `is_featured boolean NOT NULL DEFAULT false`
- `created_at timestamptz NOT NULL DEFAULT now()`，`updated_at timestamptz`（admin 改动时更新）
- 索引：`(created_at DESC) WHERE NOT is_hidden`、`(donor_email, created_at)`（每日上限计数用）
- 另加 `CREATE INDEX ... ON donations (lower(donor_email))`，供视图实时聚合项目用

**RLS**：启用；anon **无任何策略**（不能直读直写）；admin 通过 `is_admin()` 拥有 SELECT / UPDATE / DELETE。

**函数 `submit_donor_comment(p_email, p_donation_public_id, p_display_name, p_content) RETURNS bigint`**
- `SECURITY DEFINER`，search_path 写法遵循 `20260612130000_harden_function_search_path_and_storage.sql` 的约定
- 规范化：email `lower(trim())`，编号 `trim()`，名字/内容 `trim()`
- 校验：`donations` 中存在 `donation_public_id = 编号 AND lower(donor_email) = email AND donation_status IN (成功四态)`，否则 `RAISE EXCEPTION 'verification_failed'`（邮箱错、编号错、未支付统一同一个错误，防枚举）
- 每日上限（跨实例兜底）：同一 email 24 小时内已有 ≥ 3 条 → `RAISE EXCEPTION 'daily_limit'`
- 插入并返回 id；`REVOKE ALL FROM public`，`GRANT EXECUTE TO anon, authenticated, service_role`

**视图 `public_donor_comments`**（`security_invoker = false`，与 `public_project_donations` 同模式，`GRANT SELECT TO anon`）
- 输出：`id, display_name, content, is_featured, created_at, projects`（**不含任何邮箱字段**）
- `projects`：jsonb 数组 `[{id, name_i18n}]`，**展示时实时计算**——关联 `donations`（`lower(donor_email) = c.donor_email` 且成功四态）去重后 JOIN `projects` 取 `project_name_i18n`。退款后对应标签自动消失。
- `WHERE NOT is_hidden AND EXISTS (该邮箱至少一笔成功四态捐赠)`——全部退款后评论自动不公开

### 2. 服务端

**校验 schema**（`lib/validations.ts` 新增 `donorCommentSchema`）：email、donationId（trim, ≥1）、displayName（trim, 1–50）、content（trim, 1–1000）。

**公开 Server Action**（新文件 `app/actions/donor-comments.ts`）
- `submitDonorComment(input)`：zod 校验 → 内存限流（复用 `checkRateLimit` / `getClientIP`：每 IP 每小时 10 次提交；校验失败每 IP 每 15 分钟 10 次）→ `getPublicClient().rpc('submit_donor_comment', …)` → 错误映射为 `invalid_input | rate_limited | verification_failed | daily_limit | failed` → 成功后 `revalidateTag(DONOR_COMMENTS_CACHE_TAG)`
- `loadMoreDonorComments(offset)`：分页读取公开视图（「加载更多」用）

**查询层**（`lib/supabase/queries.ts`）：`getDonorComments(limit, offset)`、`getFeaturedDonorComments(limit)`，沿用 `getAllProjectsWithStats` 的 `unstable_cache` + tag 模式（`revalidate: 120`，tag `DONOR_COMMENTS_CACHE_TAG`），用 `createAnonClient()`。

**Admin Server Actions**（新文件 `app/actions/admin/donor-comments.ts`，在 barrel `app/actions/admin.ts` re-export）
- `getAdminDonorComments()`：直读表（完整邮箱 + JOIN 出验证用的捐赠编号）
- `setDonorCommentHidden(id, hidden)`、`setDonorCommentFeatured(id, featured)`、`deleteDonorComment(id)`
- 全部 `getAdminClient()`，写后 `revalidateTag(DONOR_COMMENTS_CACHE_TAG)`

### 3. 前台

**留言墙页面** `app/[locale]/comments/page.tsx`（Server Component）
- 标题 + 简短说明（谁能留言、需要邮箱和捐赠编号）
- `<DonorCommentForm />`：邮箱、捐赠编号、名字、内容（带字数计数）四个字段，一次提交；成功后清空内容并 `router.refresh()`，新评论出现在列表顶部；错误按 code 显示对应翻译
- `<DonorCommentList />`：初始 20 条（服务端），「加载更多」调 `loadMoreDonorComments`
- `<PageViewTracker>` 用 `page_type: 'other'`；`generateMetadata` 三语

**组件目录** `components/donor-comments/`
- `DonorCommentCard`：名字 · 「已验证捐赠者」小标记（内联 SVG 勾 + 翻译文案）· 日期（`formatDate`）、内容（`whitespace-pre-line`，纯文本，不自动转链接）、项目标签行
- `DonorProjectChip`：基于 `components/ui/Badge.tsx`；`SUPPORTED_PROJECT_IDS` 内的包 `Link href={/donate/${id}}`（`@/i18n/navigation`），否则纯文本；名称用 `getTranslatedText(name_i18n, locale)`
- `DonorCommentForm`、`DonorCommentList`、`FeaturedDonorComments`

**首页** `app/[locale]/page.tsx`：在 `<ProjectResultsSection />` 与 `<DonationJourneySection />` 之间插入 `<Suspense><FeaturedDonorComments /></Suspense>`，最多 6 条精选；**无精选时整个区块不渲染**；底部「查看全部留言」链接到 `/comments`。

**入口**
- `components/layout/Navigation.tsx`：桌面 + 移动各加一个按钮（参照 `handleTrackDonation` 的 `setIsNavigating` + `router.push` 模式）
- 追踪页 `app/[locale]/track-donation/`：查询成功后显示「写留言」按钮，把邮箱 + 编号写入 `sessionStorage` 后跳转 `/comments`，表单读取后预填（**不把邮箱放进 URL**）
- `app/sitemap.ts` 的 `staticPages` 加 `/comments`

**i18n**：`messages/{en,zh,ua}.json` 新增 `donorComments` 命名空间 + `navigation.comments`；无名字回退文案、各错误码文案、空列表文案等。

### 4. 后台

- `components/admin/AdminNav.tsx` navItems 加 `{ href: '/admin/comments', label: 'Comments' }`
- `app/admin/comments/page.tsx`（`getAdminUser()` 检查后取数据）+ `components/admin/comments/DonorCommentsTable.tsx`
- 列：时间、名字、完整邮箱、验证用捐赠编号、内容、Featured 开关、Hidden 开关、Delete（用 `AdminBaseModal` 确认，不用 `window.confirm`）
- 筛选：All / Visible / Hidden / Featured（`FilterBar` + `useTableFilters`）

### 5. 类型与文档

- `types/database.ts`：重新生成或手动补 `donor_comments` 表、视图、函数类型
- 设计文档保存到 `docs/superpowers/specs/2026-12-06-donor-comments-design.md`
- `docs/DONATION_DATABASE_SCHEMA.md` 增加 donor_comments 章节；`CLAUDE.md` 核心表 / 主要特性 / 目录结构各补一行

## 留给 builder 的小决定（已标为我的判断）

- 名字必填（1–50 字），表单提示可用昵称；不提供匿名勾选
- 项目 0（Way to Health）的打赏行也算捐赠，会出现在标签里
- 首页精选上限 6 条；留言墙每页 20 条，按时间倒序
- 若 `verified_donation_id` 对应捐赠被删除，评论保留（SET NULL）

## 实施顺序

1. 保存设计文档到 `docs/superpowers/specs/`
2. 迁移 SQL（表、索引、RLS、函数、视图）+ 类型
3. `lib/validations.ts` schema + `app/actions/donor-comments.ts` + 查询层
4. 前台组件 + `/comments` 页面 + i18n 三语
5. 首页精选区块、导航、追踪页入口、sitemap
6. Admin actions + 页面 + AdminNav
7. 文档（schema 文档、CLAUDE.md）

## 验证

- `npm run type-check`、`npm run lint`、`npm run build` 全部通过
- 迁移：若本地有 Supabase（`supabase start`）则 `supabase db reset` 验证；**推送到生产（`supabase db push`）前先征得用户确认**
- 数据库层手测（SQL / REST）：
  - anon 直接 `select * from donor_comments` → 0 行；直接 insert → 被拒
  - anon 直接调 `rpc('submit_donor_comment')` 用错误邮箱 / 错误编号 / pending 状态编号 → 都返回 `verification_failed`
  - 同一邮箱第 4 条（24h 内）→ `daily_limit`
  - `public_donor_comments` 不含任何邮箱字段、donor_name、捐赠编号；隐藏的评论不出现
  - 把某评论者的捐赠状态改为 `refunded`（本地库）→ 其评论从公开视图消失，后台仍可见
- 浏览器端（dev server + Chrome）：
  - `/zh/comments` 用真实已支付的邮箱 + 编号提交 → 立即出现在顶部，项目标签正确且可点击进入 `/donate/{id}`
  - 追踪页查询成功 → 点「写留言」→ 表单预填邮箱和编号，URL 不含邮箱
  - 后台 `/admin/comments` 隐藏 → 留言墙消失；标精选 → 首页出现；取消全部精选 → 首页区块不渲染
  - en / ua 三语文案、移动端布局检查

## 实现备注（2026-12-06，与上文的差异）

- 限流合并为一条：每 IP 每小时 10 次提交（含校验失败），不再单独统计失败次数；跨实例硬上限仍由数据库「每邮箱 24h 3 条」兜底。
- 视图和表都显式 `REVOKE ALL ... FROM anon, authenticated` 后再按需授权：Supabase 默认权限会把新对象的 ALL 授给 anon，而单表视图在 Postgres 中可自动更新、且以 owner 身份执行，不收回就能经 REST 改写评论。
- 移动端导航三个按钮并排，360px 宽时完整标签会溢出，移动端用短标签 `navigation.commentsShort`（Comments / 评论 / Відгуки）。
- `/comments` 页读取失败时显示空列表、表单照常可用，避免迁移尚未上线时构建失败。
- 本地验证：在临时 Supabase 栈上跑全部迁移后，经 anon REST 测试了校验、每日上限、权限、退款后隐藏；在浏览器中测试了发表、追踪页预填、首页精选、后台隐藏。
