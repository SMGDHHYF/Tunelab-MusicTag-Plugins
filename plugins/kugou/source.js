/**
 * 酷狗音乐源（音笺插件）
 *
 * 搜索走 songsearch 的 song_search_v2（网页版在用，免 key、免登录）；
 * 歌词先用歌曲的完整哈希去 krcs 换候选，再抓 lyrics 的 LRC（base64）。
 * 不下载音频，只取元数据 / 歌词 / 封面。
 */

var SEARCH = "https://songsearch.kugou.com/song_search_v2";
var KRCS = "https://krcs.kugou.com/search";
var LYRIC = "https://lyrics.kugou.com/download";

function ua() {
  try {
    return Platform.app.userAgent();
  } catch (e) {
    return "TunelabMusicTag/1.0";
  }
}

function headers() {
  return { "User-Agent": ua(), "Accept": "application/json, text/plain, */*" };
}

function stripEm(s) {
  return String(s || "").replace(/<\/?em>/g, "").replace(/\s+/g, " ").trim();
}

function fixImage(src) {
  var u = String(src || "").replace("{size}", "480");
  if (u.indexOf("http://") === 0) u = "https://" + u.substring(7);
  return u;
}

function words(request) {
  var title = String((request && request.title) || "").trim();
  var artist = String((request && request.artist) || "").trim();
  var kw = String((request && request.keyword) || "").trim();
  if (!kw) kw = (title + " " + artist).replace(/\s+/g, " ").trim();
  return kw;
}

function mapSong(item) {
  var name = stripEm(item.SongName);
  var singer = stripEm(item.SingerName).replace(/\s*、\s*/g, " / ");
  var album = stripEm(item.AlbumName);
  var hash = String(item.FileHash || item.HQFileHash || "");
  var pic = fixImage(item.Image || item.AlbumImage || "");

  return {
    id: hash,
    title: name,
    artist: singer,
    album: album,
    date: String(item.PublishDate || "").substring(0, 10),
    duration: Number(item.Duration || 0) * 1000,
    picUrl: pic,
    fields: { title: name, artist: singer, album: album },
    internal: { hash: hash, albumId: String(item.AlbumID || ""), pic: pic }
  };
}

/** 标题完全一致 / 包含、歌手匹配的排前面——接口按热度给的结果常常不是原版。 */
function rank(list, request) {
  var t = String((request && request.title) || "").trim();
  var a = String((request && request.artist) || "").trim();
  function sc(s) {
    var v = 0;
    if (t && s.title === t) v += 100;
    else if (t && s.title.indexOf(t) >= 0) v += 40;
    if (a && s.artist.indexOf(a) >= 0) v += 50;
    return v;
  }
  list.sort(function (x, y) { return sc(y) - sc(x); });
  return list;
}
function normLrc(lrc) {
  return String(lrc || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

function searchSongs(request) {
  try {
    var kw = words(request);
    if (!kw) return [];
    var pagesize = Math.max(1, Math.min(Number((request && request.pageSize) || 20), 30));
    var url = SEARCH + "?keyword=" + encodeURIComponent(kw)
      + "&page=" + Number((request && request.page) || 1)
      + "&pagesize=" + pagesize
      + "&platform=WebFilter&userid=-1&clientver=2000&iscorrection=1&privilege_filter=0";
    Platform.log.debug("kugou", "search " + url);

    var data = Platform.http.getJson(url, { headers: headers() });
    if (!data || Number(data.status) !== 1) throw new Error("酷狗返回 status=" + (data && data.status));
    var lists = (data.data && data.data.lists) || [];

    var out = [];
    for (var i = 0; i < lists.length; i++) {
      var s = mapSong(lists[i]);
      if (s.id && s.title) out.push(s);
    }
    return rank(out, request);
  } catch (e) {
    Platform.log.warn("kugou", "search failed: " + String(e));
    throw e;
  }
}

function getLyrics(request) {
  try {
    var hash = String((request && request.id) || (request && request.internal && request.internal.hash) || "").trim();
    var kw = words(request);
    var dur = Number((request && request.duration) || 0);

    // 第一步：拿候选（带 hash 最准，退而用关键词）
    var q = KRCS + "?ver=1&man=yes&client=mobi"
      + "&keyword=" + encodeURIComponent(hash ? "" : kw)
      + "&duration=" + (dur > 0 ? Math.round(dur / 1000) : "")
      + "&hash=" + encodeURIComponent(hash);
    var c = Platform.http.getJson(q, { headers: headers() });
    var cands = (c && c.candidates) || [];
    if (!cands.length && hash) {
      // 哈希对不上时再用关键词找一次
      q = KRCS + "?ver=1&man=yes&client=mobi&keyword=" + encodeURIComponent(kw)
        + "&duration=" + (dur > 0 ? Math.round(dur / 1000) : "") + "&hash=";
      c = Platform.http.getJson(q, { headers: headers() });
      cands = (c && c.candidates) || [];
    }
    if (!cands.length) return null;

    var best = cands[0];
    for (var i = 0; i < cands.length; i++) {
      if (String(cands[i].singer || "").indexOf(String((request && request.artist) || "\u0000")) >= 0) {
        best = cands[i];
        break;
      }
    }

    var d = Platform.http.getJson(LYRIC + "?ver=1&client=pc&id=" + encodeURIComponent(best.id)
      + "&accesskey=" + encodeURIComponent(best.accesskey) + "&fmt=lrc&charset=utf8", { headers: headers() });
    if (!d || !d.content) return null;

    var text = "";
    try {
      text = Platform.base64.decodeText(String(d.content));
    } catch (e) {
      text = "";
    }
    if (!text) return null;
    // 去掉 BOM
    return { lrc: normLrc(text.replace(/^\uFEFF/, "")) };
  } catch (e) {
    Platform.log.warn("kugou", "lyrics failed: " + String(e));
    return null;
  }
}

function searchCovers(request) {
  try {
    var pic = String((request && request.picUrl) || (request && request.internal && request.internal.pic) || "");
    if (!pic) {
      var found = searchSongs(request);
      for (var i = 0; found && i < found.length; i++) {
        if (found[i].picUrl) { pic = found[i].picUrl; break; }
      }
    }
    if (!pic) return [];
    return [pic];
  } catch (e) {
    Platform.log.warn("kugou", "cover failed: " + String(e));
    return [];
  }
}
