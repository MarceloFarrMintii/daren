# PostSprig 集成参考（简体中文）

本文是英文参考的中文对照版，内容与以下英文页面一致：[README.md](README.md)、[rest-api.md](rest-api.md)、[mcp.md](mcp.md)、[cli.md](cli.md)。机器可读的 REST 描述见 [openapi.json](openapi.json)。若两种语言有出入，以英文版和源代码为准。

REST API、MCP 服务和 CLI 调用同一个服务层（`src/lib/core/service.ts`），执行同一套防护规则（guardrails），写入同一份审计日志。

> **仅限模拟数据。** 本文描述本地开源演示版。店铺 “Lumen Skin Co. (demo)” 及其达人、商品、消息、图片和销售数据均为生成数据。本文内容未经生产环境 TikTok Shop API 验证，文中任何请求都不会发送到 TikTok。`AFILIA_MODE=live` 会启用实验性适配器，不在本文范围内。

## 快速开始（本地演示）

```bash
npm ci
npm run dev                      # 服务地址 http://127.0.0.1:3000
curl -s http://127.0.0.1:3000/api/v1/overview
npm run cli -- status
claude mcp add --transport http afilia http://127.0.0.1:3000/api/mcp
```

| 入口 | 地址 |
| --- | --- |
| 控制台 | `http://127.0.0.1:3000/` |
| REST v1 | `http://127.0.0.1:3000/api/v1`（该路径本身返回路由列表，末尾不要加 `/`） |
| MCP（Streamable HTTP） | `http://127.0.0.1:3000/api/mcp` |
| CLI | `npm run cli -- <命令>`；目标由 `AFILIA_URL` 指定（默认 `http://127.0.0.1:3000`） |

请使用 `127.0.0.1` 或 `localhost`。未配置凭据时，应用只响应 `Host` 为 `localhost`、`127.0.0.1` 或 `[::1]`（任意端口）的请求，其他主机名返回 `403`。

## 访问控制与本地操作角色

PostSprig 没有用户账号，访问由两个环境变量决定（`src/proxy.ts`、`src/lib/api/auth.ts`）。

| 配置 | 控制台 | REST `/api/v1` 与 MCP `/api/mcp` |
| --- | --- | --- |
| 两者都未设置（默认本地演示） | 本机 `Host` 可直接访问 | 本机 `Host` 可直接访问 |
| `POSTSPRIG_ADMIN_PASSWORD` 与 `AFILIA_API_KEY` 都设置且取值不同 | HTTP Basic 认证，用户名 `admin`，密码为 `POSTSPRIG_ADMIN_PASSWORD` | `Authorization: Bearer <AFILIA_API_KEY>` |
| 只设置其中一个，或两者相同 | `503`（纯文本） | `503`（纯文本） |

| 角色 | 凭据 | 审计来源 | 权限 |
| --- | --- | --- | --- |
| **操作员**（在控制台中的人） | 管理员密码；开放演示中为本机访问 | `ui` | 集成可做的一切，另外：批准或拒绝待审核邀约、修改防护规则（包括关闭审核）、维护免打扰名单、记录样品发货/签收/发布、重置演示 |
| **集成**（智能体、脚本、CLI） | API 密钥；开放演示中为本机访问 | `api`、`mcp` 或 `cli` | 读取数据、创建推广活动、规划邀约、提交邀约（默认进入审核队列）、在消息中回复、批准或拒绝样品申请 |

在开放的本地演示中，能访问该端口的人同时拥有两种角色。要分离角色，请同时设置两个密钥：密码交给负责审核的人，API 密钥交给智能体。

审计日志（`GET /api/v1/activity`，控制台“智能体与 API”页面）记录的是来源，而不是具体的人。REST 调用方可发送 `X-Afilia-Source: cli` 或 `mcp`；其他任何值（包括 `ui`）都记为 `api`。集成无法以 `ui` 身份操作。

## 审核边界

防护规则 `requireApproval` 默认为 `true`。

| 操作 | REST / MCP / CLI 是否可用 | 是否进入审核队列 |
| --- | --- | --- |
| 邀约消息：`POST /outreach/send`、`send_outreach`、`afilia send` | 可用 | **是**（`requireApproval` 开启时）。通过防护检查的条目记为 `pending_approval`；在操作员批准前不会发给达人，也不占用配额 |
| 消息回复：`POST /inbox/{id}`、`reply_to_creator`、`afilia reply` | 可用 | **否**，立即发送 |
| 样品决定：`POST /samples/review`、`review_sample_requests`、`afilia approve` / `afilia reject` | 可用 | **否**，立即生效 |
| 批准或拒绝待审核邀约 | **不可用**（`POST /api/v1/approvals` → `405`；无 MCP 工具；无 CLI 命令） | 仅控制台“邀约审核”页面 |
| 修改防护规则（含 `requireApproval`） | **不可用**（`PATCH /api/v1/guardrails` → `405`；无 MCP 工具） | 仅控制台“智能体与 API”页面 |
| 免打扰名单、重置演示、样品里程碑 | **不可用** | 仅控制台 |

操作员批准时会再次执行防护检查，已不满足条件的消息变为 `blocked`。控制台（`ui`）发出的邀约不进入队列。

由于回复和样品决定会立即生效且无法撤回，MCP 服务说明和 `weekly_affiliate_routine` 提示词都要求智能体先向操作员展示回复原文或具体决定，并在获得明确确认后再执行；这两个工具还带有 `destructiveHint: true` 标注，遵循标注的客户端会先询问用户。`plan_outreach` / `POST /outreach/plan` 只写入一条审计日志。

## 作用类型

| 类型 | 含义 | 示例 |
| --- | --- | --- |
| read（只读） | 不应产生改动 | `GET /overview`、`search_creators` |
| audit-only（仅审计） | 只写入一条审计日志 | `POST /outreach/plan`、`plan_outreach` |
| write-local（本地写入） | 只修改 PostSprig 数据 | `POST /campaigns`；`GET /inbox/{id}` 与 `read_conversation`（标记已读） |
| write-external（外部写入） | 触达达人或店铺 | `POST /outreach/send`（未进入队列时）、`POST /inbox/{id}`、`POST /samples/review` |

演示环境的附带效果：第一个请求会创建并填充 `.data/afilia.json`（或 `$AFILIA_DATA_DIR/afilia.json`）；读取配额、会话或样品时，会投递已到期的模拟达人回复，并在每周一 00:00 UTC 之后重置周配额。新会话发出后 12–81 秒内可能收到模拟回复，有时还会生成一条新的 `PENDING` 样品申请。

## 限制

| 项目 | 限制 |
| --- | --- |
| 消息、回复、模板 | 1–2000 字符（模板 0–2000） |
| 推广活动 `name` | 2–80 字符，先去除首尾空白 |
| `productId` | 1–150 字符，必须存在 |
| `commissionRate` | 1–80（百分比） |
| 达人搜索 `limit` | 1–100；默认 REST 60、MCP 20、CLI 15 |
| 规划 `limit` | 1–100；默认 REST/MCP 20、CLI 10 |
| 每次发送的 `items` | 1–100 |
| 每次审核的样品 `ids` | 1–100；`reason` ≤ 200 字符 |
| 报表 `days` | 1–90，默认 30 |
| 审计日志 `limit` | 1–300，默认 50；日志只保留最近 300 条 |
| 每周邀约配额（演示） | 300 个新会话，每周一 00:00 UTC 重置；初始数据已用 112 |

默认防护规则（服务端对所有来源执行）：

| 规则 | 默认值 | 作用 |
| --- | --- | --- |
| `maxMessagesBeforeReply` | 2（模拟店铺上限 5） | 未获回复的卖家消息达到此数时阻止邀约。消息回复可再多一条，但不超过 5 |
| `cooldownDays` | 30 | 无进行中会话、且在此期间已被发送过邀约的达人会被阻止 |
| `dailyCap` | 60 | 过去 24 小时内已发送的邀约数（所有来源） |
| `minFollowers` | 1000 | 粉丝数更少的达人会被阻止 |
| `quotaReservePct` | 10 | 已用配额达到 `floor(300 × 0.9) = 270` 时停止新邀约 |
| `requireApproval` | `true` | 见“审核边界” |
| `blockedPhrases` | `whatsapp`、`telegram`、`guaranteed sales`、`pay you outside`、`venmo` | 对邀约和回复做不区分大小写的子串匹配 |

含有未填充 `{{占位符}}` 的消息一律拒绝。

## 演示数据标识

规划或发出邀约时，若指定推广活动，该活动必须处于 `active` 状态。控制台通过审核时还会复核活动状态及商品匹配关系。已结束的活动仍保留历史记录。

每次初始化或重置后保持不变：推广活动 `cmp_vitc`（进行中）与 `cmp_spf`（已结束）；商品 `pr_vitc`、`pr_barrier`、`pr_spf`、`pr_lip`、`pr_retinal`、`pr_guasha`；会话 `cv_1`–`cv_16`；样品申请 `sa_1`–`sa_12`（`sa_1`–`sa_6` 初始为 `PENDING`）。达人 ID 形如 `cr_…`，请从 `GET /api/v1/creators` 获取；达人相关接口也接受 handle。

---

## REST API v1

约定：

- 基础地址 `http://127.0.0.1:3000/api/v1`；请求体为 JSON，未知字段会被忽略。
- 成功：状态 `200`，响应为 `{"data": …}`；唯一例外是 `GET /api/v1`，直接返回路由列表对象。
- 时间戳为 Unix 毫秒整数；金额为美元；`engagementRate` 为 0–1 小数；`commissionRate` 为百分比。

错误：

| 状态码 | 响应体 | 场景 |
| --- | --- | --- |
| `400` | `{"error":"Invalid request","issues":[…]}` | 查询参数或请求体校验失败（`issues` 为 Zod 校验信息） |
| `400` | `{"error":"Expected a JSON request body"}` | POST 请求体缺失或不是合法 JSON |
| `401` | `{"error":"Missing or invalid API key"}`，附 `WWW-Authenticate: Bearer` | 已设置密钥，但请求头缺失或错误 |
| `403` | 纯文本 | 开放演示通过非本机 `Host` 访问 |
| `404` | `{"error":"Not found"}` | 路径不存在；`GET /creators/{id}` 或 `GET /inbox/{id}` 找不到对象 |
| `405` | `{"error":"Method not allowed"}` | 路径存在但方法不对（如 `POST /approvals`、`PATCH /guardrails`） |
| `422` | `{"error":"<消息>"}` | 服务拒绝：未知的推广活动、商品、会话或样品；商品与活动不符；回复未通过检查；存储错误 |
| `503` | JSON 或纯文本 | 凭据配置错误 |

| 方法 | 路径 | 作用 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/v1` | 只读 | 路由列表与运行模式 |
| GET | `/api/v1/overview` | 只读 | KPI、配额、销售、漏斗、最近 8 条动态、推广活动、商品 |
| GET | `/api/v1/creators` | 只读 | 搜索并按匹配度（0–100）排序达人 |
| GET | `/api/v1/creators/{id}` | 只读 | 达人详情；`id` 可为 ID 或 handle（`@` 可省略，编码为 `%40`）；不存在返回 `404` |
| GET | `/api/v1/products` | 只读 | 商品 |
| GET | `/api/v1/campaigns` | 只读 | 推广活动及统计 `{sent, pending, replied}` |
| POST | `/api/v1/campaigns` | 本地写入 | 创建推广活动 |
| POST | `/api/v1/outreach/plan` | 仅审计 | 选出达人并起草消息，不发送 |
| POST | `/api/v1/outreach/send` | 外部写入，默认进入队列 | 发送或排队邀约 |
| GET | `/api/v1/approvals` | 只读 | 等待操作员审核的消息 |
| GET | `/api/v1/inbox` | 只读 | 会话列表；`?unread=1` 只返回有未读的会话 |
| GET | `/api/v1/inbox/{id}` | 本地写入（标记已读） | 完整会话及 `remainingBeforeReply`；不存在返回 `404` |
| POST | `/api/v1/inbox/{id}` | 外部写入，立即 | 回复 |
| GET | `/api/v1/inbox/{id}/suggest` | 只读 | 基于规则的回复草稿；不存在返回 `422` |
| GET | `/api/v1/samples` | 只读 | 样品申请；`?status=` 取 `PENDING`、`APPROVED`、`REJECTED`、`SHIPPED`、`CONTENT_POSTED` |
| POST | `/api/v1/samples/review` | 外部写入，立即 | 批准或拒绝样品申请 |
| GET | `/api/v1/quota` | 只读 | `{weeklyLimit, used, resetsAt}`；只有新会话占用配额 |
| GET | `/api/v1/report` | 只读 | `?days=` 1–90（默认 30）；GMV、订单、邀约（`byAgent` = mcp+api+cli，`byHuman` = ui） |
| GET | `/api/v1/guardrails` | 只读 | 当前防护规则 |
| GET | `/api/v1/activity` | 只读 | 审计日志；`?limit=` 1–300（默认 50），`?source=` 为 `ui`、`api`、`mcp`、`cli`、`system` |

### 查询参数：GET /api/v1/creators

`query`（文本，匹配 handle、名称、简介或类目）、`category`（可重复，`&` 需编码为 `%26`）、`minFollowers`（≥ 0 整数）、`maxFollowers`（> 0 整数）、`minGmv`（≥ 0，近 30 天，美元）、`minEngagement`（0–1）、`productId`（按该商品类目排序）、`limit`（1–100，默认 60）。

类目：`Beauty & Personal Care`、`Fashion`、`Home & Kitchen`、`Health`、`Sports & Outdoors`、`Food & Beverage`、`Pet Supplies`、`Electronics`、`Baby & Maternity`。

### 请求体

**POST /campaigns**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `name` | 字符串 2–80，去空白 | 是 | |
| `productId` | 字符串 1–150，去空白 | 是 | 不存在则 `422 Unknown product <id>` |
| `commissionRate` | 数字 1–80 | 否 | 默认取商品佣金率 |
| `template` | 字符串 ≤ 2000 | 否 | 默认使用内置模板 |
| `filters` | CreatorFilters | 否 | 默认 `{ categories: [商品类目] }` |

模板占位符：`{{first_name}}`、`{{name}}`、`{{handle}}`、`{{category}}`、`{{product}}`、`{{commission}}`、`{{gmv}}`、`{{followers}}`。未知占位符，或佣金率未知时的 `{{commission}}`，会保留在文本中并被防护规则拦截。

**POST /outreach/plan**（字段均可选）：`campaignId`（活动不存在或不在进行中则返回 `422`）、`productId`、`filters`（覆盖在推广活动筛选条件之上）、`template`、`commissionRate`（1–80）、`limit`（1–100，默认 20）。已在会话中、本周不可邀约、粉丝不足、在免打扰名单或已在审核队列中的达人会被跳过。返回 `{campaign?, product?, items: [{creator, score, reasons, message, blocked}], quota, guardrails}`；`blocked` 为空表示可以发送。

**POST /outreach/send**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `campaignId` | 字符串 | 否 | 活动不存在或不在进行中则返回 `422` |
| `productId` | 字符串 1–150 | 否 | 合作卡片对应的商品 |
| `items` | `{creatorId, message}` 数组，1–100 条 | 是 | `message` 1–2000 字符，按原文发送 |

返回每条的结果 `{creatorId, status: "sent" | "pending_approval" | "blocked", reasons?, conversationId?, recordId}`。未保存记录时 `recordId` 为 `""`。单条失败不会导致整个请求失败。**非幂等**：重试已排队的条目会返回 `blocked`（"A message to this creator is already awaiting approval"）。

常见的 `blocked` 原因：未知达人；同批重复；同一达人正在发送；在免打扰名单；已有待审核消息；本周不可邀约；粉丝低于下限；未回复消息达到上限；冷却期内；达到每日上限；周配额已用（含保留比例）；消息为空或过长；含屏蔽词；含未填充占位符；以及店铺在发送时拒绝。完整英文原文见 [rest-api.md](rest-api.md#blocked-reasons)。

**POST /inbox/{id}**：`{ "text": 字符串 1–2000，去空白 }`，立即发送，返回 `{messageId}`。以下情况返回 `422`：会话不存在；含未填充占位符或屏蔽词；达人在免打扰名单；未回复的卖家消息已达 `min(maxMessagesBeforeReply + 1, 5)`；同一会话正在发送另一条回复。

**POST /samples/review**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `ids` | 字符串数组 1–100 | 是 | 重复 ID 会被忽略 |
| `decision` | `APPROVE` 或 `REJECT` | 是 | |
| `reason` | 字符串 ≤ 200 | 否 | 演示环境将其存为样品备注 |

立即生效，只记录决定，发货是控制台中的单独步骤。混合批次中已决定的 ID 会被跳过；全部已决定时返回 `422`（`Already decided: …`）；模拟店铺会事先核对整批 ID。如果存在未知 ID，返回 `422`，不修改任何申请。

### OpenAPI 导入

`openapi.json` 为 OpenAPI 3.1.0，服务器 `http://127.0.0.1:3000`，可作为文件导入 Postman、Insomnia 或 Bruno。认证为可选（`{}` 或 `bearerAuth`）。每个操作带有 `x-postsprig-effect`（`read`、`audit-only`、`write-local`、`write-external`）。

---

## MCP 服务

| 项目 | 值 |
| --- | --- |
| 端点 | `http://127.0.0.1:3000/api/mcp` |
| 传输 | Streamable HTTP |
| 服务名 | `afilia` |
| 认证 | 开放演示无需认证；设置 `AFILIA_API_KEY` 后需 `Authorization: Bearer <key>` |
| 内容 | 15 个工具、1 个提示词、服务说明 |

```bash
claude mcp add --transport http afilia http://127.0.0.1:3000/api/mcp
AFILIA_URL=http://127.0.0.1:3000 npm run demo:agent   # 仅在模拟店铺且开启审核时运行
```

演示脚本会通过模板起草最多三条邀约并提交审核，还可能把一条待回复的会话标记为已读。同一服务进程内的发送与审核操作会按顺序核对每日上限和每周额度，避免并发操作超额。

通用行为：输出为一条文本内容，内容是 JSON；所有工具的错误都以 `isError: true` 返回，文本为错误信息（输入校验失败的文本以 `Input validation error:` 开头）。标注（仅供客户端参考）：只读工具及 `plan_outreach` 为 `readOnlyHint: true`；写入工具为 `destructiveHint: false`；`reply_to_creator` 与 `review_sample_requests` 为“立即”类，标注 `destructiveHint: true, idempotentHint: false`，表示效果立即生效且无法撤回。工具返回的达人为精简格式 `{id, handle: "@…", name, followers, gmv30d, engagement, avgViews, categories, eligible}`，其中 `engagement` 为**百分比**（REST 中为 0–1 的 `engagementRate`）；排序结果另含 `fit`、`why`。工具输出中的时间为 ISO 8601 字符串。

| # | 工具 | 标注 | 实际作用 | 对应 REST |
| --- | --- | --- | --- | --- |
| 1 | `shop_overview` | 只读 | 只读 | `GET /overview`（不含 `sales`，动态为字符串） |
| 2 | `search_creators` | 只读 | 只读 | `GET /creators`（`limit` 默认 20） |
| 3 | `get_creator` | 只读 | 只读 | `GET /creators/{id}` |
| 4 | `list_products` | 只读 | 只读 | `GET /products` |
| 5 | `list_campaigns` | 只读 | 只读 | `GET /campaigns` |
| 6 | `create_campaign` | 写入 | 本地写入 | `POST /campaigns` |
| 7 | `plan_outreach` | 只读 | **仅审计**（只写入一条 `outreach.plan`，不改动店铺数据） | `POST /outreach/plan` |
| 8 | `send_outreach` | 写入，非幂等 | 外部写入，**默认进入队列** | `POST /outreach/send` |
| 9 | `list_inbox` | 只读 | 只读 | `GET /inbox`（输入 `unreadOnly`） |
| 10 | `read_conversation` | 写入，幂等 | 本地写入（标记已读） | `GET /inbox/{id}` |
| 11 | `reply_to_creator` | 立即 | 外部写入，**立即** | `POST /inbox/{id}`（`text` 与 REST 一样去除首尾空白） |
| 12 | `list_sample_requests` | 只读 | 只读 | `GET /samples` |
| 13 | `review_sample_requests` | 立即 | 外部写入，**立即** | `POST /samples/review` |
| 14 | `get_report` | 只读 | 只读 | `GET /report`（不含 `sales`） |
| 15 | `get_guardrails` | 只读 | 只读 | `GET /guardrails` |

没有任何工具可以批准待审核邀约、修改防护规则、编辑免打扰名单或重置演示。各工具的输入输出字段见 [mcp.md](mcp.md)。

**提示词 `weekly_affiliate_routine`**（可选参数 `campaign`：推广活动名称或 ID）：返回一条用户消息，要求智能体：(1) 调用 `shop_overview` 并汇报剩余配额、未读和待审样品；(2) 用 `list_inbox`、`read_conversation` 查看 `awaitingUs` 会话，起草回复并展示原文，只对用户明确批准的回复按批准的原文调用 `reply_to_creator`，对话始终留在 TikTok；(3) 列出 `PENDING` 样品并给出批准或拒绝建议，只对用户明确批准的 ID 和决定调用 `review_sample_requests`；(4) 以 limit 15 调用 `plan_outreach`，改写草稿并展示整批，用户批准后才调用 `send_outreach`（之后可能进入 `pending_approval` 队列）；(5) 总结已完成的操作、用户拒绝或未答复（因此未执行）的事项，以及仍在审核队列中的内容。第 2–4 步都需用户明确批准，其中第 2、3 步立即生效。

**WebMCP**：页内智能体只能使用 5 个只读工具：`shop_overview`、`search_creators`、`list_inbox`、`list_sample_requests`、`get_report`。

---

## CLI

`bin/afilia.mjs`，REST v1 的轻量客户端。运行：`npm run cli -- <命令>`；`npm run cli -- help <命令>`（或 `<命令> --help`）显示单个命令的帮助。环境变量：`AFILIA_URL`（默认 `http://127.0.0.1:3000`）、`AFILIA_API_KEY`。每个请求带 `X-Afilia-Source: cli`。任何命令加 `--json` 输出原始 `data`。

| 命令 | 调用 | 作用 |
| --- | --- | --- |
| `status` | `GET /overview` | 只读 |
| `creators [--query q] [--category C]… [--min-followers n] [--min-gmv n] [--limit n]` | `GET /creators` | 只读；`--limit` 默认 15 |
| `campaigns` | `GET /campaigns` | 只读 |
| `plan <campaignId> [--limit n]` | `POST /outreach/plan` | 仅审计；默认 10 |
| `send <campaignId> [--limit n]` | 先规划再 `POST /outreach/send` | 外部写入，**默认进入队列**；草稿**不做修改**直接提交 |
| `inbox [--unread]` | `GET /inbox` | 只读 |
| `reply <conversationId> <文本…>` | `POST /inbox/{id}` | 外部写入，**立即** |
| `samples [--status S]` | `GET /samples` | 只读；默认 `PENDING`，不区分大小写 |
| `approve <sampleId…> [--reason text]` | `POST /samples/review`（`APPROVE`） | 外部写入，**立即** |
| `reject <sampleId…> [--reason text]` | `POST /samples/review`（`REJECT`） | 外部写入，**立即**；别名 `decline` |
| `report [--days n]` | `GET /report` | 只读；默认 30 |
| `help [command]` | 无 | 显示帮助 |

注意：`approve` 和 `reject` 只处理**样品申请**，不处理待审核邀约（邀约只能在控制台审核）。混合批次中已决定的 ID 会被跳过，并显示为 `skipped (already decided)`。

参数解析：`--json`、`--unread`、`--help`（`-h`）是开关，不接收取值，可放在任意位置（`approve --json sa_1` 会批准 `sa_1`）。其他选项取下一个词为值，也可写成 `--name=value`；以 `--` 开头的值必须用 `=` 形式。单独的 `--` 之后的所有词都视为参数（`reply cv_1 -- --not-a-flag`）。带空格或 `&` 的值要加引号。命令不接受的选项、重复的选项（`--category` 除外）、缺少或多余的参数都属于用法错误，不会向服务器发送任何请求。

错误输出到 stderr，以 `✗` 开头：用法错误附带该命令的用法行；API 错误显示为 `✗ <错误> (HTTP <状态码>)`，`400` 时逐条列出 `• <字段>: <信息>`，`401`、`403`、`404` 时附带提示。成功或显示帮助时退出码为 0；未知命令（会提示最接近的命令）、用法错误、API 错误、无法连接时为 1。

---

## 故障排查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `403` 纯文本 "This demo requires localhost or configured authentication." | 通过局域网 IP 或其他主机名访问开放演示 | 使用 `http://127.0.0.1:3000`，或同时设置两个密钥 |
| `503` 纯文本 "Configure separate POSTSPRIG_ADMIN_PASSWORD and AFILIA_API_KEY values." | 只设置了一个，或两者相同 | 两个都设置且不同，或都不设置 |
| `401` "Missing or invalid API key" | 已设置 `AFILIA_API_KEY`，请求头缺失或错误 | 发送 `Authorization: Bearer <key>`；CLI 需导出 `AFILIA_API_KEY` |
| `503` "API credentials required" | `AFILIA_MODE=live` 且未设置 `AFILIA_API_KEY` | 演示时取消 `AFILIA_MODE` |
| `422` "Stored shop requires separate dashboard and API credentials" 或 "The experimental adapter has no authorized shop…" | 设置了 `AFILIA_MODE=live` | 取消 `AFILIA_MODE` |
| CLI 提示 "✗ Cannot reach PostSprig at <url>. Check AFILIA_URL and start the server (npm run dev)." | `AFILIA_URL` 上没有服务 | 运行 `npm run dev`，检查 `AFILIA_URL` |
| CLI 提示 `✗ This demo requires localhost… (HTTP 403)` 或 `✗ Configure separate… (HTTP 503)` | 代理返回了纯文本（上面的 `403`/`503`） | 同上 |
| CLI 提示 `✗ Unknown option …` 或 `✗ Missing <…>` | 用法错误，未发送任何请求 | 运行 `npm run cli -- help <命令>` |
| `400` "Expected a JSON request body" | POST 缺少或包含非法 JSON | 发送合法 JSON |
| `400` "Invalid request" | 参数校验失败 | 查看 `issues[].path` 与 `issues[].message` |
| `POST /approvals` 或 `PATCH /guardrails` 返回 `405` | 设计如此，集成不可用 | 使用控制台 |
| 所有条目都是 `pending_approval` | `requireApproval` 开启（默认） | 正常；由操作员在“邀约审核”中批准 |
| 条目 `blocked` 并附 `reasons` | 防护规则拒绝 | 修正原因，不要原样重发 |
| 规划结果少于 `limit` | 已联系、不可邀约、粉丝不足、免打扰或已排队的达人被跳过 | 放宽 `filters` 或更换商品 |
| `422` "Invalid shop data…" | `.data/afilia.json` 无法读取或无效 | 恢复备份或重置演示 |
| `422` "Could not save shop data…" | 数据目录不可写或磁盘已满 | 检查 `.data/` 或 `AFILIA_DATA_DIR` 权限 |
| 需要干净的演示数据 | — | 控制台“店铺设置 → Reset demo data”。或停止服务后删除 `.data/afilia.json`，下次请求会重新生成（所有演示改动都会丢失） |

## 控制台页面名称对照

| English | 中文界面 |
| --- | --- |
| Overview | 概览 |
| Creators | 达人库 |
| Campaigns | 推广活动 |
| Inbox | 消息 |
| Samples | 样品管理 |
| Approvals | 邀约审核 |
| Agent & API | 智能体与 API |
| Shop settings | 店铺设置 |
