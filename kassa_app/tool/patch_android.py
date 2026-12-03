"""`flutter create` yaratgan android/ papkasini Merko Kassa uchun moslaydi (CI'da ishlaydi)."""
import re
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent / 'android'

# 1) Ruxsatlar va ilova nomi
m = root / 'app/src/main/AndroidManifest.xml'
s = m.read_text()
perms = """
    <uses-permission android:name="android.permission.INTERNET"/>
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
    <uses-permission android:name="android.permission.CAMERA"/>
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30"/>
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30"/>
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT"/>
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN"/>
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
"""
if 'BLUETOOTH_CONNECT' not in s:
    s = re.sub(r'(<manifest[^>]*>)', r'\1' + perms, s, count=1)
s = re.sub(r'android:label="[^"]*"', 'android:label="Merko"', s, count=1)
# Tashqi havolalar (telefon, Telegram, xarita) — url_launcher uchun
queries = '''
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="https"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="tel"/></intent>
        <intent><action android:name="android.intent.action.VIEW"/><data android:scheme="geo"/></intent>
        <intent><action android:name="android.intent.action.DIAL"/></intent>
'''
if '<queries>' in s:
    s = s.replace('<queries>', '<queries>' + queries, 1)
else:
    s = s.replace('</manifest>', '    <queries>' + queries + '    </queries>\n</manifest>', 1)
m.write_text(s)

# 2) Eski plaginlarda namespace bo'lmasa (AGP 8 talabi) — avtomatik qo'yiladi.
for name in ('build.gradle', 'build.gradle.kts'):
    b = root / name
    if not b.exists():
        continue
    t = b.read_text()
    if 'merko-namespace-fix' in t:
        continue
    if name.endswith('.kts'):
        fix = """
// merko-namespace-fix
subprojects {
    afterEvaluate {
        val ext = extensions.findByName("android")
        if (ext is com.android.build.gradle.BaseExtension && ext.namespace == null) {
            ext.namespace = group.toString()
        }
    }
}
"""
    else:
        fix = """
// merko-namespace-fix
subprojects {
    afterEvaluate { project ->
        if (project.hasProperty('android') && project.android.namespace == null) {
            project.android.namespace = project.group
        }
    }
}
"""
    i = t.find('subprojects')
    t = t[:i] + fix + '\n' + t[i:] if i >= 0 else t + fix
    b.write_text(t)

print('android patched')
