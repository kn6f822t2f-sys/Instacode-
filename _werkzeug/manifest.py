# Erzeugt manifest.json: {"/pfad": "sha256", ...} für alle auszuliefernden Dateien dieses Zweigs.
import hashlib, json, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = {}
for d, dirs, files in os.walk(root):
    dirs[:] = sorted(x for x in dirs if not x.startswith(('.', '_')))
    for f in sorted(files):
        rel = '/' + os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/')
        if rel in ('/README.md', '/manifest.json') or f.startswith(('.', '_')): continue
        if not re.fullmatch(r'/[\w./-]+', rel) or '..' in rel: raise SystemExit('Unzulässiger Dateiname: ' + rel)
        out[rel] = hashlib.sha256(open(os.path.join(d, f), 'rb').read()).hexdigest()
json.dump(out, open(os.path.join(root, 'manifest.json'), 'w'), indent=1, sort_keys=True)
print(len(out), 'Dateien im Manifest')
