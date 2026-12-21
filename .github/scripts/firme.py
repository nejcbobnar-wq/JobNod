"""Tedensko osveževanje seznama podjetij za JobNod (iskanje podjetja po imenu).
Vir: FURS, seznam davčnih zavezancev (javni brezplačni podatki, https://www.fu.gov.si/e_storitve/seznami_davcnih_zavezancev).
Podatke pošlje v Supabase prek funkcije jn_firme_nalozi, ki jo varuje skrivni ključ JN_FIRME_KLJUC.
Brez ključa (lokalno) samo zapiše vzorec v firme-vzorec.json."""
import csv, io, json, os, re, sys, time, urllib.request, zipfile

BASE = "https://www.fu.gov.si/fileadmin/prenosi/"
SB_URL = "https://eivqantbqesybjhlrdpp.supabase.co"
LEGAL = {"d.o.o.", "s.p.", "d.d.", "k.d.", "d.n.o.", "k.d.d.", "z.o.o.", "so.p.", "z.b.o."}
SMALL = {"in", "z", "s", "v", "na", "za", "od", "do", "ob", "pri", "pod", "nad", "iz", "po", "ter", "ali", "k", "proti"}
STREET = {"ulica", "cesta", "trg", "pot", "nabrežje", "naselje", "ul.", "c.", "steza", "breg", "drevored", "obrežje"}
UP = {"ii", "iii", "iv", "vi", "vii", "viii", "ix", "xi"}


def fetch(name, local=None):
    if local and os.path.exists(os.path.join(local, name + ".csv")):
        return open(os.path.join(local, name + ".csv"), encoding="utf-8-sig").read()
    for i in range(4):
        try:
            raw = urllib.request.urlopen(BASE + name + "_csv.zip", timeout=120).read()
            z = zipfile.ZipFile(io.BytesIO(raw))
            return z.read([n for n in z.namelist() if n.lower().endswith(".csv")][0]).decode("utf-8-sig")
        except Exception as e:
            print("prenos ni uspel", name, e); time.sleep(10 * (i + 1))
    sys.exit(1)


def rows(text):
    r = csv.reader(io.StringIO(text), delimiter=";")
    next(r)
    for row in r:
        yield [c.strip() for c in row]


def word_case(w, first):
    lw = w.lower()
    if lw in LEGAL or lw.rstrip(",") in LEGAL:
        return lw
    if lw in UP:
        return w.upper()
    if not first and lw in SMALL:
        return lw
    if re.fullmatch(r"[a-zčšžćđ]{1,3}\.?", lw) and "." in lw:
        return lw  # okrajšave
    return "-".join(p[:1].upper() + p[1:] for p in lw.split("-"))


def title(seg, sentence):
    words = seg.split(" ")
    out = []
    for i, w in enumerate(words):
        c = word_case(w, i == 0)
        if sentence and i > 0 and c[:1].isupper() and w.lower() not in UP:
            c = c.lower()
        out.append(c)
    return " ".join(out)


def nice(name, sp=False):
    """Uradno ime je v velikih črkah. Pravna oseba: prvi del (ime) z veliko začetnico besed, opis dejavnosti
    kot stavek. S.p.: vse besede z veliko začetnico (da je ime in priimek podjetnika vedno prav)."""
    name = re.sub(r"\s+", " ", name).strip()
    name = re.sub(r",?\s*(D\.\s*O\.\s*O\.|S\.\s*P\.|D\.\s*D\.|K\.\s*D\.|D\.\s*N\.\s*O\.)\s*$",
                  lambda m: " " + re.sub(r"\s", "", m.group(1)).lower(), name, flags=re.I)
    segs = [x.strip() for x in name.split(",")]
    out = []
    for i, seg in enumerate(segs):
        sentence = i > 0 and not sp
        t = title(seg, sentence)
        if i > 0 and not sp and seg.split(" ")[0].lower() not in UP:
            t = t[:1].lower() + t[1:]
        out.append(t)
    return ", ".join(out)


def short(n):
    """Krajše ime: prvi del uradnega imena + pravna oblika (pri s.p. ostane ime podjetnika)."""
    m = re.search(r"\s(d\.o\.o\.|d\.d\.|k\.d\.|d\.n\.o\.|s\.p\.)$", n)
    form = m.group(1) if m else ""
    body = n[: m.start()].rstrip(", ") if m else n
    parts = [p.strip() for p in body.split(",") if p.strip()]
    if form == "s.p." and len(parts) >= 2:
        s = parts[0] + ", " + parts[-1]
    else:
        s = parts[0] if parts else body
    s = (s + " " + form).strip()
    return s if len(s) <= 80 else s[:80].rsplit(" ", 1)[0]


def street_case(s):
    ws = re.sub(r"\s+", " ", s).strip().split(" ")
    out = []
    for i, w in enumerate(ws):
        lw = w.lower()
        if i > 0 and (lw in STREET or lw in SMALL):
            out.append(lw)
        elif re.fullmatch(r"\d+[a-z]?", lw):
            out.append(lw)
        else:
            out.append("-".join(p[:1].upper() + p[1:] for p in lw.split("-")))
    s = " ".join(out)
    return re.sub(r"(\d+) ([A-Za-z])$", lambda m: m.group(1) + m.group(2).lower(), s)


def addr(a):
    a = re.sub(r"\s+", " ", a).strip()
    m = re.match(r"^(.*?)\s*,\s*(\d{4})\s+(.+)$", a)
    if not m:
        return street_case(a), ""
    town = street_case(m.group(3).split(" - ")[0].strip())
    town = re.sub(r" (Mesto|Vas|Selo)\b", lambda x: " " + x.group(1).lower(), town)
    return street_case(m.group(1)), m.group(2) + " " + town


def build(local=None):
    fo = {r[1] for r in rows(fetch("DURS_zavezanci_FO", local)) if len(r) > 1}
    out = []
    for r in rows(fetch("DURS_zavezanci_PO", local)):
        if len(r) < 8: continue
        n = nice(r[6]); ul, po = addr(r[7])
        if not po: continue  # tuja podjetja brez slovenskega naslova
        out.append(dict(davcna=r[2], maticna=r[3], naziv=n, kratko=short(n), naslov=ul, posta=po,
                        skd=r[5], ddv=r[1] == "*", vrsta="PO"))
    for r in rows(fetch("DURS_zavezanci_DEJ", local)):
        if len(r) < 5: continue
        n = nice(r[3], True); ul, po = addr(r[4])
        if not po: continue
        out.append(dict(davcna=r[0], maticna=r[1], naziv=n, kratko=short(n), naslov=ul, posta=po,
                        skd=r[2], ddv=r[0] in fo, vrsta="SP"))
    seen, uniq = set(), []
    for x in out:  # en s.p. je lahko na seznamu večkrat (več dejavnosti)
        if x["davcna"] not in seen:
            seen.add(x["davcna"]); uniq.append(x)
    return uniq


def rpc(fn, body, key):
    req = urllib.request.Request(SB_URL + "/rest/v1/rpc/" + fn, data=json.dumps(body).encode(), method="POST",
                                 headers={"apikey": key, "Content-Type": "application/json"})
    for i in range(5):
        try:
            return json.loads(urllib.request.urlopen(req, timeout=60).read() or b"null")
        except Exception as e:
            print("napaka", fn, e); time.sleep(5 * (i + 1))
    sys.exit(1)


if __name__ == "__main__":
    data = build(sys.argv[1] if len(sys.argv) > 1 else None)
    print("podjetij:", len(data))
    kljuc, anon = os.environ.get("JN_FIRME_KLJUC"), os.environ.get("SB_ANON")
    if not kljuc:
        json.dump(data[:50] + data[-50:], open("firme-vzorec.json", "w"), ensure_ascii=False, indent=1)
        sys.exit(0)
    for i in range(0, len(data), 1000):
        rpc("jn_firme_nalozi", {"p_kljuc": kljuc, "p_vrstice": data[i:i + 1000]}, anon)
    print(rpc("jn_firme_koncaj", {"p_kljuc": kljuc}, anon))
