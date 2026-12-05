"""Genera assets-data.js con todas las imágenes de assets/ incrustadas (data URLs).

Por qué: si abres index.html con doble clic (file://), el navegador bloquea leer
los píxeles de imágenes sueltas y el GIF final no se podría generar. Con las
imágenes incrustadas funciona igual en file:// que publicado en un servidor.

Uso (desde la carpeta del proyecto):  python tools/build_assets.py
Vuelve a correrlo cada vez que agregues o cambies una imagen en assets/.
"""
import base64, json, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
mime = {'.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg'}
data = {}
for f in sorted((root / 'assets').rglob('*')):
    if f.suffix.lower() in mime:
        key = f.relative_to(root / 'assets').with_suffix('').as_posix()
        data[key] = f'data:{mime[f.suffix.lower()]};base64,' + base64.b64encode(f.read_bytes()).decode()
out = root / 'assets-data.js'
out.write_text('// Archivo generado por tools/build_assets.py. No lo edites a mano.\nwindow.ASSET_DATA = '
               + json.dumps(data, indent=0) + ';\n', encoding='utf-8')
print(f'{len(data)} imágenes -> {out.name} ({out.stat().st_size // 1024} KB)')
