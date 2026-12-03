import 'package:flutter/material.dart';

import '../services/app_state.dart';
import 'common.dart';

class TillScreen extends StatefulWidget {
  const TillScreen({super.key});

  @override
  State<TillScreen> createState() => _TillScreenState();
}

class _TillScreenState extends State<TillScreen> {
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    if (AppState.I.tills.isEmpty) _reload();
  }

  Future<void> _reload() async {
    setState(() => _loading = true);
    try {
      await AppState.I.refreshAll();
    } catch (e) {
      if (mounted) toast(context, e.toString(), error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppState.I;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Kassani tanlang'),
        actions: [IconButton(onPressed: () => s.logout(), icon: const Icon(Icons.logout))],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : s.tills.isEmpty
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      const Icon(Icons.point_of_sale, size: 48, color: kGray),
                      const SizedBox(height: 12),
                      Text(s.lastError ?? 'Sizga biriktirilgan kassa yo\'q. Admin Merko sozlamalarida kassa qo\'shishi kerak.',
                          textAlign: TextAlign.center, style: const TextStyle(color: kGray, fontSize: 15)),
                      const SizedBox(height: 16),
                      OutlinedButton(onPressed: _reload, child: const Text('Qayta yuklash')),
                    ]),
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    for (final t in s.tills)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Material(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          child: ListTile(
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 6),
                            leading: const CircleAvatar(backgroundColor: Color(0x1A4745DB), child: Icon(Icons.point_of_sale, color: kAccent)),
                            title: Text(t.name, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 17)),
                            subtitle: t.branch != null ? Text(t.branch!) : null,
                            trailing: const Icon(Icons.chevron_right, color: kAccent),
                            onTap: () => s.setTill(t),
                          ),
                        ),
                      ),
                  ],
                ),
    );
  }
}
