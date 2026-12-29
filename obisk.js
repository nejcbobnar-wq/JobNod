/* JobNod: anonymous count of page reads (blog, pricing, about). No cookie, no device id, nothing stored in the browser.
   Sends only: which page, where the visitor came from (?src= or the referring site) and the device type.
   On blog articles also (v177): roughly how long the article was on screen and whether its end was reached. */
(function () {
  try {
    if (/localhost|127\.0\.0\.1/.test(location.hostname) && !window.__obiskTest) return;
    var ua = navigator.userAgent || "", q = new URLSearchParams(location.search), src = q.get("src") || q.get("utm_source") || "";
    if (/bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse|headless/i.test(ua + (navigator.webdriver ? " headless" : "")) && !window.__obiskTest) return;
    /* the admin's own browsers are not counted: mark set in the app or by ?nestej=1, removed by ?nestej=0 */
    try {
      var n = q.get("nestej");
      if (n === "1") { try { localStorage.setItem("jn-nestej", "1"); } catch (_) {} return; }
      if (n === "0") localStorage.removeItem("jn-nestej");
      if (localStorage.getItem("jn-nestej") === "1") return;
    } catch (_) {}
    if (!src) {
      var r = document.referrer ? new URL(document.referrer).hostname.replace(/^www\.|^lm?\.|^m\./, "") : "";
      if (/FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(ua) || /facebook|fb\.com/.test(r)) src = "facebook";
      else if (/instagram/i.test(ua + r)) src = "instagram";
      else if (r === location.hostname) src = "jobnod";
      else if (/google/.test(r)) src = "google";
      else src = r || "direct";
    }
    var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var page = location.pathname.replace(/^\/|\.html$/g, "").replace(/\/(index)?$/, "") || "/";
    setTimeout(function () {
      fetch("https://eivqantbqesybjhlrdpp.supabase.co/rest/v1/rpc/jn_read", {
        method: "POST", keepalive: true,
        headers: { apikey: "sb_publishable_3tckIMPjhDhSoH8XEC_Yww_Z-aU9hGv", "Content-Type": "application/json" },
        body: JSON.stringify({ p_page: page.toLowerCase().slice(0, 80), p_src: src.toLowerCase().slice(0, 30), p_plat: ios ? "ios" : /Android/i.test(ua) ? "android" : "pc" })
      }).catch(function () {});
    }, 1500);

    /* reading time: seconds count only while the page is visible and the reader did something in the last 90 s (a forgotten tab adds nothing).
       The key lives only in this page's memory: it joins the updates of this one reading and is gone when the page closes. */
    var art = document.querySelector("article");
    if (!art || !/^blog\/.+/.test(page) || src.toLowerCase() === "test" || !window.crypto) return;
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    var key = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
    var secs = 0, fin = false, sentS = 0, sentF = false, last = Date.now();
    function send() {
      if (secs < 5 || (secs - sentS < 5 && fin === sentF)) return;
      sentS = secs; sentF = fin;
      fetch("https://eivqantbqesybjhlrdpp.supabase.co/rest/v1/rpc/jn_read_time", {
        method: "POST", keepalive: true,
        headers: { apikey: "sb_publishable_3tckIMPjhDhSoH8XEC_Yww_Z-aU9hGv", "Content-Type": "application/json" },
        body: JSON.stringify({ p_k: key, p_page: page.toLowerCase().slice(0, 80), p_secs: Math.round(secs / 5) * 5, p_fin: fin })
      }).catch(function () {});
    }
    ["scroll", "touchstart", "pointermove", "keydown", "click"].forEach(function (e) { addEventListener(e, function () { last = Date.now(); }, { passive: true }); });
    setInterval(function () {
      if (document.hidden || Date.now() - last > 90000) return;
      secs++;
      if (!fin && art.getBoundingClientRect().bottom <= innerHeight + 40) { fin = true; send(); }
      if (secs === 15 || secs === 30 || secs % 60 === 0) send();
    }, 1000);
    document.addEventListener("visibilitychange", function () { if (document.hidden) send(); else last = Date.now(); });
    addEventListener("pagehide", send);
  } catch (_) {}
})();

/* Blog: public number of reads next to the date, on the list and under the title of an article. Only totals per article come from the server.
   Runs for everyone, also in browsers that are not counted. If the number can't be loaded, the page stays as it was. */
(function () {
  try {
    var MIN = 1; /* articles with fewer reads show no number */
    var here = location.pathname, onList = /^\/blog\/(index(\.html)?)?$/.test(here);
    if (!/^\/blog\//.test(here) || (/localhost|127\.0\.0\.1/.test(location.hostname) && !window.__obiskTest)) return;
    var word = function (n) { var r = n % 100; return r === 1 ? "ogled" : r === 2 ? "ogleda" : r === 3 || r === 4 ? "ogledi" : "ogledov"; };
    var slug = function (path) { return path.replace(/^\/|\.html$/g, "").toLowerCase(); };
    fetch("https://eivqantbqesybjhlrdpp.supabase.co/rest/v1/rpc/jn_blog_reads", {
      headers: { apikey: "sb_publishable_3tckIMPjhDhSoH8XEC_Yww_Z-aU9hGv" }
    }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (all) {
      var put = function (meta, page) {
        var n = Object.prototype.hasOwnProperty.call(all || {}, page) ? Number(all[page]) : 0;
        if (!meta || !(n >= MIN)) return;
        var s = document.createElement("span");
        s.className = "reads"; s.style.cssText = "font-weight:700;color:var(--ink);white-space:nowrap";
        s.textContent = String(n).replace(/\B(?=(\d{3})+$)/g, ".") + " " + word(n);
        meta.prepend(s, " · ");
      };
      if (onList) document.querySelectorAll("a.post").forEach(function (a) { put(a.querySelector(".meta"), slug(a.pathname)); });
      else put(document.querySelector(".hero .meta"), slug(here));
    }).catch(function () {});
  } catch (_) {}
})();
