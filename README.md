# 音笺 · 插件库

[音笺](https://github.com/SMGDHHYF/Tunelab-MusicTag) 的**插件仓库**。主程序本体不含任何音乐平台接口；需要在线补标签、歌词、封面的，装插件。

兼容版 [Tunelab-MusicTag-Legacy](https://github.com/SMGDHHYF/Tunelab-MusicTag-Legacy) 用同一套插件（同一套代码，界面不同）。

## 怎么用

1. 打开音笺 → 设置 → **插件**。
2. 点「在线订阅（catalog.json 链接）」，粘贴：

```text
https://github.com/SMGDHHYF/Tunelab-MusicTag-Plugins/releases/latest/download/catalog.json
```

它会读这个 JSON 并装上里面列出的插件。也可以从 [Releases](https://github.com/SMGDHHYF/Tunelab-MusicTag-Plugins/releases/latest) 下单个 ZIP，用「导入 ZIP 插件包」装。

3. 回到标签编辑器，点右上角搜索图标 → 选插件 → 搜「歌名 歌手」→ 在结果上选「套用标签 / 取歌词 / 取封面」。

## 可用的插件

| 插件 | 标签 | 歌词 | 封面 | 数据来源 |
|---|---|---|---|---|
| MusicBrainz | ✓ | — | ✓ | [MusicBrainz](https://musicbrainz.org) + [Cover Art Archive](https://coverartarchive.org)（CC0 等开放许可） |
| LRCLIB | ✓ | ✓ | — | [LRCLIB](https://lrclib.net)（公开歌词库，免 key） |
| iTunes | ✓ | — | ✓ | [Apple iTunes Search API](https://itunes.apple.com/search)（公开、免 key，封面可取 600px） |
| 网易云音乐 | ✓ | ✓ | ✓ | `music.163.com/api/search/get`、`/api/song/lyric`（未登录的网页接口，机房 IP 易被风控 -462） |
| QQ 音乐 | ✓ | ✓ | ✓ | `u.y.qq.com/cgi-bin/musicu.fcg`（搜索需 Referer；歌词返回 base64） |
| 酷狗音乐 | ✓ | ✓ | ✓ | `songsearch.kugou.com` + `krcs.kugou.com` + `lyrics.kugou.com` |
| 酷我音乐 | ✓ | — | — | `search.kuwo.cn/r.s`（只提供标签；歌词接口对机房 IP 返回 illegal） |

前三个（MusicBrainz / LRCLIB / iTunes）是公开、允许第三方查询的接口。后四个是国内音乐平台的**非官方**网页接口：不需要登录，但会变、也可能对机房 IP 风控，属于"能改善体验、但别指望永久稳定"的部分——某个源报错时换一个即可。

MusicBrainz 有全局限流（同一时刻全球共用一个配额），高峰期会返回 503，这时换 LRCLIB 或 iTunes 即可。

## 目录结构

```
Tunelab-MusicTag-Plugins/
├── catalog.json               订阅索引（音笺的「在线订阅」读它）
├── docs/plugin-spec.md        插件规范 v1：manifest 字段、三个能力、Platform API
├── plugins/
│   ├── musicbrainz/           manifest.json + source.js
│   ├── lrclib/
│   ├── itunes/
│   ├── netease/               网易云音乐
│   ├── qq/                    QQ 音乐
│   ├── kugou/                 酷狗音乐
│   └── kuwo/                  酷我音乐
├── tools/package.sh           把每个插件打成 zip
└── LICENSE                    GPL-3.0
```

## 自己写一个

复制 `plugins/musicbrainz/` 改成你的源，然后读 [docs/plugin-spec.md](docs/plugin-spec.md)：

- 清单声明 `capabilities`，脚本里实现 `searchSongs` / `getLyrics` / `searchCovers`；
- 网络只能走 `Platform.http.getJson` 这类同步接口，且只允许 HTTPS；
- 拿不到就 `return []` 或 `null`，别抛异常；
- 整次调用有 30 秒硬超时。

写完放到 `plugins/<你的 id>/`，提 PR 并在下面这张表里加一行。

## 不接受什么

抓取需要登录的私有接口、逆向加密参数、提供音频下载或绕过版权保护的歌词源、内置破解或去水印能力。这类 PR 会直接关闭。

## 免责声明

插件只在你本机运行，由你手动触发，调用第三方公开接口获取元数据/歌词/封面，不存储、不分发音频，不提供播放与下载服务。内容版权归原平台与权利人所有，使用风险自行承担。

## 许可证

本仓库与随附插件示例以 **GPL-3.0** 发布，全文见 [LICENSE](LICENSE)。第三方数据源内容遵循其各自许可证。

## 反馈

Issue / PR 直接开；QQ 群 1138480041。
