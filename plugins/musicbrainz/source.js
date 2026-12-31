/**
 * MusicBrainz 检索源（音笺插件）
 *
 * 数据来源：MusicBrainz 开放数据库（https://musicbrainz.org），元数据以 CC0 等开放许可发布；
 * 封面走 Cover Art Archive（https://coverartarchive.org）。
 *
 * 使用条款要求：请求带可识别的 User-Agent，频率不超过 1 次/秒。
 * 音笺的插件调用是同步的、由用户手动触发（点一次搜一次），天然满足频率限制。
 */

var MB_API = "https://musicbrainz.org/ws/2";
var CAA = "https://coverartarchive.org/release";

function ua() {
  try {
    return Platform.app.userAgent();
  } catch (e) {
    return "TunelabMusicTag/1.0";
  }
}

function luceneEscape(s) {
  return String(s || "").replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, "\\$1");
}

function joinCredit(list, sep) {
  var out = [];
  if (!list) return "";
  for (var i = 0; i < list.length; i++) {
    var c = list[i] || {};
    out.push(String(c.name || "") + String(c.joinphrase || ""));
  }
  return out.join("").replace(/\s+/g, " ").trim();
}

function mapRecording(rec) {
  var release = (rec.releases && rec.releases[0]) || {};
  var media = (release.media && release.media[0]) || {};
  var tracks = (media.track && media.track[0]) || {};
  var artist = joinCredit(rec["artist-credit"], "");
  var date = release.date || rec["first-release-date"] || "";

  var fields = {
    title: rec.title || "",
    artist: artist,
    album: release.title || "",
    date: date
  };
  if (tracks.number) fields.track_number = String(tracks.number);

  return {
    id: rec.id || "",
    title: rec.title || "",
    artist: artist,
    album: release.title || "",
    date: date,
    duration: rec.length || 0,
    picUrl: release.id ? (CAA + "/" + release.id + "/front-250") : "",
    fields: fields,
    internal: { mb_release: release.id || "" }
  };
}

function buildQuery(request) {
  var title = String((request && request.title) || "").trim();
  var artist = String((request && request.artist) || "").trim();
  var keyword = String((request && request.keyword) || "").trim();

  if (title && artist) {
    return 'recording:"' + luceneEscape(title) + '" AND artist:"' + luceneEscape(artist) + '"';
  }
  if (title) return 'recording:"' + luceneEscape(title) + '"';
  if (keyword) return luceneEscape(keyword);
  return "";
}

function searchSongs(request) {
  try {
    var query = buildQuery(request || {});
    if (!query) return [];

    var limit = Math.max(1, Math.min(Number((request && request.pageSize) || 20), 50));
    var offset = (Math.max(1, Number((request && request.page) || 1)) - 1) * limit;
    var url = MB_API + "/recording?query=" + encodeURIComponent(query)
      + "&fmt=json&limit=" + limit + "&offset=" + offset;

    Platform.log.debug("MusicBrainz", "search " + url);

    var data = Platform.http.getJson(url, {
      headers: { "User-Agent": ua(), "Accept": "application/json" }
    });
    if (!data || !data.recordings) return [];

    var songs = [];
    for (var i = 0; i < data.recordings.length && songs.length < limit; i++) {
      var s = mapRecording(data.recordings[i]);
      if (s.title) songs.push(s);
    }
    return songs;
  } catch (e) {
    Platform.log.warn("MusicBrainz", "search failed: " + String(e));
    return [];
  }
}

function searchCovers(request) {
  try {
    var id = String((request && request.id) || "");
    if (!id) return [];

    var data = Platform.http.getJson(MB_API + "/recording/" + encodeURIComponent(id) + "?inc=releases&fmt=json", {
      headers: { "User-Agent": ua(), "Accept": "application/json" }
    });
    var release = data && data.releases && data.releases[0];
    if (!release || !release.id) return [];

    // 音笺会自己下载这张图；没有封面时 Cover Art Archive 返回 404，宿主按「无封面」处理
    return [CAA + "/" + release.id + "/front-500"];
  } catch (e) {
    Platform.log.warn("MusicBrainz", "cover failed: " + String(e));
    return [];
  }
}
