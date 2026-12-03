import 'package:flutter/material.dart';

import '../models.dart';
import '../services/app_state.dart';
import '../services/printer.dart';
import 'common.dart';

/// Shu telefonda qilingan sotuvlar: yuborilgan / kutmoqda / xato.
class HistoryScreen extends StatelessWidget {
  const HistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppState.I,
      builder: (context, _) {
        final s = AppState.I;
        final today = DateTime.now();
        final todays = s.sales.where((x) {
          final d = DateTime.tryParse(x.createdAt);
          return d != null && d.year == today.year && d.month == today.month && d.day == today.day;
        }).toList();
        final sum = todays.fold<double>(0, (a, x) => a + x.total);
        return Scaffold(
          appBar: AppBar(
            title: const Text('Sotuvlar'),
            actions: [
              if (s.pending > 0)
                TextButton.icon(
                  onPressed: s.syncing ? null : () => s.syncNow(),
                  icon: const Icon(Icons.cloud_upload_outlined),
                  label: Text('Yuborish (${s.pending})'),
                ),
            ],
          ),
          body: ListView(
            padding: const EdgeInsets.all(14),
            children: [
              Card2(
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('Bugun', style: TextStyle(color: kGray)),
                      Text("${money(sum)} so'm", style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
                    ]),
                  ),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text('${todays.length} ta chek', style: const TextStyle(fontWeight: FontWeight.w600)),
                    Text(s.pending > 0 ? '${s.pending} ta yuborilmagan' : 'Hammasi yuborilgan', style: TextStyle(color: s.pending > 0 ? kAmber : kGreen)),
                  ]),
                ]),
              ),
              const SizedBox(height: 12),
              if (s.sales.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('Hali sotuv yo\'q', style: TextStyle(color: kGray)))),
              for (final x in s.sales) _SaleTile(sale: x),
            ],
          ),
        );
      },
    );
  }
}

class _SaleTile extends StatelessWidget {
  final Sale sale;
  const _SaleTile({required this.sale});

  @override
  Widget build(BuildContext context) {
    final d = DateTime.tryParse(sale.createdAt);
    final when = d == null ? '' : '${d.day.toString().padLeft(2, '0')}.${d.month.toString().padLeft(2, '0')} ${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
    final (color, label) = switch (sale.status) {
      'synced' => (kGreen, sale.orderNumber != null ? '#${sale.orderNumber}' : 'Yuborildi'),
      'error' => (kRed, 'Xato'),
      _ => (kAmber, 'Kutmoqda'),
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: () => _open(context),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text("${money(sale.total)} so'm", style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 17)),
                  Text('$when · ${sale.items.length} ta mahsulot${sale.customerName != null ? ' · ${sale.customerName}' : ''}',
                      maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kGray, fontSize: 13)),
                  if (sale.error != null && sale.status == 'error')
                    Text(sale.error!, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: kRed, fontSize: 12)),
                ]),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(color: color.withOpacity(0.1), borderRadius: BorderRadius.circular(20)),
                child: Text(label, style: TextStyle(color: color, fontWeight: FontWeight.w700, fontSize: 13)),
              ),
            ]),
          ),
        ),
      ),
    );
  }

  void _open(BuildContext context) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (c) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 14, 18, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text("${money(sale.total)} so'm", style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            for (final it in sale.items)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(children: [
                  Expanded(child: Text('${it['name']}', maxLines: 2, overflow: TextOverflow.ellipsis)),
                  Text('${qtyStr((it['quantity'] as num).toDouble())} × ${money(it['price'] as num)}', style: const TextStyle(color: kGray)),
                ]),
              ),
            const Divider(),
            for (final p in sale.payments) Text('${p['name'] ?? p['payment_type']}: ${money(p['amount'] as num)}'),
            if (sale.error != null && sale.status == 'error') ...[
              const SizedBox(height: 8),
              Text(sale.error!, style: const TextStyle(color: kRed)),
            ],
            const SizedBox(height: 14),
            Row(children: [
              if (AppState.I.printerMac != null)
                Expanded(
                  child: OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 50)),
                    onPressed: () async {
                      try {
                        await ReceiptPrinter.I.printSale(sale);
                      } catch (e) {
                        if (c.mounted) toast(c, e.toString().replaceFirst('Exception: ', ''), error: true);
                      }
                    },
                    icon: const Icon(Icons.print),
                    label: const Text('Chek'),
                  ),
                ),
              if (sale.status == 'error') ...[
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(
                    style: FilledButton.styleFrom(minimumSize: const Size(0, 50)),
                    onPressed: () {
                      AppState.I.retrySale(sale);
                      Navigator.pop(c);
                    },
                    child: const Text('Qayta yuborish'),
                  ),
                ),
              ],
            ]),
            if (sale.status == 'error')
              TextButton(
                onPressed: () async {
                  final ok = await showDialog<bool>(
                    context: c,
                    builder: (d) => AlertDialog(
                      title: const Text('Sotuv o\'chirilsinmi?'),
                      content: const Text('Bu sotuv serverga yuborilmagan. O\'chirilsa, u hech qayerda qolmaydi.'),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Yo\'q')),
                        TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('Ha, o\'chirish', style: TextStyle(color: kRed))),
                      ],
                    ),
                  );
                  if (ok == true) {
                    await AppState.I.deleteFailed(sale);
                    if (c.mounted) Navigator.pop(c);
                  }
                },
                child: const Text('O\'chirish', style: TextStyle(color: kRed)),
              ),
          ]),
        ),
      ),
    );
  }
}
