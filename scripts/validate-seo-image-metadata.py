#!/usr/bin/env python3
"""Regression checks for BL3OS ImageObject rights + canonical SEO invariants."""
from __future__ import annotations
import json, re, sys
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parents[1]
LICENSE = "https://bl3os.com/image-rights/"
ACQUIRE = "https://bl3os.com/contact/"
NOTICE = "© BL3OS / محمد ناهض صالح بن بلعوس العتيبي. All rights reserved."
errors = []
warnings = []

def load_ld(path: Path):
    text = path.read_text(encoding="utf-8")
    if path.suffix == ".json":
        return [json.loads(text)], text
    out = []
    for raw in re.findall(r'<script type="application/ld\+json"[^>]*>(.*?)</script>', text, re.S):
        try:
            out.append(json.loads(raw))
        except Exception as e:
            errors.append(f"JSON-LD parse fail {path}: {e}")
    return out, text

def walk(o, fn):
    if isinstance(o, dict):
        fn(o)
        for v in o.values():
            walk(v, fn)
    elif isinstance(o, list):
        for v in o:
            walk(v, fn)

img_ok = 0
for path in list(ROOT.rglob("*.html")) + [ROOT / "entity.json"]:
    if ".git" in path.parts or "scripts" in path.parts:
        continue
    blobs, text = load_ld(path)
    cans = re.findall(r'rel=["\']canonical["\']', text)
    if path.suffix == ".html" and len(cans) != 1 and path.name != "404.html":
        # some pages may omit? require exactly one for index pages
        if "index.html" in path.name and len(cans) != 1:
            errors.append(f"canonical count {len(cans)} in {path}")
    for b in blobs:
        def check(o):
            global img_ok
            t = o.get("@type")
            types = [t] if isinstance(t, str) else (t or [])
            if "ImageObject" not in types:
                return
            for k, expected in (
                ("license", LICENSE),
                ("acquireLicensePage", ACQUIRE),
                ("copyrightNotice", NOTICE),
            ):
                if o.get(k) != expected:
                    errors.append(f"{path}: ImageObject.{k}={o.get(k)!r}")
            ch = o.get("copyrightHolder")
            if not isinstance(ch, dict) or ch.get("@id") != "https://bl3os.com/#person":
                errors.append(f"{path}: missing/invalid copyrightHolder")
            if not o.get("contentUrl") and not o.get("url"):
                errors.append(f"{path}: ImageObject missing url/contentUrl")
            img_ok += 1
        walk(b, check)

# Required pages exist
for rel in [
    "image-rights/index.html",
    "en/image-rights/index.html",
    "saad-bin-balous/index.html",
    "media-opt/portrait-640.webp",
    "4cb5f0607c6744a7b143bff65a39a2f9.txt",
    "cafc696604a94429860074bbb949f121.txt",
]:
    if not (ROOT / rel).exists():
        errors.append(f"missing required path: {rel}")

# IndexNow key integrity
for f in ["4cb5f0607c6744a7b143bff65a39a2f9.txt", "cafc696604a94429860074bbb949f121.txt"]:
    stem = f[:-4]
    if (ROOT / f).read_text(encoding="utf-8").strip() != stem:
        errors.append(f"IndexNow key mismatch: {f}")

# Sitemap includes image-rights and saad
sp = (ROOT / "sitemap-pages.xml").read_text(encoding="utf-8")
for url in [
    "https://bl3os.com/image-rights/",
    "https://bl3os.com/en/image-rights/",
    "https://bl3os.com/saad-bin-balous/",
]:
    if url not in sp:
        errors.append(f"sitemap-pages missing {url}")

si = (ROOT / "sitemap-images.xml").read_text(encoding="utf-8")
if "https://bl3os.com/media-opt/portrait-640.webp" not in si:
    errors.append("sitemap-images missing portrait-640.webp")
if LICENSE not in si:
    errors.append("sitemap-images missing image:license")

# Arabic/English name consistency spot-check on entity.json
entity = json.loads((ROOT / "entity.json").read_text(encoding="utf-8"))
if entity.get("name") != "محمد ناهض صالح بن بلعوس العتيبي":
    errors.append("entity.json Arabic name mismatch")
if "Mohammed Nahed Saleh Bin Balous Al-Otaibi" not in entity.get("alternateName", []):
    errors.append("entity.json English name missing")
img = entity.get("image") or {}
if img.get("license") != LICENSE:
    errors.append("entity.json image.license mismatch")

print(f"ImageObjects verified: {img_ok}")
if warnings:
    print("WARNINGS:")
    for w in warnings:
        print(" -", w)
if errors:
    print("FAIL:")
    for e in errors:
        print(" -", e)
    sys.exit(1)
print("PASS")
