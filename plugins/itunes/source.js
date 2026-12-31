/**
 * iTunes Search 源（音笺插件）
 *
 * 数据来源：Apple iTunes Search API（https://itunes.apple.com/search），公开、免 key。
 * 返回的 artworkUrl100 把尺寸段换成 600x600 即可拿到高清封面，无需额外请求。
 */

var API = "https://itunes.apple.com/search";

function hiRes(url) {
  if (!url) return "";
  return String(url).replace(/\/\d+x\d+bb\.(jpg|png)$/i, "/600x600bb.$1");
}

function mapTrack(item) {
  var date = String(item.releaseDate || "");
  if (date.length > 10) date = date.substring(0, 10);

  return {
    id: String(item.trackId || ""),
    title: String(item.trackName || ""),
    artist: String(item.artistName || ""),
    album: String(item.collectionName || ""),
    date: date,
    duration: Number(item.trackTimeMillis || 0),
    picUrl: hiRes(item.artworkUrl100 || item.artworkUrl60 || ""),
    fields: {
      title: String(item.trackName || ""),
      artist: String(item.artistName || ""),
      album: String(item.collectionName || ""),
      date: date,
      track_number: item.trackNumber ? String(item.trackNumber) : "",
      genre: String(item.primaryGenreName || "")
    }
  };
}

function searchSongs(request) {
  try {
    // iTunes 的 term 越短命中越好：优先只用歌名，artist 仅在排序里加权
    var title = String((request && request.title) || "").trim();
    var artist = String((request && request.artist) || "").trim();
    var term = title || String((request && request.keyword) || "").trim();
    if (!term) return [];

    var limit = Math.max(1, Math.min(Number((request && request.pageSize) || 20), 50));
    var url = API + "?term=" + encodeURIComponent(term)
      + "&entity=song&media=music&limit=" + limit
;

    Platform.log.debug("iTunes", "search " + url);

    var data = Platform.http.getJson(url, { headers: { "Accept": "application/json" } });
    if (!data || !data.results) return [];

    var songs = [];
    for (var i = 0; i < data.results.length && songs.length < limit; i++) {
      var item = data.results[i];
      // 只要单曲，过滤掉 audiobook / music-video 之类
      if (!item || !item.trackName) continue;
      if (item.kind && item.kind !== "song") continue;
      var s = mapTrack(item);
      if (!s.title) continue;
      s.score = artist && s.artist.toLowerCase().indexOf(artist.toLowerCase()) >= 0 ? 1 : 0;
      songs.push(s);
    }
    // 同名的翻唱/钢琴版很多，歌手匹配的排前面
    songs.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
    return songs;
  } catch (e) {
    Platform.log.warn("iTunes", "search failed: " + String(e));
    return [];
  }
}

function searchCovers(request) {
  try {
    var term = String((request && request.keyword) || "").trim();
    if (!term) {
      term = (String((request && request.title) || "") + " " + String((request && request.artist) || "")).trim();
    }
    if (!term) return [];

    var url = API + "?term=" + encodeURIComponent(term) + "&entity=song&media=music&limit=5";
    var data = Platform.http.getJson(url, { headers: { "Accept": "application/json" } });
    if (!data || !data.results) return [];

    var out = [];
    for (var i = 0; i < data.results.length && out.length < 3; i++) {
      var u = hiRes(data.results[i].artworkUrl100 || "");
      if (u && out.indexOf(u) < 0) out.push(u);
    }
    return out;
  } catch (e) {
    Platform.log.warn("iTunes", "cover failed: " + String(e));
    return [];
  }
}
