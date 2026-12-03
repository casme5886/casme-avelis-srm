import 'package:flutter/material.dart';

import '../services/app_state.dart';
import 'pos_screen.dart';
import 'shift_screen.dart';
import 'till_screen.dart';

/// Kassa: kassani tanlash → smena → sotuv. Internetsiz ishlaydi.
class KassaFlow extends StatelessWidget {
  const KassaFlow({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppState.I,
      builder: (context, _) {
        final s = AppState.I;
        if (s.till == null) return const TillScreen();
        if (s.shiftId == null) return const ShiftScreen();
        return const PosScreen();
      },
    );
  }
}
