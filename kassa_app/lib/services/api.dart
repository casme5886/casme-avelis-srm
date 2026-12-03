import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Merko serveri bilan aloqa. Sessiya brauzerdagidek cookie orqali saqlanadi.
class Api {
  Api._();
  static final Api I = Api._();

  static const base = 'https://app.merko.uz';
  final Map<String, String> _jar = {};
  SharedPreferences? _prefs;

  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    final raw = _prefs!.getString('cookies');
    if (raw != null) {
      try {
        _jar.addAll(Map<String, String>.from(jsonDecode(raw) as Map));
      } catch (_) {}
    }
  }

  bool get hasSession => _jar.isNotEmpty;

  Map<String, String> get cookies => Map.of(_jar);

  /// Ilova ichidagi sayt sessiyani yangilaganda — kassa ham shu sessiyani oladi.
  Future<void> replaceAuthCookies(Map<String, String> sb) async {
    final before = jsonEncode(_jar);
    _jar.removeWhere((k, _) => k.startsWith('sb-'));
    _jar.addAll(sb);
    final after = jsonEncode(_jar);
    if (after != before) await _prefs?.setString('cookies', after);
  }

  Future<void> clearSession() async {
    _jar.clear();
    await _prefs?.remove('cookies');
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Merko-App': 'kassa',
        if (_jar.isNotEmpty) 'Cookie': _jar.entries.map((e) => '${e.key}=${e.value}').join('; '),
      };

  void _absorb(http.Response r) {
    final raw = r.headers['set-cookie'];
    if (raw == null || raw.isEmpty) return;
    // Bir nechta Set-Cookie vergul bilan qo'shilib keladi; Expires ichidagi vergulni ajratmaymiz.
    final parts = raw.split(RegExp(r',(?=\s*[A-Za-z0-9_.\-]+=)'));
    var changed = false;
    for (final p in parts) {
      final seg = p.split(';');
      final kv = seg.first.trim();
      final i = kv.indexOf('=');
      if (i <= 0) continue;
      final name = kv.substring(0, i).trim();
      final value = kv.substring(i + 1).trim();
      final lower = p.toLowerCase();
      final expired = value.isEmpty || lower.contains('max-age=0') || lower.contains('expires=thu, 01 jan 1970');
      if (expired) {
        if (_jar.remove(name) != null) changed = true;
      } else {
        _jar[name] = value;
        changed = true;
      }
    }
    if (changed) _prefs?.setString('cookies', jsonEncode(_jar));
  }

  dynamic _parse(http.Response r) {
    _absorb(r);
    Map<String, dynamic>? j;
    try {
      j = jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
    } catch (_) {}
    if (r.statusCode == 401) throw ApiError('Sessiya tugagan — qayta kiring', auth: true);
    if (j == null) throw ApiError('Server javobi noto\'g\'ri (${r.statusCode})');
    if (j['ok'] != true) throw ApiError((j['error'] ?? 'Xatolik').toString(), auth: r.statusCode == 401);
    return j['data'];
  }

  Future<dynamic> get(String path, {Duration timeout = const Duration(seconds: 25)}) async {
    final r = await http.get(Uri.parse('$base$path'), headers: _headers()).timeout(timeout);
    return _parse(r);
  }

  Future<dynamic> post(String path, Map<String, dynamic> body, {Duration timeout = const Duration(seconds: 25)}) async {
    final r = await http.post(Uri.parse('$base$path'), headers: _headers(), body: jsonEncode(body)).timeout(timeout);
    return _parse(r);
  }
}

class ApiError implements Exception {
  final String message;
  final bool auth;
  ApiError(this.message, {this.auth = false});
  @override
  String toString() => message;
}
