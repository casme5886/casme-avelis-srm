import 'dart:convert';
import 'dart:io';

import 'package:path_provider/path_provider.dart';

/// Telefondagi fayllar: katalog, mijozlar, sotuvlar (internetsiz ishlash uchun).
class LocalStore {
  LocalStore._();
  static final LocalStore I = LocalStore._();

  Directory? _dir;

  Future<File> _file(String name) async {
    _dir ??= await getApplicationDocumentsDirectory();
    return File('${_dir!.path}/$name');
  }

  Future<dynamic> read(String name) async {
    try {
      final f = await _file(name);
      if (!await f.exists()) return null;
      return jsonDecode(await f.readAsString());
    } catch (_) {
      return null;
    }
  }

  Future<void> write(String name, Object data) async {
    final f = await _file(name);
    final tmp = File('${f.path}.tmp');
    await tmp.writeAsString(jsonEncode(data), flush: true);
    await tmp.rename(f.path);
  }

  Future<void> remove(String name) async {
    try {
      final f = await _file(name);
      if (await f.exists()) await f.delete();
    } catch (_) {}
  }
}
