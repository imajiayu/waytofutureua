# Way to Future UA - 项目技术文档

> 一个现代化的公益捐赠平台，支持多语言、在线支付和捐赠追踪

---

## 重要提示：数据库相关事项

**在处理任何数据库相关任务前，请先阅读以下文件：**

1. **`docs/DONATION_DATABASE_SCHEMA.md`** - 捐赠模块数据库架构文档
2. **`docs/DONATION_STATUS.md`** - 捐赠状态系统技术文档
3. **`docs/MARKET_DATABASE_SCHEMA.md`** - 义卖市场模块数据库架构文档
4. **`docs/MARKET_STATUS.md`** - 义卖市场状态系统技术文档
5. **`supabase/migrations/`** - 全部迁移文件（baseline + 增量），是数据库结构的权威来源

这些文件包含了数据库的完整定义，是理解和修改数据库结构的权威来源。

---

## 项目概述

**当前版本**: 2.9.0
**开发状态**: 生产就绪

### 主要特性

- 多语言支持 (en/zh/ua)
- WayForPay 支付网关集成（法币，银行卡）
- NOWPayments 加密货币支付集成
- EPay 易支付集成（微信支付 / 支付宝，面向海外华人用户），服务商可配置切换
- Supabase 实时数据同步
- Resend 多语言邮件通知
- 捐赠追踪与订单分组
- 管理员后台（项目/捐赠/订阅管理）
- Cloudinary 图像处理 + 人脸隐私保护
- 物资捐赠（按单位拆分）和金额捐赠（聚合模式）
- 14 个捐赠状态，完整支付和退款流程
- 邮件订阅系统
- 邮件转发功能（入站邮件自动转发）
- 捐赠状态审计追踪
- 线下捐赠录入（admin 手动把平台外收到的捐款记为 `paid`，`payment_method = 'Offline'`，不可在线退款）
- 义卖市场（Email OTP 认证、固定价格商品、WayForPay 支付、订单管理、凭证上传）
- 转化漏斗分析（页面浏览 + CTA 点击事件，admin 后台「曝光 → 意图 → 成功」漏斗）
- 捐赠者评论（全站评论墙，凭「邮箱 + 已支付捐赠编号」发表，无需登录；展示评论者捐过的项目，后台可隐藏/精选/删除）

---

## 技术栈

| 类型 | 技术                                                                               |
| ---- | ---------------------------------------------------------------------------------- |
| 前端 | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, next-intl             |
| 后端 | Supabase (PostgreSQL + Auth), WayForPay, NOWPayments, EPay, Resend, Cloudinary     |
| 部署 | Vercel, Supabase Cloud                                                             |

---

## 数据库架构

> **完整定义**: `supabase/migrations/` 目录下全部 SQL 文件
> **文档概览**: [docs/DONATION_DATABASE_SCHEMA.md](docs/DONATION_DATABASE_SCHEMA.md) | [docs/MARKET_DATABASE_SCHEMA.md](docs/MARKET_DATABASE_SCHEMA.md)

### 核心表

| 表                            | 说明                                         |
| ----------------------------- | -------------------------------------------- |
| `projects`                    | 项目信息和进度                               |
| `donations`                   | 捐赠记录和支付详情                           |
| `email_subscriptions`         | 邮件订阅                                     |
| `donation_status_history`     | 状态转换历史                                 |
| `market_items`                | 义卖商品（标题、价格、库存、状态）           |
| `market_orders`               | 义卖订单（买家、商品、金额、收货地址、物流） |
| `market_order_status_history` | 义卖订单状态历史                             |
| `page_views`                  | 页面浏览 + CTA 点击事件（append-only，无自动清理，保留策略待决策） |
| `donor_comments`              | 捐赠者评论（写入只走 `submit_donor_comment()`，公开读取只走 `public_donor_comments` 视图） |

### 捐赠状态 (14个)

| 分类   | 状态                                   |
| ------ | -------------------------------------- |
| 支付前 | pending, widget_load_failed            |
| 处理中 | processing, fraud_check                |
| 已支付 | paid, confirmed, delivering, completed |
| 失败   | expired, declined, failed              |
| 退款   | refunding, refund_processing, refunded |

**管理员可修改**: paid → confirmed → delivering → completed；人工退款后 refunding → refunded

### 义卖订单状态 (7个)

| 分类   | 状态                        |
| ------ | --------------------------- |
| 支付前 | pending, widget_load_failed |
| 已支付 | paid, shipped, completed    |
| 失败   | expired, declined           |

**管理员可推进**: paid → shipped（需快递单号+发货凭证） → completed（需资金用途凭证）

### 项目类型 (2x2)

| 字段                  | 值    | 含义                                                  |
| --------------------- | ----- | ----------------------------------------------------- |
| `is_long_term`        | true  | 长期项目，无结束日期，无目标上限                      |
| `is_long_term`        | false | 固定期限项目，有结束日期和目标                        |
| `aggregate_donations` | true  | 聚合项目，按金额捐赠（`target_units` = 目标金额）     |
| `aggregate_donations` | false | 非聚合项目，按单位捐赠（`target_units` = 目标单位数） |

**关键字段语义**：

- `current_units`：触发器每条 donation 记录 +1
  - 非聚合项目：每单位创建一条记录 → `current_units` = 单位数
  - 聚合项目：每笔捐赠一条记录 → `current_units` = 订单数（不用于进度计算）
- `total_raised`：累计金额（视图计算 SUM(amount)）
- `target_units`：非聚合=目标单位数，聚合=目标金额

**进度计算**（`project_stats` 视图 + UI 组件）：

- 聚合项目：`total_raised / target_units`（金额/目标金额）
- 非聚合项目：`current_units / target_units`（单位数/目标单位数）

**UI 展示逻辑**（`ProjectCard`, `ProjectProgressSection`）：

| 项目类型          | 进度条数据源    | 结束日期 | 当前单位数 |
| ----------------- | --------------- | -------- | ---------- |
| 固定期限 + 非聚合 | `current_units` | ✅ 显示  | ❌         |
| 固定期限 + 聚合   | `total_raised`  | ✅ 显示  | ❌         |
| 长期 + 非聚合     | ❌ 无进度条     | ❌       | ✅ 显示    |
| 长期 + 聚合       | ❌ 无进度条     | ❌       | ❌         |

### 数据库函数

> 完整列表见 `supabase/migrations/` 和 `docs/` 下的架构文档。

**关键 SECURITY DEFINER 函数**（仅 service_role 可调用）：

- `decrement_stock()` / `restore_stock()` — 原子库存操作
- `expire_stale_market_orders()` — cron 清理超时订单并恢复库存

**触发器保护**：不可变字段保护（`prevent_*_immutable_fields`）、状态历史记录（`log_*_status_change`）、项目单位数自动更新（`update_project_units`）。

---

## 目录结构

```
waytofutureua/
├── app/
│   ├── [locale]/                 # 国际化路由
│   │   ├── page.tsx              # 主页
│   │   ├── donate/               # 捐赠流程
│   │   │   ├── [id]/             # 项目直链路由（SSR + SEO，/donate/{id}）
│   │   │   └── success/          # 支付成功页
│   │   ├── track-donation/       # 捐赠追踪（confirm-refund/ 为退款确认邮件的落地页）
│   │   ├── comments/             # 捐赠者评论墙
│   │   ├── unsubscribed/         # 取消订阅页
│   │   ├── market/               # 义卖市场
│   │   │   ├── [itemId]/         # 商品详情
│   │   │   ├── orders/           # 买家订单列表
│   │   │   └── success/          # 支付成功页
│   │   ├── privacy-policy/       # 隐私政策
│   │   └── public-agreement/     # 公开协议
│   ├── admin/                    # 管理员后台
│   │   ├── login/                # 登录
│   │   ├── projects/             # 项目管理
│   │   ├── donations/            # 捐赠管理
│   │   ├── subscriptions/        # 订阅管理
│   │   ├── market/               # 义卖管理（商品 + 订单）
│   │   ├── comments/             # 捐赠者评论管理（隐藏 / 精选 / 删除）
│   │   └── analytics/            # 转化漏斗分析
│   ├── actions/                  # Server Actions
│   │   ├── admin.ts              # 管理员操作 barrel（re-export 自 admin/）
│   │   ├── admin/                # 拆分：auth / projects / donations / offline-donations / donation-files / analytics / donor-comments
│   │   ├── donation.ts           # 捐赠创建
│   │   ├── donation-result.ts    # 结果查询
│   │   ├── track-donation.ts     # 追踪和退款（requestRefund 发确认邮件，confirmRefund 执行）
│   │   ├── subscription.ts       # 订阅操作
│   │   ├── donor-comments.ts     # 捐赠者评论提交 + 加载更多
│   │   ├── email-broadcast.ts    # 群发邮件
│   │   ├── email-history.ts      # 邮件发送历史（Resend /emails API）
│   │   ├── market-auth.ts        # 义卖 Email OTP 认证
│   │   ├── market-sale.ts        # 义卖下单 + 支付参数
│   │   ├── market-items.ts       # 公开商品/订单查询
│   │   ├── market-order.ts       # 买家订单查询
│   │   ├── market-order-files.ts # 凭证文件上传/查询/删除
│   │   └── market-admin.ts       # 管理员商品和订单管理
│   └── api/
│       ├── webhooks/wayforpay/   # WayForPay 捐赠支付回调
│       ├── webhooks/wayforpay-market/ # WayForPay 义卖支付回调
│       ├── webhooks/nowpayments/ # NOWPayments 加密货币回调
│       ├── webhooks/epay/        # EPay 微信/支付宝回调（GET 请求）
│       ├── cron/reconcile-epay/  # EPay 每日对账（Vercel Cron，需 CRON_SECRET）
│       ├── webhooks/resend-inbound/ # 入站邮件转发
│       ├── donations/            # 捐赠 API
│       ├── donate/success-redirect/ # 重定向
│       ├── track/                # 分析事件上报（anon INSERT page_views）
│       └── unsubscribe/          # 取消订阅
├── components/
│   ├── common/                   # 通用 UI 组件 (BottomSheet, CopyButton, ImageLightbox)
│   ├── layout/                   # 布局组件 (Navigation, Footer, GlobalLoadingSpinner)
│   ├── icons/                    # 内联 SVG 图标
│   ├── home/                     # 主页组件
│   ├── projects/                 # 项目组件
│   │   ├── detail-pages/         # 项目详情页
│   │   └── shared/               # 共享组件
│   ├── donate-form/              # 捐赠表单 (DonationFormCard, 支付组件, WechatAlipaySelector)
│   ├── donation-display/         # 捐赠展示 (状态徽章、流程图、结果查看器)
│   ├── donor-comments/           # 捐赠者评论 (表单、列表、卡片、项目标签、首页精选)
│   ├── analytics/                # 分析组件 (PageViewTracker — 渲染 null 的 view 上报组件)
│   └── admin/                    # 管理员组件
├── lib/
│   ├── supabase/                 # 数据库集成
│   ├── wayforpay/                # WayForPay 支付集成（捐赠）
│   ├── payment/nowpayments/      # NOWPayments 加密货币集成
│   ├── payment/epay/             # EPay 易支付集成（providers.ts / crypto.ts / types.ts / server.ts）
│   ├── market/                   # 义卖工具 (状态、验证、WayForPay、工具函数)
│   ├── analytics/                # 客户端分析上报 (track.ts — sessionStorage sid + 30s 去重 + sendBeacon)
│   ├── projects/                 # 项目元数据（supported IDs、内容 JSON loader）
│   ├── email/                    # 邮件服务
│   │   ├── templates/            # 邮件模板
│   │   └── senders/              # 发送器
│   ├── cloudinary.ts             # 图像处理
│   ├── validations.ts            # Zod 验证
│   ├── i18n-utils.ts             # 国际化工具
│   └── hooks/                    # 自定义 React Hooks
├── messages/                     # 翻译文件 (en/zh/ua)
├── public/
│   ├── content/projects/         # 项目内容 JSON (project-X-{locale}.json)
│   ├── content/market/           # 义卖商品内容 JSON (item-X-{locale}.json)
│   ├── images/projects/          # 项目图片 (project-X/)
│   ├── images/market/            # 义卖商品图片 (item-X/)
│   └── images/email/             # 邮件图片（JPG / PNG，先部署再发信）
├── types/                        # TypeScript 类型
├── supabase/migrations/          # 数据库迁移文件（baseline + 增量）
└── docs/
    ├── DONATION_DATABASE_SCHEMA.md  # 捐赠模块数据库架构
    ├── DONATION_STATUS.md           # 捐赠状态系统
    ├── MARKET_DATABASE_SCHEMA.md    # 义卖市场数据库架构
    └── MARKET_STATUS.md             # 义卖市场状态系统
```

---

## 关键组件与模式

> 路由结构见 `app/` 目录，组件清单见各 `components/*/` 目录。以下只记录**非显而易见的模式**。

### 布局组件 (`components/layout/`)

| 组件                 | 说明                                            |
| -------------------- | ----------------------------------------------- |
| Navigation           | 导航栏                                          |
| Footer               | 页脚                                            |
| GlobalLoadingSpinner | 全局页面导航加载蒙版（全站唯一 loading 指示器） |

**页面导航加载规范**：全站统一使用 `GlobalLoadingSpinner`，**不使用** Next.js `loading.tsx` 约定文件。新增页面导航时，在触发 `router.push` 的组件中使用以下模式：

```typescript
const pathname = usePathname()
const [isNavigating, setIsNavigating] = useState(false)
useEffect(() => { setIsNavigating(false) }, [pathname])

// 点击时
setIsNavigating(true)
router.push('/target')

// 渲染
<GlobalLoadingSpinner isLoading={isNavigating} />
```

### 项目详情页 (`components/projects/detail-pages/`)

每个项目由三部分组成：

| 项目     | 组件目录                 | 内容 JSON                                           | 图片目录                            |
| -------- | ------------------------ | --------------------------------------------------- | ----------------------------------- |
| Project0 | `detail-pages/Project0/` | `public/content/projects/project-0-{en,zh,ua}.json` | `public/images/projects/project-0/` |
| Project3 | `detail-pages/Project3/` | `public/content/projects/project-3-{en,zh,ua}.json` | `public/images/projects/project-3/` |
| Project4 | `detail-pages/Project4/` | `public/content/projects/project-4-{en,zh,ua}.json` | `public/images/projects/project-4/` |
| Project5 | `detail-pages/Project5/` | `public/content/projects/project-5-{en,zh,ua}.json` | `public/images/projects/project-5/` |
| Project6 | `detail-pages/Project6/` | `public/content/projects/project-6-{en,zh,ua}.json` | `public/images/projects/project-6/` |
| Project7 | `detail-pages/Project7/` | `public/content/projects/project-7-{en,zh,ua}.json` | `public/images/projects/project-7/` |
| Project8 | `detail-pages/Project8/` | `public/content/projects/project-8-{en,zh,ua}.json` | `public/images/projects/project-8/` |

组件目录结构：

- `index.tsx` - 主组件入口
- `types.ts` - 类型定义
- `sections/` - 区块组件

**新增项目时需手动集成 SectionNav（快速索引导航）：**

Section 指顶层大区块（如"项目介绍"=整个 article 卡片、"项目进度"、"捐赠成果"），不是 article 内部的子模块。

1. 在 `index.tsx` 中 import `SectionNav`（from shared）和 `useActiveSection`（from `lib/hooks/useActiveSection`）
2. 用 `useMemo` 定义 `sections` 数组，每项 `{ id, label: t('sectionNav.xxx') }`
3. 调用 `const activeSectionId = useActiveSection(sections.map(s => s.id))`
4. 在 Hero 和主内容之间渲染 `<SectionNav sections={sections} activeSectionId={activeSectionId} />`
5. 给顶层区块添加 `id`：`<article>` 加 `id="pN-introduction"`，独立的 `<FadeInSection>` 加对应 id
6. 在 `messages/{en,zh,ua}.json` 的 `projects.sectionNav` 下添加新 section 的翻译键
7. sections 数组为空时导航不渲染

### 其他组件约定

- **图标**: `components/icons/` 使用内联 SVG，替代 lucide-react 以减少 bundle 大小
- **SEO**: `components/seo/JsonLd.tsx` 提供结构化数据
- **义卖购买流**: `SaleCheckoutPanel` 封装完整的 认证 → 地址 → 支付 流程

---

## 可复用工具

> **重要**: 在实现新功能前，先检查这里是否有现成的工具可用，避免重复造轮子。

### React Hooks (`lib/hooks/`)

| Hook                                   | 说明                                       | 使用场景                               |
| -------------------------------------- | ------------------------------------------ | -------------------------------------- |
| `useBodyScrollLock(isLocked)`          | 锁定页面滚动（移动端安全）                 | Modal, Lightbox, BottomSheet, 全屏弹层 |
| `useActiveSection(sectionIds)`         | 追踪视口内可见区块（IntersectionObserver） | SectionNav 快速索引导航                |
| `useBidirectionalSticky(opts)`         | 双向 sticky 定位（侧栏高于视口时同步滚动） | 捐赠/义卖详情页桌面侧栏                |
| `useHideAtFooter(opts?)`               | 移动端滚动到 footer 时返回 `true`          | 隐藏底部 BottomSheet 避免压住 footer   |
| `useLightbox()`                        | 图片灯箱状态管理                           | 图片预览场景                           |
| `useLightboxFromUrls(urls)`            | `useLightbox` + 由 URL 列表派生 `images`   | 项目详情页（消除模板化 useMemo）       |
| `useMarketAuth()`                      | 义卖买家认证状态 + OTP Modal 控制          | 义卖页面认证流程                       |
| `useMarketItemContent(itemId, locale)` | 加载义卖商品静态内容 JSON                  | 商品详情页                             |
| `useProjectContent(projectId, locale)` | 加载项目静态内容 JSON                      | 项目详情页                             |

### 工具函数 (`lib/`)

| 文件                             | 主要导出                                                                                    | 说明                                |
| -------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------- |
| `utils.ts`                       | `cn()`, `formatCurrency()`                                                                  | 类名合并 (clsx+twMerge)、货币格式化 |
| `i18n-utils.ts`                  | `getTranslatedText()`, `formatDate()`                                                       | 数据库 i18n 字段解析、日期格式化    |
| `donation-status.ts`             | 状态常量、状态判断函数                                                                      | 捐赠状态相关的所有逻辑              |
| `payment-method.ts`              | `OFFLINE_PAYMENT_METHOD`, `isOfflineDonation()`, `isEPayDonation()`, `OnlinePaymentMethod`, `PAYMENT_METHODS`, `getSupportedPaymentMethods()` | `donations.payment_method` 取值 + 项目可选支付方式的单一数据源 |
| `payment/epay/providers.ts`      | `ACTIVE_EPAY_PROVIDER`, `EPAY_API_BASE`, `isRefundableByEPay()`, `isDiscontinuedEPayProvider()`, `isKnownEPayProvider()` | 易支付服务商注册表；换服务商的唯一改动点 |
| `market/market-status.ts`        | 商品/订单状态转换规则、判断函数                                                             | 义卖状态逻辑的单一数据源            |
| `market/market-validations.ts`   | Zod schemas                                                                                 | 义卖表单验证                        |
| `market/market-utils.ts`         | `formatMarketPrice()`                                                                       | 义卖金额格式化                      |
| `market/market-content.ts`       | 商品内容加载                                                                                | 义卖商品静态 JSON 读取              |
| `market/wayforpay.ts`            | `createMarketPayment()`                                                                     | 义卖支付参数生成                    |
| `validations.ts`                 | Zod schemas                                                                                 | 表单和 API 验证                     |
| `cloudinary.ts`                  | `processImageWithCloudinary()`                                                              | 图片处理和人脸模糊                  |
| `file-validation.ts`             | `validateMediaFiles()`, `MAX_MEDIA_FILE_SIZE`, `MIME_TO_EXT`                                | 上传文件类型/大小校验（共用）       |
| `logger.ts` / `logger-client.ts` | `logger`, `clientLogger`                                                                    | 服务端/客户端日志                   |

### Supabase 客户端 (`lib/supabase/`)

**基础客户端** (`client.ts` / `server.ts`)：

| 函数                    | 说明                           | 使用场景                            |
| ----------------------- | ------------------------------ | ----------------------------------- |
| `createClient()`        | 浏览器端客户端                 | Client Components                   |
| `createServerClient()`  | 服务端客户端（带 cookies）     | Server Components, Server Actions   |
| `createAnonClient()`    | 匿名服务端客户端（无 cookies） | 不需要用户身份的服务端查询          |
| `createServiceClient()` | Service Role 客户端            | Webhooks, SECURITY DEFINER 函数调用 |

**Server Action 封装** (`action-clients.ts`)：

| 函数                  | 说明                             | 使用场景                   |
| --------------------- | -------------------------------- | -------------------------- |
| `getAdminClient()`    | 已验证管理员客户端（含权限检查） | Admin Server Actions       |
| `getPublicClient()`   | 公开查询客户端                   | 无需认证的 Server Actions  |
| `getUserClient()`     | 当前用户客户端（带 cookies）     | 用户侧 Server Actions      |
| `getInternalClient()` | Service Role（语义别名）         | 已手动验证身份后的存储操作 |

**管理员认证** (`admin-auth.ts`): `createAuthClient()`, `getAdminUser()`

**数据查询层** (`queries.ts`): 项目和捐赠的通用查询函数（`getProjects`, `getProjectStats`, `getDonations` 等）

### 捐赠状态工具 (`lib/donation-status.ts`)

```typescript
// 状态判断
isPrePaymentStatus(status) // 是否支付前状态
isFailedStatus(status) // 是否失败状态
isRefundStatus(status) // 是否退款相关状态
canRequestRefund(status) // 是否可申请退款
canViewResult(status) // 是否可查看捐赠结果

// 状态转换
getNextAllowedStatuses(status) // 获取允许的下一状态
isValidAdminTransition(from, to) // 验证管理员状态转换
needsFileUpload(from, to) // 转换是否需要上传文件
```

---

## Server Actions

> 所有 Server Actions 位于 `app/actions/`，按模块拆分文件（`donation.ts`, `market-sale.ts`, `market-admin.ts` 等）。

**关键注意事项**：

- `createSaleOrder()` 包含原子扣库存 + 订单创建 + 支付参数生成，失败时自动回滚
- `markMarketOrderWidgetFailed()` 标记支付组件加载失败并恢复库存
- 所有状态更新 Action 使用乐观锁（`.eq('status', currentStatus)`）

---

## 业务流程

### 捐赠流程（WayForPay 银行卡）

```
1. 选择项目 → 2. 填写表单 → 3. createWayForPayDonation()
→ 4. 创建 pending 记录 → 5. 加载支付小部件
→ 6. 用户支付 → 7. Webhook 更新状态 → 8. 发送邮件
→ 9. 重定向成功页 → 10. 展示捐赠详情
```

### 捐赠流程（EPay 微信/支付宝）

```
1. 选择项目 → 2. 填写表单 → 3. 选择微信支付或支付宝
→ 4. createEPayDonation()（创建 pending 记录 + 获取支付 URL）
→ 5. 浏览器跳转服务商收银台（method='jump'，适配微信内/H5/PC）
→ 6. 用户完成支付 → 7. GET Webhook（验签 + pid + 我方密钥查单确认）→ paid → 8. 发送邮件
→ 9. 平台跳转 return_url（/donate/success）→ 10. 展示捐赠详情
```

**EPay 回调不能只看签名**：平台密钥对由该实例所有商户共用，其他商户能让平台给我们发签名合法的回调。
`settleEPayOrder()`（`lib/payment/epay/settle.ts`）用我方商户密钥查单确认已支付后才写 `paid`；
回调丢失由每日对账任务 `/api/cron/reconcile-epay` 补记。

**EPay 退款特性**：退款为同步 API，无 webhook。退款成功直接写 `refunded`；
若 API 拒绝或网络失败，写 `refunding` 作为人工介入标记，由管理员手动处理。

### 捐赠退款流程（需邮件确认）

```
追踪页（邮箱 + 已到账的捐赠编号）→ requestRefund()：校验资格，向捐赠登记邮箱发确认链接（不退款）
→ 捐赠者打开 /track-donation/confirm-refund?token=… → 按「确认退款」→ confirmRefund()
→ 先用条件更新把可退行锁成 refunding（锁不全就放弃，防并发双退）→ 调网关 → 写结果
```

捐赠编号出现在公开捐赠列表上，「邮箱 + 编号」不足以证明身份，所以退款必须经邮箱确认。
令牌是无状态 HMAC 签名（`lib/refund-token.ts`，24 小时有效，密钥默认由 `SUPABASE_SERVICE_ROLE_KEY` 派生）。
落地页 GET 只展示明细，不退款（邮件安全扫描会预取链接）。

**已停运服务商不可退款**：商户密钥只有当前启用的那一套，历史实例（如 2026-09 停运的
QmmPay）既签不出有效请求、站点往往也已关停。`requestRefund` 对其提前返回
`providerDiscontinued`，追踪页同步隐藏退款按钮——与线下捐赠同一处理位置，
避免落到 EPay 分支后把整单污染成 `refunding` 并回滚 `total_raised`。

### 捐赠管理员流程

```
paid → confirmed (确认收款)
→ delivering (开始配送)
→ completed (上传照片完成)
```

### 线下捐赠录入流程（平台外收款）

```
admin → Donations → Record Offline Donation
→ createOfflineDonation()（校验剩余目标 → 逐行生成 public_id → 批量插入 paid 记录）
→ 之后走与线上完全相同的 paid → confirmed → delivering → completed
```

**关键约束**：

- `payment_method` 固定 `'Offline'`，`currency` 固定 `'USD'`（`total_raised` 是不区分币种的 `SUM(amount)`，
  其它币种需管理员自行换算），由 RLS 策略 `Admins can insert offline donations` 强制
- **行数由项目类型决定**：聚合项目 1 行（amount = 捐赠金额）；非聚合项目 N 行（每行 amount = `unit_price`）。
  `current_units` 是逐行 +1 的计数器，非聚合项目不拆行会导致进度条算错
- 录入时**不发邮件**；`completed` 时由现有 `updateDonationStatus` 发送完成邮件
- 线下捐赠**不可在线退款**：`requestRefund` 提前返回 `offlineNotRefundable`，追踪页隐藏退款按钮
- 录错只能在数据库侧删除重录——`prevent_donation_immutable_fields` 禁止修改 `amount` / `project_id` / `donor_*` / `order_reference`

### 义卖购买流程

```
1. Email OTP 认证 → 2. 浏览商品 → 3. 选择数量 + 填写收货地址
→ 4. createSaleOrder()（原子扣库存 + 创建 pending 订单 + 生成支付参数）
→ 5. WayForPay 支付 → 6. Webhook 更新状态（paid/expired/declined）
→ 7. 重定向成功页 → 8. 查看订单列表
```

**库存管理**：`decrement_stock` / `restore_stock` 均为 SECURITY DEFINER + service_role only。
Webhook 处理 widget_load_failed → paid 恢复路径（重新扣减库存）。

### 义卖管理员流程

```
创建商品(draft) → 上架(on_sale) ↔ 下架(off_shelf)
paid → shipped (需快递单号 + 发货凭证照片)
→ completed (需资金用途凭证照片)
```

**凭证照片隐私规范**：发货凭证（快递面单照片）和资金用途凭证会通过公开购买记录展示给所有访客。管理员上传前必须手动遮盖照片中的收件人隐私信息（姓名、手机号、详细地址），仅保留快递单号和物流信息可见。

---

## 开发配置

### 环境变量

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# WayForPay
WAYFORPAY_MERCHANT_ACCOUNT=
WAYFORPAY_SECRET_KEY=

# Resend
RESEND_API_KEY=
RESEND_FROM_EMAIL=

# NOWPayments (加密货币)
NOWPAYMENTS_API_KEY=
NOWPAYMENTS_IPN_SECRET=

# EPay 易支付 (微信支付 / 支付宝)
EPAY_PROVIDER=            # 当前启用实例，见 lib/payment/epay/providers.ts
EPAY_PID=
EPAY_MERCHANT_PRIVATE_KEY=
EPAY_PLATFORM_PUBLIC_KEY=
NEXT_PUBLIC_EPAY_USD_CNY_RATE=

# Vercel Cron（EPay 每日对账鉴权；未配置时对账接口拒绝执行）
CRON_SECRET=

# 退款确认令牌密钥（可选，缺省由 SUPABASE_SERVICE_ROLE_KEY 派生；更换会使未使用的确认链接失效）
REFUND_TOKEN_SECRET=

# Cloudinary (可选)
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# App
NEXT_PUBLIC_APP_URL=
```

### 常用命令

```bash
npm install              # 安装依赖
npm run dev              # 启动开发服务器
npm run build            # 生产构建
npm run lint             # ESLint 检查
npm run type-check       # TypeScript 类型检查（tsc --noEmit）
npm run prepare:deploy   # 部署前准备
```

### 数据库迁移

```bash
supabase login
supabase link --project-ref <ref>
supabase db push
```

### 生成类型

```bash
supabase gen types typescript --linked > types/database.ts
```

---

## 安全机制

- RLS 策略保护所有表（含 `market_*` 表）
- `is_admin()` 通过邮箱白名单判断（非 `auth.uid() IS NOT NULL`），支持两类认证用户共存（管理员密码登录 vs 买家 OTP）
- 客户端角色（anon / 非 admin 的 authenticated）对 `donations` 没有写权限：线上 pending 行由 Server Action
  完成全部校验后用 Service Role 写入（`app/actions/donation/_shared.ts`）。曾经的 anon INSERT 策略让任何人能
  自选邮箱、编号、订单号伪造记录，已于迁移 `20261206150000` 删除——不要为了「少用 Service Role」把它加回来
- `pending → widget_load_failed` 经 SECURITY DEFINER 函数 `mark_donation_widget_failed()`，只能改这一种转换
- Service Role 用于：Webhook 回调、捐赠创建与追踪/退款（Server Action 内校验后）、管理员操作、SECURITY DEFINER 函数调用
- 追踪页校验 RPC `get_donations_by_email_verified` 仅 service_role 可调，由带限流的 Server Action 调用；
  按订单查询走 `get_order_donations()`，`order_donations_secure` 视图不对客户端开放
- 支付回调写 `paid` 前核对金额（WayForPay / NOWPayments）或用我方密钥查单（EPay）；数据库出错时让网关重试
- `decrement_stock` / `restore_stock` 为 SECURITY DEFINER 函数，仅 service_role 可调用（防止买家直接操纵库存）
- 触发器保护不可变字段（捐赠 + 义卖订单）；捐赠状态转换对 admin 和 service_role 都有数据库层白名单
  （与 `lib/donation-status.ts` 同步维护），删除捐赠会快照进 `donation_deletions`
- 状态转换数据库级验证 + Server Action 乐观锁（`.eq('status', currentStatus)`）
- 邮箱混淆保护隐私（`market_orders_public` 视图 SQL 层脱敏）
- 双重验证防枚举攻击

---

## 国际化

支持 3 种语言: `en` (英文), `zh` (中文), `ua` (乌克兰语)

### 开发规范

**禁止在代码中硬编码用户可见文案。** 所有 UI 文本必须使用翻译键：

```typescript
// ❌ 错误 - 硬编码文案
<button>Submit</button>
<p>Please enter your email</p>

// ✅ 正确 - 使用翻译键
<button>{t('common.submit')}</button>
<p>{t('form.emailPlaceholder')}</p>
```

翻译文件位于 `messages/` 目录：

- `messages/en.json` - 英文
- `messages/zh.json` - 中文
- `messages/ua.json` - 乌克兰语

**例外情况：**

- 品牌名称可以硬编码，无需翻译（如 "Way to Future UA"）
- **Admin 后台**（`app/admin/`、`components/admin/`）全英文，不使用 i18n，UI 文本直接硬编码英文即可

### 使用方式

```typescript
// Server Component
const t = await getTranslations('namespace')

// Client Component
const t = useTranslations('namespace')

// 数据库 i18n 字段
getTranslatedText(project.project_name_i18n, locale, fallback)
```

---

## 部署

1. 推送到 GitHub
2. Vercel 导入项目
3. 配置环境变量
4. 部署

### 部署后配置

- WayForPay 捐赠 Webhook: `https://domain.com/api/webhooks/wayforpay`
- WayForPay 义卖 Webhook: `https://domain.com/api/webhooks/wayforpay-market`
- NOWPayments IPN: `https://domain.com/api/webhooks/nowpayments`
- EPay 回调（GET）: `https://domain.com/api/webhooks/epay`（notify_url 每次请求动态传入；商户后台需把生产域名加进「授权支付域名」）
- Vercel 环境变量 `CRON_SECRET`：EPay 每日对账（`vercel.json` 的 `crons`）依赖它鉴权
- Resend 域名验证 (SPF, DKIM, DMARC)
- Resend Inbound Webhook: `https://domain.com/api/webhooks/resend-inbound`
- Cloudinary 配置 (可选)

---

## 相关文档

- [捐赠模块数据库架构](docs/DONATION_DATABASE_SCHEMA.md)
- [捐赠状态系统](docs/DONATION_STATUS.md)
- [EPay 易支付集成与换服务商指南](docs/EPAY_INTEGRATION.md)
- [义卖市场数据库架构](docs/MARKET_DATABASE_SCHEMA.md)
- [义卖市场状态系统](docs/MARKET_STATUS.md)
- [Supabase 文档](https://supabase.com/docs)
- [Next.js 15 文档](https://nextjs.org/docs)
- [next-intl 文档](https://next-intl-docs.vercel.app/)

---

**文档版本**: 2.9.0
**最后更新**: 2026-09-20
