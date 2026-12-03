import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../models.dart';
import '../services/app_state.dart';
import 'common.dart';

/// Smena ochish (internet kerak).
class ShiftScreen extends StatefulWidget {
  const ShiftScreen({super.key});

  @override
  State<ShiftScreen> createState() => _ShiftScreenState();
}

class _ShiftScreenState extends State<ShiftScreen> {
  final _cash = TextEditingController(text: '0');
  bool _busy = false;

  Future<void> _open() async {
    setState(() => _busy = true);
    try {
      await AppState.I.openShift(parseNum(_cash.text));
    } catch (e) {
      if (mounted) {
        toast(context, e.toString().contains('Socket') ? 'Smena ochish uchun internet kerak' : e.toString(), error: true);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppState.I;
    return Scaffold(
      appBar: AppBar(
        title: Text(s.till?.name ?? 'Kassa'),
        actions: [
          TextButton(
            onPressed: () => s.clearTill(),
            child: const Text('Kassani almashtirish'),
          ),
        ],
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Card2(
              padding: const EdgeInsets.all(22),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Icon(Icons.lock_open_rounded, size: 44, color: kAccent),
                const SizedBox(height: 10),
                const Text('Smenani ochish', textAlign: TextAlign.center, style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                Text('${s.userName} · ${s.tenantName}', textAlign: TextAlign.center, style: const TextStyle(color: kGray)),
                const SizedBox(height: 20),
                TextField(
                  controller: _cash,
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600),
                  decoration: const InputDecoration(labelText: 'Kassadagi naqd pul', suffixText: "so'm"),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _busy ? null : _open,
                  child: _busy
                      ? const SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                      : const Text('Smenani ochish'),
                ),
                if (s.pending > 0) ...[
                  const SizedBox(height: 12),
                  Text('Yuborilmagan sotuvlar: ${s.pending} ta', textAlign: TextAlign.center, style: const TextStyle(color: kAmber)),
                ],
                const SizedBox(height: 6),
                Text('Mahsulotlar: ${s.products.length} · Mijozlar: ${money(s.customers.length)}',
                    textAlign: TextAlign.center, style: const TextStyle(color: kGray, fontSize: 13)),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
