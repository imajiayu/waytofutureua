# 2026 圣诞礼物项目页 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 上线 `/donate/8`，三种语言，按份认捐，$15 一份。

**Architecture:** 新建 `Project8` 详情页，文案在 `project-8-{locale}.json`。捐赠表单、进度和支付都用现有代码，不改数据库结构。

**Tech Stack:** Next.js 15、next-intl、Tailwind

**Spec:** `docs/superpowers/specs/2026-12-03-christmas-2026-gifts-design.md`

## Global Constraints

- 样式同新版邮件：白底、`ukraine-blue-500`、无衬线字体（标题加 `font-body`）、照片不加遮罩、无渐变和动画
- 不写孩子姓名、礼物清单和去年的人数、金额
- 中文用平实的书面语
- 地址 3 在村名确认前不写村名；地址 4 只写街名
- 不提交、不推送、不写生产数据库

## Review Focus

- 数据库里还没有项目 8：`/donate/8` 返回 404，其他项目不受影响
- 内容 JSON 加载失败：显示 `contentNotAvailable`，不白屏
- 已填了一半捐赠表单的人点「查看 2025 年的项目」：新标签页打开，表单内容不丢
- 手机宽度下长地址换行，不横向溢出

项目没有自动化测试框架，以上各项在任务 2 中用浏览器检查。

---

### Task 1: 详情页

**Files:**
- Create: `components/projects/detail-pages/Project8/{index.tsx,types.ts,sections/}`
- Create: `public/content/projects/project-8-{en,zh,ua}.json`
- Create: `public/images/projects/project-8/card/bg.webp`（复制 `project-3/results/group-photo-3.webp`）
- Modify: `lib/projects/supported.ts`、`app/[locale]/donate/DonatePageClient.tsx`、`messages/{en,zh,ua}.json`（`projects.sectionNav.lastYear`）、`CLAUDE.md`（详情页表格）

- [ ] 写类型、三语内容和组件。区块顺序：封面和标题、SectionNav、介绍和地址（`p8-introduction`）、进度（`p8-project-progress`）、去年的照片（`p8-last-year`）
- [ ] 注册到 `SUPPORTED_PROJECT_IDS` 和 `renderProjectDetail`
- [ ] `npm run type-check && npm run lint` 通过

### Task 2: 浏览器检查

- [ ] 用本地代理给 `project_stats` 的返回结果补一条项目 8，不写生产库
- [ ] 三种语言各看桌面和手机宽度，逐项检查 Review Focus
- [ ] `npm run build` 通过
