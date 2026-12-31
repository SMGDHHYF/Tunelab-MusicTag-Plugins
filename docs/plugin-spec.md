# 音笺插件规范 v1

插件是一个目录，里面放清单和入口脚本。音笺用 **QuickJS** 执行脚本，脚本是**同步**的：调一次函数，直接返回结果。

## 1. 目录结构

```
<plugin-id>/
├── manifest.json     必需
├── source.js         必需（入口，文件名由 manifest.entry 指定）
├── lib/              可选（公共脚本，按文件名排序先执行，见 includeDirs）
└── icon.png          可选（当前版本界面用首字母占位，保留此约定）
```

## 2. manifest.json

```json
{
  "id": "org.example.source",
  "name": "示例源",
  "versionCode": 1,
  "versionName": "1.0.0",
  "author": "你的名字",
  "description": "一句话说明这个源给什么",
  "apiVersion": 1,
  "entry": "source.js",
  "includeDirs": ["lib"],
  "capabilities": ["searchSongs", "getLyrics", "searchCovers"],
  "updateUrl": "https://…/catalog.json"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 反向域名式唯一标识，含 `/` 或 `..` 会被拒绝安装 |
| `name` | 是 | 显示名 |
| `versionCode` | 否 | 整数，用于比较新旧，默认 1 |
| `versionName` | 否 | 给人看的版本号 |
| `description` | 否 | 支持 `@key` 从 i18n 资源取（见 §6） |
| `apiVersion` | 否 | 依赖的宿主 API 版本，当前 1 |
| `entry` | 否 | 入口脚本，默认 `source.js` |
| `includeDirs` | 否 | 公共脚本目录，里面的 `.js` 按文件名升序先执行 |
| `capabilities` | 是 | `searchSongs` / `getLyrics` / `searchCovers` 的子集 |
| `updateUrl` | 否 | 订阅地址，便于后续做更新提示 |

## 3. 入口函数

只有 `capabilities` 里声明过的函数会被调用。全部同步，返回普通 JS 值。

### searchSongs(request) → 数组

```js
request = {
  keyword: "夜曲 周杰伦",   // 搜索框内容或「标题 + 歌手」
  title: "夜曲",
  artist: "周杰伦",
  album: "十一月的萧邦",
  page: 1,
  pageSize: 20,
  config: { … }              // 用户在插件设置里填的值（当前版本暂未开放配置界面）
}
```

返回：

```js
[{
  id: "源内唯一 ID",        // 后续 getLyrics / searchCovers 用它回查
  title: "夜曲",
  artist: "周杰伦",
  album: "十一月的萧邦",
  date: "2005-11-01",       // 音笺只取前 4 位作为年份
  duration: 227000,         // 毫秒
  picUrl: "https://…",      // 可选，封面直链
  fields: { title, artist, album, date, track_number },  // 可选，优先于顶层字段
  internal: { … }           // 可选，任意自有数据
}]
```

`title` 为空的条目会被丢弃。

### getLyrics(request) → 对象或字符串

```js
{ lrc: "[00:12.34]第一句\n[00:18.02]第二句", translation: "可选译文 LRC" }
```

也接受 `{ lyrics: "…" }`、`{ lyric: "…" }`，或直接返回一行 LRC 文本。没有歌词返回 `null`。

### searchCovers(request) → 数组或字符串

```js
["https://…/cover.jpg"]        // 音笺取第一张，自己下载、转码、写入
```

也接受 `{ url: "…" }`、`{ picUrl: "…" }`、`{ covers: [...] }`。

## 4. 宿主 API：`Platform`

```js
// 网络（只允许 HTTPS）
Platform.http.getText(url, { headers: {…} })       // → 响应文本
Platform.http.getJson(url, { headers: {…} })       // → 解析后的对象，失败返回 null
Platform.http.postText(url, body, { headers: {…} })
Platform.http.postJson(url, obj, { headers: {…} })
Platform.http.getBytesBase64(url, { headers: {…} })// → base64 字符串

// 缓存（键值都存本机，超 120KB 的值会被丢弃）
Platform.cache.get(key)         // → 字符串或 null
Platform.cache.set(key, value)
Platform.cache.remove(key)
Platform.cache.clear()

// 摘要与编码
Platform.crypto.md5(text)
Platform.base64.encodeText(text) / decodeText(text)

// 日志（写入 logcat，tag = TunelabPlugin/<插件 id>）
Platform.log.debug(tag, msg) / info / warn / error

// 应用信息
Platform.app.info()        // → { name, versionName }
Platform.app.userAgent()   // → "TunelabMusicTag/x.y ( 仓库地址 )"
Platform.runtime.info()    // → { apiVersion: 1, engine: "quickjs" }
```

约束：

- 单次 HTTP 连接超时 8 秒、读超时 15 秒；整次插件调用硬超时 **30 秒**，超时视为失败。
- 只允许 `https://`，HTTP 会被拒绝（抛异常）。
- 无法访问文件系统、无法 `require`、无法创建线程或定时器。
- 每次调用都是全新的 JS 上下文，不要指望全局变量跨调用保持——需要缓存请用 `Platform.cache`。

## 5. 错误处理

网络或解析失败时，建议 `return []` 或 `return null`，并 `Platform.log.warn` 记一句原因。抛出未捕获异常会让本次调用失败，界面提示「搜索失败」，不影响其他插件。

## 6. i18n（可选）

```json
"i18n": { "defaultLocale": "en", "resources": { "zh-Hans": "locales/zh-Hans.json", "en": "locales/en.json" } }
```

清单里以 `@` 开头的文案（如 `"description": "@plugin.description"`）会按 `zh-Hans → zh-CN → en` 的顺序从对应 JSON 里取。当前版本只用于 `description`。

## 7. 打包与分发

一个插件打成一个 zip（`plugins/<id>/` 里的内容放在 zip 根部）：

```bash
cd plugins/musicbrainz && zip -r ../../musicbrainz.zip . -x '.*'
```

订阅用 `catalog.json`：

```json
{
  "name": "音笺插件库",
  "apiVersion": 1,
  "plugins": [
    { "id": "…", "name": "…", "versionCode": 1, "versionName": "1.0.0",
      "capabilities": ["searchSongs"], "zip": "https://…/musicbrainz.zip" }
  ]
}
```

音笺的「在线订阅」会下载这个 JSON 并逐个安装 `zip` 指向的插件。

## 8. 安全边界（硬性）

- 不得抓取需要登录的私有接口、不得逆向加密参数、不得提供音频下载或绕过版权保护的能力。
- 不得在脚本里硬编码长期有效的密钥；需要鉴权的源请让用户在插件设置里自填（配置界面在后续版本开放）。
- 插件在本机运行，请求由用户手动触发；请遵守上游服务的使用条款与频率限制。

## 9. 变更记录

| 日期 | 版本 | 变更 |
|---|---|---|
| 2026-12-31 | v1 | 首版：manifest 字段、三个能力、Platform API、30 秒超时、订阅打包 |
