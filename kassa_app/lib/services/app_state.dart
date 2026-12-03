import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../models.dart';
import 'api.dart';
import 'store.dart';

class Till {
  final String id;
  final String name;
  final String? branch;
  const Till(this.id, this.name, this.branch);
}

class ReceiptInfo {
  final String? name, address, phone, taxId, legal, qr, footer;
  const ReceiptInfo({this.name, this.address, this.phone, this.taxId, this.legal, this.qr, this.footer});
  factory ReceiptInfo.fromJson(Map<String, dynamic>? j) => ReceiptInfo(
        name: j?['name'] as String?,
        address: j?['address'] as String?,
        phone: j?['phone'] as String?,
        taxId: j?['taxId'] as String?,
        legal: j?['legal'] as String?,
        qr: j?['qr'] as String?,
        footer: j?['footer'] as String?,
      );
}

/// Ilovaning butun holati: sessiya, kassa, smena, katalog, sotuvlar navbati.
class AppState extends ChangeNotifier {
  AppState._();
  static final AppState I = AppState._();

  late SharedPreferences prefs;
  bool ready = false;
  bool loggedIn = false;
  bool online = true;
  bool syncing = false;
  String? lastError;

  String userName = '';
  String role = '';
  String tenantName = '';
  List<Till> tills = [];
  Till? till;
  String? shiftId;
  double openingCash = 0;
  List<PayMethod> payments = const [PayMethod('naqd', 'Naqd'), PayMethod('karta', 'Karta')];
  ReceiptInfo receipt = const ReceiptInfo();
  List<Product> products = [];
  List<Customer> customers = [];
  List<Sale> sales = [];
  DateTime? catalogAt;

  // Printer sozlamalari
  String? printerMac;
  String? printerName;
  int paper = 58;
  bool autoPrint = true;

  StreamSubscription? _net;
  Timer? _timer;

  int get pending => sales.where((s) => s.status != 'synced').length;

  Future<void> init() async {
    prefs = await SharedPreferences.getInstance();
    await Api.I.init();
    printerMac = prefs.getString('printerMac');
    printerName = prefs.getString('printerName');
    paper = prefs.getInt('paper') ?? 58;
    autoPrint = prefs.getBool('autoPrint') ?? true;
    userName = prefs.getString('userName') ?? '';
    role = prefs.getString('role') ?? '';
    tenantName = prefs.getString('tenantName') ?? '';
    final tid = prefs.getString('tillId');
    final tname = prefs.getString('tillName');
    if (tid != null && tname != null) till = Till(tid, tname, prefs.getString('tillBranch'));
    shiftId = prefs.getString('shiftId');
    openingCash = prefs.getDouble('openingCash') ?? 0;
    final pm = prefs.getStringList('payments');
    if (pm != null && pm.isNotEmpty) {
      payments = pm.map((s) {
        final i = s.indexOf('|');
        return PayMethod(s.substring(0, i), s.substring(i + 1));
      }).toList();
    }
    receipt = ReceiptInfo(
      name: prefs.getString('r_name'),
      address: prefs.getString('r_address'),
      phone: prefs.getString('r_phone'),
      taxId: prefs.getString('r_tax'),
      legal: prefs.getString('r_legal'),
      qr: prefs.getString('r_qr'),
      footer: prefs.getString('r_footer'),
    );

    final cat = await LocalStore.I.read('catalog.json');
    if (cat is List) products = cat.map((e) => Product.fromJson(Map<String, dynamic>.from(e as Map))).toList();
    final cus = await LocalStore.I.read('customers.json');
    if (cus is List) customers = cus.map((e) => Customer.fromJson(Map<String, dynamic>.from(e as Map))).toList();
    final sl = await LocalStore.I.read('sales.json');
    if (sl is List) sales = sl.map((e) => Sale.fromJson(Map<String, dynamic>.from(e as Map))).toList();
    final at = prefs.getString('catalogAt');
    catalogAt = at != null ? DateTime.tryParse(at) : null;

    loggedIn = Api.I.hasSession && userName.isNotEmpty;
    ready = true;
    notifyListeners();

    // Internet qaytsa: avval oflayn sotuvlar yuboriladi, keyin qoldiqlar serverdan yangilanadi.
    _net = Connectivity().onConnectivityChanged.listen((_) {
      Future.delayed(const Duration(seconds: 3), autoRefresh);
    });
    var tick = 0;
    _timer = Timer.periodic(const Duration(minutes: 2), (_) {
      tick++;
      if (tick % 5 == 0) {
        autoRefresh(); // har 10 daqiqada qoldiqlar ham
      } else {
        syncNow(quiet: true);
      }
    });
    _life = AppLifecycleListener(onResume: autoRefresh);
    if (loggedIn) unawaited(refreshAll(quiet: true));
  }

  AppLifecycleListener? _life;
  DateTime? _lastAuto;

  /// Sotuvlarni yuborib, keyin katalog (qoldiq, narx) va mijozlarni serverdan yangilaydi.
  Future<void> autoRefresh() async {
    if (!loggedIn) return;
    final now = DateTime.now();
    if (_lastAuto != null && now.difference(_lastAuto!) < const Duration(seconds: 20)) return;
    _lastAuto = now;
    try {
      await syncNow(quiet: true);
      await loadCatalog();
      await loadCustomers();
      online = true;
      notifyListeners();
    } catch (_) {
      // Internet hali yo'q — keyingi safar.
    }
  }

  @override
  void dispose() {
    _life?.dispose();
    _net?.cancel();
    _timer?.cancel();
    super.dispose();
  }

  // ------------------------------------------------------------- kirish
  Future<void> login(String phone, String password) async {
    await Api.I.clearSession();
    final d = await Api.I.post('/api/kassa/login', {'phone': phone, 'password': password}) as Map;
    userName = (d['name'] ?? '') as String;
    role = (d['role'] ?? '') as String;
    await prefs.setString('userName', userName);
    await prefs.setString('role', role);
    loggedIn = true;
    online = true;
    notifyListeners();
    await refreshAll();
  }

  Future<void> logout() async {
    try {
      await Api.I.post('/api/kassa/logout', {});
    } catch (_) {}
    await Api.I.clearSession();
    for (final k in ['userName', 'role', 'tillId', 'tillName', 'tillBranch', 'shiftId']) {
      await prefs.remove(k);
    }
    loggedIn = false;
    till = null;
    shiftId = null;
    notifyListeners();
  }

  // ------------------------------------------------------------- yuklash
  Future<void> refreshAll({bool quiet = false}) async {
    try {
      await loadBootstrap();
      await Future.wait([loadCatalog(), loadCustomers()]);
      await syncNow(quiet: true);
      online = true;
      lastError = null;
    } on ApiError catch (e) {
      if (e.auth) await _sessionLost();
      lastError = e.message;
      if (!quiet) rethrow;
    } catch (e) {
      online = false;
      lastError = 'Internet yo\'q — oflayn rejim';
      if (!quiet) rethrow;
    } finally {
      notifyListeners();
    }
  }

  Future<void> _sessionLost() async {
    await Api.I.clearSession();
    loggedIn = false;
    notifyListeners();
  }

  Future<void> loadBootstrap() async {
    final q = till != null ? '?tillId=${till!.id}' : '';
    final d = Map<String, dynamic>.from(await Api.I.get('/api/kassa/bootstrap$q') as Map);
    final u = Map<String, dynamic>.from(d['user'] as Map);
    userName = (u['name'] ?? userName) as String;
    role = (u['role'] ?? role) as String;
    tenantName = ((d['tenant'] as Map?)?['name'] ?? '') as String;
    tills = ((d['tills'] as List?) ?? [])
        .map((e) => Till((e as Map)['id'] as String, e['name'] as String, e['branch'] as String?))
        .toList();
    final t = d['till'] as Map?;
    if (t != null) {
      await setTill(Till(t['id'] as String, t['name'] as String, t['branch'] as String?), reload: false);
    } else if (till != null && !tills.any((x) => x.id == till!.id)) {
      till = null;
      await prefs.remove('tillId');
    }
    final s = d['shift'] as Map?;
    shiftId = s?['id'] as String?;
    openingCash = ((s?['openingCash'] ?? 0) as num).toDouble();
    if (shiftId != null) {
      await prefs.setString('shiftId', shiftId!);
      await prefs.setDouble('openingCash', openingCash);
    } else {
      await prefs.remove('shiftId');
    }
    final pm = ((d['payments'] as List?) ?? []).map((e) => PayMethod((e as Map)['type'] as String, e['name'] as String)).toList();
    if (pm.isNotEmpty) {
      payments = pm;
      await prefs.setStringList('payments', pm.map((p) => '${p.type}|${p.name}').toList());
    }
    receipt = ReceiptInfo.fromJson(d['receipt'] as Map<String, dynamic>?);
    final r = receipt;
    Future<void> put(String k, String? v) => v == null ? prefs.remove(k) : prefs.setString(k, v);
    await put('r_name', r.name);
    await put('r_address', r.address);
    await put('r_phone', r.phone);
    await put('r_tax', r.taxId);
    await put('r_legal', r.legal);
    await put('r_qr', r.qr);
    await put('r_footer', r.footer);
    await prefs.setString('userName', userName);
    await prefs.setString('role', role);
    await prefs.setString('tenantName', tenantName);
  }

  Future<void> setTill(Till t, {bool reload = true}) async {
    till = t;
    await prefs.setString('tillId', t.id);
    await prefs.setString('tillName', t.name);
    if (t.branch != null) await prefs.setString('tillBranch', t.branch!);
    notifyListeners();
    if (reload) await refreshAll(quiet: true);
  }

  Future<void> clearTill() async {
    till = null;
    shiftId = null;
    await prefs.remove('tillId');
    await prefs.remove('shiftId');
    notifyListeners();
  }

  Future<void> loadCatalog() async {
    final q = till != null ? '?tillId=${till!.id}' : '';
    final d = await Api.I.get('/api/kassa/catalog$q', timeout: const Duration(seconds: 60)) as Map;
    products = ((d['products'] as List?) ?? []).map((e) => Product.fromJson(Map<String, dynamic>.from(e as Map))).toList();
    // Hali yuborilmagan sotuvlar qoldiqdan ayiriladi.
    for (final s in sales.where((x) => x.status != 'synced')) {
      for (final it in s.items) {
        final p = productById(it['product_id'] as String);
        if (p != null) p.stock -= (it['quantity'] as num).toDouble();
      }
    }
    catalogAt = DateTime.now();
    await prefs.setString('catalogAt', catalogAt!.toIso8601String());
    await LocalStore.I.write('catalog.json', products.map((p) => p.toJson()).toList());
  }

  Future<void> loadCustomers() async {
    final d = await Api.I.get('/api/kassa/customers', timeout: const Duration(seconds: 60)) as Map;
    customers = ((d['customers'] as List?) ?? []).map((e) => Customer.fromJson(Map<String, dynamic>.from(e as Map))).toList();
    await LocalStore.I.write('customers.json', customers.map((c) => c.toJson()).toList());
  }

  Product? productById(String id) {
    for (final p in products) {
      if (p.id == id) return p;
    }
    return null;
  }

  Product? productByCode(String code) {
    final c = code.trim();
    if (c.isEmpty) return null;
    for (final p in products) {
      if (p.barcode == c || p.sku == c) return p;
    }
    return null;
  }

  List<Product> searchProducts(String q) {
    final s = q.trim().toLowerCase();
    if (s.isEmpty) return products;
    final words = s.split(RegExp(r'\s+'));
    return products.where((p) => words.every((w) => p.search.contains(w))).toList();
  }

  List<Customer> searchCustomers(String q) {
    final s = q.trim().toLowerCase();
    if (s.isEmpty) return customers.take(50).toList();
    // Qisqartirib yozish: har bir so'z ism yoki telefonda uchrasa topiladi.
    final words = s.split(RegExp(r'\s+'));
    final digits = s.replaceAll(RegExp(r'\D'), '');
    return customers
        .where((c) => words.every((w) => c.search.contains(w)) || (digits.length >= 3 && c.search.contains(digits)))
        .take(50)
        .toList();
  }

  // ------------------------------------------------------------- smena
  Future<void> openShift(double cash) async {
    if (till == null) throw ApiError('Kassa tanlanmagan');
    final d = await Api.I.post('/api/kassa/shift', {'action': 'open', 'tillId': till!.id, 'openingCash': cash}) as Map;
    shiftId = d['id'] as String?;
    openingCash = cash;
    if (shiftId != null) {
      await prefs.setString('shiftId', shiftId!);
      await prefs.setDouble('openingCash', cash);
    }
    notifyListeners();
  }

  Future<Map> closeShift(double cash) async {
    if (shiftId == null) throw ApiError('Ochiq smena yo\'q');
    await syncNow();
    if (pending > 0) throw ApiError('Avval yuborilmagan sotuvlarni serverga yuboring ($pending ta)');
    final d = await Api.I.post('/api/kassa/shift', {'action': 'close', 'shiftId': shiftId, 'closingCash': cash}) as Map;
    shiftId = null;
    await prefs.remove('shiftId');
    notifyListeners();
    return d;
  }

  double get shiftCash {
    double s = openingCash;
    for (final x in sales.where((x) => x.shiftId == shiftId)) {
      for (final p in x.payments) {
        if (p['payment_type'] == 'naqd') s += (p['amount'] as num).toDouble();
      }
    }
    return s;
  }

  // ------------------------------------------------------------- sotuv
  Future<Sale> createSale({
    required List<CartLine> cart,
    required List<Map<String, dynamic>> pays,
    Customer? customer,
    double discount = 0,
    double bonusUsed = 0,
  }) async {
    final subtotal = cart.fold<double>(0, (a, l) => a + l.sum);
    final sale = Sale(
      clientId: const Uuid().v4(),
      createdAt: DateTime.now().toIso8601String(),
      tillId: till!.id,
      shiftId: shiftId!,
      items: cart
          .map((l) => {'product_id': l.product.id, 'name': l.product.name, 'quantity': l.qty, 'price': l.price})
          .toList(),
      payments: pays,
      customerId: customer?.id,
      customerName: customer?.name,
      discount: discount,
      bonusUsed: bonusUsed,
      total: subtotal - discount - bonusUsed,
      offline: !online,
    );
    for (final l in cart) {
      (productById(l.product.id) ?? l.product).stock -= l.qty;
    }
    sales.insert(0, sale);
    if (sales.length > 500) sales = sales.take(500).toList();
    await _saveSales();
    notifyListeners();
    unawaited(_push(sale));
    return sale;
  }

  Future<void> _saveSales() => LocalStore.I.write('sales.json', sales.map((s) => s.toJson()).toList());

  Future<bool> _push(Sale s) async {
    try {
      final d = await Api.I.post('/api/kassa/sales', s.toApi(), timeout: const Duration(seconds: 30)) as Map;
      s.status = 'synced';
      s.orderNumber = d['orderNumber'] as String?;
      s.error = null;
      online = true;
      await _saveSales();
      notifyListeners();
      return true;
    } on ApiError catch (e) {
      if (e.auth) {
        s.error = e.message;
        await _sessionLost();
      } else {
        s.status = 'error';
        s.error = e.message;
      }
      await _saveSales();
      notifyListeners();
      return false;
    } catch (_) {
      // Internet yo'q — keyinroq yuboriladi.
      online = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> syncNow({bool quiet = false}) async {
    if (syncing || !loggedIn) return;
    syncing = true;
    notifyListeners();
    try {
      for (final s in sales.reversed.where((x) => x.status == 'pending').toList()) {
        if (!await _push(s)) break;
      }
      if (!quiet) {
        // Xato bilan qolganlar ham qayta urinib ko'riladi.
        for (final s in sales.reversed.where((x) => x.status == 'error').toList()) {
          s.status = 'pending';
          if (!await _push(s)) break;
        }
      }
    } finally {
      syncing = false;
      notifyListeners();
    }
  }

  Future<void> retrySale(Sale s) async {
    s.status = 'pending';
    notifyListeners();
    await _push(s);
  }

  Future<void> deleteFailed(Sale s) async {
    sales.remove(s);
    await _saveSales();
    notifyListeners();
  }

  // ------------------------------------------------------------- printer
  Future<void> setPrinter(String? mac, String? name) async {
    printerMac = mac;
    printerName = name;
    if (mac == null) {
      await prefs.remove('printerMac');
      await prefs.remove('printerName');
    } else {
      await prefs.setString('printerMac', mac);
      await prefs.setString('printerName', name ?? mac);
    }
    notifyListeners();
  }

  Future<void> setPaper(int mm) async {
    paper = mm;
    await prefs.setInt('paper', mm);
    notifyListeners();
  }

  Future<void> setAutoPrint(bool v) async {
    autoPrint = v;
    await prefs.setBool('autoPrint', v);
    notifyListeners();
  }
}

