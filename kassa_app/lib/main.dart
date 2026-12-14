import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'dart:io' show Platform;

import 'screens/kassa_flow.dart';
import 'screens/login_screen.dart';
import 'screens/web_home.dart';
import 'services/app_state.dart';

const kAccent = Color(0xFF4745DB);
const kInk = Color(0xFF14142B);
const kBg = Color(0xFFF2F2F7);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: kBg,
    statusBarIconBrightness: Brightness.dark,
    systemNavigationBarColor: Colors.white,
    systemNavigationBarIconBrightness: Brightness.dark,
  ));
  await AppState.I.init();
  runApp(const MerkoKassa());
}

class MerkoKassa extends StatelessWidget {
  const MerkoKassa({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = ColorScheme.fromSeed(seedColor: kAccent, primary: kAccent, surface: Colors.white);
    return MaterialApp(
      title: 'Merko',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: scheme,
        scaffoldBackgroundColor: kBg,
        appBarTheme: const AppBarTheme(
          backgroundColor: Colors.white,
          foregroundColor: kInk,
          elevation: 0,
          scrolledUnderElevation: 0,
          centerTitle: false,
          titleTextStyle: TextStyle(color: kInk, fontSize: 20, fontWeight: FontWeight.w700),
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            backgroundColor: kAccent,
            minimumSize: const Size.fromHeight(54),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            textStyle: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: const Color(0xFFF0F0F5),
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(16),
            borderSide: const BorderSide(color: kAccent, width: 1.6),
          ),
          contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        ),
        textSelectionTheme: const TextSelectionThemeData(cursorColor: kAccent),
      ),
      home: const Root(),
    );
  }
}

/// Telefonda: Merko saytining o'zi (kirish, kassa va hamma bo'limlar — telefondagi saytdagidek).
/// Windows'da hozircha ilova kassasi (sayt brauzerda ochiladi).
class Root extends StatelessWidget {
  const Root({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppState.I,
      builder: (context, _) {
        final s = AppState.I;
        if (!s.ready) return const Scaffold(body: Center(child: CircularProgressIndicator()));
        // Telefonda — saytning o'zi (kirish ham, kassa ham — telefondagi saytdagidek)
        if (Platform.isAndroid || Platform.isIOS) return const WebHome();
        if (!s.loggedIn) return const LoginScreen();
        return const KassaFlow();
      },
    );
  }
}
