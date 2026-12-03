"""`flutter create` yaratgan windows/ papkasini moslaydi: oyna nomi va o'lchami."""
import pathlib, re
p = pathlib.Path(__file__).resolve().parent.parent / 'windows/runner/main.cpp'
s = p.read_text()
s = re.sub(r'L"merko_kassa"', 'L"Merko Kassa"', s)
s = re.sub(r'Win32Window::Size size\(\d+, \d+\);', 'Win32Window::Size size(1280, 800);', s)
p.write_text(s)
rc = p.parent / 'Runner.rc'
if rc.exists():
    t = rc.read_text()
    t = t.replace('"merko_kassa"', '"Merko Kassa"').replace('"merko_kassa.exe"', '"merko_kassa.exe"')
    t = re.sub(r'VALUE "CompanyName", "[^"]*"', 'VALUE "CompanyName", "Merko"', t)
    t = re.sub(r'VALUE "ProductName", "[^"]*"', 'VALUE "ProductName", "Merko Kassa"', t)
    t = re.sub(r'VALUE "FileDescription", "[^"]*"', 'VALUE "FileDescription", "Merko Kassa"', t)
    rc.write_text(t)
print('windows patched')
