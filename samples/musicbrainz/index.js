/**
 * 音笺插件示例：MusicBrainz 检索源
 *
 * 数据来源：https://musicbrainz.org 开放数据库（录音/发行元数据以 CC0 等开放许可发布）。
 * 使用要求：请求必须带可识别的 User-Agent，且频率不超过 1 次/秒。宿主侧已有并发与频率限制，
 *          这里再加一层最小间隔，避免用户快速连点时把上游打爆。
 */

const API = "https://musicbrainz.org/ws/2";
const COVER_API = "https://coverartarchive.org/release";

let lastCallAt = 0;
const MIN_INTERVAL_MS = 1000;

function sleep(ms) {
  // 沙箱里没有 setTimeout，用宿主提供的等待能力；没有的话直接跳过
  if (typeof ctx_wait === "function") return ctx_wait(ms);
  return Promise.resolve();
}

async function throttle() {
  const now = Date.now();
  const wait = lastCallAt + MIN_INTERVAL_MS - now;
  if (wait > 0) await sleep(wait);
  lastCallAt = Date.now();
}

function escapeLucene(s) {
  return String(s || "").replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, "\\$1");
}

function userAgent(ctx) {
  const ua = ctx.settings.get("userAgent");
  return ua && ua.trim() ? ua.trim() : "TunelabMusicTag/1.0";
}

/** 把 MusicBrainz 的 recording 转成插件规范的 Song。 */
function toSong(rec) {
  const artistCredit = (rec["artist-credit"] || [])
    .map((c) => (c.name || "") + (c.joinphrase || ""))
    .join("")
    .trim();

  const firstRelease = (rec.releases && rec.releases[0]) || null;
  const releaseGroup = firstRelease && firstRelease["release-group"];

  let year = "";
  if (firstRelease && firstRelease.date) year = firstRelease.date.slice(0, 4);
  else if (releaseGroup && releaseGroup["first-release-date"]) {
    year = releaseGroup["first-release-date"].slice(0, 4);
  }

  let track = "";
  if (firstRelease && firstRelease["medium-list"] && firstRelease["medium-list"][0]) {
    const medium = firstRelease["medium-list"][0];
    const trackList = medium["track-list"] && medium["track-list"][0];
    if (trackList && trackList.number) track = String(trackList.number);
  }

  return {
    title: rec.title || "",
    artist: artistCredit,
    album: firstRelease ? firstRelease.title || "" : "",
    albumArtist: firstRelease ? artistCredit : "",
    year: year,
    track: track,
    durationMs: rec.length ? Number(rec.length) : 0,
    // 封面留给 cover() 按需取，避免搜索结果阶段就发大量请求
    coverUrl: "",
    sourceId: rec.id || "",
    score: 0
  };
}

globalThis.plugin = {
  async search(ctx, query) {
    const title = query.title || "";
    const artist = query.artist || "";
    const keyword = query.keyword || title;

    // 优先用「标题 + 歌手」的字段检索，命中率明显高于整串关键词
    let lucene;
    if (title) {
      lucene = "recording:" + escapeLucene(title);
      if (artist) lucene += " AND artist:" + escapeLucene(artist);
    } else {
      lucene = escapeLucene(keyword);
    }

    await throttle();

    const limit = Math.min(Math.max(query.limit || 20, 1), 50);
    const url =
      API +
      "/recording?query=" +
      encodeURIComponent(lucene) +
      "&fmt=json&limit=" +
      limit;

    let res;
    try {
      res = await ctx.http.get(url, {
        headers: { "User-Agent": userAgent(ctx), Accept: "application/json" },
        timeoutMs: 8000
      });
    } catch (e) {
      ctx.log("search failed: " + e);
      return null;
    }

    if (!res || res.status !== 200) {
      ctx.log("search http " + (res ? res.status : "no response"));
      return null;
    }

    let data;
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      ctx.log("bad json: " + e);
      return null;
    }

    const list = (data.recordings || []).map(toSong).filter((s) => s.title);

    // 本地时长差异过大的结果降权（MB 的 length 可能缺失，缺失就不判）
    if (query.durationMs) {
      for (const s of list) {
        if (s.durationMs > 0) {
          const diff = Math.abs(s.durationMs - query.durationMs);
          s.score = diff <= 3000 ? 0.95 : diff <= 15000 ? 0.8 : 0.5;
        }
      }
    }

    list.sort((a, b) => b.score - a.score);
    return list;
  },

  async cover(ctx, song) {
    // MusicBrainz 的封面走 Cover Art Archive，release 维度取 front-250
    // 只有拿到 release id 才能取；示例里用 recording 的 release 反查一次
    if (!song || !song.sourceId) return null;

    await throttle();

    const url =
      API + "/recording/" + encodeURIComponent(song.sourceId) + "?inc=releases&fmt=json";

    let res;
    try {
      res = await ctx.http.get(url, {
        headers: { "User-Agent": userAgent(ctx), Accept: "application/json" },
        timeoutMs: 8000
      });
    } catch (e) {
      ctx.log("cover lookup failed: " + e);
      return null;
    }
    if (!res || res.status !== 200) return null;

    let data;
    try {
      data = JSON.parse(res.body);
    } catch (e) {
      return null;
    }

    const release = data.releases && data.releases[0];
    if (!release || !release.id) return null;

    // 直接给 URL，宿主负责下载、校验大小与转码；404 时宿主按「无封面」处理
    return COVER_API + "/" + release.id + "/front-250";
  }
};
