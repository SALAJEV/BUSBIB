# BUSBIB (Python) – versie 2 december 2026
# Zoek voertuigen zonder de website en maak PDF's in de BUSBIB-huisstijl.
# © Busspotter 95 · https://busbib.be

import csv
import base64
import os
import sys
import time
import urllib.request
import webbrowser
from datetime import date
from io import StringIO

# Constanten
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
VEHICLES_FILE = "buses.txt"
DOWNLOAD_URL = "https://pub-611b5bc156eb455ba86d9bcece9aea1c.r2.dev/buses.txt"
SITE_URL = "https://busbib.be"
HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                  '(KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36'
}

# ANSI-kleuren in de BUSBIB-huisstijl (grijsblauw)
if os.name == "nt":
    os.system("")  # zet kleuren aan in de Windows-terminal
GREEN = '\033[38;2;74;222;128m'
RED = '\033[38;2;248;113;113m'
YELLOW = '\033[38;2;251;191;36m'
BLUE = '\033[38;2;169;191;220m'
BRAND = '\033[38;2;121;150;196m'
BOLD = '\033[1m'
DIM = '\033[2m'
RESET = '\033[0m'


def _print_header():
    """Print het BUSBIB-logo in de terminal."""
    print(BRAND + BOLD)
    print("   ██████╗ ██╗   ██╗███████╗██████╗ ██╗██████╗ ")
    print("   ██╔══██╗██║   ██║██╔════╝██╔══██╗██║██╔══██╗")
    print("   ██████╔╝██║   ██║███████╗██████╔╝██║██████╔╝")
    print("   ██╔══██╗██║   ██║╚════██║██╔══██╗██║██╔══██╗")
    print("   ██████╔╝╚██████╔╝███████║██████╔╝██║██████╔╝")
    print("   ╚═════╝  ╚═════╝ ╚══════╝╚═════╝ ╚═╝╚═════╝ " + RESET)
    print(f"   {BLUE}Elk voertuig. Elk verhaal.{RESET}\n")


def _print_welkom():
    """Toon een vriendelijke begroeting bij het opstarten."""
    print(f"   Welkom bij {BOLD}BUSBIB{RESET} voor Python.")
    print(f"   {DIM}Zoek voertuigen op en maak PDF-lijsten per eigenaar of een PDF-fiche per voertuig.{RESET}")
    print(f"   {DIM}© Busspotter 95 · {SITE_URL}{RESET}\n")


def _find_file():
    """Zoek naar het bestand met busgegevens."""
    txt_file = os.path.join(BASE_DIR, VEHICLES_FILE)

    if os.path.exists(txt_file):
        return txt_file

    print(f"{YELLOW}[INFO]{RESET} Welkom. Het databestand '{VEHICLES_FILE}' werd nog niet gevonden.")
    print("       Geen probleem: dit is normaal bij een eerste opstart.")
    print("       Het bestand kan automatisch voor u gedownload worden.\n")

    # Vraag gebruiker
    if sys.stdin.isatty():
        antwoord = input("Hebt u het bestand al ergens op uw computer staan? (ja/nee): ").strip().lower()
        if antwoord in ["ja", "j"]:
            pad = input(f"Voer het volledige pad naar {VEHICLES_FILE} in: ").strip()
            if pad and os.path.exists(pad):
                return pad
            else:
                print(f"{RED}[ERROR]{RESET} Het bestand bestaat niet op dit pad: {pad}")
        else:
            print(f"{YELLOW}[INFO]{RESET} Het bestand wordt nu automatisch gedownload.\n")
    else:
        print(f"{YELLOW}[INFO]{RESET} Niet-interactieve modus: het bestand wordt automatisch gedownload.\n")

    return None

def _download_file(txt_file):
    """Download het bestand met busgegevens."""
    print(f"{BLUE}[DOWNLOAD]{RESET} Bezig met downloaden van voertuigendata...")
    download_ok = False

    for poging in range(1, 4):
        try:
            req = urllib.request.Request(DOWNLOAD_URL, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as response:
                if response.status != 200:
                    raise ValueError(f"HTTP {response.status}")
                data_bytes = response.read()
            with open(txt_file, 'wb') as out:
                out.write(data_bytes)
            print(f"{GREEN}[OK]{RESET} Download succesvol voltooid.")
            print(f"{GREEN}[INFO]{RESET} Het bestand werd opgeslagen in: {txt_file}")
            download_ok = True
            break
        except Exception as e:
            print(f"{RED}[ERROR]{RESET} Poging {poging} mislukt: {e}")
            if poging < 3:
                print(f"{YELLOW}[INFO]{RESET} Er wordt opnieuw geprobeerd...")
                time.sleep(2)

    if not download_ok:
        print(f"{RED}[ERROR]{RESET} Download mislukt na 3 pogingen.")
        print(f"{YELLOW}[INFO]{RESET} U kunt deze URL eventueel manueel openen in uw browser:")
        print(f"       {DOWNLOAD_URL}")
        print(f"{YELLOW}[INFO]{RESET} Plaats het gedownloade bestand daarna in dezelfde map als dit script.")
        return False
    return True

def _load_from_file(txt_file):
    """Laad data uit TXT-bestand."""
    try:
        with open(txt_file, 'r', encoding='utf-8') as f:
            # Sla regels over die beginnen met '#'
            lines = [line for line in f if not line.strip().startswith('#')]
        reader = csv.DictReader(StringIO(''.join(lines)), delimiter=';')
        data = [row for row in reader]
        print(f"{GREEN}[OK]{RESET} {len(data)} bussen ingeladen")
        return data
    except Exception as e:
        print(f"{RED}[ERROR]{RESET} Fout bij inladen: {e}")
        return []


def update_data():
    """Update de busgegevens van de URL."""
    txt_file = os.path.join(BASE_DIR, VEHICLES_FILE)
    print(f"{YELLOW}[INFO]{RESET} Start update van {VEHICLES_FILE}...")
    if _download_file(txt_file):
        print(f"{GREEN}[OK]{RESET} Update voltooid. Herlaad data...")
        return _load_from_file(txt_file)
    print(f"{RED}[ERROR]{RESET} Update mislukt.")
    return None


def load_data():
    """Laad busdata uit TXT-bestand of download indien nodig."""
    txt_file = _find_file()
    if not txt_file:
        txt_file = os.path.join(BASE_DIR, VEHICLES_FILE)
        if not _download_file(txt_file):
            return []
    return _load_from_file(txt_file)


def _toon_voertuignummer(voertuignummer):
    """Verwijder interne letterprefix bij weergave aan de gebruiker."""
    if voertuignummer and len(voertuignummer) > 1 and voertuignummer[0].isalpha():
        return voertuignummer[1:]
    return voertuignummer


def _toon_waarde(waarde, fallback="-"):
    """Toon een nette fallback voor lege of ontbrekende waarden."""
    if not waarde:
        return fallback

    waarde = waarde.strip()
    if waarde in {"", "/"}:
        return fallback
    return waarde


def _kort(tekst, breedte):
    """Kort tekst in zodat tabellen leesbaar blijven."""
    tekst = str(tekst)
    if len(tekst) <= breedte:
        return tekst.ljust(breedte)
    return tekst[:breedte - 3] + "..."


def _maak_rood(tekst):
    """Zet tekst in het rood."""
    return f"{RED}{tekst}{RESET}"


ALGEMENE_EIGENAARSGROEPEN = ("Hansea", "Ferry Cars Groep", "Keolis", "Waaslandia")
# Kleurthema's: dezelfde als op busbib.be (Instellingen > Kleur). "standaard" is de huisstijl.
PDF_THEMAS = {
    "standaard": {"accent": "#3D5A80", "accent_dark": "#2C4566", "accent_soft": "#EDF2F8", "accent_line": "#6E8CB8"},
    "blauw":     {"accent": "#2563EB", "accent_dark": "#1D4ED8", "accent_soft": "#EFF6FF", "accent_line": "#6B9BF5"},
    "groen":     {"accent": "#15803D", "accent_dark": "#166534", "accent_soft": "#EEFBF2", "accent_line": "#5FB37F"},
    "geel":      {"accent": "#CA8A04", "accent_dark": "#A16207", "accent_soft": "#FFF8DB", "accent_line": "#E3B54F"},
    "oranje":    {"accent": "#C2410C", "accent_dark": "#9A3412", "accent_soft": "#FFF3E8", "accent_line": "#E07A4D"},
    "rood":      {"accent": "#B91C1C", "accent_dark": "#991B1B", "accent_soft": "#FFF1F2", "accent_line": "#DD6565"},
    "paars":     {"accent": "#7C3AED", "accent_dark": "#6D28D9", "accent_soft": "#F6F0FF", "accent_line": "#A87BF3"},
}


def _is_verborgen_eigenaar(eigenaar):
    """Geef aan of een eigenaar niet in de keuzelijst mag komen."""
    return eigenaar.strip() in {"", "/", "**Onbekend**", "De Lijn (eigen beheer)"}


def _eigenaar_groep(eigenaar):
    """Groepeer eigenaars die onder dezelfde maatschappij vallen."""
    eigenaar = eigenaar.strip()

    if _is_verborgen_eigenaar(eigenaar):
        return None
    if eigenaar == "Ferry Cars":
        return "Ferry Cars"
    if "(Ferry Cars)" in eigenaar:
        return "Ferry Cars Groep"
    for groep in ALGEMENE_EIGENAARSGROEPEN:
        if groep in eigenaar:
            return groep
    return eigenaar


def _beschikbare_eigenaars(data):
    """Geef de eigenaars terug die in het keuzemenu mogen verschijnen."""
    individuele_eigenaars = {
        bus.get("owner", "").strip()
        for bus in data
        if not _is_verborgen_eigenaar(bus.get("owner", ""))
    }
    gegroepeerde_eigenaars = {
        _eigenaar_groep(eigenaar)
        for eigenaar in individuele_eigenaars
    }
    gegroepeerde_eigenaars.discard(None)
    eigenaars = individuele_eigenaars | gegroepeerde_eigenaars
    return sorted(eigenaars, key=str.casefold)


def _filter_bussen_op_eigenaar(eigenaar, data):
    """Filter bussen op gekozen eigenaar of eigenaarsgroep."""
    if eigenaar in ALGEMENE_EIGENAARSGROEPEN:
        return [
            bus for bus in data
            if _eigenaar_groep(bus.get("owner", "")) == eigenaar
        ]
    return [
        bus for bus in data
        if bus.get("owner", "").strip() == eigenaar
    ]


def _voertuignummer_sorteersleutel(bus):
    """Sorteer op voertuignummer, met 0-reeksen tussen de 6-reeksen."""
    voertuignummer = _toon_voertuignummer(bus.get("vehicle_id", "").strip())

    if voertuignummer.isdigit():
        if voertuignummer.startswith("0"):
            return (0, int(f"6{voertuignummer[1:]}"), voertuignummer)
        return (0, int(voertuignummer), voertuignummer)
    return (1, voertuignummer.casefold())


def _bus_sleutel(bus):
    """Unieke sleutelwaarde voor een bus binnen de huidige sessie."""
    return id(bus)


def _format_status_datum(datum, fallback):
    """Toon een datum netjes of een leesbare fallback."""
    geformatteerd = _format_date_europees(datum.strip())
    return geformatteerd or fallback


def _bus_is_uit_dienst(bus):
    """Controleer of een bus uit dienst is."""
    ud_date = bus.get("ud_date", "").strip()
    return ud_date not in {"", "/"}


def _veilige_bestandsnaam(naam):
    """Maak een Windows-veilige bestandsnaam op basis van de eigenaar."""
    verboden_tekens = '<>:"/\\|?*'
    veilige_naam = "".join("_" if teken in verboden_tekens else teken for teken in naam).strip()
    return veilige_naam.rstrip(". ") or "lijst"


def _standaard_downloadsmap():
    """Geef de standaard downloadsmap van de gebruiker terug."""
    downloads_map = os.path.join(os.path.expanduser("~"), "Downloads")
    if os.path.isdir(downloads_map):
        return downloads_map
    return os.path.expanduser("~")


def _eigenaar_dataset(eigenaar, data, include_retired=True, removed_bussen=None, extra_bussen=None):
    """Haal de gesorteerde dataset voor een eigenaar op."""
    bussen = _filter_bussen_op_eigenaar(eigenaar, data)
    if not include_retired:
        bussen = [bus for bus in bussen if not _bus_is_uit_dienst(bus)]
    removed_bussen = removed_bussen or set()
    extra_bussen = extra_bussen or []
    aanwezige_bussen = {_bus_sleutel(bus) for bus in bussen}

    bussen = [bus for bus in bussen if _bus_sleutel(bus) not in removed_bussen]
    aanwezige_bussen = {_bus_sleutel(bus) for bus in bussen}
    for extra_bus in extra_bussen:
        if _bus_sleutel(extra_bus) not in aanwezige_bussen:
            bussen.append(extra_bus)
            aanwezige_bussen.add(_bus_sleutel(extra_bus))
    if not bussen:
        return None, False, False

    bussen.sort(key=_voertuignummer_sorteersleutel)
    toon_hansea = any(_toon_waarde(bus.get("hansea_id", "")) != "-" for bus in bussen)
    toon_intern = any(_toon_waarde(bus.get("intern_id", "")) != "-" for bus in bussen)
    return bussen, toon_hansea, toon_intern


def _toon_volledige_eigenaar_in_pdf(eigenaar):
    """Bepaal of de volledige eigenaar per bus in de PDF moet staan."""
    return eigenaar in ALGEMENE_EIGENAARSGROEPEN


# ---------------------------------------------------------------------------
# BUSBIB PDF – exact dezelfde PDF-maker als op busbib.be (js/pdf.js), in Python.
# Geen Microsoft Edge of andere programma's nodig: de PDF wordt hier rechtstreeks geschreven,
# met hetzelfde lettertype (Helvetica), dezelfde maten, kleuren, kop, tabel en voettekst als de site.
# ---------------------------------------------------------------------------
import re as _re
import unicodedata as _ud

_PDF_WIDTHS = {"regular":[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,750,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,0,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],"bold":[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,750,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,0,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556]}
_PDF_LOGO_JPEG = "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"
_A4_W, _A4_H = 595.28, 841.89
_PDF_M = 40
_CP1252_EXTRA = {"€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139,
                 "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153,
                 "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159}
_MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"]
_MAANDEN_KORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"]


def _hex_rgb(waarde):
    waarde = waarde.lstrip("#")
    return [int(waarde[i:i + 2], 16) for i in (0, 2, 4)]


def _pdf_kleuren(thema="standaard"):
    """Kleuren van de site; bij een ander thema alleen de merkkleuren vervangen."""
    kleuren = {
        "brand": [61, 90, 128], "brandDark": [44, 69, 102], "brandLine": [96, 124, 166], "brandSoft": [237, 242, 248],
        "ink": [17, 24, 39], "muted": [86, 97, 115], "line": [226, 231, 238], "zebra": [247, 249, 252], "white": [255, 255, 255],
        "headSub": [214, 225, 240], "amber": [180, 83, 9],
    }
    if thema and thema != "standaard" and thema in PDF_THEMAS:
        t = PDF_THEMAS[thema]
        kleuren.update(brand=_hex_rgb(t["accent"]), brandDark=_hex_rgb(t["accent_dark"]),
                       brandLine=_hex_rgb(t["accent_line"]), brandSoft=_hex_rgb(t["accent_soft"]))
    return kleuren


def _pdf_codes(tekst):
    uit = []
    for ch in str(tekst if tekst is not None else ""):
        code = ord(ch)
        if 32 <= code <= 126 or 160 <= code <= 255:
            uit.append(code)
        elif ch in _CP1252_EXTRA:
            uit.append(_CP1252_EXTRA[ch])
        elif ch in "\n\t":
            uit.append(32)
        else:
            plat = _ud.normalize("NFD", ch)
            c2 = ord(plat[0]) if plat else 63
            uit.append(c2 if 32 <= c2 <= 126 else 63)
    return uit


def _pdf_breedte(tekst, grootte, vet=False):
    tabel = _PDF_WIDTHS["bold" if vet else "regular"]
    return sum((tabel[c - 32] if 0 <= c - 32 < len(tabel) else 556) or 556 for c in _pdf_codes(tekst)) * grootte / 1000


def _pdf_string(tekst):
    delen = []
    for c in _pdf_codes(tekst):
        if c in (40, 41, 92):
            delen.append("\\" + chr(c))
        elif c > 126:
            delen.append("\\" + format(c, "03o"))
        else:
            delen.append(chr(c))
    return "(" + "".join(delen) + ")"


def _n(v):
    v = round(v * 100) / 100
    return str(int(v)) if v == int(v) else repr(v).rstrip("0").rstrip(".")


def _rgb(c, op):
    return f"{c[0] / 255:.3f} {c[1] / 255:.3f} {c[2] / 255:.3f} {op}"


def _pdf_inkorten(tekst, max_breedte, grootte, vet=False):
    waarde = str(tekst if tekst is not None else "")
    if _pdf_breedte(waarde, grootte, vet) <= max_breedte:
        return waarde
    while len(waarde) > 1 and _pdf_breedte(waarde + "…", grootte, vet) > max_breedte:
        waarde = waarde[:-1]
    return waarde.rstrip() + "…"


def _pdf_afbreken(tekst, max_breedte, grootte, vet=False):
    woorden = [w for w in _re.split(r"\s+", str(tekst if tekst is not None else "")) if w]
    regels, regel = [], ""
    for woord in woorden:
        volgende = f"{regel} {woord}" if regel else woord
        if _pdf_breedte(volgende, grootte, vet) <= max_breedte:
            regel = volgende
            continue
        if regel:
            regels.append(regel)
        regel = _pdf_inkorten(woord, max_breedte, grootte, vet) if _pdf_breedte(woord, grootte, vet) > max_breedte else woord
    if regel:
        regels.append(regel)
    return regels or [""]


def _jpeg_info(data):
    i = 2
    while i < len(data) - 9:
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        lengte = (data[i + 2] << 8) + data[i + 3]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            return {"height": (data[i + 5] << 8) + data[i + 6], "width": (data[i + 7] << 8) + data[i + 8], "components": data[i + 9]}
        i += 2 + lengte
    return None


class _BusbibPdfDoc:
    def __init__(self):
        self.pages, self.images, self.page = [], [], None

    def add_page(self):
        self.page = {"ops": []}
        self.pages.append(self.page)
        return self.page

    def op(self, s):
        self.page["ops"].append(s)

    @staticmethod
    def y(top):
        return _A4_H - top

    def round_path(self, x, top, w, h, r):
        k = 0.5523 * r
        x2, yb, yt = x + w, self.y(top + h), self.y(top)
        return (f"{_n(x + r)} {_n(yt)} m {_n(x2 - r)} {_n(yt)} l {_n(x2 - r + k)} {_n(yt)} {_n(x2)} {_n(yt - r + k)} {_n(x2)} {_n(yt - r)} c "
                f"{_n(x2)} {_n(yb + r)} l {_n(x2)} {_n(yb + r - k)} {_n(x2 - r + k)} {_n(yb)} {_n(x2 - r)} {_n(yb)} c "
                f"{_n(x + r)} {_n(yb)} l {_n(x + r - k)} {_n(yb)} {_n(x)} {_n(yb + r - k)} {_n(x)} {_n(yb + r)} c "
                f"{_n(x)} {_n(yt - r)} l {_n(x)} {_n(yt - r + k)} {_n(x + r - k)} {_n(yt)} {_n(x + r)} {_n(yt)} c h")

    def rect(self, x, top, w, h, fill=None, stroke=None, radius=0, line_width=1):
        pad = self.round_path(x, top, w, h, radius) if radius else f"{_n(x)} {_n(self.y(top + h))} {_n(w)} {_n(h)} re"
        s = ""
        if fill:
            s += _rgb(fill, "rg") + " "
        if stroke:
            s += _rgb(stroke, "RG") + f" {_n(line_width)} w "
        self.op(f"{s}{pad} {'B' if fill and stroke else 'f' if fill else 'S'}")

    def line(self, x1, t1, x2, t2, color, width=0.8):
        self.op(f"{_rgb(color, 'RG')} {_n(width)} w {_n(x1)} {_n(self.y(t1))} m {_n(x2)} {_n(self.y(t2))} l S")

    def circle(self, cx, ctop, r, fill=None, stroke=None, line_width=1):
        k = 0.5523 * r
        cy = self.y(ctop)
        pad = (f"{_n(cx + r)} {_n(cy)} m {_n(cx + r)} {_n(cy + k)} {_n(cx + k)} {_n(cy + r)} {_n(cx)} {_n(cy + r)} c "
               f"{_n(cx - k)} {_n(cy + r)} {_n(cx - r)} {_n(cy + k)} {_n(cx - r)} {_n(cy)} c "
               f"{_n(cx - r)} {_n(cy - k)} {_n(cx - k)} {_n(cy - r)} {_n(cx)} {_n(cy - r)} c "
               f"{_n(cx + k)} {_n(cy - r)} {_n(cx + r)} {_n(cy - k)} {_n(cx + r)} {_n(cy)} c h")
        s = ""
        if fill:
            s += _rgb(fill, "rg") + " "
        if stroke:
            s += _rgb(stroke, "RG") + f" {_n(line_width)} w "
        self.op(f"{s}{pad} {'B' if fill and stroke else 'f' if fill else 'S'}")

    def text(self, x, top, tekst, size=10, bold=False, color=None, align="left", max_width=0):
        color = color or [17, 24, 39]
        waarde = _pdf_inkorten(tekst, max_width, size, bold) if max_width else str(tekst if tekst is not None else "")
        tx = x
        if align != "left":
            breedte = _pdf_breedte(waarde, size, bold)
            tx = x - breedte if align == "right" else x - breedte / 2
        self.op(f"BT /{'F2' if bold else 'F1'} {_n(size)} Tf {_rgb(color, 'rg')} {_n(tx)} {_n(self.y(top + size * 0.8))} Td {_pdf_string(waarde)} Tj ET")

    def add_image(self, data):
        info = _jpeg_info(data) if data else None
        if not info:
            return None
        beeld = dict(info, bytes=data, name=f"Im{len(self.images) + 1}")
        self.images.append(beeld)
        return beeld

    def image(self, beeld, x, top, w, h, radius=0):
        clip = f"{self.round_path(x, top, w, h, radius)} W n " if radius else ""
        self.op(f"q {clip}{_n(w)} 0 0 {_n(h)} {_n(x)} {_n(self.y(top + h))} cm /{beeld['name']} Do Q")

    def output(self):
        objecten = [None, None]
        f1 = len(objecten) + 1; objecten.append("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
        f2 = len(objecten) + 1; objecten.append("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
        beeld_ids = []
        for beeld in self.images:
            objecten.append({"img": beeld}); beeld_ids.append(len(objecten))
        xobjects = " ".join(f"/{b['name']} {beeld_ids[i]} 0 R" for i, b in enumerate(self.images))
        pagina_ids = []
        for pagina in self.pages:
            inhoud = "\n".join(pagina["ops"]).encode("latin-1")
            objecten.append(b"<< /Length " + str(len(inhoud)).encode() + b" >>\nstream\n" + inhoud + b"\nendstream")
            inhoud_id = len(objecten)
            objecten.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {_A4_W} {_A4_H}] /Resources << /Font << /F1 {f1} 0 R /F2 {f2} 0 R >> /XObject << {xobjects} >> >> /Contents {inhoud_id} 0 R >>")
            pagina_ids.append(len(objecten))
        objecten[0] = "<< /Type /Catalog /Pages 2 0 R >>"
        objecten[1] = f"<< /Type /Pages /Kids [{' '.join(f'{i} 0 R' for i in pagina_ids)}] /Count {len(pagina_ids)} >>"
        uit = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = []
        for index, body in enumerate(objecten):
            offsets.append(len(uit))
            uit += f"{index + 1} 0 obj\n".encode()
            if isinstance(body, dict):
                b = body["img"]
                kleur = "DeviceGray" if b["components"] == 1 else "DeviceCMYK" if b["components"] == 4 else "DeviceRGB"
                uit += (f"<< /Type /XObject /Subtype /Image /Width {b['width']} /Height {b['height']} /ColorSpace /{kleur} "
                        f"/BitsPerComponent 8 /Filter /DCTDecode /Length {len(b['bytes'])} >>\nstream\n").encode()
                uit += b["bytes"] + b"\nendstream"
            else:
                uit += body if isinstance(body, bytes) else body.encode("latin-1")
            uit += b"\nendobj\n"
        xref = len(uit)
        uit += f"xref\n0 {len(objecten) + 1}\n0000000000 65535 f \n".encode()
        uit += "".join(f"{o:010d} 00000 n \n" for o in offsets).encode()
        uit += f"trailer\n<< /Size {len(objecten) + 1} /Root 1 0 R /Info << /Producer (BUSBIB) /Creator (busbib.be) >> >>\nstartxref\n{xref}\n%%EOF".encode()
        return bytes(uit)


def _pdf_vandaag():
    d = date.today()
    return f"{d.day} {_MAANDEN[d.month - 1]} {d.year}"


def _pdf_kop(doc, C, logo, kicker, titel, subtitel, meta):
    H = 132
    doc.rect(0, 0, _A4_W, H, fill=C["brand"])
    doc.rect(0, H - 6, _A4_W, 6, fill=C["brandDark"])
    doc.op(f"{_rgb(C['brandLine'], 'RG')} 1.6 w 300 {_n(doc.y(104))} m 400 {_n(doc.y(104))} l 440 {_n(doc.y(70))} l {_n(_A4_W)} {_n(doc.y(70))} l S")
    doc.op(f"{_rgb(C['brandLine'], 'RG')} 1.6 w 470 {_n(doc.y(0))} m 470 {_n(doc.y(28))} l 500 {_n(doc.y(46))} l {_n(_A4_W)} {_n(doc.y(46))} l S")
    for x, t in ((400, 104), (520, 70), (560, 46)):
        doc.circle(x, t, 3.6, fill=C["brand"], stroke=C["headSub"], line_width=1.4)
    if logo:
        doc.image(logo, _PDF_M, 30, 62, 62, radius=14)
    tx = _PDF_M + (80 if logo else 0)
    doc.text(tx, 32, kicker, size=8.5, bold=True, color=C["headSub"])
    doc.text(tx, 46, titel, size=24, bold=True, color=C["white"], max_width=_A4_W - tx - _PDF_M)
    if subtitel:
        doc.text(tx, 78, subtitel, size=11, color=C["headSub"], max_width=_A4_W - tx - _PDF_M)
    if meta:
        doc.text(_A4_W - _PDF_M, 32, meta, size=8.5, color=C["headSub"], align="right")
    return H


def _pdf_compacte_kop(doc, C, titel, meta):
    doc.rect(0, 0, _A4_W, 44, fill=C["brand"])
    doc.text(_PDF_M, 16, "BUSBIB", size=9, bold=True, color=C["headSub"])
    doc.text(_PDF_M + 52, 15, titel, size=11, bold=True, color=C["white"], max_width=_A4_W - 2 * _PDF_M - 160)
    if meta:
        doc.text(_A4_W - _PDF_M, 16, meta, size=8.5, color=C["headSub"], align="right")
    return 44


def _pdf_voetteksten(doc, C, links):
    totaal = len(doc.pages)
    huidig = doc.page
    for index, pagina in enumerate(doc.pages):
        doc.page = pagina
        top = _A4_H - 34
        doc.line(_PDF_M, top, _A4_W - _PDF_M, top, C["line"], 0.8)
        doc.text(_PDF_M, top + 9, links, size=8, color=C["muted"], max_width=330)
        doc.text(_A4_W - _PDF_M, top + 9, f"© Busspotter 95 · pagina {index + 1}/{totaal}", size=8, color=C["muted"], align="right")
    doc.page = huidig


def _pdf_logo(doc):
    try:
        return doc.add_image(base64.b64decode(_PDF_LOGO_JPEG))
    except Exception:
        return None


def busbib_pdf_voertuig(titel, subtitel, kicker, rijen, url, foto=None, thema="standaard"):
    """Voertuigfiche – identiek aan de PDF-knop op busbib.be."""
    C = _pdf_kleuren(thema)
    doc = _BusbibPdfDoc()
    logo = _pdf_logo(doc)
    doc.add_page()
    top = _pdf_kop(doc, C, logo, kicker, titel, subtitel, f"Geëxporteerd op {_pdf_vandaag()}") + 24
    foto_beeld = doc.add_image(foto) if foto else None
    if foto_beeld:
        max_w, max_h = _A4_W - 2 * _PDF_M, 250
        schaal = min(max_w / foto_beeld["width"], max_h / foto_beeld["height"])
        w, h = foto_beeld["width"] * schaal, foto_beeld["height"] * schaal
        doc.image(foto_beeld, _PDF_M + (max_w - w) / 2, top, w, h, radius=12)
        top += h + 22
    doc.text(_PDF_M, top, "Gegevens", size=12, bold=True)
    top += 22
    label_w = 150
    waarde_x = _PDF_M + label_w
    waarde_w = _A4_W - _PDF_M - waarde_x
    for index, (label, waarde) in enumerate(rijen):
        regels = _pdf_afbreken(waarde, waarde_w, 10.5, True)
        h = max(24, 10 + len(regels) * 14)
        if top + h > _A4_H - 60:
            doc.add_page()
            top = _pdf_compacte_kop(doc, C, titel, "") + 24
        if index % 2 == 0:
            doc.rect(_PDF_M, top, _A4_W - 2 * _PDF_M, h, fill=C["zebra"])
        doc.text(_PDF_M + 10, top + 7, label, size=9, color=C["muted"], max_width=label_w - 16)
        for li, regel in enumerate(regels):
            doc.text(waarde_x, top + 6 + li * 14, regel, size=10.5, bold=True)
        top += h
    _pdf_voetteksten(doc, C, url)
    return doc.output()


def busbib_pdf_lijst(titel, subtitel, kicker, kolommen, rijen, url, thema="standaard"):
    """Lijst per eigenaar of model – identiek aan de PDF-knop op de zoekpagina van busbib.be.
    kolommen: [(label, gewicht)]; rijen: [{"cells": [...], "muted": bool}]"""
    C = _pdf_kleuren(thema)
    doc = _BusbibPdfDoc()
    logo = _pdf_logo(doc)
    tabel_w = _A4_W - 2 * _PDF_M
    totaal_gewicht = sum(g for _, g in kolommen)
    breedtes = [tabel_w * g / totaal_gewicht for _, g in kolommen]
    rij_h, kop_h = 21, 22
    staat = {"top": 0}

    def tabelkop():
        doc.rect(_PDF_M, staat["top"], tabel_w, kop_h, fill=C["brandSoft"], radius=6)
        x = _PDF_M
        for i, (label, _) in enumerate(kolommen):
            doc.text(x + 8, staat["top"] + 7, label.upper(), size=7.5, bold=True, color=C["brand"], max_width=breedtes[i] - 12)
            x += breedtes[i]
        staat["top"] += kop_h + 2

    doc.add_page()
    staat["top"] = _pdf_kop(doc, C, logo, kicker, titel, subtitel, f"Geëxporteerd op {_pdf_vandaag()}") + 22
    tabelkop()
    for index, rij in enumerate(rijen):
        if staat["top"] + rij_h > _A4_H - 50:
            doc.add_page()
            staat["top"] = _pdf_compacte_kop(doc, C, titel, subtitel) + 18
            tabelkop()
        if index % 2 == 1:
            doc.rect(_PDF_M, staat["top"], tabel_w, rij_h, fill=C["zebra"])
        x = _PDF_M
        for i, cel in enumerate(rij["cells"]):
            eerste = i == 0
            doc.text(x + 8, staat["top"] + 6, cel, size=10 if eerste else 9.5, bold=eerste,
                     color=C["muted"] if rij.get("muted") else C["ink"], max_width=breedtes[i] - 12)
            x += breedtes[i]
        doc.line(_PDF_M, staat["top"] + rij_h, _PDF_M + tabel_w, staat["top"] + rij_h, C["line"], 0.5)
        staat["top"] += rij_h
    _pdf_voetteksten(doc, C, url)
    return doc.output()


def _pdf_datum_lang(waarde):
    """'2024-03-01' of '01/03/2024' -> '1 maart 2024' (zoals op de site)."""
    waarde = (waarde or "").strip()
    m = _re.match(r"^(\d{4})-(\d{2})-(\d{2})", waarde) or None
    if m:
        j, mnd, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m = _re.match(r"^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})", waarde)
        if not m:
            return waarde
        d, mnd, j = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if not 1 <= mnd <= 12:
        return waarde
    return f"{d} {_MAANDEN[mnd - 1]} {j}"


def _pdf_datum_kort(waarde):
    lang = _pdf_datum_lang(waarde)
    for i, maand in enumerate(_MAANDEN):
        if f" {maand} " in lang:
            return lang.replace(f" {maand} ", f" {_MAANDEN_KORT[i]} ")
    return lang


def _pdf_ok(waarde):
    waarde = str(waarde if waarde is not None else "").strip()
    return waarde if waarde and waarde not in ("/", "-", "0") else ""


def _pdf_voertuig_rijen(bus):
    """Dezelfde velden, volgorde en namen als de voertuigpagina op busbib.be."""
    vin_verborgen = bus.get("hide-vin", "").strip() == "1"
    velden = [
        ("Nummerplaat", _pdf_ok(bus.get("license_plate"))),
        ("In dienst sinds", _pdf_datum_lang(_pdf_ok(bus.get("id_date")))),
        ("Uit dienst", _pdf_datum_lang(_pdf_ok(bus.get("ud_date")))),
        ("Bijnaam", _pdf_ok(bus.get("nickname"))),
        ("Bouwjaar", _pdf_ok(bus.get("yearbuilt"))),
        ("Eigenaar", _pdf_ok(bus.get("owner"))),
        ("Werkgebied", _pdf_ok(bus.get("service_area"))),
        ("Specificaties", _pdf_ok(bus.get("specs"))),
        ("Hansea-nummer", _pdf_ok(bus.get("hansea_id"))),
        ("Intern nummer", _pdf_ok(bus.get("intern_id"))),
        ("VIN", "" if vin_verborgen else _pdf_ok(bus.get("vin") or bus.get("VIN"))),
        ("Oude voertuignummers", _pdf_ok(bus.get("old_vehicle_id"))),
        ("Oude nummerplaten", _pdf_ok(bus.get("old_license_plate"))),
    ]
    return [(label, waarde) for label, waarde in velden if waarde]


def _pdf_voertuig_bytes(bus, thema="standaard"):
    nummer = _toon_voertuignummer(bus.get("vehicle_id", "").strip())
    soort = "Tram" if "tram" in (bus.get("bus", "") + " " + bus.get("specs", "")).lower() and "bus" not in bus.get("bus", "").lower() else "Bus"
    subtitel = " · ".join(x for x in (_pdf_ok(bus.get("bus")), _pdf_ok(bus.get("owner"))) if x)
    foto = None  # de site voegt de foto toe die je op dat moment bekijkt; het script heeft die niet
    return busbib_pdf_voertuig(
        titel=f"{soort} {nummer}",
        subtitel=subtitel,
        kicker="BUSBIB · VOERTUIGFICHE",
        rijen=_pdf_voertuig_rijen(bus),
        url=f"busbib.be/voertuig/{bus.get('vehicle_id', '').strip()}",
        foto=foto,
        thema=thema,
    )


def _pdf_eigenaar_bytes(eigenaar, bussen, thema="standaard"):
    in_dienst = sum(1 for bus in bussen if not _bus_is_uit_dienst(bus))
    kolommen = [("Voertuig", 1), ("Type", 2.6), ("Nummerplaat", 1.25), ("In dienst", 1.2), ("Uit dienst", 1.2)]
    rijen = []
    for bus in bussen:
        uit = _bus_is_uit_dienst(bus)
        rijen.append({
            "muted": uit,
            "cells": [
                _toon_voertuignummer(bus.get("vehicle_id", "").strip()),
                _pdf_ok(bus.get("bus")) or "–",
                _pdf_ok(bus.get("license_plate")) or "–",
                _pdf_datum_kort(_pdf_ok(bus.get("id_date"))) or "–",
                (_pdf_datum_kort(_pdf_ok(bus.get("ud_date"))) or "Uit dienst") if uit else "—",
            ],
        })
    return busbib_pdf_lijst(
        titel=eigenaar,
        subtitel=f"{len(bussen)} voertuigen · {in_dienst} in dienst",
        kicker="BUSBIB · EIGENAAR",
        kolommen=kolommen,
        rijen=rijen,
        url="busbib.be",
        thema=thema,
    )


def _save_voertuig_pdf(bus):
    """Sla de PDF-fiche van een voertuig op in Downloads."""
    nummer = _toon_voertuignummer(bus.get("vehicle_id", "").strip())
    pdf_pad = os.path.join(_standaard_downloadsmap(), f"{_veilige_bestandsnaam(f'BUSBIB voertuig {nummer}')}.pdf")
    try:
        with open(pdf_pad, "wb") as bestand:
            bestand.write(_pdf_voertuig_bytes(bus, _vraag_pdf_themakleur()))
        print(f"{GREEN}[OK]{RESET} PDF-fiche opgeslagen in Downloads: {pdf_pad}\n")
        if hasattr(os, "startfile"):
            try:
                os.startfile(pdf_pad)
            except OSError:
                pass
    except Exception as fout:
        print(f"{RED}[ERROR]{RESET} PDF maken lukte niet ({fout}).\n")


def _kies_bus_bij_meerdere_voertuignummers(zoekterm, matches):
    """Laat de gebruiker kiezen tussen meerdere bussen met hetzelfde zichtbare nummer."""
    if not matches:
        return None
    if len(matches) == 1:
        return matches[0]

    print(f"\n{YELLOW}[INFO]{RESET} Meerdere bussen gevonden met nummer '{zoekterm}':")
    for i, bus in enumerate(matches, 1):
        bus_type = bus.get("bus", "").strip() or "Onbekend type"
        kenteken = bus.get("license_plate", "").strip()
        keuze_regel = f"  {i}. {bus_type}"
        if kenteken and kenteken != "/":
            keuze_regel += f" ({kenteken})"
        print(keuze_regel)

    try:
        keuze = input(f"Over welk type gaat het? (1-{len(matches)}): ").strip()
        idx = int(keuze) - 1
        if 0 <= idx < len(matches):
            return matches[idx]
    except (ValueError, IndexError):
        pass

    return None


def _split_meervoudige_waarden(waarde):
    """Splits komma-gescheiden waarden en verwijdert lege onderdelen."""
    if not waarde or waarde == "/":
        return []
    return [deel.strip() for deel in waarde.split(",") if deel.strip()]


def _normaliseer_zoekwaarde(waarde):
    """Maak een waarde vergelijkbaar voor deelzoekingen."""
    waarde = (waarde or "").strip().casefold()
    for teken in (" ", "-", ".", "/", "(", ")"):
        waarde = waarde.replace(teken, "")
    return waarde


def _bus_exacte_zoekwaarden(bus):
    """Verzamel alle waarden die als exacte zoekterm mogen werken."""
    waarden = []

    vehicle_id = bus.get("vehicle_id", "").strip()
    if vehicle_id:
        waarden.append(vehicle_id)
        zichtbaar_nummer = _toon_voertuignummer(vehicle_id)
        if zichtbaar_nummer:
            waarden.append(zichtbaar_nummer)

    for veld in ("license_plate", "hansea_id", "intern_id"):
        waarde = bus.get(veld, "").strip()
        if waarde and waarde != "/":
            waarden.append(waarde)

    waarden.extend(_split_meervoudige_waarden(bus.get("old_vehicle_id", "")))
    waarden.extend(_split_meervoudige_waarden(bus.get("old_license_plate", "")))
    return {_normaliseer_zoekwaarde(waarde) for waarde in waarden if _normaliseer_zoekwaarde(waarde)}


def _deelzoekscore(bus, zoekterm_norm):
    """Geef een score terug voor deelzoeking; lager is beter."""
    kandidaten = [
        (0, _toon_voertuignummer(bus.get("vehicle_id", "").strip())),
        (1, bus.get("vehicle_id", "")),
        (2, bus.get("license_plate", "")),
        (3, bus.get("hansea_id", "")),
        (4, bus.get("intern_id", "")),
        (5, bus.get("old_vehicle_id", "")),
        (6, bus.get("old_license_plate", "")),
        (7, bus.get("owner", "")),
        (8, bus.get("bus", "")),
    ]

    beste_score = None
    for prioriteit, waarde in kandidaten:
        waarde_norm = _normaliseer_zoekwaarde(waarde)
        if not waarde_norm:
            continue
        if waarde_norm == zoekterm_norm:
            score = (0, prioriteit, len(waarde_norm))
        elif waarde_norm.startswith(zoekterm_norm):
            score = (1, prioriteit, len(waarde_norm))
        elif zoekterm_norm in waarde_norm:
            score = (2, prioriteit, len(waarde_norm))
        else:
            continue
        if beste_score is None or score < beste_score:
            beste_score = score
    return beste_score


def _bus_keuzelabel(bus):
    """Maak een korte, leesbare beschrijving van een bus voor keuzelijsten."""
    voertuignummer = _toon_waarde(_toon_voertuignummer(bus.get("vehicle_id", "").strip()))
    bus_type = _toon_waarde(bus.get("bus", ""), "Onbekend type")
    nummerplaat = _toon_waarde(bus.get("license_plate", ""))
    eigenaar = _toon_waarde(bus.get("owner", ""))
    return f"{voertuignummer} | {bus_type} | {nummerplaat} | {eigenaar}"


def _kies_bus_uit_zoekresultaten(zoekterm, matches):
    """Laat de gebruiker kiezen uit meerdere deelzoekresultaten."""
    if not matches:
        return None
    if len(matches) == 1:
        return matches[0]

    print(f"\n{YELLOW}[INFO]{RESET} {len(matches)} resultaten gevonden voor '{zoekterm}':")
    for i, bus in enumerate(matches, 1):
        print(f"  {i}. {_bus_keuzelabel(bus)}")

    while True:
        keuze = input(f"Kies een bus (1-{len(matches)}) of druk Enter om te annuleren: ").strip()
        if not keuze:
            return None
        try:
            idx = int(keuze) - 1
            if 0 <= idx < len(matches):
                return matches[idx]
        except ValueError:
            pass
        print(f"{RED}[ERROR]{RESET} Typ een geldig nummer of druk Enter om te annuleren.")


def zoek_bussen_deels(zoekterm, data, maximum=20):
    """Zoek bussen via een deel van relevante velden."""
    if not data:
        return []

    zoekterm_norm = _normaliseer_zoekwaarde(zoekterm)
    if not zoekterm_norm:
        return []

    matches = []
    geziene_bussen = set()

    for bus in data:
        sleutel = _bus_sleutel(bus)
        if sleutel in geziene_bussen:
            continue
        score = _deelzoekscore(bus, zoekterm_norm)
        if score is not None:
            matches.append((score, bus))
            geziene_bussen.add(sleutel)

    matches.sort(key=lambda item: (item[0], _voertuignummer_sorteersleutel(item[1])))
    return [bus for _, bus in matches[:maximum]]


def _zoek_bus_exact(zoekterm, data):
    """Zoek een bus via exacte match op ondersteunde velden."""
    if not data:
        return None

    zoekterm_norm = _normaliseer_zoekwaarde(zoekterm)
    if not zoekterm_norm:
        return None

    voertuig_matches = []
    for bus in data:
        vehicle_id = bus.get("vehicle_id", "").strip()
        zichtbaar_nummer = _toon_voertuignummer(vehicle_id)
        kandidaten = {
            _normaliseer_zoekwaarde(vehicle_id),
            _normaliseer_zoekwaarde(zichtbaar_nummer),
        }
        kandidaten.discard("")
        if zoekterm_norm in kandidaten:
            voertuig_matches.append(bus)

    unieke_voertuig_matches = []
    geziene_ids = set()
    for bus in voertuig_matches:
        unieke_sleutel = _bus_sleutel(bus)
        if unieke_sleutel not in geziene_ids:
            unieke_voertuig_matches.append(bus)
            geziene_ids.add(unieke_sleutel)

    if unieke_voertuig_matches:
        return _kies_bus_bij_meerdere_voertuignummers(zoekterm, unieke_voertuig_matches)

    for bus in data:
        if zoekterm_norm in _bus_exacte_zoekwaarden(bus):
            return bus

    return None


def _zoek_bus_interactief(zoekterm, data, toon_meldingen=True):
    """Zoek eerst exact en val daarna terug op deelzoeking."""
    bus = _zoek_bus_exact(zoekterm, data)
    if bus:
        return bus

    matches = zoek_bussen_deels(zoekterm, data)
    if not matches:
        return None

    if toon_meldingen:
        print(f"{YELLOW}[INFO]{RESET} Geen exacte match gevonden. Deelzoeking wordt gebruikt.")
    return _kies_bus_uit_zoekresultaten(zoekterm, matches)


def _print_eigenaarslijst(eigenaars):
    """Toon de beschikbare eigenaars."""
    print(f"\n{YELLOW}[INFO]{RESET} Kies een eigenaar:")
    for i, eigenaar in enumerate(eigenaars, 1):
        print(f"  {i}. {eigenaar}")


def _kies_eigenaar_op_basis_van_invoer(keuze, eigenaars):
    """Zet gebruikersinvoer om naar een eigenaar uit de lijst."""
    try:
        idx = int(keuze) - 1
        if 0 <= idx < len(eigenaars):
            return eigenaars[idx]
    except ValueError:
        pass
    return None


def _maak_eigenaar_rapport(eigenaar, data, include_retired=True, removed_bussen=None, extra_bussen=None):
    """Bouw de rapporttekst voor een eigenaar op en geef die terug als string."""
    lijnen = []
    bussen, toon_hansea, toon_intern = _eigenaar_dataset(
        eigenaar,
        data,
        include_retired=include_retired,
        removed_bussen=removed_bussen,
        extra_bussen=extra_bussen,
    )
    if not bussen:
        return None

    tabel_breedte = 104
    toon_volledige_eigenaar = _toon_volledige_eigenaar_in_pdf(eigenaar)

    lijnen.append("")
    lijnen.append("="*tabel_breedte)
    lijnen.append(f"Bussen van eigenaar: {eigenaar}")
    lijnen.append("="*tabel_breedte)

    for bus in bussen:
        voertuignummer = _toon_waarde(_toon_voertuignummer(bus.get("vehicle_id", "").strip()))
        bus_type = _toon_waarde(bus.get("bus", ""))
        nummerplaat = _toon_waarde(bus.get("license_plate", ""))
        hansea_nummer = _toon_waarde(bus.get("hansea_id", ""))
        intern_nummer = _toon_waarde(bus.get("intern_id", ""))
        in_dienst = _format_status_datum(bus.get("id_date", ""), "Bus nog niet in dienst")
        uit_dienst = _format_status_datum(bus.get("ud_date", ""), "Bus nog in dienst")

        regel_1 = (
            f"{_kort(voertuignummer, 8)} | "
            f"{_kort(bus_type, 36)} | "
            f"{_kort(nummerplaat, 12)}"
        )
        if toon_hansea:
            hansea_weergave = _kort(hansea_nummer, 8)
            if hansea_nummer != "-":
                hansea_weergave = _maak_rood(hansea_weergave)
            regel_1 += f" | Hansea: {hansea_weergave}"
        if toon_intern:
            regel_1 += f" | Intern: {_kort(intern_nummer, 8)}"

        lijnen.append(regel_1)
        if toon_volledige_eigenaar:
            lijnen.append(f"{' ' * 11} Eigenaar: {_toon_waarde(bus.get('owner', ''))}")
        regel_2 = f"{' ' * 8}   In dienst: {in_dienst} | Uit dienst: {uit_dienst}"

        lijnen.append(regel_2)
        lijnen.append("-"*tabel_breedte)

    lijnen.append("="*tabel_breedte)
    lijnen.append("")
    return "\n".join(lijnen)


def print_bussen_van_eigenaar(eigenaar, data):
    """Toon alle bussen van een gekozen eigenaar in compacte lijstvorm."""
    rapport = _maak_eigenaar_rapport(eigenaar, data)
    if not rapport:
        print(f"{YELLOW}[INFO]{RESET} Geen bussen gevonden voor eigenaar '{eigenaar}'.\n")
        return None
    print(rapport)
    return rapport


def _vraag_uit_dienst_meenemen():
    """Vraag of uit dienst bussen mee moeten in de export."""
    while True:
        keuze = input("Moeten bussen die uit dienst zijn ook in de PDF staan? (ja/nee): ").strip().lower()
        if keuze in {"ja", "j"}:
            return True
        if keuze in {"nee", "n"}:
            return False
        print(f"{RED}[ERROR]{RESET} Typ 'ja' of 'nee'.")


def _vraag_pdf_themakleur():
    """Laat de gebruiker een themakleur kiezen voor de PDF."""
    keuzes = list(PDF_THEMAS.keys())
    print(f"\n{YELLOW}[INFO]{RESET} Kies een kleurthema voor de PDF:")
    for i, kleur in enumerate(keuzes, 1):
        print(f"  {i}. {kleur.capitalize()}")

    while True:
        keuze = input(f"Welke kleur wens je? (1-{len(keuzes)}, Enter = standaard): ").strip()
        if not keuze:
            return "standaard"
        try:
            idx = int(keuze) - 1
            if 0 <= idx < len(keuzes):
                return keuzes[idx]
        except ValueError:
            pass
        print(f"{RED}[ERROR]{RESET} Typ een geldig nummer.")


def _bus_korte_omschrijving(bus):
    """Korte omschrijving voor bevestigingsvragen."""
    voertuignummer = _toon_waarde(_toon_voertuignummer(bus.get("vehicle_id", "").strip()))
    bus_type = _toon_waarde(bus.get("bus", ""))
    eigenaar = _toon_waarde(bus.get("owner", ""))
    return f"{voertuignummer} - {bus_type} ({eigenaar})"


def _vraag_bevestiging(vraag):
    """Algemene bevestigingsvraag."""
    while True:
        keuze = input(vraag).strip().lower()
        if keuze in {"ja", "j"}:
            return True
        if keuze in {"nee", "n"}:
            return False
        print(f"{RED}[ERROR]{RESET} Typ 'ja' of 'nee'.")


def _pas_pdf_bussen_aan(eigenaar, data):
    """Laat de gebruiker individueel bussen verwijderen of toevoegen voor de PDF."""
    removed_bussen = set()
    extra_bussen = []

    if not _vraag_bevestiging("Wil je individueel bussen verwijderen of toevoegen voor de PDF? (ja/nee): "):
        return removed_bussen, extra_bussen

    while True:
        actie = input("Typ 'verwijderen', 'toevoegen' of 'klaar': ").strip().lower()
        if actie == "klaar":
            return removed_bussen, extra_bussen
        if actie not in {"verwijderen", "toevoegen"}:
            print(f"{RED}[ERROR]{RESET} Typ 'verwijderen', 'toevoegen' of 'klaar'.")
            continue

        voertuignummer = input("Welk voertuignummer wilt u gebruiken? ").strip()
        if not voertuignummer:
            print(f"{RED}[ERROR]{RESET} Er werd geen voertuignummer ingevuld.")
            continue

        bus = _zoek_bus_interactief(voertuignummer, data)
        if not bus:
            print(f"{YELLOW}[INFO]{RESET} Er werd geen bus gevonden met '{voertuignummer}'.")
            continue

        omschrijving = _bus_korte_omschrijving(bus)
        if not _vraag_bevestiging(f"Bevestig {actie} van '{omschrijving}'? (ja/nee): "):
            continue

        bus_id = _bus_sleutel(bus)
        if actie == "verwijderen":
            removed_bussen.add(bus_id)
            extra_bussen = [extra for extra in extra_bussen if _bus_sleutel(extra) != bus_id]
            print(f"{GREEN}[OK]{RESET} Deze bus wordt niet opgenomen in de PDF.")
        else:
            extra_bussen = [extra for extra in extra_bussen if _bus_sleutel(extra) != bus_id]
            extra_bussen.append(bus)
            removed_bussen.discard(bus_id)
            print(f"{GREEN}[OK]{RESET} Deze bus wordt toegevoegd aan de PDF.")


def _save_eigenaar_rapport(eigenaar, data):
    """Sla het huidige eigenaarsrapport op in Downloads, liefst als PDF."""
    if not eigenaar:
        print(f"{YELLOW}[INFO]{RESET} Toon eerst een eigenaarslijst voor je opslaat.\n")
        return

    include_retired = _vraag_uit_dienst_meenemen()
    thema = _vraag_pdf_themakleur()
    removed_bussen, extra_bussen = _pas_pdf_bussen_aan(eigenaar, data)
    rapport = _maak_eigenaar_rapport(
        eigenaar,
        data,
        include_retired=include_retired,
        removed_bussen=removed_bussen,
        extra_bussen=extra_bussen,
    )
    if not rapport:
        print(f"{YELLOW}[INFO]{RESET} Geen bussen gevonden voor deze exportkeuze.\n")
        return

    map_pad = _standaard_downloadsmap()
    basisnaam = _veilige_bestandsnaam(f"Bussen van {eigenaar}")
    pdf_pad = os.path.join(map_pad, f"{basisnaam}.pdf")
    txt_pad = os.path.join(map_pad, f"{basisnaam}.txt")

    try:
        bussen, _, _ = _eigenaar_dataset(
            eigenaar,
            data,
            include_retired=include_retired,
            removed_bussen=removed_bussen,
            extra_bussen=extra_bussen,
        )
        if not bussen:
            raise RuntimeError("Geen rapportdata beschikbaar")
        with open(pdf_pad, "wb") as bestand:
            bestand.write(_pdf_eigenaar_bytes(eigenaar, bussen, thema))
        print(f"{GREEN}[OK]{RESET} Opgeslagen als PDF in Downloads: {pdf_pad}\n")
        if hasattr(os, "startfile"):
            try:
                os.startfile(pdf_pad)
            except OSError:
                pass
    except Exception as e:
        try:
            with open(txt_pad, "w", encoding="utf-8") as f:
                f.write(rapport)
            print(f"{YELLOW}[INFO]{RESET} PDF opslaan lukte niet ({e}).")
            print(f"{GREEN}[OK]{RESET} Opgeslagen als TXT in Downloads: {txt_pad}\n")
        except Exception as txt_fout:
            print(f"{RED}[ERROR]{RESET} Kon bestand niet opslaan: {txt_fout}\n")


def _eigenaar_modus(data):
    """Blijf in eigenaarsmodus tot de gebruiker expliciet stopt."""
    eigenaars = _beschikbare_eigenaars(data)
    if not eigenaars:
        print(f"{YELLOW}[INFO]{RESET} Geen eigenaars gevonden in de data.\n")
        return

    huidige_eigenaar = None
    _print_eigenaarslijst(eigenaars)

    while True:
        if huidige_eigenaar:
            prompt = f"Huidige eigenaar: {huidige_eigenaar} | Kies een nummer, of typ 'save', 'lijst' of 'stop': "
        else:
            prompt = "Kies nummer, of typ 'lijst' of 'stop': "

        keuze = input(prompt).strip()

        keuze_lower = keuze.lower()

        if keuze_lower == "stop":
            print(f"{YELLOW}[INFO]{RESET} Eigenaarsmodus afgesloten.\n")
            return
        if keuze_lower == "lijst":
            _print_eigenaarslijst(eigenaars)
            continue
        if keuze_lower == "save":
            if not huidige_eigenaar:
                print(f"{YELLOW}[INFO]{RESET} Kies eerst een eigenaar voor je 'save' gebruikt.\n")
                continue
            _save_eigenaar_rapport(huidige_eigenaar, data)
            continue

        eigenaar = _kies_eigenaar_op_basis_van_invoer(keuze, eigenaars)
        if not eigenaar:
            if huidige_eigenaar:
                melding = "Typ een geldig nummer, 'save', 'lijst' of 'stop'."
            else:
                melding = "Typ een geldig nummer, 'lijst' of 'stop'."
            print(f"{RED}[ERROR]{RESET} Ongeldige keuze. {melding}\n")
            continue

        huidige_eigenaar = eigenaar
        print_bussen_van_eigenaar(eigenaar, data)


def zoek_bus(zoekterm, data):
    """Zoek een bus op vehicle_id, license_plate, hansea_id of oude nummers."""
    return _zoek_bus_exact(zoekterm, data)


def _format_date_europees(datum):
    if not datum or datum == "/" or datum.strip() == "":
        return ""
    try:
        dag, maand, jaar = datum.strip().split("/")
        maand_namen = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"]
        m = int(maand) - 1
        if m < 0 or m >= len(maand_namen):
            return datum
        return f"{int(dag)} {maand_namen[m]} {jaar}"
    except Exception:
        return datum


def _print_veld(label, waarde, rood=False):
    """Helper om een veld netjes te printen."""
    if rood:
        waarde = f"{RED}{waarde}{RESET}"
    print(f"   {DIM}{label:.<28}{RESET} {BOLD}{waarde}{RESET}")


def print_info(bus):
    """Print busgegevens in een leesbare format."""
    print(f"\n   {BRAND}{BOLD}Voertuiginformatie{RESET}")
    print(f"   {DIM}" + "─" * 60 + f"{RESET}")

    vin_verborgen = bus.get("hide-vin", "").strip() == "1"

    bus_type = bus.get("bus", "").strip()
    voertuignummer = bus.get("vehicle_id", "").strip()

    if bus_type:
        _print_veld("Type", bus_type)
    if voertuignummer:
        _print_veld("Voertuignummer", _toon_voertuignummer(voertuignummer))

    veld_mapping = {
        "license_plate": "Nummerplaat",
        "id_date": "In dienst",
        "ud_date": "Uit dienst",
        "owner": "Eigenaar",
        "hansea_id": "Hansea nummer",
        "intern_id": "Intern nummer",
        "spotted": "Gespot?",
        "VIN": "VIN-nummer",
        "hide-vin": "VIN verbergen?",
        "old_vehicle_id": "Oude voertuignummers",
        "old_license_plate": "Oude nummerplaten",
    }

    # Verberg bepaalde velden
    if vin_verborgen:
        te_verbergen = ["VIN", "hide-vin"]
    else:
        te_verbergen = ["hide-vin"]

    # Controleer of bus nog niet in dienst is
    id_date_waarde = bus.get("id_date", "").strip()
    bus_nog_niet_in_dienst = not id_date_waarde or id_date_waarde == "/"

    for csv_veld, label in veld_mapping.items():
        if csv_veld in te_verbergen:
            continue

        # Als bus nog niet in dienst is, skip 'ud_date'
        if csv_veld == "ud_date" and bus_nog_niet_in_dienst:
            continue

        waarde = bus.get(csv_veld, "").strip()

        if csv_veld == "id_date":
            # In dienst: speciale logica
            if bus_nog_niet_in_dienst:
                waarde = "Bus nog niet in dienst"
            else:
                waarde = _format_date_europees(waarde)
                if not waarde:
                    continue
        elif csv_veld == "ud_date":
            # Uit dienst: altijd tonen
            if not waarde or waarde == "/":
                waarde = "Bus nog in dienst"
            else:
                waarde = _format_date_europees(waarde)
                if not waarde:
                    waarde = "Bus nog in dienst"
        else:
            # Andere velden
            if not waarde or waarde in ["/", "0", ""]:
                continue
        
        if csv_veld == "spotted":
            waarde = "Ja" if waarde == "1" else "Nee"
        elif csv_veld == "hide-vin":
            waarde = "Ja" if waarde == "1" else "Nee"
        rood = csv_veld == "hansea_id" and waarde != "/"
        _print_veld(label, waarde, rood)

    print(f"   {DIM}" + "─" * 60 + f"{RESET}")
    print(f"   {DIM}Typ 'pdf' voor een PDF-fiche van dit voertuig.{RESET}\n")


def _print_intro():
    """Print introductie tekst."""
    _print_header()
    _print_welkom()
    print(f"   {BOLD}Zo werkt het{RESET}")
    print(f"   {DIM}" + "─" * 60 + f"{RESET}")
    print("   Zoek op voertuignummer, nummerplaat, intern nummer, eigenaar of model.")
    print(f"   {BRAND}eigenaar{RESET}  lijst per eigenaar (ook als PDF)")
    print(f"   {BRAND}pdf{RESET}       PDF-fiche van het laatst getoonde voertuig")
    print(f"   {BRAND}update{RESET}    databank vernieuwen      {BRAND}site{RESET}  busbib.be openen      {BRAND}exit{RESET}  stoppen\n")


def main():
    """Hoofdprogramma."""
    data = load_data()

    if not data:
        print(f"{RED}[ERROR]{RESET} Geen busdata geladen. Controleer je bestand.")
        return

    _print_intro()
    laatste_bus = None

    while True:
        zoekterm = input("[ZOEK] Voer uw zoekopdracht in: ").strip()

        if zoekterm.lower() == 'exit':
            print(f"\n{GREEN}[EXIT]{RESET} Programma gestopt.")
            break

        elif zoekterm.lower() == 'update':
            nieuwe_data = update_data()
            if nieuwe_data:
                data = nieuwe_data
                print(f"{GREEN}[OK]{RESET} De data werd bijgewerkt. U kunt nu zoeken met de nieuwste versie.\n")
            else:
                print(f"{RED}[ERROR]{RESET} De data werd niet bijgewerkt. De vorige versie blijft in gebruik.\n")
            continue
        
        elif zoekterm.lower() == 'site':
            webbrowser.open(SITE_URL)
            print(f"{BLUE}[INFO]{RESET} De website werd geopend in uw standaardbrowser.\n")
            continue
        
        elif zoekterm.lower() == 'eigenaar':
            _eigenaar_modus(data)
            continue

        elif zoekterm.lower() == 'pdf':
            if laatste_bus:
                _save_voertuig_pdf(laatste_bus)
            else:
                print(f"{YELLOW}[INFO]{RESET} Zoek eerst een voertuig op, typ daarna 'pdf'.\n")
            continue

        if not zoekterm:
            print(f"{YELLOW}[INFO]{RESET} Lege invoer, probeer opnieuw.\n")
            continue

        bus = zoek_bus(zoekterm, data)

        if bus:
            print_info(bus)
            laatste_bus = bus
        else:
            gekozen_bus = _zoek_bus_interactief(zoekterm, data, toon_meldingen=True)
            if gekozen_bus:
                print_info(gekozen_bus)
                laatste_bus = gekozen_bus
            else:
                print(f"{YELLOW}[INFO]{RESET} Geen bus gevonden met '{zoekterm}'.\n")

if __name__ == "__main__":
    main()
