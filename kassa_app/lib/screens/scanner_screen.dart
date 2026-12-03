import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

/// Uzluksiz skaner: har bir yangi shtrix-kod `onCode` ga beriladi.
/// Bir xil kod kamerada turaversa qayta qo'shilmaydi (1,2 soniya kadrdan chiqishi kerak).
class ScannerScreen extends StatefulWidget {
  final String? Function(String code) onCode;
  const ScannerScreen({super.key, required this.onCode});

  @override
  State<ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<ScannerScreen> {
  final _ctrl = MobileScannerController(detectionSpeed: DetectionSpeed.normal, formats: const [BarcodeFormat.all]);
  String? _last;
  DateTime _lastSeen = DateTime.fromMillisecondsSinceEpoch(0);
  String? _msg;
  bool _ok = true;

  void _detect(BarcodeCapture c) {
    if (c.barcodes.isEmpty) return;
    final code = c.barcodes.first.rawValue;
    if (code == null || code.isEmpty) return;
    final now = DateTime.now();
    if (code == _last && now.difference(_lastSeen).inMilliseconds < 1200) {
      _lastSeen = now;
      return;
    }
    _last = code;
    _lastSeen = now;
    final res = widget.onCode(code);
    HapticFeedback.mediumImpact();
    if (res == null) SystemSound.play(SystemSoundType.click);
    setState(() {
      _ok = res == null;
      _msg = res ?? 'Qo\'shildi';
    });
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(children: [
        MobileScanner(controller: _ctrl, onDetect: _detect),
        Center(
          child: Container(
            width: 280,
            height: 170,
            decoration: BoxDecoration(border: Border.all(color: Colors.white, width: 3), borderRadius: BorderRadius.circular(18)),
          ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              IconButton.filled(
                style: IconButton.styleFrom(backgroundColor: Colors.black54),
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.close, color: Colors.white),
              ),
              const Spacer(),
              IconButton.filled(
                style: IconButton.styleFrom(backgroundColor: Colors.black54),
                onPressed: () => _ctrl.toggleTorch(),
                icon: const Icon(Icons.flashlight_on, color: Colors.white),
              ),
            ]),
          ),
        ),
        if (_msg != null)
          Positioned(
            left: 20,
            right: 20,
            bottom: 40,
            child: SafeArea(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                decoration: BoxDecoration(color: _ok ? const Color(0xFF16A34A) : const Color(0xFFDC2626), borderRadius: BorderRadius.circular(16)),
                child: Text(_msg!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w600)),
              ),
            ),
          ),
      ]),
    );
  }
}
