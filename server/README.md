# Health Planner API（个性化减肥计划后端）

基于 **Node.js + Express + MySQL** 的 REST API：根据体重目标、性别、过敏原、饮食与运动偏好生成一周吃练计划，支持单日重算与 CSV 导出。

---

## 环境要求

| 项目 | 说明 |
|------|------|
| Node.js | **18 及以上**（`npm run dev` 依赖 `--watch`） |
| MySQL | 已创建数据库与表结构（库名默认 `health_planner`） |

---

## 快速启动

在 **`server` 目录**下执行：

```bash
npm install
npm start
```

开发模式（修改代码后自动重启）：

```bash
npm run dev
```

启动成功后，终端会输出类似：

```text
Health planner API listening on http://127.0.0.1:3000
```

---

## 环境变量

复制 `.env.example` 为 `.env`（若尚无 `.env`），按本机 MySQL 修改：

| 变量 | 含义 | 示例 |
|------|------|------|
| `PORT` | HTTP 端口 | `3000` |
| `DB_HOST` | 数据库主机 | `127.0.0.1` |
| `DB_PORT` | 数据库端口 | `3306` |
| `DB_USER` / `DB_PASSWORD` | 账号密码 | 按实际填写 |
| `DB_NAME` | 数据库名 | `health_planner` |

---

## API 基础地址

本地默认：

```text
http://127.0.0.1:3000
```

下文记为 **`{{baseUrl}}`**。除导出 CSV 外，接口多为 **JSON**。

---

## 接口列表

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/health` | 服务探活 |
| GET | `/api/catalog/allergens` | 过敏原枚举（前端下拉 / 多选） |
| GET | `/api/catalog/diet-preferences` | 饮食偏好枚举 |
| GET | `/api/catalog/exercise-preferences` | 运动偏好枚举 |
| POST | `/api/plans` | 创建计划并生成 7 天明细 |
| GET | `/api/plans/:id` | 查询计划详情与每日安排 |
| POST | `/api/plans/:id/regenerate-week` | 按当前画像重新生成整周（7×5 条） |
| POST | `/api/plans/:id/days/:dayIndex/meals/:mealType/refresh` | 仅更换某一餐食谱 |
| POST | `/api/plans/:id/days/:dayIndex/regenerate` | 重算某一天（`dayIndex`：1–7） |
| GET | `/api/plans/:id/export.csv` | 下载整周计划 CSV |

创建计划成功后，数据库中 **`daily_plans` 一般为 35 条**（7 天 × 每天 5 条：`breakfast` / `lunch` / `dinner` / `snack` / `exercise`）。

---

## 使用 Postman 测试（详细步骤）

### 1. 安装与新建集合

1. 打开 **Postman**，登录或跳过均可。
2. 左侧 **Collections** → **New** → **Collection**，命名为例如 `Health Planner API`。
3. 可选：在该 Collection 上右键 **Add folder**，按「目录 / 计划」分类，便于整理。

### 2. 配置环境变量（推荐）

1. 左侧 **Environments** → **Create Environment**，命名如 `Local`。
2. 添加变量：

   | Variable | Initial / Current value |
   |----------|-------------------------|
   | `baseUrl` | `http://127.0.0.1:3000` |
   | `planId` | 先留空，创建计划后再填 |

3. 右上角环境下拉框选中 **Local**，之后在 URL 里使用 `{{baseUrl}}`，在路径里使用 `{{planId}}`。

### 3. 确认服务已启动

在 Postman 新建请求：

- **Method**：`GET`
- **URL**：`{{baseUrl}}/health`
- 点击 **Send**

**预期**：状态码 `200`，Body 类似：

```json
{ "ok": true, "service": "health-planner-api" }
```

若失败，请检查本机是否已执行 `npm start`、端口是否与 `.env` 中 `PORT` 一致。

---

### 4. 测试枚举接口（建议最先测，便于核对 id）

以下三个请求均为 **GET**，无 Body。

#### 4.1 过敏原

- **URL**：`{{baseUrl}}/api/catalog/allergens`
- **Send**

**预期**：`200`，`data` 为数组，每项含 `id`, `name`, `is_custom`。  
若你按项目里的 SQL 初始化过数据，「其他」对应其中一条记录，记下其 **`id`**（创建计划时选「其他」要传该 `id` + `customValue`）。

#### 4.2 饮食偏好

- **URL**：`{{baseUrl}}/api/catalog/diet-preferences`

#### 4.3 运动偏好

- **URL**：`{{baseUrl}}/api/catalog/exercise-preferences`

---

### 5. 创建计划 `POST /api/plans`

1. **Method**：`POST`
2. **URL**：`{{baseUrl}}/api/plans`
3. **Headers**：添加 `Content-Type`，值为 `application/json`（Postman 选 Body → raw → JSON 时会自动带，可核对一下）。
4. **Body** → 选 **raw** → 右侧 **JSON**，示例：

```json
{
  "currentWeight": 75,
  "targetWeight": 68,
  "targetDays": 60,
  "gender": "male",
  "allergens": [
    { "id": 1 },
    { "id": 8, "customValue": "芒果" }
  ],
  "dietPreferences": [
    { "id": 1 },
    { "id": 3 }
  ],
  "exercisePreferences": [
    { "id": 1 },
    { "id": 2 }
  ]
}
```

**字段说明**：

| 字段 | 类型 | 说明 |
|------|------|------|
| `currentWeight` | 数字 | 当前体重（kg） |
| `targetWeight` | 数字 | 目标体重，须 **小于** `currentWeight` |
| `targetDays` | 整数 | 计划天数，≥ 1 |
| `gender` | 字符串 | 仅 `male` 或 `female` |
| `allergens` | 数组 | 每项 `{ "id": 枚举id, "customValue": "可选" }`；选「其他」时务必填 `customValue` |
| `dietPreferences` | 数组 | 同上，`id` 对应 `diet_preferences` |
| `exercisePreferences` | 数组 | 同上，`id` 对应 `exercise_preferences` |

**注意**：示例里的 `8` 仅为演示；请以 **4.1** 接口返回里「其他」的真实 `id` 为准。

5. 点击 **Send**。

**预期**：状态码 **`201`**，Body 类似：

```json
{ "id": 4, "message": "计划已创建" }
```

6. 将返回的 `id` 写入环境变量 **`planId`**（Environment → `planId` → Current value），后续请求可直接用 `{{planId}}`。

**常见错误**：

- `400`：缺字段、`gender` 非法、目标体重不小于当前体重、天数或体重无效等。
- `500`：多为数据库连接失败、表不存在、外键 id 不存在等，请对照 MySQL 与建表 SQL。

---

### 6. 查询计划 `GET /api/plans/:id`

1. **Method**：`GET`
2. **URL**：`{{baseUrl}}/api/plans/{{planId}}`
3. **Send**

**预期**：`200`，包含：

- `plan`：主表信息  
- `allergens` / `dietPreferences` / `exercisePreferences`：关联与自定义文案  
- `dailyPlans`：数组，长度一般为 **35**

将 `id` 改为不存在的数字可测 **404**：`{ "error": "计划不存在" }`。

---

### 7. 重算某一天 `POST /api/plans/:id/days/:dayIndex/regenerate`

用于「某一天不满意则刷新该天」。

1. **Method**：`POST`
2. **URL**：`{{baseUrl}}/api/plans/{{planId}}/days/3/regenerate`  
   把 `3` 换成 **1–7** 任意一天。
3. **Body** → **raw** → **JSON**（可选）：

```json
{
  "variation": 42
}
```

不传 `variation` 时，服务端会用默认规则生成一个数值，用于区分不同次刷新。

4. **Send**

**预期**：`200`，Body 含 `dayIndex`、`variation`、`dailyPlans`（该天 5 条）。

**错误**：`dayIndex` 不在 1–7 为 `400`；计划不存在为 `404`。

---

### 8. 导出 CSV `GET /api/plans/:id/export.csv`

1. **Method**：`GET`
2. **URL**：`{{baseUrl}}/api/plans/{{planId}}/export.csv`
3. 点击 **Send**

**预期**：状态码 `200`，响应为 **文件流**（CSV）。在 Postman 中：

- 可点击 **Save Response** → **Save to a file**，保存为 `health-plan-{{planId}}.csv` 或任意文件名；
- 或在桌面浏览器地址栏直接打开同一 URL（需服务在本机运行），由浏览器下载。

文件为 **UTF-8 带 BOM**，便于 Excel 正确显示中文。

---

## 建议的 Postman 测试顺序

1. `GET /health`  
2. `GET /api/catalog/*` 三个枚举（记录「其他」等需要的 `id`）  
3. `POST /api/plans`（保存返回的 `planId`）  
4. `GET /api/plans/:id`  
5. `POST /api/plans/:id/days/:dayIndex/regenerate`  
6. `GET /api/plans/:id/export.csv`  

---

## 免责声明

接口生成的饮食与运动内容为**启发式模板**，不构成医疗或营养处方。如有健康问题请咨询专业人士。
