import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../services/api.dart';
import '../services/app_state.dart';
import 'common.dart';
import 'kassa_flow.dart';

/// Ilovaning asosiy ekrani — Merko saytining o'zi (saytdagi hamma bo'limlar).
/// Saytda "Kassa" (/pos) bosilsa — internetsiz ishlaydigan ilova kassasi ochiladi.
class WebHome extends StatefulWidget {
  const WebHome({super.key});

  @override
  State<WebHome> createState() => _WebHomeState();
}

class _WebHomeState extends State<WebHome> {
  static final _host = Uri.parse(Api.base).host;
  late final WebViewController _c;
  final _cookies = WebViewCookieManager();
  int _progress = 0;
  bool _failed = false;
  bool _kassaOpen = false;

  static const _hook = r'''
(function(){
  if (window.__merkoHook) return; window.__merkoHook = 1;
  function isPos(u){ try { var p = new URL(u, location.href).pathname; return p === '/pos' || p.indexOf('/pos/') === 0; } catch(e) { return false; } }
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a && isPos(a.getAttribute('href'))) { e.preventDefault(); e.stopPropagation(); MerkoApp.postMessage('pos'); }
  }, true);
  var ps = history.pushState;
  history.pushState = function(s, t, u){ if (u && isPos(String(u))) { MerkoApp.postMessage('pos'); return; } return ps.apply(this, arguments); };
})();
''';

  @override
  void initState() {
    super.initState();
    _c = WebViewController(onPermissionRequest: _onPermission)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.white)
      ..addJavaScriptChannel('MerkoApp', onMessageReceived: (m) {
        if (m.message == 'pos') _openKassa();
      })
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (p) => mounted ? setState(() => _progress = p) : null,
        onPageStarted: (_) {
          if (_failed && mounted) setState(() => _failed = false);
        },
        onPageFinished: (url) async {
          await _c.runJavaScript(_hook).catchError((_) {});
          await _pullCookies();
          _checkUrl(url);
        },
        onUrlChange: (ch) => _checkUrl(ch.url),
        onWebResourceError: (e) {
          if (e.isForMainFrame == true && mounted) setState(() => _failed = true);
        },
        onNavigationRequest: (req) {
          final uri = Uri.tryParse(req.url);
          if (uri == null) return NavigationDecision.prevent;
          if (!req.isMainFrame) return NavigationDecision.navigate;
          if ((uri.scheme == 'https' || uri.scheme == 'http') && uri.host == _host) {
            if (uri.path == '/pos' || uri.path.startsWith('/pos/')) {
              _openKassa();
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          }
          // Telefon, Telegram, xarita, to'lov sahifalari va h.k. — tashqi ilovada.
          launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);
          return NavigationDecision.prevent;
        },
      ));
    _setupAndroid();
    _start();
  }

  void _setupAndroid() {
    final p = _c.platform;
    if (p is! AndroidWebViewController) return;
    // Fayl tanlash (mahsulot rasmi, Excel import va h.k.)
    p.setOnShowFileSelector((params) async {
      final images = params.acceptTypes.isNotEmpty && params.acceptTypes.every((t) => t.startsWith('image/'));
      final r = await FilePicker.platform.pickFiles(
        allowMultiple: params.mode == FileSelectorMode.openMultiple,
        type: images ? FileType.image : FileType.any,
      );
      if (r == null) return [];
      return [for (final f in r.files) if (f.path != null) Uri.file(f.path!).toString()];
    });
    p.setMediaPlaybackRequiresUserGesture(false);
  }

  /// Saytdagi kamera skaneri uchun ruxsat.
  Future<void> _onPermission(WebViewPermissionRequest req) async {
    if (req.types.contains(WebViewPermissionResourceType.camera)) {
      final st = await Permission.camera.request();
      if (!st.isGranted) {
        await req.deny();
        return;
      }
    }
    await req.grant();
  }

  Future<void> _pushCookies() async {
    for (final e in Api.I.cookies.entries) {
      await _cookies.setCookie(WebViewCookie(name: e.key, value: e.value, domain: _host));
    }
  }

  /// Sayt sessiyani yangilasa — ilova kassasi ham o'sha yangi sessiyadan foydalanadi.
  Future<void> _pullCookies() async {
    try {
      final raw = await _c.runJavaScriptReturningResult('document.cookie');
      var s = raw is String ? raw : raw.toString();
      if (s.startsWith('"')) s = jsonDecode(s) as String;
      final map = <String, String>{};
      for (final part in s.split(';')) {
        final i = part.indexOf('=');
        if (i <= 0) continue;
        final k = part.substring(0, i).trim();
        if (k.startsWith('sb-')) map[k] = part.substring(i + 1).trim();
      }
      if (map.keys.any((k) => k.contains('auth-token'))) await Api.I.replaceAuthCookies(map);
    } catch (_) {}
  }

  void _checkUrl(String? url) {
    final u = Uri.tryParse(url ?? '');
    if (u == null || u.host != _host) return;
    if (u.path == '/login' || u.path.startsWith('/login/') || u.path == '/kirish') {
      // Saytdan chiqildi yoki sessiya tugadi — ilovadan ham chiqamiz.
      _cookies.clearCookies();
      AppState.I.logout();
    }
  }

  Future<void> _start() async {
    await _pushCookies();
    await _c.loadRequest(Uri.parse('${Api.base}/dashboard'));
  }

  Future<void> _openKassa() async {
    if (_kassaOpen || !mounted) return;
    _kassaOpen = true;
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const KassaFlow()));
    _kassaOpen = false;
    if (!mounted || !AppState.I.loggedIn) return;
    await _pushCookies();
    if (_failed) _c.reload();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      // ignore: deprecated_member_use
      onPopInvoked: (didPop) async {
        if (didPop) return;
        if (await _c.canGoBack()) {
          await _c.goBack();
        } else {
          await SystemNavigator.pop();
        }
      },
      child: Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          bottom: false,
          child: Stack(children: [
            WebViewWidget(controller: _c),
            if (_progress < 100 && !_failed)
              Positioned(top: 0, left: 0, right: 0, child: LinearProgressIndicator(value: _progress / 100, minHeight: 2.5)),
            if (_failed) _offline(),
          ]),
        ),
      ),
    );
  }

  Widget _offline() {
    return Positioned.fill(
      child: ColoredBox(
        color: const Color(0xFFF2F2F7),
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.wifi_off_rounded, size: 56, color: kGray),
              const SizedBox(height: 16),
              const Text('Internet yo\'q', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              const Text(
                'Boshqa bo\'limlar internet qaytganda ochiladi. Kassa esa internetsiz ham ishlaydi — sotuvlar keyin o\'zi yuboriladi.',
                textAlign: TextAlign.center,
                style: TextStyle(color: kGray, fontSize: 15),
              ),
              const SizedBox(height: 24),
              FilledButton.icon(onPressed: _openKassa, icon: const Icon(Icons.point_of_sale), label: const Text('Kassani ochish')),
              const SizedBox(height: 10),
              TextButton(onPressed: () => _c.reload(), child: const Text('Qayta urinish')),
            ]),
          ),
        ),
      ),
    );
  }
}
