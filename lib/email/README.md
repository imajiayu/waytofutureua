# 邮件

所有邮件用同一套布局和组件，支持 en / zh / ua。发送走 Resend。

## 目录

```
lib/email/
├── config.ts          # 机构信息、颜色、字体
├── utils.ts           # 金额、地址、链接等格式化
├── send.ts            # 单封发送
├── broadcast.ts       # 群发
├── senders/           # 每种交易邮件的发送函数，业务代码调用这里
└── templates/
    ├── base/          # layout（页面框架）、components（组件）、broadcast（群发外壳）
    ├── transactional/ # 交易邮件：content.ts 是三语文案，index.ts 拼成邮件
    ├── broadcast/     # 群发邮件：index.ts 是名称和主题，content.ts 是三语正文
    └── index.ts       # 群发模板注册表
```

图片放在 `public/images/email/`，用 `emailImageUrl('文件名')` 引用。邮件里的图片来自线上地址，
所以新图片要先部署，再发信。

## 交易邮件

| 模板                     | 什么时候发                   |
| ------------------------ | ---------------------------- |
| `payment-success`        | 捐款付款成功                 |
| `donation-completed`     | 管理员把捐赠标为 `completed` |
| `refund-success`         | 退款成功                     |
| `market-order-paid`      | 义卖付款成功                 |
| `market-order-shipped`   | 管理员填写快递单号           |
| `market-order-completed` | 管理员上传资金用途凭证       |

`confirmed` 和 `delivering` 不发邮件，文案里不要承诺。

`donations.amount` 一律是美元，传 `currency: 'USD'`。只有易支付退款传实际退回的人民币金额。

## 群发邮件

管理员在后台选模板手动发送。新增一封：

1. 新建 `templates/broadcast/{name}/index.ts` 和 `content.ts`，照现有的写。
2. 在 `templates/index.ts` 里导入并注册。Vercel 上不能读文件系统，所以要手动注册。

正文里可以用 `{{project_url}}`、`{{donate_url}}`、`{{app_url}}`，取消订阅链接由外壳自动加上。

## 样式约定

- 白底单栏，最宽 560px。只用表格布局、内联样式、纯色和系统字体。
- 蓝色按钮用于查看，金色按钮（`'donate'`）只用于去捐款。
- 组件接收纯文本，转义在组件里完成，不要传 HTML。
- 图片用 JPG 或 PNG。Outlook 桌面版不显示 WebP。
- 文案写具体的事：编号、金额、日期、地点。不是每笔捐赠都有照片，不要承诺。
- 中文用书面语。乌克兰语的称呼要变格，代码做不到，所以只写「Добрий день!」。
