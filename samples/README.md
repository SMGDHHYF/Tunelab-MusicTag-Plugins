# 示例插件

| 目录 | 能力 | 数据来源 | 说明 |
|---|---|---|---|
| `musicbrainz/` | `search` `cover` | [MusicBrainz](https://musicbrainz.org) + [Cover Art Archive](https://coverartarchive.org) | 开放数据库，元数据以 CC0 等开放许可发布；要求带 User-Agent、限速 1 次/秒 |

## 怎么读这份示例

1. 先看 `manifest.json`：声明了 `capabilities` 与 `permissions`，还有一个可选的 `userAgent` 配置项。
2. 再看 `index.js`：`globalThis.plugin` 上挂了 `search` 与 `cover` 两个方法，所有网络访问都走 `ctx.http`。
3. 注意错误处理：拿不到就 `return null`，不抛给宿主，避免影响其他源。

## 自己写一个的起点

把 `musicbrainz/` 整个目录复制成 `sources/<你的 id>/`，改 `manifest.json` 的 `id`、`name`、`capabilities`，然后替换 `index.js` 里的请求与解析逻辑即可。

**不要**在脚本里硬编码 API Key、Cookie 或登录态；需要鉴权的源请在 `settings` 里声明字段，让用户自己填。
