import 'package:flutter/material.dart';

const kAccent = Color(0xFF4745DB);
const kInk = Color(0xFF14142B);
const kGray = Color(0xFF8E8EA0);
const kGreen = Color(0xFF16A34A);
const kRed = Color(0xFFDC2626);
const kAmber = Color(0xFFD97706);

void toast(BuildContext context, String msg, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(msg),
      behavior: SnackBarBehavior.floating,
      backgroundColor: error ? kRed : kInk,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ));
}

class Card2 extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  const Card2({super.key, required this.child, this.padding = const EdgeInsets.all(16)});

  @override
  Widget build(BuildContext context) => Container(
        padding: padding,
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22)),
        child: child,
      );
}

/// Raqamni "1 250 000" ko'rinishida yozish uchun.
double parseNum(String s) => double.tryParse(s.replaceAll(RegExp(r'[^0-9.]'), '')) ?? 0;
