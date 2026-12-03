import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models.dart';
import '../services/app_state.dart';
import '../services/printer.dart';
import 'common.dart';

/// To'lov oynasi: mijoz, chegirma, bonus, to'lov turlari → sotuv.
class PaySheet extends StatefulWidget {
  final List<CartLine> cart;
  const PaySheet({super.key, required this.cart});

  @override
  State<PaySheet> createState() => _PaySheetState();
}

class _PaySheetState extends State<PaySheet> {
  Customer? _customer;
  final _discount = TextEditingController();
  final _bonus = TextEditingController();
  late final Map<String, TextEditingController> _amounts;
  bool _busy = false;

  double get _subtotal => widget.cart.fold<double>(0, (a, l) => a + l.sum);
  double get _disc => parseNum(_discount.text).clamp(0, _subtotal).toDouble();
  double get _bonusUsed {
    final c = _customer;
    if (c == null || !AppState.I.online) return 0;
    return parseNum(_bonus.text).clamp(0, c.bonus).clamp(0, _subtotal - _disc).toDouble();
  }

  double get _total => (_subtotal - _disc - _bonusUsed).clamp(0, double.infinity).toDouble();
  double get _paid => _amounts.values.fold(0.0, (a, c) => a + parseNum(c.text));

  @override
  void initState() {
    super.initState();
    final pm = AppState.I.payments;
    _amounts = {for (final p in pm) p.type: TextEditingController()};
    _fillFirst();
  }

  void _fillFirst() {
    final pm = AppState.I.payments;
    for (final c in _amounts.values) {
      c.text = '';
    }
    if (pm.isNotEmpty) _amounts[pm.first.type]!.text = _total.round().toString();
  }

  void _payAllWith(String type) {
    setState(() {
      for (final e in _amounts.entries) {
        e.value.text = e.key == type ? _total.round().toString() : '';
      }
    });
  }

  Future<void> _pickCustomer() async {
    final c = await showModalBottomSheet<Customer>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (_) => const _CustomerPicker(),
    );
    if (c != null) setState(() => _customer = c);
  }

  Future<void> _sell() async {
    final total = _total;
    final paid = _paid;
    if (paid + 0.5 < total) {
      toast(context, "To'lov yetarli emas: yana ${money(total - paid)} so'm", error: true);
      return;
    }
    setState(() => _busy = true);
    // Qaytim faqat naqddan ayiriladi; serverga aniq summa yuboriladi.
    var change = paid - total;
    final pays = <Map<String, dynamic>>[];
    for (final p in AppState.I.payments) {
      var a = parseNum(_amounts[p.type]!.text);
      if (a <= 0) continue;
      if (change > 0 && p.type == 'naqd') {
        final cut = change > a ? a : change;
        a -= cut;
        change -= cut;
      }
      if (a > 0) pays.add({'payment_type': p.type, 'name': p.name, 'amount': a});
    }
    if (pays.isEmpty && total > 0) {
      setState(() => _busy = false);
      toast(context, "To'lov turini kiriting", error: true);
      return;
    }
    final changeShown = paid - total;
    try {
      final sale = await AppState.I.createSale(
        cart: widget.cart,
        pays: pays,
        customer: _customer,
        discount: _disc,
        bonusUsed: _bonusUsed,
      );
      if (!mounted) return;
      Navigator.pop(context, PayResult(sale, changeShown));
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        toast(context, e.toString(), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppState.I;
    final rest = _total - _paid;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.92),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(18, 10, 18, 16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Center(child: Container(width: 40, height: 5, decoration: BoxDecoration(color: const Color(0xFFDDDDE3), borderRadius: BorderRadius.circular(3)))),
              const SizedBox(height: 14),
              const Text("To'lov", style: TextStyle(fontSize: 15, color: kGray)),
              Text("${money(_total)} so'm", style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w800, color: kInk)),
              if (_disc > 0 || _bonusUsed > 0)
                Text("Jami ${money(_subtotal)}${_disc > 0 ? ' · chegirma ${money(_disc)}' : ''}${_bonusUsed > 0 ? ' · bonus ${money(_bonusUsed)}' : ''}",
                    style: const TextStyle(color: kGray)),
              if (!s.online)
                Container(
                  margin: const EdgeInsets.only(top: 10),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: const Color(0x1AD97706), borderRadius: BorderRadius.circular(12)),
                  child: const Text('Internet yo\'q — sotuv telefonda saqlanadi va internet kelganda yuboriladi.', style: TextStyle(color: kAmber)),
                ),
              const SizedBox(height: 14),
              Material(
                color: const Color(0xFFF0F0F5),
                borderRadius: BorderRadius.circular(16),
                child: ListTile(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  leading: const Icon(Icons.person_outline, color: kAccent),
                  title: Text(_customer?.name ?? 'Mijoz tanlash (ixtiyoriy)', style: const TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: _customer == null ? null : Text('${_customer!.phone} · bonus ${money(_customer!.bonus)}'),
                  trailing: _customer == null
                      ? const Icon(Icons.chevron_right)
                      : IconButton(
                          icon: const Icon(Icons.close),
                          onPressed: () => setState(() {
                            _customer = null;
                            _bonus.clear();
                            _fillFirst();
                          }),
                        ),
                  onTap: _pickCustomer,
                ),
              ),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(
                  child: TextField(
                    controller: _discount,
                    keyboardType: TextInputType.number,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    onChanged: (_) => setState(_fillFirst),
                    decoration: const InputDecoration(labelText: 'Chegirma', suffixText: "so'm"),
                  ),
                ),
                if (_customer != null && _customer!.bonus > 0 && s.online) ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: _bonus,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      onChanged: (_) => setState(_fillFirst),
                      decoration: InputDecoration(labelText: 'Bonusdan (max ${money(_customer!.bonus)})'),
                    ),
                  ),
                ],
              ]),
              const SizedBox(height: 14),
              const Text("To'lov turlari", style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              const SizedBox(height: 8),
              for (final p in s.payments)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Row(children: [
                    SizedBox(
                      width: 130,
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 54),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                        onPressed: () => _payAllWith(p.type),
                        child: Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _amounts[p.type],
                        keyboardType: TextInputType.number,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        onChanged: (_) => setState(() {}),
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
                        decoration: const InputDecoration(hintText: '0', suffixText: "so'm"),
                      ),
                    ),
                  ]),
                ),
              const SizedBox(height: 4),
              Text(
                rest > 0.5 ? "Yana kerak: ${money(rest)} so'm" : (rest < -0.5 ? "Qaytim: ${money(-rest)} so'm" : "To'liq to'landi"),
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: rest > 0.5 ? kRed : kGreen),
              ),
              const SizedBox(height: 14),
              FilledButton(
                onPressed: _busy ? null : _sell,
                child: _busy
                    ? const SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                    : const Text('Sotish'),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

class _CustomerPicker extends StatefulWidget {
  const _CustomerPicker();

  @override
  State<_CustomerPicker> createState() => _CustomerPickerState();
}

class _CustomerPickerState extends State<_CustomerPicker> {
  String _q = '';

  @override
  Widget build(BuildContext context) {
    final list = AppState.I.searchCustomers(_q);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.8,
        child: Column(children: [
          const SizedBox(height: 10),
          Container(width: 40, height: 5, decoration: BoxDecoration(color: const Color(0xFFDDDDE3), borderRadius: BorderRadius.circular(3))),
          Padding(
            padding: const EdgeInsets.all(14),
            child: TextField(
              autofocus: true,
              onChanged: (v) => setState(() => _q = v),
              decoration: const InputDecoration(hintText: 'Ism yoki telefon', prefixIcon: Icon(Icons.search)),
            ),
          ),
          Expanded(
            child: list.isEmpty
                ? const Center(child: Text('Topilmadi', style: TextStyle(color: kGray)))
                : ListView.builder(
                    itemCount: list.length,
                    itemBuilder: (_, i) {
                      final c = list[i];
                      return ListTile(
                        leading: CircleAvatar(
                          backgroundColor: const Color(0x1A4745DB),
                          child: Text(c.name.isEmpty ? '?' : c.name[0].toUpperCase(), style: const TextStyle(color: kAccent, fontWeight: FontWeight.w700)),
                        ),
                        title: Text(c.name.isEmpty ? c.phone : c.name),
                        subtitle: Text(c.phone),
                        trailing: c.bonus > 0 ? Text('🎁 ${money(c.bonus)}', style: const TextStyle(color: kGreen, fontWeight: FontWeight.w600)) : null,
                        onTap: () => Navigator.pop(context, c),
                      );
                    },
                  ),
          ),
        ]),
      ),
    );
  }
}

class PayResult {
  final Sale sale;
  final double change;
  const PayResult(this.sale, this.change);
}

class DoneDialog extends StatefulWidget {
  final Sale sale;
  final double change;
  const DoneDialog({super.key, required this.sale, required this.change});

  @override
  State<DoneDialog> createState() => _DoneDialogState();
}

class _DoneDialogState extends State<DoneDialog> {
  String? _printMsg;
  bool _printing = false;

  @override
  void initState() {
    super.initState();
    if (AppState.I.autoPrint && AppState.I.printerMac != null) _print();
  }

  Future<void> _print() async {
    setState(() {
      _printing = true;
      _printMsg = null;
    });
    try {
      // Server raqami kelishini qisqa kutamiz (onlayn bo'lsa).
      for (var i = 0; i < 6 && widget.sale.status == 'pending' && AppState.I.online; i++) {
        await Future.delayed(const Duration(milliseconds: 500));
      }
      await ReceiptPrinter.I.printSale(widget.sale);
      if (mounted) setState(() => _printMsg = 'Chek chop etildi');
    } catch (e) {
      if (mounted) setState(() => _printMsg = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _printing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        const CircleAvatar(radius: 34, backgroundColor: Color(0x1A16A34A), child: Icon(Icons.check_rounded, color: kGreen, size: 40)),
        const SizedBox(height: 14),
        const Text('Sotildi', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text("${money(widget.sale.total)} so'm", style: const TextStyle(fontSize: 18, color: kGray)),
        if (widget.change > 0.5) ...[
          const SizedBox(height: 10),
          Text("Qaytim: ${money(widget.change)} so'm", style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: kAccent)),
        ],
        if (widget.sale.offline) ...[
          const SizedBox(height: 8),
          const Text('Oflayn — internet kelganda yuboriladi', style: TextStyle(color: kAmber)),
        ],
        if (_printMsg != null) ...[
          const SizedBox(height: 8),
          Text(_printMsg!, textAlign: TextAlign.center, style: TextStyle(color: _printMsg == 'Chek chop etildi' ? kGreen : kRed)),
        ],
      ]),
      actions: [
        if (AppState.I.printerMac != null)
          TextButton.icon(
            onPressed: _printing ? null : _print,
            icon: _printing ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.print),
            label: const Text('Chek'),
          ),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(140, 48)),
          onPressed: () => Navigator.pop(context),
          child: const Text('Yangi sotuv'),
        ),
      ],
    );
  }
}
