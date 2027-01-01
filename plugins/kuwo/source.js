/**
 * 酷我音乐源（音笺插件）
 *
 * 搜索走 search.kuwo.cn/r.s（老网页接口，免 key 免登录）。
 * 该接口返回的是单引号 JSON，不能直接 JSON.parse，这里按对象块用正则取字段。
 * 酷我的歌词接口对机房 IP 有校验（返回「The request is illegal」），所以本插件只提供标签检索。
 */

var SEARCH = "https://search.kuwo.cn/r.s";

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
    "Referer": "https://www.kuwo.cn/",
    "Accept": "text/plain, application/json, */*"
  };
}

function words(request) {
  var title = String((request && request.title) || "").trim();
  var artist = String((request && request.artist) || "").trim();
  var kw = String((request && request.keyword) || "").trim();
  if (!kw) kw = (title + " " + artist).replace(/\s+/g, " ").trim();
  return kw;
}

function unescapeText(s) {
  var t = String(s || "");
  t = t.replace(/\\\\u0026/g, "&").replace(/\\u0026/g, "&");
  t = t.replace(/&nbsp;/g, " ");
  t = t.replace(/\\\\/g, "").replace(/\\'/g, "'");
  return t.replace(/\s+/g, " ").trim();
}

/** 从单引号 JSON 里取出 abslist 的每个对象块，再按 'KEY':'VALUE' 取值。 */
function parseBlocks(text, key) {
  var out = [];
  var start = text.indexOf("'" + key + "':[");
  if (start < 0) return out;
  start = text.indexOf("[", start);
  if (start < 0) return out;

  var depth = 0;
  var from = -1;
  for (var i = start; i < text.length; i++) {
    var ch = text.charAt(i);
    if (ch === "{") {
      if (depth === 0) from = i;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0 && from >= 0) {
        out.push(text.substring(from, i + 1));
        from = -1;
      }
    } else if (depth === 0 && ch === "]") {
      break;
    }
  }
  return out;
}

function pick(block, name) {
  var re = new RegExp("'" + name + "':'([^']*)'");
  var m = block.match(re);
  if (m) return unescapeText(m[1]);
  var re2 = new RegExp('"' + name + '":"([^"]*)"');
  var m2 = block.match(re2);
  return m2 ? unescapeText(m2[1]) : "";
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
    var rn = Math.max(1, Math.min(Number((request && request.pageSize) || 20), 30));
    var pn = Math.max(0, Number((request && request.page) || 1) - 1);
    var url = SEARCH + "?all=" + encodeURIComponent(kw)
      + "&ft=music&itemset=web_2013&client=kt&pn=" + pn + "&rn=" + rn
      + "&rformat=json&encoding=utf8";
    Platform.log.debug("kuwo", "search " + url);

    var text = Platform.http.getText(url, { headers: headers() });
    if (!text) return [];
    if (text.indexOf("abslist") < 0) throw new Error("酷我返回了非预期内容");

    var blocks = parseBlocks(text, "abslist");
    var out = [];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      var name = pick(b, "NAME");
      if (!name) continue;
      var musicRid = pick(b, "MUSICRID");
      var id = musicRid.replace(/^MUSIC_/i, "");
      if (!id) id = pick(b, "DC_TARGETID");
      var duration = Number(pick(b, "DURATION") || 0);
      var artist = pick(b, "ARTIST").replace(/\s*&\s*/g, " / ");
      var album = pick(b, "ALBUM");

      out.push({
        id: String(id),
        title: name,
        artist: artist,
        album: album,
        date: "",
        duration: duration > 0 ? duration * 1000 : 0,
        picUrl: "",
        fields: { title: name, artist: artist, album: album },
        internal: { musicRid: musicRid }
      });
    }
    return rank(out, request);
  } catch (e) {
    Platform.log.warn("kuwo", "search failed: " + String(e));
    throw e;
  }
}
