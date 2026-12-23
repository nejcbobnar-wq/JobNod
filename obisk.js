/* JobNod: anonymous count of page reads (blog, pricing, about). No cookie, no device id, nothing stored in the browser.
   Sends only: which page, where the visitor came from (?src= or the referring site) and the device type. */
(function () {
  try {
    if (/localhost|127\.0\.0\.1/.test(location.hostname) && !window.__obiskTest) return;
    var ua = navigator.userAgent || "", q = new URLSearchParams(location.search), src = q.get("src") || q.get("utm_source") || "";
    if (/bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse|headless/i.test(ua) && !window.__obiskTest) return;
    /* the admin's own browsers are not counted: mark set in the app or by ?nestej=1, removed by ?nestej=0 */
    try {
      var n = q.get("nestej");
      if (n === "1") localStorage.setItem("jn-nestej", "1"); else if (n === "0") localStorage.removeItem("jn-nestej");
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
  } catch (_) {}
})();
