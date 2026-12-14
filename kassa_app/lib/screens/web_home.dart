import 'dart:async';
import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../services/api.dart';
import 'common.dart';

/// Ilovaning asosiy ekrani — Merko saytining o'zi (kirish, kassa va hamma bo'limlar),
/// telefondagi saytdagidek. Internet yo'q bo'lsa — ekran yopiladi (sotuv qilinmaydi), internet qaytsa o'zi davom etadi.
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
  bool _noNet = false;
  StreamSubscription<List<ConnectivityResult>>? _net;

  @override
  void initState() {
    super.initState();
    _c = WebViewController(onPermissionRequest: _onPermission)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFF2F2F7))
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (p) => mounted ? setState(() => _progress = p) : null,
        onPageStarted: (_) {
          if (_failed && mounted) setState(() => _failed = false);
        },
        onPageFinished: (url) async {
          await _pullCookies();
        },
        onWebResourceError: (e) {
          if (e.isForMainFrame == true && mounted) setState(() => _failed = true);
        },
        onNavigationRequest: (req) {
          final uri = Uri.tryParse(req.url);
          if (uri == null) return NavigationDecision.prevent;
          if (!req.isMainFrame) return NavigationDecision.navigate;
          if ((uri.scheme == 'https' || uri.scheme == 'http') && uri.host == _host) return NavigationDecision.navigate;
          // Telefon, Telegram, xarita, to'lov sahifalari va h.k. — tashqi ilovada.
          launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);
          return NavigationDecision.prevent;
        },
      ));
    _setupAndroid();
    _start();
    // Internet uzilsa — ekranni yopamiz (sotuv internetsiz qilinmasin); qaytsa — davom etamiz.
    _net = Connectivity().onConnectivityChanged.listen((r) {
      final off = r.isEmpty || r.every((x) => x == ConnectivityResult.none);
      if (!mounted || off == _noNet) return;
      setState(() => _noNet = off);
      if (!off && _failed) _c.reload();
    });
    Connectivity().checkConnectivity().then((r) {
      final off = r.isEmpty || r.every((x) => x == ConnectivityResult.none);
      if (mounted && off) setState(() => _noNet = true);
    });
  }

  @override
  void dispose() {
    _net?.cancel();
    super.dispose();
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

  Future<void> _start() async {
    await _pushCookies();
    await _c.loadRequest(Uri.parse('${Api.base}/dashboard'));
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
        backgroundColor: const Color(0xFFF2F2F7),
        body: SafeArea(
          child: Stack(children: [
            WebViewWidget(controller: _c),
            if (_progress < 100 && !_failed && !_noNet)
              Positioned(top: 0, left: 0, right: 0, child: LinearProgressIndicator(value: _progress / 100, minHeight: 2, backgroundColor: Colors.transparent)),
            if (_failed || _noNet) _offline(),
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
              Container(
                width: 88,
                height: 88,
                decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                child: const Icon(Icons.wifi_off_rounded, size: 42, color: kAccent),
              ),
              const SizedBox(height: 20),
              const Text('Internetga ulaning', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Color(0xFF14142B))),
              const SizedBox(height: 8),
              const Text(
                'Internet ishlamayapti. Wi‑Fi yoki mobil internetni yoqing — ulanishi bilan ilova o\'zi davom etadi.',
                textAlign: TextAlign.center,
                style: TextStyle(color: kGray, fontSize: 15, height: 1.4),
              ),
              const SizedBox(height: 24),
              FilledButton(
                onPressed: () {
                  setState(() => _failed = false);
                  _c.reload();
                },
                child: const Text('Qayta urinish'),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
