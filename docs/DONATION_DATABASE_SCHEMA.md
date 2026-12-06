# 捐赠模块 - 数据库架构文档

## 概述

本文档记录 Way to Future UA **捐赠模块**数据库的完整架构，基于 baseline 迁移及后续增量迁移文件。

**最后更新**: 2026-03-28
**迁移文件**:

- `supabase/migrations/20260109000000_baseline.sql`（基线）
- `supabase/migrations/20260121000000_drop_description_i18n.sql`
- `supabase/migrations/20260121100000_fix_aggregate_progress_calculation.sql`
- `supabase/migrations/20260328100000_drop_progress_percentage.sql`
- `supabase/migrations/20260329100000_fix_is_admin_check.sql`
- `supabase/migrations/20260802000000_admin_offline_donations.sql`
- `supabase/migrations/20261206120000_donor_comments.sql`（捐赠者评论）
- `supabase/migrations/20261206130000_revoke_public_view_writes.sql`（公开视图只读）
- `supabase/migrations/20261206140000_donation_widget_failed_rpc.sql`（widget_load_failed 改走函数）

> **注意**: 如需了解完整的 SQL 定义，请直接查看迁移文件。

---

## 数据库组件统计

| 类型              | 数量 | 说明                                                              |
| ----------------- | ---- | ----------------------------------------------------------------- |
| 表 (Tables)       | 6    | projects, donations, email_subscriptions, donation_status_history, donor_comments, donation_deletions |
| 视图 (Views)      | 4    | project_stats, public_project_donations, order_donations_secure, public_donor_comments |
| 函数 (Functions)  | 12   | 5个业务函数 + 7个触发器函数                                       |
| 触发器 (Triggers) | 8    | 详见触发器章节                                                    |
| RLS 策略          | 8    | 1个公开 + 7个管理员（捐赠相关）                                   |
| 存储桶            | 1    | donation-results（含 4 条 storage 策略）                          |
| 定时任务 (Cron)   | 1    | expire-pending-donations                                          |
| 索引              | 18   | 详见索引章节                                                      |

---

## 数据表

### 1. `projects` - 项目表

| 字段                | 类型          | 约束                    | 说明                                              |
| ------------------- | ------------- | ----------------------- | ------------------------------------------------- |
| id                  | BIGSERIAL     | PK                      | 主键                                              |
| project_name_i18n   | JSONB         | DEFAULT '{}'            | 多语言名称 `{"en":"...", "zh":"...", "ua":"..."}` |
| location_i18n       | JSONB         | DEFAULT '{}'            | 多语言地点                                        |
| start_date          | DATE          | NOT NULL                | 开始日期                                          |
| end_date            | DATE          | NULL                    | 结束日期                                          |
| is_long_term        | BOOLEAN       | DEFAULT false           | 长期项目标志 **[不可修改]**                       |
| target_units        | INTEGER       | NULL                    | 目标单位数                                        |
| current_units       | INTEGER       | DEFAULT 0, NOT NULL     | 当前单位数（触发器自动更新）                      |
| unit_price          | NUMERIC(10,2) | NOT NULL, >0            | 单位价格                                          |
| unit_name_i18n      | JSONB         | DEFAULT '{}'            | 多语言单位名称（聚合项目展示 'USD'，不读此字段）  |
| status              | VARCHAR(20)   | DEFAULT 'planned'       | planned/active/completed/paused                   |
| aggregate_donations | BOOLEAN       | DEFAULT false, NOT NULL | 捐赠聚合标志 **[不可修改]**                       |
| supported_payment_methods | TEXT[] | NOT NULL, 默认全部三种 | 捐赠者可选的支付方式：card/wechatAlipay/crypto，至少一种 |
| created_at          | TIMESTAMPTZ   | DEFAULT now()           | 创建时间 **[不可修改]**                           |
| updated_at          | TIMESTAMPTZ   | DEFAULT now()           | 更新时间（触发器自动更新）                        |

**约束**:

- `valid_dates`: end_date IS NULL OR end_date >= start_date
- `valid_status`: status IN ('planned', 'active', 'completed', 'paused')
- `valid_unit_price`: unit_price > 0
- `valid_units`: current_units >= 0 AND (target_units IS NULL OR target_units >= 0)
- `valid_supported_payment_methods`: 至少一项，且只能取 card / wechatAlipay / crypto

**不可修改字段**: id, created_at, aggregate_donations, is_long_term

---

### 2. `donations` - 捐赠表

| 字段               | 类型          | 约束                    | 说明                                     |
| ------------------ | ------------- | ----------------------- | ---------------------------------------- |
| id                 | BIGSERIAL     | PK                      | 主键 **[不可修改]**                      |
| donation_public_id | VARCHAR(50)   | UNIQUE, NOT NULL        | 公开ID `{项目ID}-{6位码}` **[不可修改]** |
| project_id         | BIGINT        | FK → projects.id        | 项目外键 **[不可修改]**                  |
| donor_name         | VARCHAR(255)  | NOT NULL                | 捐赠者姓名 **[不可修改]**                |
| donor_email        | VARCHAR(255)  | NOT NULL                | 捐赠者邮箱 **[不可修改]**                |
| donor_message      | TEXT          | NULL                    | 留言                                     |
| contact_telegram   | VARCHAR(255)  | NULL                    | Telegram                                 |
| contact_whatsapp   | VARCHAR(255)  | NULL                    | WhatsApp                                 |
| amount             | NUMERIC(10,2) | NOT NULL, >0            | 金额 **[不可修改]**                      |
| currency           | VARCHAR(10)   | DEFAULT 'USD'           | USD/UAH/EUR                              |
| payment_method     | VARCHAR(50)   | NULL                    | 支付方式（`WayForPay` / `NOWPayments` / `Ezfp` / `QmmPay` / `Offline`）<br>易支付系记**具体服务商实例名**而非笼统的 `EPay`，退款需据此判断用哪套密钥；取值见 `lib/payment-method.ts` |
| order_reference    | VARCHAR(255)  | NULL                    | 订单号（各支付网关共用）**[不可修改]**   |
| donation_status    | VARCHAR(20)   | DEFAULT 'paid'          | 状态（14个有效值）                       |
| locale             | VARCHAR(5)    | DEFAULT 'en'            | 语言: en/zh/ua                           |
| donated_at         | TIMESTAMPTZ   | DEFAULT now(), NOT NULL | 捐赠时间                                 |
| created_at         | TIMESTAMPTZ   | DEFAULT now()           | 创建时间 **[不可修改]**                  |
| updated_at         | TIMESTAMPTZ   | DEFAULT now(), NOT NULL | 更新时间（触发器自动更新）               |

**约束**:

- `donations_status_check`: 14个有效状态值
- `valid_amount`: amount > 0
- `valid_locale`: locale IN ('en', 'zh', 'ua')

**不可修改字段**: id, donation_public_id, project_id, donor_name, donor_email, amount, order_reference, created_at

#### 捐赠状态（14个）

| 分类       | 状态               | 说明         | 计入进度 |
| ---------- | ------------------ | ------------ | -------- |
| 支付前     | pending            | 待支付       | ❌       |
| 支付前     | widget_load_failed | 窗口加载失败 | ❌       |
| 处理中     | processing         | 支付处理中   | ❌       |
| 处理中     | fraud_check        | 反欺诈审核   | ❌       |
| **已支付** | **paid**           | 已支付       | ✅       |
| **已支付** | **confirmed**      | 已确认       | ✅       |
| **已支付** | **delivering**     | 配送中       | ✅       |
| **已支付** | **completed**      | 已完成       | ✅       |
| 失败       | expired            | 超时         | ❌       |
| 失败       | declined           | 被拒         | ❌       |
| 失败       | failed             | 失败         | ❌       |
| 退款       | refunding          | 退款申请中   | ❌       |
| 退款       | refund_processing  | 退款处理中   | ❌       |
| 退款       | refunded           | 已退款       | ❌       |

**管理员允许的状态转换**:

- paid → confirmed
- confirmed → delivering
- delivering → completed

**Service Role（Webhook）**: 允许任意状态转换

---

### 3. `email_subscriptions` - 邮件订阅表

| 字段          | 类型        | 约束                    | 说明                       |
| ------------- | ----------- | ----------------------- | -------------------------- |
| id            | BIGSERIAL   | PK                      | 主键 **[不可修改]**        |
| email         | TEXT        | UNIQUE, NOT NULL        | 邮箱                       |
| locale        | TEXT        | NOT NULL                | 语言: en/zh/ua             |
| is_subscribed | BOOLEAN     | DEFAULT true, NOT NULL  | 订阅状态                   |
| updated_at    | TIMESTAMPTZ | DEFAULT now(), NOT NULL | 更新时间（触发器自动更新） |

**约束**:

- `email_subscriptions_locale_check`: locale IN ('en', 'zh', 'ua')

---

### 4. `donation_status_history` - 状态历史表

| 字段        | 类型        | 约束                        | 说明                 |
| ----------- | ----------- | --------------------------- | -------------------- |
| id          | BIGSERIAL   | PK                          | 主键                 |
| donation_id | BIGINT      | FK → donations.id (CASCADE) | 捐赠外键（删除捐赠前由 `log_donation_deletion` 把历史快照进 `donation_deletions`） |
| from_status | TEXT        | NULL                        | 旧状态（首次为NULL） |
| to_status   | TEXT        | NOT NULL                    | 新状态               |
| changed_at  | TIMESTAMPTZ | DEFAULT now(), NOT NULL     | 变更时间             |

---

### 5. `donor_comments` - 捐赠者评论表

全站评论墙。无需登录，凭「邮箱 + 已支付捐赠的 `donation_public_id`」发表。设计见
`docs/superpowers/specs/2026-12-06-donor-comments-design.md`。

| 字段                 | 类型        | 约束                         | 说明                                   |
| -------------------- | ----------- | ---------------------------- | -------------------------------------- |
| id                   | BIGSERIAL   | PK                           | 主键（随发布时间递增，分页游标）       |
| donor_email          | TEXT        | NOT NULL, 3–255              | 规范化邮箱 `lower(trim())`，仅后台可见 |
| verified_donation_id | BIGINT      | FK → donations.id (SET NULL) | 发评论时用于校验的捐赠                 |
| display_name         | TEXT        | NOT NULL, 1–50               | 评论者自定义的显示名                   |
| content              | TEXT        | NOT NULL, 1–1000             | 评论正文（纯文本）                     |
| is_hidden            | BOOLEAN     | DEFAULT false, NOT NULL      | 管理员隐藏                             |
| is_featured          | BOOLEAN     | DEFAULT false, NOT NULL      | 首页精选                               |
| created_at           | TIMESTAMPTZ | DEFAULT now(), NOT NULL      | 发表时间                               |
| updated_at           | TIMESTAMPTZ | DEFAULT now(), NOT NULL      | 触发器自动更新                         |

**权限**：anon 对表无任何权限（写入只走 `submit_donor_comment()`，读取只走 `public_donor_comments`）；
authenticated 只有 SELECT / DELETE 和 `is_hidden`、`is_featured` 两列的 UPDATE，再由 RLS 限定 `is_admin()`。

---

## 视图

### 1. `project_stats` - 项目统计视图

提供项目聚合统计，包含所有 projects 字段加上：

- `total_raised`: 筹款总额（仅计算 paid/confirmed/delivering/completed）
- `donation_count`: 交易数（按 order_reference 去重）

> **注意**: 进度百分比由前端 `lib/project-utils.ts` 计算，不在视图中提供。
>
> - 聚合项目: `total_raised / target_units`（金额/目标金额）
> - 非聚合项目: `current_units / target_units`（单位数/目标单位数）

### 2. `public_project_donations` - 公开捐赠视图

展示已支付捐赠（paid/confirmed/delivering/completed），用于公开展示：

- `donor_email_obfuscated`: 混淆后的邮箱（j***e@e***.com）
- `order_id`: MD5(order_reference) 用于分组

### 3. `order_donations_secure` - 订单捐赠视图

根据 order_reference 查询捐赠，用于成功页面：

- 接受所有状态（无状态过滤）
- 包含 `aggregate_donations` 字段
- 包含混淆后的邮箱

> **不再对客户端开放**（迁移 `20261206150000`）：视图以 owner 身份执行且无行过滤，曾允许任何人整表读出
> 全部原始 order_reference。现在 anon / authenticated 对它没有任何权限，只能经
> `get_order_donations(order_reference)` 精确查询一个订单。

### 4. `public_donor_comments` - 公开评论视图

`security_invoker = false`，anon / authenticated 只有 SELECT（已显式收回默认的 ALL，防止经单表视图改写评论）。

- 输出 `id, display_name, content, is_featured, created_at, projects`，**不含任何邮箱、donor_name、捐赠编号**
- `projects`：jsonb `[{id, name_i18n}]`，按 `lower(donor_email)` 实时汇总该邮箱成功状态捐赠的项目
- 过滤：`NOT is_hidden` 且该邮箱至少有一笔成功状态捐赠（全部退款后评论自动不公开）

---

## 函数

### 业务函数（5个）

| 函数                              | 参数                         | 返回    | 说明                                               |
| --------------------------------- | ---------------------------- | ------- | -------------------------------------------------- |
| `generate_donation_public_id`     | project_id BIGINT            | TEXT    | 生成唯一捐赠ID `{项目ID}-{6位码}`。SECURITY INVOKER：调用方必须能读到全部捐赠（service_role / admin），查重才有效；anon 无 EXECUTE |
| `get_donations_by_email_verified` | email TEXT, donation_id TEXT | TABLE   | 校验「编号属于该邮箱，且处于到账过的状态（paid…completed / 退款类）」后返回该邮箱所有捐赠。**仅 service_role**，由限流的 Server Action 调用 |
| `get_order_donations`             | order_reference TEXT         | SETOF order_donations_secure | 按订单号精确查询（脱敏邮箱、无姓名），成功页 / NOWPayments 轮询用；anon 可调 |
| `is_admin`                        | -                            | BOOLEAN | 检查当前用户邮箱是否在管理员白名单中               |
| `upsert_email_subscription`       | email TEXT, locale TEXT      | BIGINT  | 订阅或更新邮件订阅（幂等操作）                     |
| `unsubscribe_email`               | email TEXT                   | BOOLEAN | 取消订阅                                           |
| `mark_donation_widget_failed`     | order_reference TEXT         | INTEGER | 把该订单下 pending 的捐赠改为 widget_load_failed，返回更新条数（替代原 anon UPDATE 策略） |
| `submit_donor_comment`            | email, donation_public_id, display_name, content | BIGINT | 校验邮箱 + 成功状态捐赠编号后插入评论；错误码 `invalid_input` / `verification_failed` / `daily_limit`（每邮箱 24h 3 条） |

#### `is_admin()` 实现细节

```sql
-- 通过 auth.jwt() ->> 'email' 检查邮箱白名单
-- 初期使用硬编码邮箱列表，后续可改为配置表
RETURN coalesce(
  auth.jwt() ->> 'email' IN ('admin@example.com'),
  false
);
```

> **安全说明**: 义卖市场引入 Email OTP 认证后，`is_admin()` 从简单的 `auth.uid() IS NOT NULL` 改为邮箱白名单检查，防止普通买家被当作管理员。

### 触发器函数（7个）

| 函数                                    | 说明                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `update_updated_at_column`              | 自动更新 updated_at 为 NOW()（被多个表复用）                           |
| `update_project_units`                  | 根据捐赠状态变化自动更新项目 current_units                             |
| `prevent_project_immutable_fields`      | 保护项目不可变字段 (id, created_at, aggregate_donations, is_long_term) |
| `prevent_donation_immutable_fields`     | 保护捐赠不可变字段（NULL 安全）+ 状态转换白名单：admin 与 service_role 各一套，postgres（pg_cron / 手工）不限 |
| `log_donation_deletion`                 | 删除捐赠前把整行和状态历史快照进 `donation_deletions`（SECURITY DEFINER） |
| `update_email_subscription_updated_at`  | 订阅表 updated_at 更新                                                 |
| `prevent_subscription_immutable_fields` | 保护订阅表 id 字段                                                     |
| `log_donation_status_change`            | 记录状态转换到 donation_status_history                                 |

---

## 触发器（8个）

| 触发器                                        | 表                  | 时机                       | 函数                                  |
| --------------------------------------------- | ------------------- | -------------------------- | ------------------------------------- |
| update_projects_updated_at                    | projects            | BEFORE UPDATE              | update_updated_at_column              |
| prevent_project_immutable_fields_trigger      | projects            | BEFORE UPDATE              | prevent_project_immutable_fields      |
| update_donations_updated_at                   | donations           | BEFORE UPDATE              | update_updated_at_column              |
| prevent_donation_immutable_fields_trigger     | donations           | BEFORE UPDATE              | prevent_donation_immutable_fields     |
| update_project_units_trigger                  | donations           | AFTER INSERT/UPDATE/DELETE | update_project_units                  |
| donation_status_change_trigger                | donations           | AFTER INSERT/UPDATE        | log_donation_status_change            |
| log_donation_deletion_trigger                 | donations           | BEFORE DELETE              | log_donation_deletion                 |
| update_email_subscriptions_updated_at         | email_subscriptions | BEFORE UPDATE              | update_email_subscription_updated_at  |
| prevent_subscription_immutable_fields_trigger | email_subscriptions | BEFORE UPDATE              | prevent_subscription_immutable_fields |

---

## RLS 策略（8个）

### 公开策略（1个）

| 策略                                                 | 表        | 操作   | 条件                                          |
| ---------------------------------------------------- | --------- | ------ | --------------------------------------------- |
| Allow anonymous read projects                        | projects  | SELECT | true（所有人可读）                            |

> **`Allow anonymous insert pending donations` 已删除**（迁移 `20261206150000`）：它只校验状态与格式，
> donor_email / donation_public_id / order_reference / project_id / id 全由插入方指定，于是任何人都能
> 用公开的 anon key 造「受害人邮箱 + 自造编号」的行冒充身份、往别人的订单里塞高额行虚增筹款额、
> 或占住主键序列让下单失败。线上 pending 行现在只由服务端（service_role）在 Server Action 完成全部校验后写入；
> anon 对 `donations` / `donation_status_history` 不再有任何表权限。
>
> **注意**: donations 表的 anon SELECT 策略已删除（修复 PII 泄露漏洞）。
> 原 anon UPDATE 策略（pending → widget_load_failed）因此静默失效（带 WHERE 的 UPDATE 需要 SELECT 可见），
> 已于 `20261206140000` 删除，改由 SECURITY DEFINER 函数 `mark_donation_widget_failed()` 完成。
> 公开数据访问通过 `security_invoker=false` 的脱敏视图（project_stats、public_project_donations）和
> `get_order_donations()` 函数提供。

### 管理员策略（7个）

| 策略                                | 表                      | 操作   | 条件                                    |
| ----------------------------------- | ----------------------- | ------ | --------------------------------------- |
| Admins can insert projects          | projects                | INSERT | is_admin()                              |
| Admins can update projects          | projects                | UPDATE | is_admin()                              |
| Admins can view all donations       | donations               | SELECT | is_admin()                              |
| Admins can update donation status   | donations               | UPDATE | is_admin()                              |
| Admins can insert offline donations | donations               | INSERT | (SELECT is_admin()) + 线下捐赠字段约束  |
| Admins can view all subscriptions   | email_subscriptions     | SELECT | is_admin()                              |
| Admins can view all status history  | donation_status_history | SELECT | is_admin()                              |

> **`Admins can insert offline donations`（迁移 `20260802000000`）**：允许管理员把平台外收到的捐款
> 直接录成 `paid` 记录。`WITH CHECK` 强制 `donation_status = 'paid'`、`payment_method = 'Offline'`、
> `currency = 'USD'`，以及 order_reference / donation_public_id / donor_name / donor_email 非空、
> locale 合法。固定 `payment_method` 意味着该策略无法被用来伪造看起来像网关支付的记录。
>
> 刻意**不**设 `amount <= 10000` 上限——那是支付网关风控（在线下单在 Server Action 里检查），线下捐款不适用。
> `is_admin()` 包在子查询里（initplan 化），因为该路径按单位数逐行插入，裸调用会逐行求值。

---

## 存储桶

### `donation-results`

| 属性             | 值                                     |
| ---------------- | -------------------------------------- |
| 访问权限         | Public（公开读取，仅对象 URL，不开放 list） |
| 文件大小限制     | 50MB                                   |
| 允许的 MIME 类型 | `image/*`, `video/*`                   |
| 用途             | 配送完成照片/视频                      |

#### Storage 策略（4条）

| 策略                                        | 操作   | 角色          | 条件                                          |
| ------------------------------------------- | ------ | ------------- | --------------------------------------------- |
| Admins can upload to donation-results       | INSERT | authenticated | bucket_id = 'donation-results' AND is_admin() |
| Admins can delete from donation-results     | DELETE | authenticated | bucket_id = 'donation-results' AND is_admin() |
| Admins can view donation-results            | SELECT | authenticated | bucket_id = 'donation-results' AND is_admin() |
| Admins can update donation-results metadata | UPDATE | authenticated | bucket_id = 'donation-results' AND is_admin() |

> **公开读取说明**：本桶为 public bucket，访客通过公开对象 URL（`/object/public/donation-results/...`）直接读取图片/视频，**不经 RLS、无需 public SELECT 策略**。原「Public Access - View result images」（public 角色 SELECT）仅用于 `.list()` 列举，会允许枚举全桶文件；唯一的 `.list()` 调用方是 service_role（`app/actions/donation-result.ts`，绕过 RLS），不依赖该策略，故已移除以收窄暴露面（迁移 `20260612130000`）。

---

## 定时任务 (Cron Jobs)

### `expire-pending-donations`

| 属性 | 值                                                                         |
| ---- | -------------------------------------------------------------------------- |
| 调度 | `0 0 * * *`（每天午夜）                                                    |
| 目的 | 清理超过 12 小时仍为 pending 的捐赠                                        |
| 操作 | 将 `donation_status` 设为 `'failed'`                                       |
| 条件 | `donation_status = 'pending' AND donated_at < NOW() - INTERVAL '12 hours'` |

> **说明**: 用户发起捐赠后超过 12 小时未完成支付，系统自动标记为 failed。与义卖模块的 `expire-pending-market-orders`（10 分钟超时）不同，捐赠模块使用更宽松的超时时间，因为 WayForPay 的支付窗口可能需要更长时间。

---

## 索引（18个）

### projects 表（4个）

- `idx_projects_status` - 状态查询
- `idx_projects_start_date` - 日期查询
- `idx_projects_aggregate_donations` - 聚合标志
- `idx_projects_name_i18n_en/zh/ua` - 多语言名称（3个）

### donations 表（8个）

- `idx_donations_project_id` - 项目关联
- `idx_donations_status` - 状态查询
- `idx_donations_public_id` - 公开ID查询
- `idx_donations_email` - 邮箱查询
- `idx_donations_locale` - 语言查询
- `idx_donations_order_reference` - 订单号（部分索引，NOT NULL）
- `idx_donations_order_ref_status` - 订单+状态复合索引
- `idx_donations_refund_status` - 退款状态（部分索引）
- `idx_donations_lower_email` - `lower(donor_email)` 表达式索引（评论视图聚合、评论校验）

### donor_comments 表（2个）

- `idx_donor_comments_visible_created` - 公开列表（部分索引，NOT is_hidden）
- `idx_donor_comments_email_created` - 每日上限计数

### email_subscriptions 表（3个）

- `idx_email_subscriptions_email` - 邮箱查询
- `idx_email_subscriptions_is_subscribed` - 订阅状态（部分索引，true）
- `idx_email_subscriptions_locale` - 语言查询

### donation_status_history 表（3个）

- `idx_donation_status_history_donation_id` - 捐赠关联
- `idx_donation_status_history_changed_at` - 时间查询（DESC）
- `idx_donation_status_history_to_status` - 目标状态查询

---

## 安全架构

```
前端/客户端
     ↓
Server Actions / API Routes
     ↓
Supabase 客户端
├── Anonymous (anon key) → RLS 策略检查
└── Service Role (service key) → 绕过 RLS
     ↓
数据库层（表、约束、触发器）
```

### 客户端使用场景

| 操作                              | 客户端类型    | RLS 检查 |
| --------------------------------- | ------------- | -------- |
| 查询项目/公开捐赠                 | Anonymous     | ✅       |
| 创建待支付捐赠                    | Service Role（Server Action 校验后写入） | ❌       |
| 追踪页邮箱校验 / 退款             | Service Role（限流；退款需邮件确认） | ❌       |
| EPay 对账（每日 cron）            | Service Role  | ❌       |
| 更新 pending → widget_load_failed | Anonymous（经 `mark_donation_widget_failed()` 函数） | 函数内限定 |
| WayForPay Webhook 更新状态        | Service Role  | ❌       |
| NOWPayments Webhook 更新状态      | Service Role  | ❌       |
| EPay Webhook 更新状态（GET）      | Service Role  | ❌       |
| EPay 退款（同步，无 webhook）     | Service Role  | ❌       |
| 管理员操作（含线下录入、退款中结案）| Authenticated | ✅       |
| 管理员批量操作                    | Service Role  | ❌       |

### 状态转换的数据库层约束

`prevent_donation_immutable_fields`（迁移 `20261206150000` 重写）按调用方区分：

| 调用方 | 判定 | 允许的转换 |
| ------ | ---- | ---------- |
| admin | `auth.uid()` 非空 | paid→confirmed→delivering→completed，refunding→refunded |
| service_role | `current_user = 'service_role'` | 支付前/处理中之间流转或落到 paid/expired/declined/failed；expired/declined/failed→paid（失败后到账）；paid/confirmed/delivering→refunding/refund_processing/refunded；refunding→refund_processing/refunded/原状态（网关拒绝后释放）；refund_processing→refunded |
| 其他（postgres） | — | 不限：pg_cron 过期清理、SECURITY DEFINER 函数、SQL 编辑器人工修正 |

白名单与 `lib/donation-status.ts` 的 webhook 源状态一一对应，改一处必须同步另一处。
`donation_status`、`order_reference` 为 NOT NULL，`donation_status` 默认值改为 `pending`（原为 `paid`）。
`donations.project_id → projects` 外键改为 `ON DELETE RESTRICT`：有捐赠的项目不能被删除。

### 删除留痕：`donation_deletions`

| 字段 | 说明 |
| ---- | ---- |
| donation_id | 被删捐赠的 id |
| donation | 整行快照（jsonb） |
| status_history | 删除时的状态历史快照（jsonb 数组；历史表随后被级联删除） |
| deleted_at / deleted_by | 删除时间、发起删除的角色 |

RLS 开启且无策略，anon / authenticated 无权限；只能在 SQL 编辑器或用 service_role 查看。

### 函数安全硬化

> 迁移 `20260612130000`（行为不变的纯收紧）：
>
> - 所有 `SECURITY DEFINER` 函数均固定 `SET search_path = public`（消除 search_path 注入提权面）；INVOKER 触发器/工具函数一并补齐，清除 `function_search_path_mutable` 告警。
> - `log_donation_status_change` 为触发器函数，已撤销其 `anon/authenticated/public` 的 `EXECUTE` 授权（不应经 `/rpc` 暴露，触发器触发不受影响）。

---

## 扩展 (Extensions)

| 扩展               | Schema     | 用途         |
| ------------------ | ---------- | ------------ |
| pg_cron            | pg_catalog | 定时任务     |
| pg_stat_statements | extensions | 查询统计     |
| pgcrypto           | extensions | 加密函数     |
| supabase_vault     | vault      | 密钥管理     |
| uuid-ossp          | extensions | UUID 生成    |

> 注：baseline 迁移声明了 `CREATE EXTENSION pg_graphql`，但线上实际**未安装**该扩展（仅残留空的 `graphql` schema），故此处不列。以线上 `pg_extension` 实际状态为准。

---

**文档版本**: 4.4.0
**基于**: baseline + 6 个增量迁移
**最后更新**: 2026-12-03
