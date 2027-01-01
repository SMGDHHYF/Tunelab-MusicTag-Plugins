/**
 * 网易云音乐源（音笺插件）
 *
 * 用的是网页端自己在用的公开检索接口，未登录、不下载音频，只取元数据 / 歌词 / 封面。
 * 网易云对机房 IP 有风控（返回 -462 需要验证），家宽 / 移动网络一般正常；
 * 被风控时插件会明确报错，换酷狗 / QQ 即可。
 */

var BASE = "https://music.163.com";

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
    "Referer": BASE + "/",
    "Accept": "application/json, text/plain, */*"
  };
}

function words(request) {
  var title = String((request && request.title) || "").trim();
  var artist = String((request && request.artist) || "").trim();
  var kw = String((request && request.keyword) || "").trim();
  if (!kw) kw = (title + " " + artist).replace(/\s+/g, " ").trim();
  if (!kw) kw = title;
  return { title: title, artist: artist, keyword: kw };
}

function mapSong(item) {
  var artists = [];
  var arr = item.artists || item.ar || [];
  for (var i = 0; i < arr.length; i++) {
    if (arr[i] && arr[i].name) artists.push(String(arr[i].name));
  }
  var album = item.album || item.al || {};
  var albumName = String(album.name || "");
  var pic = String(album.picUrl || album.picUrl_str || "");
  if (pic && pic.indexOf("http://") === 0) pic = "https://" + pic.substring(7);
  var duration = Number(item.duration || item.dt || 0);

  return {
    id: String(item.id || ""),
    title: String(item.name || ""),
    artist: artists.join(" / "),
    album: albumName,
    date: "",
    duration: duration > 0 ? duration : 0,
    picUrl: pic,
    fields: { title: String(item.name || ""), artist: artists.join(" / "), album: albumName },
    internal: { pic: pic }
  };
}

function fail(code) {
  if (Number(code) === -462 || Number(code) === -460) {
    throw new Error("网易云触发风控（" + code + "），换个网络或稍后再试，也可以先用酷狗 / QQ");
  }
  throw new Error("网易云返回 code=" + code);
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
    var w = words(request);
    if (!w.keyword) return [];
    var limit = Math.max(1, Math.min(Number((request && request.pageSize) || 20), 30));
    var url = BASE + "/api/search/get?s=" + encodeURIComponent(w.keyword)
      + "&type=1&limit=" + limit + "&offset=0";
    Platform.log.debug("netease", "search " + url);

    var data = Platform.http.getJson(url, { headers: headers() });
    if (!data) return [];
    if (Number(data.code) !== 200) fail(data.code);

    var songs = (data.result && data.result.songs) || [];
    var out = [];
    for (var i = 0; i < songs.length; i++) {
      var s = mapSong(songs[i]);
      if (s.id && s.title) out.push(s);
    }
    return rank(out, request);
  } catch (e) {
    Platform.log.warn("netease", "search failed: " + String(e));
    throw e;
  }
}

function getLyrics(request) {
  try {
    var id = String((request && request.id) || "").trim();
    if (!id) {
      // 没带 id 就按歌名先搜一次，取第一条
      var found = searchSongs(request);
      if (!found || !found.length) return null;
      id = found[0].id;
    }
    var url = BASE + "/api/song/lyric?id=" + encodeURIComponent(id) + "&lv=1&kv=1&tv=-1";
    var data = Platform.http.getJson(url, { headers: headers() });
    if (!data) return null;
    if (data.code && Number(data.code) !== 200) fail(data.code);
    var lrc = (data.lrc && data.lrc.lyric) || "";
    if (!lrc) return null;
    return { lrc: normLrc(lrc) };
  } catch (e) {
    Platform.log.warn("netease", "lyrics failed: " + String(e));
    return null;
  }
}

function searchCovers(request) {
  try {
    var pic = String((request && request.picUrl) || (request && request.internal && request.internal.pic) || "");
    if (!pic) {
      var id = String((request && request.id) || "").trim();
      if (id) {
        var data = Platform.http.getJson(BASE + "/api/song/detail?ids=[" + encodeURIComponent(id) + "]", {
          headers: headers()
        });
        if (data && data.songs && data.songs.length) {
          var al = data.songs[0].al || data.songs[0].album || {};
          pic = String(al.picUrl || "");
        }
      }
    }
    if (!pic) return [];
    if (pic.indexOf("http://") === 0) pic = "https://" + pic.substring(7);
    var suffix = "?param=600y600";
    return [pic + suffix];
  } catch (e) {
    Platform.log.warn("netease", "cover failed: " + String(e));
    return [];
  }
}
