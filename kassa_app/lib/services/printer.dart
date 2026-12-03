import 'dart:io' show Platform;

import 'package:esc_pos_utils_plus/esc_pos_utils_plus.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:print_bluetooth_thermal/print_bluetooth_thermal.dart';

import '../models.dart';
import 'app_state.dart';
import 'win_print.dart';

class PrinterDevice {
  final String name;
  final String mac;
  const PrinterDevice(this.name, this.mac);
}

/// Bluetooth ESC/POS chek printeri (58 va 80 mm).
class ReceiptPrinter {
  ReceiptPrinter._();
  static final ReceiptPrinter I = ReceiptPrinter._();

  bool get isWindows => Platform.isWindows;

  Future<void> ensurePermissions() async {
    if (!Platform.isAndroid) return;
    await [Permission.bluetoothConnect, Permission.bluetoothScan, Permission.location].request();
  }

  Future<List<PrinterDevice>> paired() async {
    // Windows: o'rnatilgan printerlar (USB/Bluetooth/tarmoq) — "mac" o'rnida printer nomi.
    if (isWindows) return windowsPrinters().map((n) => PrinterDevice(n, n)).toList();
    await ensurePermissions();
    final list = await PrintBluetoothThermal.pairedBluetooths;
    return list.map((b) => PrinterDevice(b.name, b.macAdress)).toList();
  }

  Future<bool> _connect(String mac) async {
    final on = await PrintBluetoothThermal.bluetoothEnabled;
    if (!on) throw Exception('Bluetooth o\'chiq — yoqing');
    if (await PrintBluetoothThermal.connectionStatus) return true;
    return PrintBluetoothThermal.connect(macPrinterAddress: mac);
  }

  Future<void> printBytes(List<int> bytes) async {
    final mac = AppState.I.printerMac;
    if (mac == null) throw Exception('Printer tanlanmagan (Sozlamalar → Printer)');
    if (isWindows) {
      windowsPrintRaw(mac, bytes);
      return;
    }
    await ensurePermissions();
    if (!await _connect(mac)) throw Exception('Printerga ulanib bo\'lmadi');
    final ok = await PrintBluetoothThermal.writeBytes(bytes);
    if (!ok) throw Exception('Chop etishda xato');
  }

  Future<Generator> _gen() async {
    final profile = await CapabilityProfile.load();
    return Generator(AppState.I.paper == 80 ? PaperSize.mm80 : PaperSize.mm58, profile);
  }

  int get _cols => AppState.I.paper == 80 ? 48 : 32;

  Future<void> printTest() async {
    final g = await _gen();
    var b = <int>[];
    b += g.reset();
    b += g.text('Merko Kassa', styles: const PosStyles(align: PosAlign.center, bold: true, height: PosTextSize.size2, width: PosTextSize.size2));
    b += g.text('Printer ishlayapti', styles: const PosStyles(align: PosAlign.center));
    b += g.text('${AppState.I.paper} mm', styles: const PosStyles(align: PosAlign.center));
    b += g.feed(3);
    b += g.cut();
    await printBytes(b);
  }

  Future<void> printSale(Sale s) async {
    final st = AppState.I;
    final r = st.receipt;
    final g = await _gen();
    var b = <int>[];
    b += g.reset();
    if ((r.name ?? '').isNotEmpty) {
      b += g.text(_t(r.name!), styles: const PosStyles(align: PosAlign.center, bold: true, height: PosTextSize.size2, width: PosTextSize.size2));
    }
    for (final line in [r.legal, r.address, r.phone, if ((r.taxId ?? '').isNotEmpty) 'STIR: ${r.taxId}']) {
      if ((line ?? '').isNotEmpty) b += g.text(_t(line!), styles: const PosStyles(align: PosAlign.center));
    }
    b += g.hr();
    final dt = DateTime.tryParse(s.createdAt) ?? DateTime.now();
    b += _pair(g, 'Chek', s.orderNumber != null ? '#${s.orderNumber}' : 'Oflayn ${s.clientId.substring(0, 6).toUpperCase()}');
    b += _pair(g, 'Sana', '${_two(dt.day)}.${_two(dt.month)}.${dt.year} ${_two(dt.hour)}:${_two(dt.minute)}');
    b += _pair(g, 'Kassir', _t(st.userName));
    if (st.till != null) b += _pair(g, 'Kassa', _t(st.till!.name));
    if (s.customerName != null) b += _pair(g, 'Mijoz', _t(s.customerName!));
    b += g.hr();

    double sub = 0;
    for (final it in s.items) {
      final q = (it['quantity'] as num).toDouble();
      final p = (it['price'] as num).toDouble();
      sub += q * p;
      b += g.text(_t(it['name'] as String));
      b += _pair(g, '  ${qtyStr(q)} x ${money(p)}', money(q * p));
    }
    b += g.hr();
    if (s.discount > 0 || s.bonusUsed > 0) b += _pair(g, 'Jami', money(sub));
    if (s.discount > 0) b += _pair(g, 'Chegirma', '-${money(s.discount)}');
    if (s.bonusUsed > 0) b += _pair(g, 'Bonus', '-${money(s.bonusUsed)}');
    b += g.row([
      PosColumn(text: 'TO\'LOV', width: 5, styles: const PosStyles(bold: true, height: PosTextSize.size2)),
      PosColumn(text: "${money(s.total)} so'm", width: 7, styles: const PosStyles(bold: true, align: PosAlign.right, height: PosTextSize.size2)),
    ]);
    for (final p in s.payments) {
      b += _pair(g, _t((p['name'] ?? p['payment_type']).toString()), money((p['amount'] as num).toDouble()));
    }
    b += g.hr();
    if ((r.qr ?? '').isNotEmpty) {
      b += g.qrcode(r.qr!);
    }
    if ((r.footer ?? '').isNotEmpty) b += g.text(_t(r.footer!), styles: const PosStyles(align: PosAlign.center));
    b += g.text('Xaridingiz uchun rahmat!', styles: const PosStyles(align: PosAlign.center, bold: true));
    b += g.feed(3);
    b += g.cut();
    await printBytes(b);
  }

  List<int> _pair(Generator g, String left, String right) {
    final w = _cols;
    var l = left;
    if (l.length + right.length + 1 > w) l = l.substring(0, (w - right.length - 2).clamp(1, l.length));
    final pad = w - l.length - right.length;
    return g.text('$l${' ' * (pad < 1 ? 1 : pad)}$right');
  }

  String _two(int n) => n.toString().padLeft(2, '0');

  /// Printerlar kirill/maxsus belgilarni chiqara olmaydi — lotinchaga o'giramiz.
  String _t(String s) {
    const map = {
      'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'y',
      'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f',
      'х': 'x', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
      'ў': "o'", 'қ': 'q', 'ғ': "g'", 'ҳ': 'h',
      '‘': "'", '’': "'", 'ʻ': "'", 'ʼ': "'", '`': "'", '«': '"', '»': '"', '—': '-', '–': '-', '№': 'N',
    };
    final out = StringBuffer();
    for (final ch in s.split('')) {
      final low = ch.toLowerCase();
      final m = map[low];
      if (m != null) {
        out.write(ch != low && m.isNotEmpty ? m[0].toUpperCase() + m.substring(1) : m);
      } else if (ch.codeUnitAt(0) < 128) {
        out.write(ch);
      } else {
        out.write('?');
      }
    }
    return out.toString();
  }
}
