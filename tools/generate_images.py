"""Génère les images de Gâte-Sauce avec l'API Gemini.

Lit assets/prompts/jobs.json et crée chaque image absente dans assets/images/.
Une image déjà présente n'est jamais régénérée : pour refaire une image,
supprimer le fichier ou changer son nom dans jobs.json.

Clé : variable d'environnement GEMINI_API_KEY (ou GOOGLE_API_KEY, GEMINI_KEY).
"""
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JOBS = ROOT / "assets" / "prompts" / "jobs.json"
OUT = ROOT / "assets" / "images"
LOG = OUT / "generation-log.md"
API = "https://generativelanguage.googleapis.com/v1beta"


def api_key():
    for name in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY", "GEMINI"):
        if os.environ.get(name):
            return name, os.environ[name]
    return None, None


def call(url, key, body=None):
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.load(r)


def image_models(key):
    try:
        data = call(f"{API}/models?pageSize=1000", key)
    except Exception as e:  # noqa: BLE001
        return [f"(liste indisponible : {e})"]
    return sorted(m["name"].split("/")[-1] for m in data.get("models", []) if "image" in m["name"])


def generate(key, model, prompt, aspect, refs=(), size=None):
    parts = []
    for ref in refs:
        path = ROOT / ref
        mime = "image/jpeg" if path.suffix.lower() in (".jpg", ".jpeg") else "image/png"
        parts.append({"inlineData": {"mimeType": mime, "data": base64.b64encode(path.read_bytes()).decode()}})
    parts.append({"text": prompt})
    body = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {"aspectRatio": aspect},
        },
    }
    if size:  # "1K", "2K" ou "4K" (modèles gemini-3-pro-image)
        body["generationConfig"]["imageConfig"]["imageSize"] = size
    data = call(f"{API}/models/{model}:generateContent", key, body)
    for cand in data.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            inline = part.get("inlineData") or part.get("inline_data")
            if inline:
                return base64.b64decode(inline["data"]), inline.get("mimeType", "image/png")
    raise RuntimeError("pas d'image dans la réponse : " + json.dumps(data)[:500])


def main():
    name, key = api_key()
    log = [f"# Journal de génération ({time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())})", ""]
    if not key:
        log.append("Aucune clé trouvée (GEMINI_API_KEY, GOOGLE_API_KEY, GEMINI_KEY, GEMINI).")
        OUT.mkdir(parents=True, exist_ok=True)
        LOG.write_text("\n".join(log) + "\n", encoding="utf-8")
        print(log[-1])
        return 0
    log.append(f"Clé lue dans `{name}`.")
    log.append("Modèles image disponibles : " + ", ".join(image_models(key)))
    log.append("")

    cfg = json.loads(JOBS.read_text(encoding="utf-8"))
    style = cfg["style"]
    failures = 0
    for job in cfg["jobs"]:
        for model in job.get("models", cfg["models"]):
            target = OUT / job["folder"] / f"{job['id']}--{model}.png"
            if any(target.with_suffix(ext).exists() for ext in (".png", ".jpg", ".jpeg", ".webp")):
                continue
            prompt = job["prompt"] if job.get("no_style") else cfg[job.get("style_key", "style")] + "\n" + job["prompt"]
            try:
                img, mime = generate(key, model, prompt, job.get("aspect", "1:1"), job.get("refs", []), job.get("size"))
                if "png" not in mime:
                    target = target.with_suffix("." + mime.split("/")[-1].replace("jpeg", "jpg"))
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(img)
                log.append(f"- OK `{target.relative_to(ROOT)}`")
            except urllib.error.HTTPError as e:
                failures += 1
                log.append(f"- ÉCHEC {job['id']} / {model} : HTTP {e.code} {e.read().decode()[:400]}")
            except Exception as e:  # noqa: BLE001
                failures += 1
                log.append(f"- ÉCHEC {job['id']} / {model} : {e}")
    OUT.mkdir(parents=True, exist_ok=True)
    LOG.write_text("\n".join(log) + "\n", encoding="utf-8")
    print("\n".join(log))
    return 0 if failures == 0 else 0  # on publie quand même le journal


if __name__ == "__main__":
    sys.exit(main())
