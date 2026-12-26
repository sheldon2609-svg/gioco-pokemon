"""Verifica il manuale Word prima della consegna di PokéNexus."""
from pathlib import Path
import sys
import zipfile
import xml.etree.ElementTree as ET

if len(sys.argv) != 2:
    raise SystemExit("Specificare la versione da pubblicare")
version = sys.argv[1]
file = Path(__file__).with_name("PokeNexus_Manuale_Operativo.docx")
with zipfile.ZipFile(file) as doc:
    if doc.testzip():
        raise SystemExit("DOCX danneggiato")
    body = ET.fromstring(doc.read("word/document.xml"))
    header = ET.fromstring(doc.read("docProps/core.xml"))
    title = header.findtext("{http://purl.org/dc/elements/1.1/}title", "")
    if not title.startswith(f"PokéNexus {version} ") or f"Edizione {version} " not in "".join(body.itertext()):
        raise SystemExit(f"Aggiornare il manuale per la versione {version}")
    if b"chatgpt.com/" in doc.read("word/_rels/document.xml.rels"):
        raise SystemExit("Rimuovere i collegamenti privati dal manuale")
print(f"Manuale PokéNexus {version} verificato")
