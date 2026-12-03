import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../services/api.dart';

import '../models.dart';
import '../services/app_state.dart';
import '../services/printer.dart';
import 'common.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppState.I,
      builder: (context, _) {
        final s = AppState.I;
        final at = s.catalogAt;
        return Scaffold(
          appBar: AppBar(title: const Text('Sozlamalar')),
          body: ListView(
            padding: const EdgeInsets.all(14),
            children: [
              _section('Printer', [
                ListTile(
                  leading: const Icon(Icons.print, color: kAccent),
                  title: Text(s.printerName ?? 'Printer tanlanmagan'),
                  subtitle: Text(ReceiptPrinter.I.isWindows ? 'Kompyuterga o\'rnatilgan chek printeri' : 'Bluetooth orqali ulangan chek printeri'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _pickPrinter(context),
                ),
                ListTile(
                  leading: const Icon(Icons.straighten, color: kAccent),
                  title: const Text('Qog\'oz kengligi'),
                  trailing: SegmentedButton<int>(
                    segments: const [ButtonSegment(value: 58, label: Text('58 mm')), ButtonSegment(value: 80, label: Text('80 mm'))],
                    selected: {s.paper},
                    onSelectionChanged: (v) => s.setPaper(v.first),
                  ),
                ),
                SwitchListTile(
                  secondary: const Icon(Icons.bolt, color: kAccent),
                  title: const Text('Sotuvdan keyin avtomatik chop etish'),
                  value: s.autoPrint,
                  onChanged: s.setAutoPrint,
                ),
                if (s.printerMac != null)
                  ListTile(
                    leading: const Icon(Icons.receipt, color: kAccent),
                    title: const Text('Sinov cheki'),
                    onTap: () async {
                      try {
                        await ReceiptPrinter.I.printTest();
                        if (context.mounted) toast(context, 'Chop etildi');
                      } catch (e) {
                        if (context.mounted) toast(context, e.toString().replaceFirst('Exception: ', ''), error: true);
                      }
                    },
                  ),
              ]),
              _section('Ma\'lumotlar', [
                ListTile(
                  leading: const Icon(Icons.sync, color: kAccent),
                  title: const Text('Katalog va mijozlarni yangilash'),
                  subtitle: Text('${s.products.length} mahsulot · ${money(s.customers.length)} mijoz'
                      '${at != null ? ' · ${at.hour.toString().padLeft(2, '0')}:${at.minute.toString().padLeft(2, '0')}' : ''}'),
                  onTap: () async {
                    try {
                      await s.refreshAll();
                      if (context.mounted) toast(context, 'Yangilandi');
                    } catch (e) {
                      if (context.mounted) toast(context, 'Internet yo\'q', error: true);
                    }
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.cloud_upload_outlined, color: kAccent),
                  title: const Text('Sotuvlarni serverga yuborish'),
                  subtitle: Text(s.pending > 0 ? '${s.pending} ta kutmoqda' : 'Hammasi yuborilgan'),
                  onTap: () => s.syncNow(),
                ),
              ]),
              _section('Smena', [
                ListTile(
                  leading: const Icon(Icons.point_of_sale, color: kAccent),
                  title: Text(s.till?.name ?? '—'),
                  subtitle: Text('Kassadagi naqd (taxminan): ${money(s.shiftCash)} so\'m'),
                ),
                ListTile(
                  leading: const Icon(Icons.lock_outline, color: kRed),
                  title: const Text('Smenani yopish', style: TextStyle(color: kRed)),
                  onTap: () => _closeShift(context),
                ),
              ]),
              _section('Hisob', [
                ListTile(
                  leading: const Icon(Icons.person_outline, color: kAccent),
                  title: Text(s.userName),
                  subtitle: Text(s.tenantName),
                ),
                if (ReceiptPrinter.I.isWindows)
                  ListTile(
                    leading: const Icon(Icons.open_in_browser, color: kAccent),
                    title: const Text('Merko boshqaruvi (ombor, hisobotlar...)'),
                    subtitle: const Text('Brauzerda ochiladi'),
                    onTap: () => launchUrl(Uri.parse('${Api.base}/dashboard'), mode: LaunchMode.externalApplication),
                  ),
                ListTile(
                  leading: const Icon(Icons.logout, color: kRed),
                  title: const Text('Chiqish', style: TextStyle(color: kRed)),
                  onTap: () async {
                    if (s.pending > 0) {
                      toast(context, 'Avval yuborilmagan sotuvlarni yuboring (${s.pending} ta)', error: true);
                      return;
                    }
                    await s.logout();
                    if (context.mounted) Navigator.of(context).popUntil((r) => r.isFirst);
                  },
                ),
              ]),
              const Padding(
                padding: EdgeInsets.all(12),
                child: Text('Merko Kassa 1.0', textAlign: TextAlign.center, style: TextStyle(color: kGray)),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _section(String title, List<Widget> children) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.fromLTRB(6, 0, 6, 6), child: Text(title, style: const TextStyle(color: kGray, fontWeight: FontWeight.w600))),
          Container(
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)),
            clipBehavior: Clip.antiAlias,
            child: Column(children: children),
          ),
        ]),
      );

  Future<void> _pickPrinter(BuildContext context) async {
    List<PrinterDevice> list;
    try {
      list = await ReceiptPrinter.I.paired();
    } catch (e) {
      if (context.mounted) toast(context, 'Printer: ${e.toString()}', error: true);
      return;
    }
    if (!context.mounted) return;
    await showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Padding(
            padding: EdgeInsets.all(16),
            child: Text('Printerni tanlang', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
          ),
          if (list.isEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
              child: Text(
                ReceiptPrinter.I.isWindows
                    ? 'Printer topilmadi. Printerni kompyuterga ulang va drayverini o\'rnating (Windows sozlamalari → Printerlar), keyin shu yerga qayting.'
                    : 'Juftlangan qurilma yo\'q. Avval telefon sozlamalarida Bluetooth orqali printerni ulang (juftlang), keyin shu yerga qayting.',
                textAlign: TextAlign.center,
                style: const TextStyle(color: kGray),
              ),
            ),
          for (final d in list)
            ListTile(
              leading: const Icon(Icons.print),
              title: Text(d.name.isEmpty ? d.mac : d.name),
              subtitle: Text(d.mac),
              trailing: AppState.I.printerMac == d.mac ? const Icon(Icons.check_circle, color: kGreen) : null,
              onTap: () {
                AppState.I.setPrinter(d.mac, d.name);
                Navigator.pop(c);
              },
            ),
          if (AppState.I.printerMac != null)
            TextButton(
              onPressed: () {
                AppState.I.setPrinter(null, null);
                Navigator.pop(c);
              },
              child: const Text('Printerni olib tashlash', style: TextStyle(color: kRed)),
            ),
          const SizedBox(height: 8),
        ]),
      ),
    );
  }

  Future<void> _closeShift(BuildContext context) async {
    final s = AppState.I;
    final ctrl = TextEditingController(text: s.shiftCash.round().toString());
    final cash = await showDialog<double>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Smenani yopish'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('Kassadagi naqd pulni sanab kiriting:', style: TextStyle(color: kGray)),
          const SizedBox(height: 10),
          TextField(
            controller: ctrl,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            decoration: const InputDecoration(suffixText: "so'm"),
          ),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: const Text('Bekor')),
          TextButton(onPressed: () => Navigator.pop(c, parseNum(ctrl.text)), child: const Text('Yopish', style: TextStyle(color: kRed))),
        ],
      ),
    );
    if (cash == null || !context.mounted) return;
    try {
      final r = await s.closeShift(cash);
      if (context.mounted) {
        final diff = ((r['difference'] ?? 0) as num).toDouble();
        toast(context, diff.abs() < 1 ? 'Smena yopildi. Kassa mos.' : "Smena yopildi. Farq: ${money(diff)} so'm", error: diff.abs() >= 1);
        Navigator.of(context).popUntil((r) => r.isFirst);
      }
    } catch (e) {
      if (context.mounted) toast(context, e.toString().contains('Socket') ? 'Smenani yopish uchun internet kerak' : e.toString(), error: true);
    }
  }
}
