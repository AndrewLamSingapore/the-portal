[![THE PORTAL —— 跟随一个想法，走进不同的未来。](docs/repository-banner.svg)](https://the-portal-ten.vercel.app/)

# The Portal

**让想法成为问题，让问题成为实验。**

> English: [README.md](README.md)

## 初次访问

The Portal（探索门户）是引导式研究与探索原型。在本地探索工具中输入一个想法，即可生成结构化问题、不同假设与拟议实验，无需账户或模型调用。输出是进一步调查的起点，而非经验证的发现。

[**立即探索一个想法**](https://the-portal-ten.vercel.app/local-discovery) · [打开 The Portal](https://the-portal-ten.vercel.app/) · [架构](ARCHITECTURE.md)

**当前边界：** 提出的假设不是科学发现；独立的多用户有效性与来源检索评估仍需验证。

[浏览完整作品集](https://github.com/AndrewLamSingapore/AndrewLamSingapore/blob/main/README.zh-CN.md#精选项目)。


[**打开 The Portal ↗**](https://the-portal-ten.vercel.app/) · [**讨论本项目**](https://authority-engine-app.vercel.app/contact?source=portal) · [**认识 Andrew Lam**](https://authority-engine-app.vercel.app/about)

**从想法到累积式发现。** THE PORTAL 是一个开放的进化式发现智能原型：你可以独自探索一个想法，在集体讨论室里打磨一个问题，或通过其公开观测站检视这台活引擎。来源、假设、确定性引导与模型输出始终保持各自的证据标签。

[引导式个人探索](https://the-portal-ten.vercel.app/) · [一起发现](https://the-portal-ten.vercel.app/discover-together) · [开放智能观测站](https://the-portal-ten.vercel.app/observatory) · [档案与图谱](https://the-portal-ten.vercel.app/#explore) · [云端支持](https://the-portal-ten.vercel.app/cloud-support)

其运行循环是 **遇见 → 连接 → 实验 → 演化**。房间持久化与软件运行并不等于独立的多用户有效性或科学发现。可选的模型模式与引擎可用性取决于各自配置的预算；请在观测站中查看当前运行与预算记录。

## 本地发现工作室（无模型、无档案）

[打开本地发现](https://the-portal-ten.vercel.app/local-discovery)。一个仅浏览器入口复用所属的确定性发现脚手架。无需账户、凭证、后端检索或模型调用；由入口衍生的词条并非档案匹配，所有假设与实验仍是未经验证的提案。本地使用请用 `python -m http.server 8000` 提供仓库根目录，并打开 `http://localhost:8000/local-discovery.html`。运行 `node --test tests/local-discovery.test.js` 在禁用 fetch 的情况下检查确定性行为。完整托管发现与可选模型模式仍是分开的。

## 独立智能替代方案

本地发现与概念性 JSON 导出取代了此前付费的产物入口。在本候选版本中，外部假设生成、模型起源循环、房间模型引导与远程嵌入均已退役。既有确定性引擎、词汇排序与房间引导保持活跃。历史记录、积分账本、证据与来源历史均被保留。本地概念草稿不是共享历史产物。不声称任何生产变更或可比的生成模型质量。

## 公开验证路径

[作品集公开信任中心](https://authority-engine-app.vercel.app/about#trust) · [带日期的公开浏览器审计历史](https://github.com/AndrewLamSingapore/authority-engine/actions/workflows/live-public-browser-evidence.yml) · [生态证据档案](https://github.com/AndrewLamSingapore)。

Authority Engine 的在线浏览器证据流水线使用 Chromium 与 WebKit 捕获其公开生产界面。其固定导航与定期检查记录在 [PR #181](https://github.com/AndrewLamSingapore/authority-engine/pull/181)。这些链接是共享的发现路径，并非声称本仓库的最新部署修订已通过该流水线测试。请分别检查所属项目的源码、当前 CI 与部署。不转移任何私有数据、运行时权限或产品所有权。

## 工作原理 —— 公开引擎与证据

**证据感知的发现原型 —— 引导式探索、基于同意的讨论、检索、竞争性假设与公开观测站。**

**决策/数据流：** 遇见 → 结构化产物 → 检索与连接 → 竞争性假设 → 拟议实验 → 证据谱系与复核。

**查看实现：** [架构](ARCHITECTURE.md)、[配置](CONFIGURATION.md)、[发布检查](RELEASE.md)。

**复现并理解其边界：** 模型调用可选且受预算约束。生成的假设并非发现；共享持久化需要配置。独立检索与多用户评估仍是必要的。

[公开 CI 历史](https://github.com/AndrewLamSingapore/the-portal/actions) · [已审查源码修订](https://github.com/AndrewLamSingapore/the-portal/tree/536ee92e9026f35518e3cf9a6f9d17d41dfae6c7)。源码、CI、部署与独立结果是不同的事物。公开算法与测试可供审查；私有记录、密钥与受保护运行时内容保持受保护。AI 辅助开发并不等同于无人辅助的原创声明。

## 从这里开始

| 你想…… | 前往 |
| --- | --- |
| 进入体验 | [The Portal](https://the-portal-ten.vercel.app/) 与[实验](#the-experiment) |
| 理解源码 | [架构](ARCHITECTURE.md)、[配置](CONFIGURATION.md) 与[发布指南](RELEASE.md) |
| 贡献 | [贡献指南](CONTRIBUTING.md) 与[安全政策](SECURITY.md)；生成的假设需要独立来源核查 |

[报告缺陷](https://github.com/AndrewLamSingapore/the-portal/issues) · [提问](https://github.com/AndrewLamSingapore/the-portal/discussions) · [Wiki](https://github.com/AndrewLamSingapore/the-portal/wiki)

[浏览项目与源码目录](https://github.com/AndrewLamSingapore/AndrewLamSingapore#selected-work) · [关于 Andrew](https://authority-engine-app.vercel.app/about)

## 关联工作

[**探索 ORQEVIA**](https://authority-engine-app.vercel.app/orqevia) · [**认识 Andrew**](https://authority-engine-app.vercel.app/about) · [**发起对话**](https://authority-engine-app.vercel.app/contact?source=portal&intent=collaboration)

ORQEVIA 的公开演示将本项目连接到 Andrew 更广泛的工作。公开导航与咨询不会合并账户、数据或运行时权限。每个产品都拥有其源码与领域记录。当前运营需要其自身的部署与运行时证据；本 README 描述的是源码能力。

## 一个可探索的模型：相遇如何变成连接、实验与新的观看方式。

The Portal 是一个 AI 辅助的发现与知识图谱实验。它既不是关于 Andrew Lam 的网站，也不是传统的信息流。它的长期方向是模拟一个活的过程：

> **遇见 → 连接 → 实验 → 演化 ↻**

一本书、一场展览、一项技术、一个地方、一件历史文物、一条运营观察或一个奇特的想法，都可以作为节点进入。有用的问题不只是*这是什么？*，而是：

> **它连接着什么，那种连接可能意味着什么，又因此有什么值得去检验？**

**证据等级：E2 —— 可工作的软件原型。** 这里描述的更广阔活图谱方向是一个演化中的产品命题，而非已完成能力的声明。

## 实验

大多数发现系统为“当下流行什么”而优化。The Portal 提出一组不同的问题：

> **当发现围绕概念谱系而非热度来组织时，会浮现出什么？**
>
> **当看似无关的相遇被结构化为图谱后，能否揭示有用的关系？**
>
> **这些关系能否催生更好的问题与实验？**

The Portal 有意地**不是信息流**。不需要热度排序、趋势页、参与度优化或行为推荐画像。

每次发现都会成为一个带来源、概念、结果与未解问题的结构化产物。随着时间推移，产物可以成为更大图谱中的节点，连接相遇、想法、项目、技术与实验。

The Portal **不是历史权威**：AI 生成的策展是发现界面，事实性历史声明需要独立来源验证。

## 发现工作室

首页现在以一个自由文本入口开场：**进入 The Portal —— 开始你的发现**。输入一个问题、一条观察或一个想法，Portal 会带你走过七阶段旅程——遇见、连接、探索、假设、质疑、实验、演化——同时让每条证据标签始终可见。

连接使用与图谱相同的混合检索：持久向量嵌入、词汇匹配与来源排序。当嵌入不可用时，Portal 会如实说明，并回退到明确标注的仅词汇运行。假设与实验阶段是可编辑的启发式脚手架，生成时不使用语言模型；它们绝不被呈现为发现或经验证的科学。

旅程支持对话式跟进：继续一次发现来细化、质疑或连接这个想法，每一轮都延续其谱系。保存是选择加入且仅存于浏览器——在你选择之前，任何内容都不会发布或发送到服务器。

## 活引擎

在幕后，一个受控调度器运行发现循环并记录每一次运行。作业以幂等键持久化，在限时租约下认领、打检查点并审计，并带数据库支持的终止开关与认证管理员控件。当所有者批准的活模型预算允许时，循环是模型起源且多代的；否则它是明确标注、零模型调用的确定性回退。两种模式都不执行外部致动或生产变更。一个净化后的公开信息流（`/api/engine/runs`）展示已完成与失败的运行、假设、用量与支出。

The Portal 也支持集体发现：公开房间、同意门槛的讨论、AI 引导者，以及可影响未来循环的已审查贡献。

[开放智能观测站](https://the-portal-ten.vercel.app/observatory) 公开这一运行：实时运行活动、活知识图谱、假设竞技场、开放实验实验室、思想化石记录、证据审计中心与公开基准中心。空白或未验证的分区会被标注，而非被模拟。

[公开基准中心](https://the-portal-ten.vercel.app/api/benchmark) 报告词汇检索与混合检索的可复现内部比较，以及确定性发现质量指标。它是内部基准，而非独立科学验证，其局限与数字一并公开。

## 生命 + 前沿：AI 与生物学

策划的 [AI 生物学案例研究](https://the-portal-ten.vercel.app/ai-biology) 检视 DNA 解读、变异效应预测、蛋白质结构与候选序列设计。它包含全部八项能力区分、概念性的 READ / UNDERSTAND / SIMULATE / DESIGN / VALIDATE 工作流，以及六篇主要研究参考文献。

已定义的研究任务展示了能力。全面的人类细胞模拟与安全的全身重编程仍是研究或推测性前沿。Portal 托管解释与来源轨迹；它不执行生物模拟、基因编辑或临床解读。

这份静态研究无需 AI 生成、账户或共享数据库即可获得。它与生成的档案产物及公开投票聚合相互独立。[十页演讲大纲与讲稿](docs/presentations/THE-PORTAL-10-SLIDES.md)。

## 运行循环

### 01 —— 遇见
某物进入注意：一件物品、一本书、一场展览、一个系统、一个地方、一条观察、一项技术或一个想法。

### 02 —— 连接
该相遇被连接到概念与其他节点，它们起初可能看似无关。

### 03 —— 实验
一个有前景的连接变成一个提问、原型、模型、调查或检验。

### 04 —— 演化
结果改变图谱：强化、弱化、拒绝或创造连接。

然后循环重复。

```text
遇见
    ↓
观察
    ↓
连接 ─────→ 其他节点 / 星群
    ↓
问题
    ↓
实验
    ↓
证据
    ↓
演化 ──────────→ 新的相遇 + 修订的连接
```

## 从产物到外化的知识图谱

The Portal 的长期单元是**节点**。

一个节点可以代表一次相遇、一个想法、一本书、一个地方、一项技术、一个项目、一场实验或一个未解问题。图谱就绪的节点可携带如下字段：

- **类型** —— 遇见 / 想法 / 地方 / 书 / 技术 / 实验 / 项目 / 问题
- **来源** —— 它来自哪里
- **日期 / 时代**
- **观察** —— 什么让它有趣
- **解读** —— 它可能意味着什么
- **连接** —— 相关节点与概念
- **问题** —— 什么仍未解决
- **实验** —— 因它而检验了什么
- **状态 / 证据** —— 已观察、探索中、检验中、已验证、已拒绝或休眠
- **来源** —— 事实性声明的证据

这是有意的图谱形而非页面形。一个节点可以同时属于多个概念**星群**。

可能的星群包括**智能**、**世界**、**生命**、**文明**与**前沿**。它们的边界应从有用的关系中涌现，而不是变成僵化的文件夹。

## 示例：从想象世界到机器经济

一次与奇幻及推测性虚构产物的相遇，可以走过这样一条链：

```text
神话
  ↓
故事
  ↓
世界观构建
  ↓
规则
  ↓
游戏 + 参与
  ↓
模拟
  ↓
涌现行为
  ↓
AI 智能体
  ↓
自主交换
  ↓
机器经济
  ↓
？
```

最后的 `？` 是有意的。The Portal 应当暴露不确定性，而不是制造确定性。

## 当前原型如何工作

```text
访客请求一次发现
        ↓
POST /api/artifact
        ↓
服务端 OpenAI Responses API
        ↓
严格结构化输出校验
        ↓
确定性规范产物 ID
        ↓
        ├── 私有浏览器橱柜
        └── 配置时共享 Postgres 档案
```

规范 ID 形如 `PTL-1964-A19F02C9E1`。每个产物都是图谱就绪的，可携带时代/年份、对象类型、想象的未来、解决的问题、结果、现代概念后裔、概念、来源、状态与一个未解问题。

可执行系统契约见 [`ARCHITECTURE.md`](ARCHITECTURE.md)。

## 体验方向

界面应更像一个可探索的关系博物馆，而非仪表盘或社交信息流。

设计原则是**黑暗 + 隔离 + 层级**：先揭示少量有意义的节点，再让交互暴露更深的连接。复杂性应被渐进发现，而不是把一张巨型图谱倾倒在访客面前。

期望的推进是：

```text
简单 → 好奇 → 更深 → 惊奇
```

首页现在提供三扇明确的入口：审判一个未来、漫游图谱或创造一个相遇。每日审判是确定性选择的，而非按热度排序。投票后，访客会看到匿名聚合，可以查看证据边界、分享深链接并继续进入关联案例。

被选中的相遇可以呈现为数字产物：一幅图像或物品、它的来源、它触发的观察、它暗示的连接、未解问题与随后发生的实验。

## 设计原则

- **发现而不进行行为采集。** 不需要行为推荐画像。
- **连接高于分类。** 关系可以跨越项目、学科与媒介。
- **问题高于制造的确定性。** 未知保持可见。
- **结构先于规模。** 产物是图谱/档案就绪的，而非一次性生成的文本。
- **来源高于虚假确定性。** 流畅的模型输出不会仅因听起来自信就成为历史事实。
- **实验高于审美联想。** 一条连接在催生出有用的问题、决策或检验时才有价值。
- **渐进披露高于图谱奇观。** 视觉复杂度必须服务于理解。
- **AI 调用应有理由。** 普通页面加载与已保存的本地发现无需生成调用。
- **优雅的基础设施分层。** 没有 Postgres 时，生成/私有橱柜仍可用；`DATABASE_URL` 启用持久共享档案。

## 安全与成本边界

- `OPENAI_API_KEY` 与 `DATABASE_URL` 仅存于服务端。
- 生成仅限 POST，并使用严格的结构化输出。
- 已实现每实例限流与 HTTP 429 处理。
- 上游生成有 45 秒超时，响应使用 `no-store`。
- 浏览器安全头与 CSP 受限。
- 普通页面加载不发起任何 AI 生成调用。
- 生产冒烟验证绝不调用生成端点，因此定时健康检查不消耗模型输出。

在显著增加公开流量之前，请使用持久分布式限流与账户级模型支出上限。见 [`SECURITY.md`](SECURITY.md)。

## 持久化

| 层级 | 行为 | 要求 |
|---|---|---|
| **本地/私有** | 规范服务器 ID + 私有浏览器橱柜 | `OPENAI_API_KEY` |
| **共享档案** | 持久 Postgres 持久化、检索与概念遍历 | `OPENAI_API_KEY` + `DATABASE_URL` |

公开判定仅使用聚合计数器。服务器不存储任何投票者身份、账户、评论、指纹或 IP 地址。私有浏览器记录可防止同一浏览器随意重复投票，并控制聚合是否可见。

可执行数据库契约是 [`schema.sql`](schema.sql)。

## 质量与生产验证

```bash
npm run verify
npm run smoke:production
```

`verify` 对浏览器、服务器/API 与生产冒烟模块做语法检查；检查无障碍、证据与安全契约；并防止 Vercel 函数数量超过 Hobby 部署上限。

`smoke:production` 端到端验证在线公开系统，而不生成新的 AI 产物：首页可用性、数据库/档案健康、AI 生成配置、非空 Shared Stacks、规范产物 ID，以及已知持久化产物的检索。

GitHub Actions 在对 `main` 的 push 与 pull request 上运行静态验证。生产冒烟验证在对 `main` 的 push 后运行，可手动启动，并每天作为独立生产健康检查运行。冒烟作业不需要任何应用密钥。

## 作品集角色

The Portal 是 [Andrew Lam 运营智能作品集](https://github.com/AndrewLamSingapore) 中的一个实验性 **BUILD** 项目。

它的角色是把相遇与概念关系转化为有界的问题与实验，同时让来源与不确定性保持可见。

The Portal 把这个问题再推进一步：

> **这些关系能否变成实验？**

## 部署

复制 `.env.example` 获取运行时变量契约。Vercel 项目需要在受保护的 Production 与 Preview 环境变量中配置 `OPENAI_API_KEY`。`DATABASE_URL` 启用共享档案。凭证绝不能被提交。

Git 集成会在 push 到 `main` 时自动部署。生产冒烟工作流验证确切部署的 Git 修订、在线浏览器资产、健康/就绪、档案、图谱、偶遇与历史 V2 界面，而不消耗一次生成调用。

生产活观测站位于 `/living`。其确定性演化与证据探测流程不能致动外部系统、写入生产生物体状态、修改源码或变更部署。模型起源的干净室试验仍是一个显式调用的仅预览实验。

---

### The Portal 不是一份已做之事的记录。它是一张活地图，呈现相遇如何变成连接，连接如何变成实验，而实验如何创造新的观看世界的方式。


## 能力状态

| 界面 | 当前证据边界 |
| --- | --- |
| 个人发现工作室 | 七个引导阶段与确定性引导；可选的预算受控模型模式已在源码中实现，并需要单独在线会话验证。 |
| 一起发现 | 公开房间、持久基于同意的讨论与引导者脚手架已实现。一个已存储的公开房间可被观察；独立的多人有效性与在线模型引导并不能由该记录确立。 |
| 检索与观测站 | 混合检索、运行历史、假设谱系、证据记录与内部基准可被检视。词汇回退与空白或未验证状态保持可见。 |
| 活引擎 | 源码支持每日/每月限额下的模型起源生成、证据复核与持久作业。当前可用性由运行与预算端点报告；生成次数并不证明科学改进。 |

活知识图谱在观测站中将产物图谱与假设竞技场、化石记录合并；假设不会被并入产物图谱，因此节点数绝不会被人为夸大。

待办：独立科学评估、经验证的多用户协作、完整共享图谱集成、可选模型模式的在线资质、完整深层内容本地化与专属域名。八阶段协作研究工作流是意向中的方向，而非声称每个阶段都已完成。

## 状态与证据

> 当前 ORQEVIA 源码：[ORQEVIA-CURRENT-STATE.md](https://github.com/AndrewLamSingapore/orqevia/blob/main/ORQEVIA-CURRENT-STATE.md)，经作品集指针 [STATUS.md](https://github.com/AndrewLamSingapore/orqevia/blob/main/STATUS.md) 到达。每个产品都拥有其源码、配置、契约与领域记录。[运营清单](https://github.com/AndrewLamSingapore/orqevia/blob/main/governance/operational-manifest.json) 是带日期的历史参考。源码、CI、部署与运行时验收是分开的证据。

## 电影级体验标准

[共享 Authority 电影级设计标准](https://github.com/AndrewLamSingapore/authority-engine/blob/main/docs/CINEMATIC-STANDARD.md) · [电影级展示源码](https://github.com/AndrewLamSingapore/authority-engine/blob/main/src/pages/CinematicShowcase.jsx)。

现有以图像为主导的电影级是参考实现：[原始档案插画](portal-cinematic.webp)、[电影级控制器](cinematic.js) 与[响应式样式](cinematic.css)。2026 年 8 月 31 日的[插画发布](https://github.com/AndrewLamSingapore/the-portal/pull/34) 引入了主图；原始生成模型与提示词未经验证。保持开场可跳过，并支持跳过/重播与减少动态效果。未来的图像必须与经验证的历史文物及来源证据保持区别。

<!-- portfolio-cinematic-alignment-20261202 -->
## 更广阔的旅程 —— 从经验到可能

发现、竞争性假设与累积式研究。这是 Andrew Lam 更广泛工作中的一章，连接运营经验、应用 AI、科学好奇心与持续的云工程学习。

[关注电影级旅程](https://authority-engine-app.vercel.app/cinematic) · [查看运营证据](https://authority-engine-app.vercel.app/evidence) · [浏览完整 GitHub 作品集](https://github.com/AndrewLamSingapore) · [在领英上联系](https://www.linkedin.com/in/lam-teck-sing-andrew-79886719/)

Sky Tablet 的 Project Genesis 与 Authority Engine 更新后的电影级旅程已在源码中合并；部署与独立验收仍是分开的。每个产品都保留其源码、数据、运行时与发布关卡的所有权。这一叙事对齐并不暗示任何新的私有集成、商业可用性或已验证成果。
<!-- /portfolio-cinematic-alignment-20261202 -->

## 中文本地探究实验室 · Chinese local discovery

候选路由 `local-discovery-zh.html`：显式中文意图启发式、输入片段（非语义词条）、三个可编辑研究模板、无模型/检索调用，以及匹配所显示假设的 JSON 导出。英文工作流与现有证据边界保持不变。完整语义中文检索、原生设备验收、无障碍与生产发布仍是分开的。

## 可移植 Python 概念发现 / 独立 Python 探究草稿

```sh
python -I -S scripts/portable-discovery.py --language en --entry "How could a city reduce water waste?"
python -I -S scripts/portable-discovery.py --language zh-CN --entry "如何减少城市用水浪费？"
node --test tests/portable-discovery.test.js
```

仅需把该 Python 文件复制到任何装有 Python 3.10+ 的机器。导出的产物应与现有浏览器导出一致，包括三条确定性未验证假设、零档案匹配、零模型调用且无来源。Python 执行不需要 Node、pip、数据库、托管运行时或互联网；Node 仅用于跨运行时对等测试。输出为 JSON，中文以转义字符输出以便终端兼容。这个独立工具不实现完整简报、跟进历史、语义检索或模型推理。除非操作者显式重定向输出，否则不持久化任何内容。请使用非敏感词条。Python 版本不能替代所属托管 Portal。

中文：纯 Python 生成概念草稿，支持原有中英文导出格式。不联网、不调用模型、不检索档案；所有假设和实验均未验证。