<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/postsprig-on-dark.svg">
    <img src="docs/media/postsprig-on-light.svg" width="268" alt="PostSprig">
  </picture>
</h1>

<p align="center">
  <strong>可自托管的 TikTok Shop 达人建联与样品跟进开源工作台。</strong>
</p>
<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="docs/operator.zh-CN.md">操作手册</a> · <a href="docs/integrations/README.zh-CN.md">开发者指南</a> · <a href="docs/integrations/openapi.json">OpenAPI</a> · <a href="LICENSE">AGPL-3.0-only</a>
</p>

在本地筛选达人，人工审核智能体起草的邀约，再追踪寄出的样品有没有带来作品。模拟店铺中有 **180 位虚拟达人**。控制台、REST API、MCP 和命令行共用同一套发送规则和操作日志。

> **仅供单人本地演示。** 达人、图片、商品、消息和销售数据均为模拟数据。无需 TikTok 账号或 AI 订阅。真实店铺接口尚未验证。PostSprig 是独立项目，与 TikTok 无隶属关系，未获 TikTok 背书。

[![中文控制台显示模拟店铺的成交额、邀约额度、消息和样品申请](docs/media/overview-zh-CN.webp)](docs/operator.zh-CN.md)

## 在本地运行

准备好 Git、Node.js **22.22.0 或更高版本**和 npm，从 [GitHub](https://github.com/MarceloFarrMintii/postsprig) 克隆仓库并启动演示。已克隆仓库的话，进入项目目录后执行最后两条命令即可。

```sh
git clone https://github.com/MarceloFarrMintii/postsprig.git
cd postsprig
npm ci
npm run dev
```

打开 [127.0.0.1:3000](http://127.0.0.1:3000)，点击右上角的 **中文**。默认演示无需配置 `.env`。示例消息和商品资料保留英文。

如果 3000 端口已被占用，请改用 `npm run dev -- --port 3211`，打开 [127.0.0.1:3211](http://127.0.0.1:3211)，并将后续示例的端口改为 3211。在运行命令行和 MCP 演示的另一个终端中，macOS 或 Linux 用户执行 `export AFILIA_URL=http://127.0.0.1:3211`，PowerShell 用户执行 `$env:AFILIA_URL="http://127.0.0.1:3211"`。

1. 在 **概览** 中点击 **体验邀约审核**。系统会为维生素 C 精华活动生成最多三条邀约草稿。演示使用模板，无需调用大模型。
2. 打开 **邀约审核**，读完文案，选一条 **通过并发送**，再 **拒绝** 另一条。只有通过审核的邀约会发往模拟店铺。
3. 打开 **智能体与 API → 发送限制**，把 24 小时内的邀约上限改成 `0` 并保存。再通过最后一条邀约，在 **操作日志** 中查看拦截原因。试完后把上限改回 `60`。
4. 在 **样品管理 → 待跟进** 中点击 **起草跟进消息**，输入 `Can we chat on WhatsApp?` 并尝试模拟发送。服务端会提示命中屏蔽词。关闭对话框，点击 **记录已发布**，手动登记作品发布情况。

<details>
<summary>查看操作动图与界面截图</summary>

![演示邀约审核、消息拦截、发送限制和手动记录达人作品的流程](docs/media/demo-zh-CN.gif)

[达人库](docs/media/creators-zh-CN.webp) · [邀约审核](docs/media/approvals-zh-CN.webp) · [消息](docs/media/inbox-zh-CN.webp) · [样品管理](docs/media/samples-zh-CN.webp)
</details>

**下次还想用这套流程？** 在 [GitHub 仓库](https://github.com/MarceloFarrMintii/postsprig) 顶部点一下 **★ Star**，就能把 PostSprig 加入收藏。

## 哪些操作需要审核？

| 操作 | 默认行为 |
| --- | --- |
| 规划邀约 | 生成草稿并写入操作日志，不发送，也不占用额度。 |
| 通过 MCP、REST 或命令行提交邀约 | 符合规则的邀约进入审核队列。每位达人只能有一条待审核邀约。通过时会再次检查发送限制。 |
| 在控制台直接发送邀约 | 通过检查后立即在模拟店铺中生效。 |
| 回复消息、通过或拒绝样品申请 | 立即生效，智能体和脚本执行时也一样。 |
| 修改发送限制、审核邀约、管理禁止联系名单、登记样品进度 | 仅可在控制台操作。 |

指定推广活动时，只能选择进行中的活动。已结束的活动可供查看历史记录。通过审核时，服务器会在发送前再次检查活动状态。

发起新会话会占用每周邀约额度。默认每周 300 次，预留 10%，用到 270 次即停止发起新会话。所有入口都不能动用预留额度。屏蔽词和禁止联系名单也适用于回复。其他规则和 CSV 导出方法见[操作手册](docs/operator.zh-CN.md)。

样品签收满 **7 天** 仍无发布记录时，可以手动跟进一次。计算 **21 天内发布率** 时，只统计已签收满 21 天的样品。没有符合条件的样品时，发布率留空。

## 接入工具

保持本地服务运行，再打开一个终端，试试以下命令。

```sh
npm run cli -- status
npm run cli -- plan cmp_vitc --limit 3
curl -fsS http://127.0.0.1:3000/api/v1/overview
```

保持 **审核智能体邀约** 开启，运行 `npm run demo:agent`。演示脚本会检查模拟模式和审核设置，通过 HTTP 连接 MCP，使用模板起草并提交最多三条邀约，还可能将一条待回复会话标为已读。到[邀约审核](http://127.0.0.1:3000/approvals)查看结果。

| 入口 | 参考资料 |
| --- | --- |
| MCP · 15 个工具和 1 个提示词 | [中文集成指南](docs/integrations/README.zh-CN.md) · `http://127.0.0.1:3000/api/mcp` · [智能体操作说明](skills/afilia/SKILL.md) |
| REST · 含索引在内共 20 项操作 | [接口参考](docs/integrations/rest-api.md) · [OpenAPI 3.1](docs/integrations/openapi.json) · `GET /api/v1` |
| 命令行 | [命令和参数](docs/integrations/cli.md) · `npm run cli -- help` |

可以先让智能体“为维生素 C 精华活动规划三条邀约，展示完整文案，暂时不要提交”。回复消息和处理样品申请前，请让智能体先向你确认具体内容。这两项操作不会进入邀约审核队列。

## 访问控制

请仅在本机运行演示。未启用身份验证时，能访问本地服务的人都能操作控制台。如需区分控制台和工具权限，在 `.env.local` 中同时设置两个不同的随机密钥，重启服务即可。

| 入口 | 凭据 |
| --- | --- |
| 控制台 | HTTP Basic，用户名为 `admin`，密码取自 `POSTSPRIG_ADMIN_PASSWORD` |
| REST 和 MCP | 使用 `AFILIA_API_KEY` 作为 Bearer 令牌 |

参考[环境变量示例](.env.example)和[安全说明](SECURITY.md)。仅配置一个密钥或两个密钥相同时会返回 HTTP 503。操作日志中的来源标签只能表明调用方式，无法确认个人身份。

请使用单个服务进程和持久化的本地存储。模拟数据默认保存在 `.data/afilia.json`，可用 `AFILIA_DATA_DIR` 更改目录。**店铺设置 → 重置模拟数据** 会清除本地更改，请按需事先备份。为保持兼容，命令行仍叫 `afilia`，环境变量和数据文件也保留原名。

[src/lib/tiktok](src/lib/tiktok/) 下的实验性适配器尚未通过真实店铺验证。请保留 `AFILIA_MODE=demo`，不要使用生产凭据或将此实例开放到公网。

## 开发与验证

```sh
npx playwright install chromium
npm run verify
```

验证流程包括 ESLint、类型检查、Vitest、生产构建、HTTP 集成测试和浏览器测试。测试使用独立的模拟数据目录。如需在 macOS 或 Linux 上复测 WebKit，构建后执行 `npx playwright install webkit`，再运行 `POSTSPRIG_BROWSER=webkit npm run test:e2e`。

[参与贡献](CONTRIBUTING.md) · [发送规则](src/lib/core/guardrails.ts) · [模拟数据](src/lib/demo/) · [开源许可](LICENSE)
