import 'dart:io' show Platform;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../services/app_state.dart';
import 'common.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phone = TextEditingController();
  final _pass = TextEditingController();
  bool _busy = false;
  bool _show = false;
  String? _err;

  Future<void> _go() async {
    final digits = _phone.text.replaceAll(RegExp(r'\D'), '');
    if (digits.length != 9) {
      setState(() => _err = 'Telefon raqamni to\'liq kiriting');
      return;
    }
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      await AppState.I.login('+998$digits', _pass.text);
    } catch (e) {
      setState(() => _err = e.toString().contains('Socket') || e.toString().contains('Timeout') ? 'Internet yo\'q' : e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(child: Image.asset('assets/mark.png', height: 64)),
                  const SizedBox(height: 18),
                  Text(Platform.isWindows ? 'Merko Kassa' : 'Merko', textAlign: TextAlign.center, style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: kInk)),
                  const SizedBox(height: 6),
                  Text(Platform.isWindows ? 'Internetsiz ham ishlaydigan kassa' : 'Do\'kon boshqaruvi va internetsiz kassa', textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, color: kGray)),
                  const SizedBox(height: 32),
                  TextField(
                    controller: _phone,
                    keyboardType: TextInputType.phone,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(9)],
                    style: const TextStyle(fontSize: 18),
                    decoration: const InputDecoration(
                      prefixText: '+998 ',
                      prefixStyle: TextStyle(fontSize: 18, color: kInk),
                      hintText: '90 123 45 67',
                      labelText: 'Telefon raqam',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _pass,
                    obscureText: !_show,
                    onSubmitted: (_) => _go(),
                    style: const TextStyle(fontSize: 18),
                    decoration: InputDecoration(
                      labelText: 'Parol',
                      suffixIcon: IconButton(
                        icon: Icon(_show ? Icons.visibility_off : Icons.visibility),
                        onPressed: () => setState(() => _show = !_show),
                      ),
                    ),
                  ),
                  if (_err != null) ...[
                    const SizedBox(height: 12),
                    Text(_err!, style: const TextStyle(color: kRed, fontSize: 14)),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _busy ? null : _go,
                    child: _busy
                        ? const SizedBox(height: 22, width: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                        : const Text('Kirish'),
                  ),
                  const SizedBox(height: 16),
                  const Text('Merko hisobingizdagi telefon va parol bilan kiring.', textAlign: TextAlign.center, style: TextStyle(color: kGray, fontSize: 13)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
