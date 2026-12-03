import 'dart:io' show Platform;

import 'package:flutter/material.dart';

import '../models.dart';
import '../services/app_state.dart';
import 'common.dart';
import 'history_screen.dart';
import 'pay_sheet.dart';
import 'scanner_screen.dart';
import 'settings_screen.dart';

class PosScreen extends StatefulWidget {
  const PosScreen({super.key});

  @override
  State<PosScreen> createState() => _PosScreenState();
}

class _PosScreenState extends State<PosScreen> {
  final _q = TextEditingController();
  final _qFocus = FocusNode();
  // Kompyuterda kamera skaneri yo'q — USB skaner qidiruv maydoniga yozadi.
  final bool _desktop = Platform.isWindows;
  final List<CartLine> _cart = [];
  List<Product> _found = [];
  final _tick = ValueNotifier<int>(0);
  bool _sheetOpen = false;

  @override
  void setState(VoidCallback fn) {
    super.setState(fn);
    _tick.value++;
  }

  @override
  void initState() {
    super.initState();
    _found = AppState.I.products;
    AppState.I.addListener(_onState);
  }

  @override
  void dispose() {
    AppState.I.removeListener(_onState);
    super.dispose();
  }

  void _onState() {
    if (mounted) setState(() => _found = AppState.I.searchProducts(_q.text));
  }

  double get _total => _cart.fold<double>(0, (a, l) => a + l.sum);
  double get _count => _cart.fold<double>(0, (a, l) => a + l.qty);

  void _add(Product p, {double qty = 1}) {
    setState(() {
      final i = _cart.indexWhere((l) => l.product.id == p.id);
      if (i >= 0) {
        _cart[i].qty += qty;
        final l = _cart.removeAt(i);
        _cart.insert(0, l);
      } else {
        _cart.insert(0, CartLine(p, qty: qty));
      }
    });
  }

  String? _onCode(String code) {
    final p = AppState.I.productByCode(code);
    if (p == null) return 'Topilmadi: $code';
    _add(p);
    return null;
  }

  void _search(String v) {
    final exact = AppState.I.productByCode(v);
    if (exact != null && v.length >= 6) {
      _add(exact);
      _q.clear();
      setState(() => _found = AppState.I.products);
      return;
    }
    setState(() => _found = AppState.I.searchProducts(v));
  }

  Future<void> _scan() async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => ScannerScreen(onCode: _onCode)));
    setState(() {});
  }

  Future<void> _pay() async {
    if (_cart.isEmpty) return;
    final res = await showModalBottomSheet<PayResult>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (_) => PaySheet(cart: List.of(_cart)),
    );
    if (res == null || !mounted) return;
    setState(_cart.clear);
    if (_sheetOpen) Navigator.of(context).pop();
    await showDialog(context: context, builder: (_) => DoneDialog(sale: res.sale, change: res.change));
  }

  Future<void> _editLine(CartLine l) async {
    final ctrl = TextEditingController(text: qtyStr(l.qty));
    final price = TextEditingController(text: l.price.round().toString());
    final r = await showDialog<String>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(l.product.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 18)),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: ctrl, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Soni')),
          if (l.product.freePrice) ...[
            const SizedBox(height: 10),
            TextField(controller: price, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Narxi', suffixText: "so'm")),
          ],
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, 'del'), child: const Text('O\'chirish', style: TextStyle(color: kRed))),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(100, 44)),
            onPressed: () => Navigator.pop(c, 'ok'),
            child: const Text('Saqlash'),
          ),
        ],
      ),
    );
    if (r == 'del') setState(() => _cart.remove(l));
    if (r == 'ok') {
      final q = double.tryParse(ctrl.text.replaceAll(',', '.')) ?? l.qty;
      setState(() {
        if (q <= 0) {
          _cart.remove(l);
        } else {
          l.qty = q;
          if (l.product.freePrice) l.price = parseNum(price.text);
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppState.I;
    final wide = MediaQuery.of(context).size.width >= 760;
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(s.till?.name ?? 'Kassa', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
          Text(s.userName, style: const TextStyle(fontSize: 13, color: kGray, fontWeight: FontWeight.w400)),
        ]),
        actions: [
          _SyncChip(onTap: () => s.syncNow()),
          IconButton(
            tooltip: 'Sotuvlar',
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const HistoryScreen())),
            icon: const Icon(Icons.receipt_long),
          ),
          IconButton(
            tooltip: 'Sozlamalar',
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SettingsScreen())),
            icon: const Icon(Icons.settings),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: wide
          ? Row(children: [
              Expanded(flex: 3, child: _productsPane()),
              Container(width: 1, color: const Color(0xFFE5E5EA)),
              SizedBox(width: 380, child: _cartPane()),
            ])
          : Column(children: [
              Expanded(child: _productsPane()),
              _cartBar(),
            ]),
    );
  }

  Widget _productsPane() {
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
        child: Row(children: [
          Expanded(
            child: TextField(
              controller: _q,
              focusNode: _qFocus,
              autofocus: _desktop,
              onChanged: _search,
              onSubmitted: (v) {
                _search(v);
                if (_desktop) _qFocus.requestFocus();
              },
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Nomi, SKU yoki shtrix-kod',
                prefixIcon: const Icon(Icons.search),
                fillColor: Colors.white,
                suffixIcon: _q.text.isEmpty
                    ? null
                    : IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () {
                          _q.clear();
                          _search('');
                        },
                      ),
              ),
            ),
          ),
          if (!_desktop) const SizedBox(width: 10),
          if (!_desktop)
          SizedBox(
            height: 54,
            width: 54,
            child: FilledButton(
              style: FilledButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(54, 54)),
              onPressed: _scan,
              child: const Icon(Icons.qr_code_scanner, size: 26),
            ),
          ),
        ]),
      ),
      Expanded(
        child: _found.isEmpty
            ? Center(child: Text(AppState.I.products.isEmpty ? 'Katalog hali yuklanmagan' : 'Topilmadi', style: const TextStyle(color: kGray)))
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                itemCount: _found.length,
                itemBuilder: (_, i) => _ProductTile(p: _found[i], inCart: _cart.where((l) => l.product.id == _found[i].id).fold(0.0, (a, l) => a + l.qty), onTap: () => _add(_found[i])),
              ),
      ),
    ]);
  }

  Widget _cartLines() {
    return ListView.separated(
      padding: EdgeInsets.zero,
      itemCount: _cart.length,
      separatorBuilder: (_, __) => const Divider(height: 1, indent: 16, endIndent: 16),
      itemBuilder: (_, i) {
        final l = _cart[i];
        return InkWell(
          onTap: () => _editLine(l),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(l.product.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                  Text('${money(l.price)} × ${qtyStr(l.qty)}', style: const TextStyle(color: kGray, fontSize: 13)),
                ]),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                onPressed: () => setState(() {
                  l.qty -= 1;
                  if (l.qty <= 0) _cart.remove(l);
                }),
                icon: const Icon(Icons.remove_circle_outline),
              ),
              Text(qtyStr(l.qty), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              IconButton(
                visualDensity: VisualDensity.compact,
                onPressed: () => setState(() => l.qty += 1),
                icon: const Icon(Icons.add_circle_outline, color: kAccent),
              ),
              SizedBox(
                width: 84,
                child: Text(money(l.sum), textAlign: TextAlign.right, style: const TextStyle(fontWeight: FontWeight.w700)),
              ),
            ]),
          ),
        );
      },
    );
  }

  Widget _cartPane() {
    return Container(
      color: Colors.white,
      child: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 8, 6),
          child: Row(children: [
            Text('Savat · ${qtyStr(_count)}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
            const Spacer(),
            if (_cart.isNotEmpty) TextButton(onPressed: () => setState(_cart.clear), child: const Text('Tozalash', style: TextStyle(color: kRed))),
          ]),
        ),
        Expanded(child: _cart.isEmpty ? const Center(child: Text('Savat bo\'sh', style: TextStyle(color: kGray))) : _cartLines()),
        Padding(
          padding: const EdgeInsets.all(14),
          child: FilledButton(
            onPressed: _cart.isEmpty ? null : _pay,
            child: Text(_cart.isEmpty ? 'To\'lash' : "To'lash · ${money(_total)} so'm"),
          ),
        ),
      ]),
    );
  }

  Widget _cartBar() {
    return Material(
      color: Colors.white,
      elevation: 8,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
          child: Row(children: [
            Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: _cart.isEmpty
                    ? null
                    : () {
                    _sheetOpen = true;
                    showModalBottomSheet(
                      context: context,
                      isScrollControlled: true,
                      backgroundColor: Colors.white,
                      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
                      builder: (c) => SizedBox(
                        height: MediaQuery.of(c).size.height * 0.75,
                        child: Column(children: [
                          const SizedBox(height: 10),
                          Container(width: 40, height: 5, decoration: BoxDecoration(color: const Color(0xFFDDDDE3), borderRadius: BorderRadius.circular(3))),
                          Expanded(child: ValueListenableBuilder<int>(valueListenable: _tick, builder: (_, __, ___) => _cartPane())),
                        ]),
                      ),
                    ).then((_) {
                      _sheetOpen = false;
                      if (mounted) setState(() {});
                    });
                  },
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                    Text('${qtyStr(_count)} ta mahsulot', style: const TextStyle(color: kGray, fontSize: 13)),
                    Text("${money(_total)} so'm", style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                  ]),
                ),
              ),
            ),
            SizedBox(
              width: 150,
              child: FilledButton(onPressed: _cart.isEmpty ? null : _pay, child: const Text('To\'lash')),
            ),
          ]),
        ),
      ),
    );
  }
}

class _ProductTile extends StatelessWidget {
  final Product p;
  final double inCart;
  final VoidCallback onTap;
  const _ProductTile({required this.p, required this.inCart, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final low = p.stock <= 0;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Row(children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: SizedBox(
                  width: 54,
                  height: 54,
                  child: p.image == null
                      ? Container(color: const Color(0xFFF0F0F5), child: const Icon(Icons.inventory_2_outlined, color: kGray))
                      : Image.network(
                          p.image!,
                          fit: BoxFit.cover,
                          cacheWidth: 160,
                          errorBuilder: (_, __, ___) => Container(color: const Color(0xFFF0F0F5), child: const Icon(Icons.image_not_supported_outlined, color: kGray)),
                        ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(p.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
                  const SizedBox(height: 2),
                  Text('${p.sku}${p.barcode != null ? ' · ${p.barcode}' : ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kGray, fontSize: 12)),
                ]),
              ),
              const SizedBox(width: 8),
              Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(money(p.price), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: kAccent)),
                Text('${qtyStr(p.stock)} ${p.unit}', style: TextStyle(fontSize: 12, color: low ? kRed : kGray)),
              ]),
              if (inCart > 0) ...[
                const SizedBox(width: 8),
                CircleAvatar(radius: 13, backgroundColor: kAccent, child: Text(qtyStr(inCart), style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700))),
              ],
            ]),
          ),
        ),
      ),
    );
  }
}

class _SyncChip extends StatelessWidget {
  final VoidCallback onTap;
  const _SyncChip({required this.onTap});

  @override
  Widget build(BuildContext context) {
    final s = AppState.I;
    final color = !s.online ? kAmber : (s.pending > 0 ? kAmber : kGreen);
    final label = s.syncing
        ? 'Yuborilmoqda'
        : !s.online
            ? 'Oflayn${s.pending > 0 ? ' · ${s.pending}' : ''}'
            : s.pending > 0
                ? '${s.pending} kutmoqda'
                : 'Onlayn';
    return Padding(
      padding: const EdgeInsets.only(right: 4),
      child: ActionChip(
        onPressed: onTap,
        avatar: Icon(s.online ? Icons.cloud_done : Icons.cloud_off, size: 18, color: color),
        label: Text(label, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
        side: BorderSide(color: color.withOpacity(0.35)),
        backgroundColor: color.withOpacity(0.08),
      ),
    );
  }
}
