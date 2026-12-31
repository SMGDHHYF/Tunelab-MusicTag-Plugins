# 音笺插件规范（草案 v1）

> 状态：**Draft**。字段与 API 可能在主程序实现插件运行时之前调整，破坏性变更会在本文件顶部记录，并按 `apiVersion` 递增。

## 1. 目录与入口

一个插件是一个目录，至少包含两个文件：

```
<plugin-id>/
├── manifest.json    必需，元信息与能力声明
├── index.js         必需，入口脚本
└── assets/          可选，图标、词典等静态资源
```

主程序把整个目录拷进应用的插件目录后加载 `index.js`。脚本运行在沙箱里（`quickjs` 或同等嵌入式 JS 引擎），**没有**文件系统、`eval`、`require`、原生 `fetch`；所有能力必须通过下文 `ctx` 对象申请。

## 2. manifest.json

```json
{
  "id": "org.example.source",
  "name": "示例源",
  "version": "1.2.0",
  "apiVersion": 1,
  "description": "一句话说明这个源提供什么。",
  "author": "你的名字",
  "homepage": "https://example.org",
  "capabilities": ["search", "lyric", "cover"],
  "permissions": ["http"],
  "settings": [
    {
      "key": "token",
      "label": "访问令牌",
      "type": "password",
      "required": false,
      "description": "可留空，留空时只用公开接口。"
    },
    {
      "key": "region",
      "label": "地区",
      "type": "select",
      "default": "cn",
      "options": [
        { "label": "中国大陆", "value": "cn" },
        { "label": "其他", "value": "intl" }
      ]
    }
  ]
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 反向域名式唯一标识，只能含小写字母、数字、点、连字符 |
| `name` | 是 | 显示名，建议 ≤ 12 字 |
| `version` | 是 | 插件自身版本，语义化版本 |
| `apiVersion` | 是 | 依赖的宿主 API 版本，当前为 `1` |
| `description` | 是 | 一句话描述 |
| `capabilities` | 是 | 至少一项：`search` / `lyric` / `cover` / `translate` |
| `permissions` | 是 | 目前只有 `http`；不申请就无法发起任何请求 |
| `settings` | 否 | 配置项，主程序据此渲染设置界面 |

`settings.type` 支持 `string` / `password` / `number` / `boolean` / `select`。

## 3. 入口脚本

`index.js` 通过挂载到全局对象导出能力，**不使用** ES Module 语法（沙箱不加载模块系统）：

```js
globalThis.plugin = {
  async search(ctx, query) { /* ... */ },
  async lyric(ctx, song) { /* ... */ },
  async cover(ctx, song) { /* ... */ }
};
```

只有 `manifest.capabilities` 里声明过的方法会被调用。

### 3.1 `search(ctx, query)`

```js
query = {
  keyword: "夜曲",      // 用户输入或当前歌曲的「标题 歌手」
  title: "夜曲",        // 可选：已知标题
  artist: "周杰伦",     // 可选：已知歌手
  album: "",            // 可选
  durationMs: 227000,   // 可选：本地文件时长，用于剔除明显不匹配的结果
  limit: 20
}
```

返回 `Promise<Song[]>`，按匹配度从高到低：

```js
[{
  title: "夜曲",
  artist: "周杰伦",
  album: "十一月的萧邦",
  albumArtist: "",      // 可选
  year: "2005",         // 可选，字符串
  track: "1",           // 可选
  durationMs: 227000,   // 可选
  coverUrl: "https://…",// 可选，宿主会自行下载并转成 JPEG
  sourceId: "abc123",   // 源内唯一 ID，后续 lyric/cover 用它回查
  score: 0.92           // 可选，0~1，缺省时宿主按标题/歌手相似度自算
}]
```

### 3.2 `lyric(ctx, song)`

入参是 `search` 返回的某个 `Song`（含 `sourceId`）。返回：

```js
{
  lrc: "[00:12.34]第一句\n[00:18.02]第二句",
  // 可选：逐字/逐行时间，宿主优先使用结构化的这份
  lines: [
    { timeMs: 12340, text: "第一句", words: [{ timeMs: 12340, text: "第" }, /* … */] }
  ],
  translation: "",     // 可选：译文 LRC
  transliteration: ""  // 可选：音译 LRC
}
```

没有歌词时返回 `null`，不要抛异常。

### 3.3 `cover(ctx, song)`

返回封面图片 URL（字符串）或 `{ url }`。宿主负责下载、校验大小（默认上限 2 MB）、缩放到 800px 并转 JPEG。

### 3.4 `translate`（可选能力）

返回 `{ lrc: "译文 LRC" }`，用于把已有歌词翻译成另一种语言。

## 4. 宿主对象 `ctx`

```js
ctx.http.get(url, { headers, timeoutMs })    // → { status, headers, body }  body 为字符串
ctx.http.post(url, { headers, body, timeoutMs })
ctx.http.bytes(url, { headers })             // → ArrayBuffer（封面等二进制）
ctx.settings.get("token")                    // 读取用户在设置里填的值
ctx.log("debug message")                     // 写入应用内插件日志（仅调试可见）
ctx.pluginDir                                // 只读，插件自身目录路径（不含写权限）
```

约束：

- 单次请求超时默认 8 秒，总调用时长上限 30 秒，超时视为失败。
- 宿主会限制并发（默认 2）与单插件每分钟请求数（默认 60），脚本应自行遵守上游服务条款。
- 只能访问 HTTPS；HTTP 会被拒绝。
- 不允许设置 `Cookie`、`Authorization` 之外的敏感头由宿主注入；插件不得读取设备信息。

## 5. 错误处理

- 网络失败、解析失败一律 `return null` 或抛 `Error`，宿主会展示「该源暂时不可用」并继续尝试下一个源。
- 单个插件抛异常不影响其他插件与主流程。
- 建议在 `catch` 中调用 `ctx.log()` 记录原因，便于用户排查。

## 6. 版本兼容

- `apiVersion` 不匹配时宿主拒绝加载并提示用户升级插件。
- 新增可选字段不视为破坏性变更；删除字段或改变语义必须递增 `apiVersion`。

## 7. 安全边界（硬性）

- 插件脚本**不得**访问文件系统、通讯录、已安装应用列表、剪贴板。
- 不得在脚本里硬编码长期有效的密钥；需要鉴权的源请用 `settings` 让用户自填。
- 不得实现绕过 DRM、抓取私有接口、批量下载受版权保护音频的能力。

## 8. 变更记录

| 日期 | 版本 | 变更 |
|---|---|---|
| 2026-12-31 | Draft v1 | 首版草案：manifest、search/lyric/cover/translate、ctx 契约、安全边界 |
