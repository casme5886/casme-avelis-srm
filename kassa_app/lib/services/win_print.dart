import 'dart:ffi';

import 'package:ffi/ffi.dart';

/// Windows: kompyuterga o'rnatilgan printerlar ro'yxati va ESC/POS baytlarni
/// to'g'ridan-to'g'ri (RAW) yuborish — winspool.drv orqali.
/// USB, Bluetooth yoki tarmoq printeri — Windows'da drayveri o'rnatilgan bo'lsa bas.

final class _PrinterInfo4 extends Struct {
  external Pointer<Utf16> name;
  external Pointer<Utf16> server;
  @Uint32()
  external int attributes;
}

final class _DocInfo1 extends Struct {
  external Pointer<Utf16> docName;
  external Pointer<Utf16> outputFile;
  external Pointer<Utf16> dataType;
}

final DynamicLibrary _ws = DynamicLibrary.open('winspool.drv');

final int Function(int, Pointer<Utf16>, int, Pointer<Uint8>, int, Pointer<Uint32>, Pointer<Uint32>) _enumPrinters = _ws.lookupFunction<
    Int32 Function(Uint32, Pointer<Utf16>, Uint32, Pointer<Uint8>, Uint32, Pointer<Uint32>, Pointer<Uint32>),
    int Function(int, Pointer<Utf16>, int, Pointer<Uint8>, int, Pointer<Uint32>, Pointer<Uint32>)>('EnumPrintersW');

final int Function(Pointer<Utf16>, Pointer<IntPtr>, Pointer<Void>) _openPrinter =
    _ws.lookupFunction<Int32 Function(Pointer<Utf16>, Pointer<IntPtr>, Pointer<Void>), int Function(Pointer<Utf16>, Pointer<IntPtr>, Pointer<Void>)>('OpenPrinterW');

final int Function(int, int, Pointer<_DocInfo1>) _startDoc =
    _ws.lookupFunction<Uint32 Function(IntPtr, Uint32, Pointer<_DocInfo1>), int Function(int, int, Pointer<_DocInfo1>)>('StartDocPrinterW');

final int Function(int) _startPage = _ws.lookupFunction<Int32 Function(IntPtr), int Function(int)>('StartPagePrinter');
final int Function(int) _endPage = _ws.lookupFunction<Int32 Function(IntPtr), int Function(int)>('EndPagePrinter');
final int Function(int) _endDoc = _ws.lookupFunction<Int32 Function(IntPtr), int Function(int)>('EndDocPrinter');
final int Function(int) _close = _ws.lookupFunction<Int32 Function(IntPtr), int Function(int)>('ClosePrinter');

final int Function(int, Pointer<Uint8>, int, Pointer<Uint32>) _write =
    _ws.lookupFunction<Int32 Function(IntPtr, Pointer<Uint8>, Uint32, Pointer<Uint32>), int Function(int, Pointer<Uint8>, int, Pointer<Uint32>)>('WritePrinter');

const _enumLocal = 0x2;
const _enumConnections = 0x4;

List<String> windowsPrinters() {
  final needed = calloc<Uint32>();
  final count = calloc<Uint32>();
  try {
    _enumPrinters(_enumLocal | _enumConnections, nullptr, 4, nullptr, 0, needed, count);
    if (needed.value == 0) return [];
    final buf = calloc<Uint8>(needed.value);
    try {
      if (_enumPrinters(_enumLocal | _enumConnections, nullptr, 4, buf, needed.value, needed, count) == 0) return [];
      final items = buf.cast<_PrinterInfo4>();
      return [for (var i = 0; i < count.value; i++) items[i].name.toDartString()];
    } finally {
      calloc.free(buf);
    }
  } finally {
    calloc.free(needed);
    calloc.free(count);
  }
}

void windowsPrintRaw(String printer, List<int> bytes) {
  final name = printer.toNativeUtf16();
  final handle = calloc<IntPtr>();
  final doc = calloc<_DocInfo1>();
  final docName = 'Merko chek'.toNativeUtf16();
  final type = 'RAW'.toNativeUtf16();
  final data = calloc<Uint8>(bytes.length);
  final written = calloc<Uint32>();
  try {
    if (_openPrinter(name, handle, nullptr) == 0) throw Exception('Printer topilmadi: $printer');
    final h = handle.value;
    try {
      doc.ref
        ..docName = docName
        ..outputFile = nullptr
        ..dataType = type;
      if (_startDoc(h, 1, doc) == 0) throw Exception('Printer band yoki o\'chiq');
      _startPage(h);
      data.asTypedList(bytes.length).setAll(0, bytes);
      final ok = _write(h, data, bytes.length, written);
      _endPage(h);
      _endDoc(h);
      if (ok == 0 || written.value != bytes.length) throw Exception('Chop etishda xato');
    } finally {
      _close(h);
    }
  } finally {
    calloc.free(name);
    calloc.free(handle);
    calloc.free(doc);
    calloc.free(docName);
    calloc.free(type);
    calloc.free(data);
    calloc.free(written);
  }
}
