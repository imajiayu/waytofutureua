# 捐赠状态系统技术文档

> 本文档详细描述捐赠状态的定义、流转规则、数据库约束和相关代码实现

**文档版本**: 3.0.0
**最后更新**: 2026-03-28

---

## 目录

1. [概述](#1-概述)
2. [状态定义](#2-状态定义)
3. [状态分组与计数](#3-状态分组与计数)
4. [状态流程图](#4-状态流程图)
5. [状态转换规则](#5-状态转换规则)
6. [WayForPay 状态映射](#6-wayforpay-状态映射)
7. [EPay 状态映射](#7-epay-状态映射)
8. [数据库实现](#8-数据库实现)
9. [状态历史审计](#9-状态历史审计)
10. [应用层实现](#10-应用层实现)
11. [UI 组件](#11-ui-组件)
12. [国际化](#12-国际化)
13. [约束分析与一致性检查](#13-约束分析与一致性检查)
14. [相关文件索引](#14-相关文件索引)
15. [附录](#15-附录)

---

## 1. 概述

本系统使用 **14 种捐赠状态** 来追踪捐赠的完整生命周期，从创建到完成或退款。状态系统涵盖：

- 支付前状态（用户创建订单但未完成支付）
- 处理中状态（支付网关处理中）
- 已支付状态（支付成功后的履约流程）
- 失败状态（支付失败的各种情况）
- 退款状态（退款请求和处理）

### 1.1 状态代码速查表

```
┌─────────────────────┬────────────────────┬─────────┬─────────┬──────────┐
│ 状态                 │ 变化来源            │ 计入进度 │ 公开可见 │ 可退款    │
├─────────────────────┼────────────────────┼─────────┼─────────┼──────────┤
│ pending             │ 用户创建            │ ❌       │ ❌       │ ❌        │
│ widget_load_failed  │ 客户端              │ ❌       │ ❌       │ ❌        │
│ processing          │ Webhook            │ ❌       │ ❌       │ ❌        │
│ fraud_check         │ Webhook            │ ❌       │ ❌       │ ❌        │
│ paid                │ Webhook            │ ✅       │ ✅       │ ✅        │
│ confirmed           │ Admin              │ ✅       │ ✅       │ ✅        │
│ delivering          │ Admin              │ ✅       │ ✅       │ ✅        │
│ completed           │ Admin + 文件上传    │ ✅       │ ✅       │ ❌        │
│ expired             │ Webhook            │ ❌       │ ❌       │ ❌        │
│ declined            │ Webhook            │ ❌       │ ❌       │ ❌        │
│ failed              │ Webhook            │ ❌       │ ❌       │ ❌        │
│ refunding           │ 用户请求 / API      │ ❌       │ ❌       │ ❌        │
│ refund_processing   │ Webhook / API      │ ❌       │ ❌       │ ❌        │
│ refunded            │ Webhook / API      │ ❌       │ ❌       │ ❌        │
└─────────────────────┴────────────────────┴─────────┴─────────┴──────────┘
```

---

## 2. 状态定义

### 2.1 类型定义

**文件**: `lib/donation-status.ts`

```typescript
export const DONATION_STATUSES = [
  'pending',
  'widget_load_failed',
  'processing',
  'fraud_check',
  'paid',
  'confirmed',
  'delivering',
  'completed',
  'expired',
  'declined',
  'failed',
  'refunding',
  'refund_processing',
  'refunded',
] as const

export type DonationStatus = (typeof DONATION_STATUSES)[number]
```

### 2.2 状态分类表

| 分类         | 状态                 | 说明                         | 用户可见 |
| ------------ | -------------------- | ---------------------------- | -------- |
| **支付前**   | `pending`            | 订单已创建，待支付           | ✓        |
|              | `widget_load_failed` | 支付窗口加载失败（网络问题） | ✓        |
| **处理中**   | `processing`         | 支付网关处理中               | ✓        |
|              | `fraud_check`        | 反欺诈审核中                 | ✓        |
| **已支付**   | `paid`               | 已支付，资金已到账           | ✓        |
|              | `confirmed`          | 平台已确认捐赠               | ✓        |
|              | `delivering`         | 物资配送中                   | ✓        |
|              | `completed`          | 配送完成                     | ✓        |
| **支付失败** | `expired`            | 支付超时                     | ✓        |
|              | `declined`           | 银行拒绝支付                 | ✓        |
|              | `failed`             | 其他支付失败                 | ✓        |
| **退款**     | `refunding`          | 退款申请中                   | ✓        |
|              | `refund_processing`  | 退款处理中                   | ✓        |
|              | `refunded`           | 已退款                       | ✓        |

---

## 3. 状态分组与计数

### 3.1 按业务功能分组

**文件**: `lib/donation-status.ts`

```typescript
/** 支付前状态 */
export const PRE_PAYMENT_STATUSES = ['pending', 'widget_load_failed'] as const

/** 处理中状态 */
export const PROCESSING_STATUSES = ['processing', 'fraud_check'] as const

/** 支付成功状态（计入项目进度） */
export const SUCCESS_STATUSES = ['paid', 'confirmed', 'delivering', 'completed'] as const

/** 支付失败状态 */
export const FAILED_STATUSES = ['expired', 'declined', 'failed'] as const

/** 退款相关状态 */
export const REFUND_STATUSES = ['refunding', 'refund_processing', 'refunded'] as const
```

### 3.2 项目进度计数

项目进度统计只计算以下状态的捐赠：

| 类型       | 状态列表                                       |
| ---------- | ---------------------------------------------- |
| **被计数** | `paid`, `confirmed`, `delivering`, `completed` |
| **未计数** | 其他 10 种状态                                 |

### 3.3 公开可见性

| 可见范围                     | 状态列表                                       |
| ---------------------------- | ---------------------------------------------- |
| **公开捐赠列表可见**         | `paid`, `confirmed`, `delivering`, `completed` |
| **仅当事人可见（追踪功能）** | 全部 14 种状态                                 |

---

## 4. 状态流程图

### 4.1 完整状态流转图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              支付流程                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────┐    ┌────────────┐    ┌──────┐    ┌───────────┐    ┌─────────┐ │
│  │ pending │───▶│ processing │───▶│ paid │───▶│ confirmed │───▶│delivering│ │
│  └────┬────┘    └─────┬──────┘    └──┬───┘    └───────────┘    └────┬────┘ │
│       │               │              │                               │      │
│       │               ▼              │                               ▼      │
│       │        ┌─────────────┐       │                        ┌──────────┐  │
│       │        │ fraud_check │───────┘                        │completed │  │
│       │        └─────────────┘                                └──────────┘  │
│       │                                                                     │
│       ▼                                                                     │
│  ┌───────────────────┐                                                      │
│  │ widget_load_failed│                                                      │
│  └───────────────────┘                                                      │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                              失败流程                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  pending ────────▶ expired                                                  │
│                                                                             │
│  processing ─────▶ declined                                                 │
│              └───▶ failed                                                   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                              退款流程                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  paid ──────────┐                                                           │
│  confirmed ─────┼───▶ refunding ───▶ refund_processing ───▶ refunded       │
│  delivering ────┤                                                           │
│  completed ─────┘                                                           │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

> **例外：线下捐赠（`payment_method = 'Offline'`）不进入退款流程。**
> 由 admin 手动录入的平台外捐款没有支付网关订单，`requestRefund`
> （`app/actions/track-donation.ts`）在状态校验之后立即返回 `offlineNotRefundable`，
> 追踪页也不渲染退款按钮。若没有这道拦截，未知的 `payment_method` 会落到
> WayForPay 兜底分支，用不存在的 `order_reference` 调真实退款 API，失败后把整单刷成
> `refunding` —— 记录掉出 `SUCCESS_STATUSES`，`total_raised` 和 `current_units` 双双回退。
> 线下捐赠如需退款，走线下渠道并由管理员在数据库侧处理。

---

## 5. 状态转换规则

### 5.1 约束层级说明

⚠️ **重要**: 状态转换约束分为两个层级：

| 层级         | 约束类型 | 适用范围                                                         | 强度 |
| ------------ | -------- | ---------------------------------------------------------------- | ---- |
| **数据库层** | 硬约束   | 管理员（`auth.uid()` 非空）与 service_role 各有一套白名单        | 强制 |
| **应用层**   | 软约束   | Webhook 源状态过滤、退款的乐观锁                                  | 配合 |

自迁移 `20261206150000` 起，service_role（webhook、退款 Server Action）也只能执行下面列出的转换；
只有 postgres 角色（pg_cron 过期清理、SECURITY DEFINER 函数、SQL 编辑器人工修正）不受限。
数据库白名单与 `lib/donation-status.ts` 一一对应，改一处必须同步另一处。

### 5.2 管理员可执行的转换（数据库强制）

| 来源状态     | 目标状态     | 操作说明               |
| ------------ | ------------ | ---------------------- |
| `paid`       | `confirmed`  | 确认收到捐赠           |
| `confirmed`  | `delivering` | 开始配送物资           |
| `delivering` | `completed`  | 配送完成（需上传照片） |
| `refunding`  | `refunded`   | 人工退款完成后结案（逐单操作，会给捐赠者发退款邮件；不支持批量） |

### 5.3 Webhook 可执行的转换（Service Role）

**支付类 Webhook**:

| 当前状态           | → paid | → processing | → fraud_check | → expired | → declined | → failed |
| ------------------ | ------ | ------------ | ------------- | --------- | ---------- | -------- |
| pending            | ✅     | ✅           | ✅            | ✅        | ✅         | ✅       |
| processing         | ✅     | ✅           | ✅            | ✅        | ✅         | ✅       |
| fraud_check        | ✅     | ✅           | ✅            | ✅        | ✅         | ✅       |
| widget_load_failed | ✅     | ✅           | ✅            | ✅        | ✅         | ✅       |
| expired            | ✅     | ❌           | ❌            | —         | ❌         | ❌       |
| declined           | ✅     | ❌           | ❌            | ❌        | —          | ❌       |
| failed             | ✅     | ❌           | ❌            | ❌        | ❌         | —        |

**失败后到账**（`PAYMENT_SUCCESS_WEBHOOK_SOURCE_STATUSES`）：网关确认收款说明钱已经到了，此前的失败只是中间结果——
WayForPay 换卡重试（先 Declined 后 Approved）、NOWPayments 补足差额（partially_paid → finished）、
每日 cron 把超过 12 小时的 pending 标成 failed 之后才到账，都会从失败终态恢复为 `paid`。

**金额核对**：写入 `paid` 前，WayForPay（回调币种为 USD 时）核对 `amount`、NOWPayments 核对 `price_amount`
与订单所有行的金额合计（容差 1 分）；EPay 用我方商户密钥查单确认（见第 7 节）。不一致时不改状态，只记 error 日志。

**出错重试**：数据库更新失败时，WayForPay / NOWPayments 回调返回 500、EPay 回调返回 `fail`，让网关重发，
而不是确认收到后让已付款订单一直停在 pending。

**退款类 Webhook**:

| 当前状态          | → refund_processing | → refunded |
| ----------------- | ------------------- | ---------- |
| paid              | ✅                  | ✅         |
| confirmed         | ✅                  | ✅         |
| delivering        | ✅                  | ✅         |
| refunding         | ✅                  | ✅         |
| refund_processing | ✅                  | ✅         |

### 5.4 用户/客户端可执行的转换

| 当前状态   | → widget_load_failed | → refunding         |
| ---------- | -------------------- | ------------------- |
| pending    | ✅ (客户端)          | ❌                  |
| paid       | ❌                   | ✅ (邮件确认后)     |
| confirmed  | ❌                   | ✅ (邮件确认后)     |
| delivering | ❌                   | ✅ (邮件确认后)     |

**退款需邮件确认**（`app/actions/track-donation.ts`）：捐赠编号会出现在公开捐赠列表上，「邮箱 + 编号」不足以
证明身份。`requestRefund` 只校验资格并向捐赠登记的邮箱发送确认链接（签名令牌，24 小时有效，见
`lib/refund-token.ts`）；捐赠者在 `/track-donation/confirm-refund` 页面按下确认后，`confirmRefund` 才执行退款。

**先锁定再退款**：`confirmRefund` 先用条件更新把可退行 `paid/confirmed/delivering → refunding`，只有全部锁定成功
才调用网关；并发的第二次确认锁不到行，直接返回 `alreadyRefunding`。网关明确拒绝（WayForPay Declined）时
把这些行恢复为各自的原状态；结果未知时保持 `refunding` 供人工跟进。

### 5.5 状态变化来源汇总

| 变化来源              | 说明                                                                              | 约束层级         |
| --------------------- | --------------------------------------------------------------------------------- | ---------------- |
| **用户创建**          | 只能创建 `pending`（Server Action 校验后由 service_role 写入，客户端无 INSERT 权限） | Server Action + 数据库白名单 |
| **客户端**            | `pending` → `widget_load_failed`                                                  | `mark_donation_widget_failed()` 函数 |
| **WayForPay Webhook** | 支付/退款状态                                                                     | 源状态过滤 + 数据库白名单 |
| **EPay Webhook / 对账** | 仅支付成功（查单确认后 → `paid`）；退款无 webhook，同步返回结果                 | 查单 + 数据库白名单 |
| **用户退款**          | 邮件确认后 `paid/confirmed/delivering` → `refunding` → 网关结果                   | 乐观锁 + 数据库白名单 |
| **管理员**            | `paid→confirmed→delivering→completed`，`refunding→refunded`                       | 数据库触发器强制 |

---

## 6. WayForPay 状态映射

### 6.1 WayForPay 状态常量

**文件**: `lib/payment/wayforpay/server.ts`

```typescript
export const WAYFORPAY_STATUS = {
  APPROVED: 'Approved',
  IN_PROCESSING: 'inProcessing',
  WAITING_AUTH_COMPLETE: 'WaitingAuthComplete',
  PENDING: 'Pending',
  DECLINED: 'Declined',
  EXPIRED: 'Expired',
  REFUND_IN_PROCESSING: 'RefundInProcessing',
  REFUNDED: 'Refunded',
  VOIDED: 'Voided',
} as const
```

### 6.2 状态映射表

| WayForPay 状态        | 系统状态            | 说明                 |
| --------------------- | ------------------- | -------------------- |
| `Approved`            | `paid`              | 支付成功             |
| `WaitingAuthComplete` | `paid`              | 3DS 验证完成         |
| `inProcessing`        | `processing`        | 支付处理中           |
| `Pending`             | `fraud_check`       | 反欺诈审核           |
| `Declined`            | `declined`          | 银行拒绝             |
| `Expired`             | `expired`           | 支付超时             |
| `RefundInProcessing`  | `refund_processing` | 退款处理中           |
| `Refunded`            | `refunded`          | 退款成功             |
| `Voided`              | `refunded`          | 交易作废（视为退款） |

---

## 7. EPay 状态映射

EPay（易支付）用于微信支付（wxpay）和支付宝（alipay），面向海外华人用户，以人民币（CNY）结算。

「易支付」是被多家服务商各自部署的同一套协议，代码按协议组织（`lib/payment/epay/`），
当前启用的服务商由 `EPAY_PROVIDER` 决定。详见 [EPay 集成文档](EPAY_INTEGRATION.md)。

### 7.1 支付 Webhook 映射

EPay 支付回调通过 **GET 请求**发送（与 WayForPay/NOWPayments 的 POST 不同）。

| EPay trade_status   | 系统状态 | 说明                           |
| ------------------- | -------- | ------------------------------ |
| `TRADE_SUCCESS`     | `paid`   | 支付成功（唯一触发更新的状态） |
| 其他 / 缺失         | 不更新   | 忽略，仅记录日志               |

**Webhook 安全**：
1. RSA SHA256WithRSA 签名验证（平台公钥）。签名只证明回调来自平台，而平台密钥对是该易支付实例所有商户共用的；
2. 回调里的 `pid` 必须是我方商户号；
3. 用我方商户密钥调查单接口，确认该订单在平台上 `status = 1`（已支付）且金额与回调一致，才写 `paid`
   （`lib/payment/epay/settle.ts`）。否则其他商户可以建一个同订单号的单、付几分钱、把 notify_url 指向我们。

签名无效、他人商户、平台未支付等「确定不是我们的」回调返回 `"success"`（防止无限重试）；数据库或查单失败返回 `"fail"` 让平台重发。

**每日对账**：`/api/cron/reconcile-epay`（Vercel Cron，每天 03:00 UTC，需配置 `CRON_SECRET`）对近 3 天内未支付的
当前实例订单逐一查单，补记回调丢失的已支付订单。

### 7.2 退款状态流转

EPay 退款为**同步 API**，无退款 webhook。退款结果在 HTTP 响应中直接返回。

| 退款结果              | 系统状态                          | 说明                                           |
| --------------------- | --------------------------------- | ---------------------------------------------- |
| API 成功（`code=0`）  | `refunded`                        | 直接写 refunded，同时发送退款确认邮件          |
| API 拒绝（`code≠0`）  | `refunding`（人工介入标记）       | API 明确拒绝，写 refunding 供管理员识别并处理  |
| 网络错误 / 异常       | `refunding`（人工介入标记）       | 结果未知，写 refunding 供管理员识别并处理      |

> **`refunding` 作为人工介入标记**：对于 EPay，`refunding` 状态并不意味着"等待 webhook 确认"（EPay 无退款 webhook），而是一个**人工处理标记**——管理员看到此状态后应登录服务商后台确认实际退款结果；人工退完款后在后台把该笔从 `refunding` 推进到 `refunded`（会给捐赠者发退款邮件）。

> **已停运服务商不进入此流程**：历史实例（如 2026-09 停运的 QmmPay）的订单在 `requestRefund()` 中提前返回 `providerDiscontinued`，不会调用退款 API，也不会被写成 `refunding`。商户密钥只有当前启用的那一套，对旧平台既签不出有效请求、站点往往也已关停。

### 7.3 部分退款计算

当订单中只有部分 donation 行需要退款时（如已配送部分不可退），退款金额按比例计算：

```
refundRatio = refundableDonationsUSD / fullOrderUSD
refundCNY   = originalPaidCNY × refundRatio   （从 EPay 订单查询接口获取）
```

CNY 金额来源于 EPay 订单查询接口（非重新换算），避免汇率漂移导致的差额。

---

## 8. 数据库实现

### 8.1 CHECK 约束

```sql
ALTER TABLE public.donations
ADD CONSTRAINT donations_status_check CHECK (
  donation_status IN (
    'pending', 'widget_load_failed',
    'processing', 'fraud_check',
    'paid', 'confirmed', 'delivering', 'completed',
    'expired', 'declined', 'failed',
    'refunding', 'refund_processing', 'refunded'
  )
);
```

### 8.2 状态索引

```sql
-- 基础状态索引
CREATE INDEX idx_donations_status ON public.donations(donation_status);

-- 订单+状态复合索引
CREATE INDEX idx_donations_order_ref_status
    ON public.donations(order_reference, donation_status)
    WHERE order_reference IS NOT NULL;

-- 退款状态索引
CREATE INDEX idx_donations_refund_status
    ON public.donations(donation_status)
    WHERE donation_status IN ('refunding', 'refunded');
```

### 8.3 数据库视图

#### order_donations_secure

**用途**: 按订单查询捐赠（支付成功页使用）

```sql
CREATE VIEW public.order_donations_secure AS
SELECT
  d.id, d.donation_public_id, d.amount, d.donation_status, d.order_reference,
  -- 邮箱混淆
  CASE WHEN position('@' in d.donor_email) > 0 THEN
    substring(split_part(d.donor_email, '@', 1), 1, 1) || '***' || ... || '@' || ...
  ELSE '***' END AS donor_email_obfuscated,
  p.id AS project_id, p.project_name, p.project_name_i18n, p.aggregate_donations
FROM public.donations d
INNER JOIN public.projects p ON d.project_id = p.id
WHERE d.order_reference IS NOT NULL AND d.order_reference != '';
```

**特点**: 接受所有 14 种状态（无状态过滤）

#### project_stats

**用途**: 项目统计信息

**状态过滤**: 只统计 `paid`, `confirmed`, `delivering`, `completed` 状态

#### public_project_donations

**用途**: 项目详情页的捐赠列表

**状态过滤**: 只显示 `paid`, `confirmed`, `delivering`, `completed` 状态

### 8.4 数据库函数

#### get_donations_by_email_verified()

**用途**: 捐赠追踪功能 - 验证邮箱后返回该邮箱的所有捐赠

**安全特性**:

- `SECURITY DEFINER`: 使用函数所有者权限执行
- 双重验证：必须同时知道邮箱和有效的捐赠 ID
- 防止邮箱枚举攻击

#### is_admin()

**用途**: 检查当前用户是否为管理员

**实现**: 通过 `auth.jwt() ->> 'email'` 检查邮箱白名单（非简单的 `auth.uid() IS NOT NULL`）

> **安全说明**: 义卖市场引入 Email OTP 认证后，`is_admin()` 从 `auth.uid() IS NOT NULL` 改为邮箱白名单，防止普通买家被当作管理员。

### 8.5 触发器

| 触发器名称                                  | 绑定表      | 功能                          |
| ------------------------------------------- | ----------- | ----------------------------- |
| `update_project_units_trigger`              | `donations` | 自动更新项目单位数            |
| `prevent_donation_immutable_fields_trigger` | `donations` | 保护不可变字段 + 状态转换验证 |
| `donation_status_change_trigger`            | `donations` | 记录状态变更历史              |
| `update_donations_updated_at`               | `donations` | 自动更新 updated_at           |

#### update_project_units()

当捐赠状态变化时，自动更新项目的 `current_units` 字段：

- 状态从 non-counted → counted: `current_units + units`
- 状态从 counted → non-counted: `current_units - units`

#### prevent_donation_immutable_fields()

保护捐赠记录的不可变字段，并限制管理员的状态转换权限：

- Service Role 可以修改任何字段（用于 Webhooks）
- 管理员只能执行 `paid→confirmed→delivering→completed` 转换

### 8.6 RLS 策略

```sql
-- 管理员可以更新捐赠（状态转换由触发器验证）
CREATE POLICY "Admins can update donations"
ON donations FOR UPDATE TO authenticated
USING (is_admin()) WITH CHECK (is_admin());

-- 允许匿名用户将 pending 更新为 widget_load_failed
CREATE POLICY "Allow anonymous update pending to widget_load_failed"
ON public.donations FOR UPDATE TO anon, authenticated
USING (donation_status = 'pending')
WITH CHECK (donation_status = 'widget_load_failed');

-- 仅管理员可查看状态历史
CREATE POLICY "Admins can view all status history"
ON donation_status_history FOR SELECT TO authenticated
USING (is_admin());
```

---

## 9. 状态历史审计

### 9.1 表结构

**表名**: `donation_status_history`

```sql
CREATE TABLE donation_status_history (
  id BIGSERIAL PRIMARY KEY,
  donation_id BIGINT NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
  from_status TEXT,           -- 旧状态（首次创建时为 NULL）
  to_status TEXT NOT NULL,    -- 新状态
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 9.2 索引

```sql
CREATE INDEX idx_donation_status_history_donation_id ON donation_status_history(donation_id);
CREATE INDEX idx_donation_status_history_changed_at ON donation_status_history(changed_at DESC);
CREATE INDEX idx_donation_status_history_to_status ON donation_status_history(to_status);
```

### 9.3 查询示例

```sql
-- 查询某笔捐赠的状态历史
SELECT from_status, to_status, changed_at
FROM donation_status_history
WHERE donation_id = 123
ORDER BY changed_at;

-- 查询今天所有退款状态变更
SELECT d.donation_public_id, h.from_status, h.to_status, h.changed_at
FROM donation_status_history h
JOIN donations d ON d.id = h.donation_id
WHERE h.to_status IN ('refunding', 'refund_processing', 'refunded')
  AND h.changed_at >= CURRENT_DATE;
```

---

## 10. 应用层实现

### 10.1 状态工具库

**文件**: `lib/donation-status.ts`

提供统一的状态常量、分组和辅助函数：

```typescript
// 状态判断辅助函数
export function isSuccessStatus(status: DonationStatus): boolean
export function isFailedStatus(status: DonationStatus): boolean
export function isRefundStatus(status: DonationStatus): boolean
export function canRequestRefund(status: DonationStatus): boolean
export function canViewResult(status: DonationStatus): boolean
export function getNextAllowedStatuses(status: DonationStatus): DonationStatus[]
export function isValidAdminTransition(from: DonationStatus, to: DonationStatus): boolean
export function needsFileUpload(from: DonationStatus, to: DonationStatus): boolean
export function getStatusGroup(status: DonationStatus): StatusGroup

// UI 相关
export const STATUS_COLORS: Record<DonationStatus, { bg: string; text: string }>
export const MAIN_FLOW_STATUSES: readonly DonationStatus[]
```

### 10.2 Server Actions

| Action                       | 文件                            | 状态操作                                            |
| ---------------------------- | ------------------------------- | --------------------------------------------------- |
| `createWayForPayDonation()`  | `app/actions/donation.ts`       | 创建 `pending` 状态记录                             |
| `createNowPaymentsDonation()`| `app/actions/donation.ts`       | 创建 `pending` 状态记录                             |
| `createEPayDonation()`       | `app/actions/donation.ts`       | 创建 `pending` 状态记录，返回支付跳转 URL           |
| `requestRefund()`            | `app/actions/track-donation.ts` | 更新为 `refunding` 或（EPay 成功时）`refunded`      |
| `updateDonationStatus()`     | `app/actions/admin.ts`          | 管理员状态转换                                      |
| `getAdminDonations()`        | `app/actions/admin.ts`          | 获取捐赠及状态历史                                  |

### 10.3 Webhook 处理

**WayForPay** (`app/api/webhooks/wayforpay/route.ts`，POST):

```typescript
// 支付 Webhook 可更新的状态
const PAYMENT_WEBHOOK_ALLOWED_FROM = ['pending', 'processing', 'fraud_check', 'widget_load_failed']

// 退款 Webhook 可更新的状态
const REFUND_WEBHOOK_ALLOWED_FROM = [
  'paid', 'confirmed', 'delivering', 'refunding', 'refund_processing',
]
```

**EPay** (`app/api/webhooks/epay/route.ts`，**GET**):

- 仅处理 `trade_status === 'TRADE_SUCCESS'`，写 `paid`
- 使用 RSA SHA256WithRSA 验签（平台公钥）
- 签名无效时仍返回纯文本 `"success"` 防止平台无限重试，但不更新 DB
- 无退款 webhook（退款结果由 `requestRefund()` 同步处理）

---

## 11. UI 组件

### 11.1 状态徽章

**文件**: `components/donation-display/DonationStatusBadge.tsx`

使用 `STATUS_COLORS` 从工具库获取颜色配置。

| 状态                             | 背景色          | 文字色            |
| -------------------------------- | --------------- | ----------------- |
| `pending`                        | `bg-yellow-100` | `text-yellow-800` |
| `paid`, `confirmed`, `completed` | `bg-green-100`  | `text-green-800`  |
| `delivering`                     | `bg-blue-100`   | `text-blue-700`   |
| `declined`, `failed`             | `bg-red-100`    | `text-red-800`    |
| `refunding`, `refund_processing` | `bg-orange-100` | `text-orange-800` |
| `refunded`, `expired`            | `bg-gray-100`   | `text-gray-700`   |

### 11.2 状态流程图组件

**文件**: `components/donation-display/DonationStatusFlow.tsx`

显示两条流程：

- **主流程**: `paid → confirmed → delivering → completed`
- **退款流程**: `refunding → refunded`

### 11.3 管理员状态进度组件

**文件**: `components/admin/DonationStatusProgress.tsx`

### 11.4 UI 功能状态依赖

| 功能           | 条件                                        | 组件                                   |
| -------------- | ------------------------------------------- | -------------------------------------- |
| "查看结果"按钮 | `status === 'completed'`                    | ProjectDonationList, TrackDonationForm |
| 退款按钮       | `canRequestRefund(status)`                  | TrackDonationForm                      |
| 管理员状态编辑 | `getNextAllowedStatuses(status).length > 0` | DonationEditModal                      |
| 批量编辑       | `canBatchEdit(status)`                      | DonationsTable                         |

---

## 12. 国际化

### 12.1 翻译键

**路径**: `trackDonation.status.*`

| 状态         | 英文               | 中文       | 乌克兰语             |
| ------------ | ------------------ | ---------- | -------------------- |
| `pending`    | Payment Pending    | 等待支付   | Очікує оплати        |
| `paid`       | Payment Received   | 已收到款项 | Оплату отримано      |
| `confirmed`  | Confirmed          | 已确认     | Підтверджено         |
| `delivering` | In Progress        | 配送中     | В процесі            |
| `completed`  | Completed          | 已完成     | Завершено            |
| `refunding`  | Refund In Progress | 退款处理中 | Повернення в процесі |
| `refunded`   | Refunded           | 已退款     | Повернуто            |

> 注: `refunding` 和 `refund_processing` 使用相同的翻译，对用户而言都表示"退款处理中"

---

## 13. 约束分析与一致性检查

### 13.1 约束强度分析

| 约束类型        | 数据库强制 | 应用层验证           | 绕过风险 |
| --------------- | ---------- | -------------------- | -------- |
| 管理员状态转换  | ✅ 触发器  | ✅ admin.ts          | 低       |
| Webhook状态转换 | ❌ 无约束  | ✅ 软过滤            | 中       |
| 用户创建pending | ✅ RLS     | ✅ donation.ts       | 低       |
| 用户退款请求    | ❌ 无约束  | ✅ track-donation.ts | 中       |

### 13.2 一致性确认

| 检查项                 | 状态                   |
| ---------------------- | ---------------------- |
| 类型定义 vs 数据库约束 | ✅ 一致 (14种)         |
| 翻译文件覆盖           | ✅ 完整 (3语言×14状态) |
| 触发器状态列表         | ✅ 完整 (14种)         |
| UI组件switch覆盖       | ✅ 完整 (含default)    |
| 项目计数逻辑           | ✅ 正确 (4种计入)      |
| 公开可见性             | ✅ 正确 (4种公开)      |

### 13.3 设计注意事项

1. **Service Role 无状态转换约束**
   - 设计: 数据库触发器只对管理员强制状态转换规则
   - 影响: Webhook 可执行任意状态转换（仅受应用层软过滤）
   - 缓解: 应用层 `transitionableStatuses` 过滤器提供额外保护

2. **Declined 状态的双重含义**
   - 需要区分: 支付被拒 vs 退款被拒
   - 当前实现: 根据当前状态判断

3. **批量编辑 delivering 状态的限制**
   - 设计: `delivering→completed` 需要上传文件，不支持批量

4. **EPay 的 `refunding` 含义与其他支付方式不同**
   - WayForPay：`refunding` = 退款已发起，等待 webhook 确认（异步）
   - EPay：`refunding` = 退款 API 拒绝或网络异常，需**人工介入**（无 webhook）
   - 管理员看到 EPay 订单的 `refunding` 状态，应登录服务商后台确认实际退款结果，必要时手动退款或联系用户

---

## 14. 相关文件索引

### 14.1 核心文件

| 文件路径                              | 作用                                               |
| ------------------------------------- | -------------------------------------------------- |
| `lib/donation-status.ts`              | 状态工具库（常量、分组、辅助函数）                 |
| `types/index.ts`                      | 重新导出类型定义                                   |
| `lib/payment/wayforpay/server.ts`     | WayForPay 状态常量                                 |
| `lib/payment/epay/server.ts`          | EPay 支付创建 / 订单查询 / 退款处理                |
| `lib/payment/epay/providers.ts`       | EPay 服务商注册表（当前启用 / 已停运实例）         |
| `lib/payment/epay/crypto.ts`          | EPay RSA 签名与验签                                |
| `lib/payment/epay/types.ts`           | EPay API 类型定义                                  |
| `app/api/webhooks/wayforpay/route.ts` | WayForPay Webhook 处理和状态映射                   |
| `app/api/webhooks/epay/route.ts`      | EPay Webhook 处理（GET 请求，仅支付成功）          |
| `app/actions/donation.ts`             | 创建捐赠（pending 状态，含 EPay）                  |
| `app/actions/track-donation.ts`       | 追踪捐赠和退款请求（含 EPay 同步退款流程）         |
| `app/actions/admin.ts`                | 管理员状态更新                                     |

### 14.2 UI 组件

| 文件路径                                              | 作用                   |
| ----------------------------------------------------- | ---------------------- |
| `components/donation-display/DonationStatusBadge.tsx` | 状态徽章               |
| `components/donation-display/DonationStatusFlow.tsx`  | 状态流程图             |
| `components/admin/DonationStatusProgress.tsx`         | 管理员进度指示器       |
| `components/admin/DonationsTable.tsx`                 | 捐赠表格（含状态筛选） |
| `components/admin/DonationEditModal.tsx`              | 捐赠编辑弹窗           |
| `components/admin/BatchDonationEditModal.tsx`         | 批量编辑弹窗           |

### 14.3 数据库相关

| 内容        | 位置                                                         |
| ----------- | ------------------------------------------------------------ |
| 完整 Schema | `supabase/migrations/20260109000000_baseline.sql` + 增量迁移 |
| 架构文档    | `docs/DONATION_DATABASE_SCHEMA.md`                           |

---

## 15. 附录

### 15.1 已移除的状态

| 状态             | 移除日期   | 原因                                       |
| ---------------- | ---------- | ------------------------------------------ |
| `user_cancelled` | 2025-12-24 | 客户端检测不可靠，无法准确判断用户主动取消 |

### 15.2 常见问题

**Q: 为什么 `refunding` 和 `refund_processing` 显示相同的翻译？**

A: 对用户而言，这两个状态都表示"退款处理中"，区分仅在于内部流程追踪。

**Q: 管理员能否跳过状态？**

A: 不能。管理员只能按照 `paid → confirmed → delivering → completed` 的顺序逐步推进。这由数据库触发器强制执行。

**Q: Service Role 有什么特殊权限？**

A: Service Role（用于 Webhooks）可以执行任意状态转换，不受管理员转换限制。这是因为支付网关回调需要根据实际支付结果设置状态。

**Q: EPay 订单的 `refunding` 状态是否和其他支付方式一样？**

A: 不一样。对于 WayForPay，`refunding` 表示退款已发起、等待 webhook 自动推进。对于 EPay，由于退款 API 是同步的（无 webhook），`refunding` 表示退款 API **拒绝或网络失败**，需要管理员登录服务商后台手动确认并处理。

**Q: EPay 退款成功的流程是什么？**

A: `requestRefund()` 直接调用 EPay 退款 API，若 `code === 0` 则立即将 donation 更新为 `refunded` 并发送退款确认邮件，整个过程无需 webhook。

### 15.3 历史重构记录

**2026-01-09: 状态逻辑集中化重构**

将分散在 15+ 个文件中的状态判断逻辑集中到 `lib/donation-status.ts`：

- 创建统一的状态常量和分组
- 提供类型安全的辅助函数
- 减少代码重复约 60%
- 实现单一数据源原则

---

**文档版本**: 3.2.0
**维护者**: Way to Future UA Team
**最后更新**: 2026-08-02
