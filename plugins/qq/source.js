/**
 * QQ 音乐源（音笺插件）
 *
 * 主路走 musicu 接口（搜索 + 歌词各一个 module），未登录、不下载音频。
 * musicu 偶尔会对某些网络回 2001 / 空列表，此时自动退到老的 soso 搜索接口，
 * 两条都失败才报错——目的是别让用户看到「2001」这种没头没脑的提示。
 */

var API = "https://u.y.qq.com/cgi-bin/musicu.fcg";
var IMG = "https://y.gtimg.cn/music/photo_new/T002R500x500M000";

function ua() {
  try {
    return Platform.app.userAgent();
  } catch (e) {
    return "TunelabMusicTag/1.0";
  }
}

function headers() {
  return {
    "User-Agent": ua(),
    "Referer": "https://y.qq.com/",
    "Accept": "application/json, text/plain, */*"
  };
}

function words(request) {
  var title = String((request && request.title) || "").trim();
  var artist = String((request && request.artist) || "").trim();
  var kw = String((request && request.keyword) || "").trim();
  if (!kw) kw = (title + " " + artist).replace(/\s+/g, " ").trim();
  return kw;
}

function call(payload) {
  var url = API + "?format=json&data=" + encodeURIComponent(JSON.stringify(payload));
  return Platform.http.getJson(url, { headers: headers() });
}

function mapSong(item) {
  var singers = [];
  var arr = item.singer || [];
  for (var i = 0; i < arr.length; i++) {
    if (arr[i] && arr[i].name) singers.push(String(arr[i].name));
  }
  var album = item.album || {};
  var albumMid = String(album.mid || "");
  var albumName = String(album.name || "");
  var pic = albumMid ? IMG + albumMid + ".jpg" : "";

  return {
    id: String(item.mid || item.songmid || ""),
    title: String(item.name || item.title || ""),
    artist: singers.join(" / "),
    album: albumName,
    date: "",
    duration: Number(item.interval || 0) * 1000,
    picUrl: pic,
    fields: {
      title: String(item.name || item.title || ""),
      artist: singers.join(" / "),
      album: albumName
    },
    internal: { albumMid: albumMid, pic: pic }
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


/** 备用：老的 soso 搜索接口，musicu 拒绝（2001 / 空列表）时兜底。 */
function sosoSearch(kw, limit, page) {
  var url = "https://c.y.qq.com/soso/fcgi-bin/client_search_cp?format=json&new_json=1"
    + "&w=" + encodeURIComponent(kw)
    + "&n=" + limit + "&p=" + page + "&cr=1&t=0";
  var resp = Platform.http.getJson(url, { headers: headers() });
  var list = (resp && resp.data && resp.data.song && resp.data.song.list) || [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var it = list[i];
    var singers = [];
    var arr = it.singer || [];
    for (var k = 0; k < arr.length; k++) if (arr[k] && arr[k].name) singers.push(String(arr[k].name));
    var album = it.album || {};
    var albumMid = String(album.mid || it.albummid || "");
    var pic = albumMid ? IMG + albumMid + ".jpg" : "";
    out.push({
      id: String(it.mid || it.songmid || ""),
      title: String(it.name || it.songname || ""),
      artist: singers.join(" / "),
      album: String(album.name || it.albumname || ""),
      date: "",
      duration: Number(it.interval || 0) * 1000,
      picUrl: pic,
      fields: {
        title: String(it.name || it.songname || ""),
        artist: singers.join(" / "),
        album: String(album.name || it.albumname || "")
      },
      internal: { albumMid: albumMid, pic: pic }
    });
  }
  return out;
}

function searchSongs(request) {
  try {
    var kw = words(request);
    if (!kw) return [];
    var limit = Math.max(1, Math.min(Number((request && request.pageSize) || 20), 30));

    var resp = null;
    try {
      resp = call({
      "req_0": {
        "module": "music.search.SearchCgiService",
        "method": "DoSearchForQQMusicMobile",
        "param": {
          "query": kw,
          "num_per_page": limit,
          "page_num": Number((request && request.page) || 1),
          "search_type": 0,
          "grp": 1
        }
      }
      });
    } catch (e0) {
      // 服务端 500 / 超时都不该直接把错误抛给用户，交给下面的 soso 兜底
      Platform.log.warn("qq", "musicu failed: " + String(e0));
      resp = null;
    }
    var out = [];
    var r0 = (resp && resp.req_0) || {};
    var refused = !resp || Number(resp.code) !== 0 || Number(r0.code) === 2001;
    if (!refused) {
      var body = (r0.data && r0.data.body) || {};
      var list = body.item_song || [];
      if (!list.length && body.song && body.song.list) list = body.song.list;
      for (var i = 0; i < list.length; i++) {
        var s = mapSong(list[i]);
        if (s.id && s.title) out.push(s);
      }
    }

    // musicu 被拒或没结果 → 退到 soso，再不行才走空
    if (!out.length) {
      try {
        out = sosoSearch(kw, limit, Number((request && request.page) || 1));
      } catch (e2) {
        Platform.log.warn("qq", "soso fallback failed: " + String(e2));
      }
    }
    if (!out.length && refused) {
      throw new Error("QQ 音乐这次没返回结果（服务端 500 / 限流），过一会儿再试，或先切到酷狗 / 酷我");
    }
    return rank(out, request);
  } catch (e) {
    Platform.log.warn("qq", "search failed: " + String(e));
    throw e;
  }
}

function getLyrics(request) {
  try {
    var mid = String((request && request.id) || "").trim();
    if (!mid) {
      var found = searchSongs(request);
      if (!found || !found.length) return null;
      mid = found[0].id;
    }
    var resp = call({
      "req_0": {
        "module": "music.musichallSong.PlayLyricInfo",
        "method": "GetPlayLyricInfo",
        "param": { "songMID": mid, "songID": 0, "format": 1 }
      }
    });
    if (!resp || Number(resp.code) !== 0) return null;
    var data = (resp.req_0 && resp.req_0.data) || {};
    var raw = String(data.lyric || "");
    if (!raw) return null;
    // lyric 是 base64 的 UTF-8 文本
    var text = "";
    try {
      text = Platform.base64.decodeText(raw);
    } catch (e) {
      text = raw;
    }
    if (!text) return null;
    return { lrc: normLrc(text) };
  } catch (e) {
    Platform.log.warn("qq", "lyrics failed: " + String(e));
    return null;
  }
}

function searchCovers(request) {
  try {
    var pic = String((request && request.picUrl) || (request && request.internal && request.internal.pic) || "");
    var mid = String((request && request.internal && request.internal.albumMid) || "");
    if (!pic && mid) pic = IMG + mid + ".jpg";
    if (!pic) {
      var found = searchSongs(request);
      for (var i = 0; found && i < found.length; i++) {
        if (found[i].picUrl) { pic = found[i].picUrl; break; }
      }
    }
    if (!pic) return [];
    return [pic];
  } catch (e) {
    Platform.log.warn("qq", "cover failed: " + String(e));
    return [];
  }
}
