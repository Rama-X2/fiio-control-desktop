"""Refresh offline catalogue thumbnails from the official FiiO support page and audited APK."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html.parser import HTMLParser
from io import BytesIO
import json
from pathlib import Path
import re
from urllib.request import urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://www.fiio.com/supports"
UI = ROOT / "app/ui"
ART = UI / "public/devices"


def key(name):
    name = re.sub(r"^(?:FiiO|JadeAudio|SNOWSKY)\s+", "", name, flags=re.I)
    return re.sub(r"[^a-z0-9]", "", name.lower())


class Catalogue(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = {}

    def handle_starttag(self, tag, attrs):
        item = dict(attrs)
        src = item.get("src", "")
        if tag == "img" and item.get("title") and src.startswith("//nwzimg.wezhan.net/"):
            for name in item["title"].split("/"):
                self.urls.setdefault(key(name), "https:" + src)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    page = Catalogue()
    with urlopen(SOURCE, timeout=30) as response:
        page.feed(response.read().decode("utf-8"))
    if len(page.urls) < 20:
        raise RuntimeError("Official catalogue image metadata unavailable")
    inventory = read_json(ROOT / "docs/audit/devices.json")
    names = {m for group in inventory["androidCatalog"] for m in group["models"]}
    names.update(row["name"] for row in inventory["webEnumeration"])
    models = sorted({key(n) for n in names if "unknown" not in n.lower()})
    apk = {Path(i["decodedPath"]).name: i for i in read_json(ROOT / "docs/audit/device-assets.json")}
    aliases = {"dspaudio": "img_dsp_list.png", "tinya": "img_tiny_a.png", "tinyb": "img_tiny_b.png",
               "ja11": "img_ja11_state.png", "eh3nc": "img_adapter_eh3.png"}
    def thumbnail(model):
        if model in page.urls:
            url = page.urls[model]
            with urlopen(url, timeout=35) as response:
                content = response.read()
            with Image.open(BytesIO(content)) as source:
                image = source.convert("RGBA")
                image.thumbnail((240, 240), Image.Resampling.LANCZOS)
                file = "product-" + model + ".webp"
                image.save(ART / file, "WEBP", quality=90)
            return model, {"file": file, "source": url, "sha256": sha256(content).hexdigest()}
        for file in (aliases.get(model), "img_adapter_" + model + ".png", "img_" + model + "_list.png"):
            if file not in apk:
                continue
            item = apk[file]
            if not (ART / file).exists():
                content = (ROOT / item["auditCopy"]).read_bytes()
                if sha256(content).hexdigest() != item["sha256"]:
                    raise RuntimeError("APK image mismatch: " + file)
                (ART / file).write_bytes(content)
            return model, {"file": file, "source": item["apkPath"], "sha256": item["sha256"]}
        return model, None
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = dict(pool.map(thumbnail, models))
    mapped = {name: item for name, item in results.items() if item}
    (UI / "catalogue-art.json").write_text(json.dumps(mapped, indent=2) + "\n", encoding="utf-8")
    print("Mapped", len(mapped), "of", len(models), "models. Missing:", [k for k in models if not results[k]])


if __name__ == "__main__":
    main()
