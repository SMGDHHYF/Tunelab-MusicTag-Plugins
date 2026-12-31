# 音笺 · 插件库（Tunelab MusicTag Plugins）

音笺的**插件仓库**。主程序本体的开源版本不带任何音乐平台接口；需要在线补全标签、封面、歌词的，都通过插件按需安装。

> **现状：规范草案阶段（Draft v1）。** 主程序的插件运行时仍在规划中，本仓库先把 `manifest.json` 契约、宿主 API 和示例插件定下来，供讨论与提前开发。运行时的实际行为以主程序发布时的实现为准。

## 为什么用插件

- **本体干净**：`Tunelab-MusicTag` 仓库里没有一行第三方平台接口代码，被追责的风险不落在作者身上。
- **按需扩展**：想要联网补标签就装一个源；不联网的用户装完即用，权限里连 `INTERNET` 都没有。
- **不用发版**：新增一个歌源不需要主程序更新。

## 仓库结构

```
Tunelab-MusicTag-Plugins/
├── docs/
│   └── plugin-spec.md          插件规范草案：manifest 字段、宿主 API、返回值约定
├── samples/
│   ├── README.md               示例说明
│   └── musicbrainz/            MusicBrainz 示例源（开放数据库，可合法使用）
│       ├── manifest.json
│       └── index.js
├── sources/                    社区提交的插件源（当前为空，欢迎 PR）
└── LICENSE                     GPL-3.0
```

## 一个插件最少包含什么

```
my-plugin/
├── manifest.json     元信息 + 声明能力 + 配置项
└── index.js          入口脚本，导出 search / lyric / cover 等能力
```

`manifest.json` 最小示例：

```json
{
  "id": "org.example.source",
  "name": "示例源",
  "version": "1.0.0",
  "apiVersion": 1,
  "capabilities": ["search"],
  "permissions": ["http"]
}
```

完整字段、返回值结构与错误约定见 [docs/plugin-spec.md](docs/plugin-spec.md)。

## 示例源

`samples/musicbrainz` 用 **MusicBrainz** 的开放 API 演示完整流程：按「歌名 + 歌手」检索候选、返回标题 / 歌手 / 专辑 / 年份 / 时长 / 封面链接。MusicBrainz 数据以 CC0 等开放许可发布，允许第三方查询，但要求请求带上可识别的 User-Agent 并遵守 1 次/秒的频率限制，示例里都做了处理。

它同时也是规范的可执行参考：宿主真正实现时，照这份示例跑通即可。

## 贡献一个新源

1. Fork 本仓库，在 `sources/<你的源 id>/` 下新建 `manifest.json` 与 `index.js`。
2. 只用公开、允许第三方调用的接口；需要鉴权的请把密钥放进插件配置项，**不要在脚本里硬编码任何 API Key 或 Cookie**。
3. 在 `sources/README.md` 里加一行：源名称、能力、数据来源、许可证。
4. 提交 PR，说明接口来源与授权依据。

**不接受**以下插件：抓取需要登录的私有接口、逆向加密参数、绕过版权保护的歌词/音频下载、内置破解或去水印能力。

## 许可证

插件库本体与随附示例以 **GPL-3.0** 发布，全文见 [LICENSE](LICENSE)。第三方数据源（如 MusicBrainz）的内容仍遵循其各自许可证。

## 反馈

- 规范讨论、插件提交：直接开 Issue / PR。
- QQ 群：1138480041
