/**
 * LRCLIB 歌词源（音笺插件）
 *
 * 数据来源：LRCLIB（https://lrclib.net），公开、免 key 的歌词库，返回带时间轴的 LRC。
 * 只取歌词与基础元数据，不涉及音频下载。
 */

var BASE = "https://lrclib.net/api/";

function ua() {
  try {
    return Platform.app.userAgent();
  } catch (e) {
    return "TunelabMusicTag/1.0";
  }
}

function mapSong(item) {
  var date = String(item.releaseDate || item.firstReleaseDate || "");
  if (date.length > 10) date = date.substring(0, 10);

  return {
    id: String(item.id || ""),
    title: String(item.trackName || item.name || ""),
    artist: String(item.artistName || ""),
    album: String(item.albumName || ""),
    date: date,
    duration: Number(item.duration || 0) * 1000,
    picUrl: "",
    fields: {
      title: String(item.trackName || item.name || ""),
      artist: String(item.artistName || ""),
      album: String(item.albumName || ""),
      date: date
    },
    internal: {
      instrumental: item.instrumental ? "1" : "",
      has_words: item.hasWordSync ? "1" : ""
    }
  };
}

function buildUrl(params) {
  var parts = [];
  for (var k in params) {
    if (!params.hasOwnProperty(k)) continue;
    if (params[k] === "" || params[k] === null || params[k] === undefined) continue;
    parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(params[k])));
  }
  return BASE + "search?" + parts.join("&");
}

function searchSongs(request) {
  try {
    var title = String((request && request.title) || "").trim();
    var artist = String((request && request.artist) || "").trim();
    var keyword = String((request && request.keyword) || "").trim();

    var params = {};
    if (title) {
      params.track_name = title;
      if (artist) params.artist_name = artist;
    } else if (keyword) {
      params.q = keyword;
    } else {
      return [];
    }

    var url = buildUrl(params);
    Platform.log.debug("LRCLIB", "search " + url);

    var data = Platform.http.getJson(url, {
      headers: { "User-Agent": ua(), "Accept": "application/json" }
    });
    if (!data || !data.length) return [];

    var out = [];
    var limit = Math.max(1, Math.min(Number((request && request.pageSize) || 20), 30));
    for (var i = 0; i < data.length && out.length < limit; i++) {
      var item = data[i];
      if (!item) continue;
      var s = mapSong(item);
      if (s.id && s.title) out.push(s);
    }
    return out;
  } catch (e) {
    Platform.log.warn("LRCLIB", "search failed: " + String(e));
    return [];
  }
}

function getLyrics(request) {
  try {
    var id = String((request && request.id) || "");
    var item = null;

    if (id) {
      item = Platform.http.getJson(BASE + "get/" + encodeURIComponent(id), {
        headers: { "User-Agent": ua(), "Accept": "application/json" }
      });
    } else {
      // 没带 id 时按歌名+歌手精确取一次
      var title = String((request && request.title) || "").trim();
      var artist = String((request && request.artist) || "").trim();
      var album = String((request && request.album) || "").trim();
      if (!title) return null;
      var url = BASE + "get?track_name=" + encodeURIComponent(title)
        + (artist ? "&artist_name=" + encodeURIComponent(artist) : "")
        + (album ? "&album_name=" + encodeURIComponent(album) : "");
      item = Platform.http.getJson(url, {
        headers: { "User-Agent": ua(), "Accept": "application/json" }
      });
    }

    if (!item || !item.syncedLyrics) {
      // 只有纯文本歌词时拼成一行一句的 LRC，至少能在编辑器里看到内容
      if (item && item.plainLyrics) {
        var lines = String(item.plainLyrics).split(/\r?\n/);
        var buf = [];
        for (var i = 0; i < lines.length; i++) {
          if (lines[i].trim()) buf.push("[00:00.00]" + lines[i]);
        }
        return { lrc: buf.join("\n") };
      }
      return null;
    }

    return { lrc: String(item.syncedLyrics) };
  } catch (e) {
    Platform.log.warn("LRCLIB", "lyrics failed: " + String(e));
    return null;
  }
}
