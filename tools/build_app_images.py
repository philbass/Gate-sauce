"""Prépare les images de l'appli (app/img) à partir des originaux validés (assets/final).

Usage : python3 tools/build_app_images.py
Les originaux restent intacts ; l'appli utilise des versions WebP allégées.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "final"
DST = ROOT / "app" / "img"

SIZES = {"avatars": 256, "cartes": 320, "objets": 256}


def save_webp(im, path, quality=80):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "WEBP", quality=quality, method=6)
    print(f"{path.relative_to(ROOT)}  {im.size}  {path.stat().st_size // 1024} Ko")


def main():
    for folder, size in SIZES.items():
        for f in sorted((SRC / folder).glob("*.jpg")):
            im = Image.open(f).convert("RGB")
            im.thumbnail((size, size), Image.LANCZOS)
            save_webp(im, DST / folder / (f.stem + ".webp"))

    decor = Image.open(SRC / "accueil" / "decor-accueil-v3.jpg").convert("RGB")
    decor.thumbnail((900, 1700), Image.LANCZOS)
    save_webp(decor, DST / "accueil" / "decor.webp", 78)

    logo = Image.open(SRC / "accueil" / "logo-v2-detoure.png").convert("RGBA")
    logo.thumbnail((900, 600), Image.LANCZOS)
    save_webp(logo, DST / "accueil" / "logo.webp", 85)

    # Icônes de l'appli : le soufflé, recadré au centre.
    souffle = Image.open(SRC / "objets" / "souffle.jpg").convert("RGB")
    w, h = souffle.size
    crop = souffle.crop((int(w * .1), int(h * .08), int(w * .9), int(h * .88)))
    for s in (192, 512):
        ic = crop.resize((s, s), Image.LANCZOS)
        p = DST / "icons" / f"icon-{s}.png"
        ic.save(p, "PNG", optimize=True)
        print(p.relative_to(ROOT), p.stat().st_size // 1024, "Ko")
    crop.resize((180, 180), Image.LANCZOS).save(DST / "icons" / "apple-touch-icon.png", "PNG", optimize=True)


if __name__ == "__main__":
    main()
