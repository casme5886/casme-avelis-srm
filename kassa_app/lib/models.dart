// Merko Kassa — ma'lumot modellari.

double _d(dynamic v) => v == null ? 0 : (v is num ? v.toDouble() : double.tryParse('$v') ?? 0);

class Product {
  final String id;
  final String sku;
  final String? barcode;
  final String name;
  final double price;
  final double? wholesale;
  final String unit;
  final bool freePrice;
  final String? category;
  double stock;
  final String? image;
  late final String search;

  Product({
    required this.id,
    required this.sku,
    this.barcode,
    required this.name,
    required this.price,
    this.wholesale,
    required this.unit,
    required this.freePrice,
    this.category,
    required this.stock,
    this.image,
  }) {
    search = '${name.toLowerCase()} ${sku.toLowerCase()} ${barcode ?? ''}';
  }

  factory Product.fromJson(Map<String, dynamic> j) => Product(
        id: j['id'] as String,
        sku: (j['sku'] ?? '') as String,
        barcode: j['barcode'] as String?,
        name: (j['name'] ?? '') as String,
        price: _d(j['price']),
        wholesale: j['wholesale'] == null ? null : _d(j['wholesale']),
        unit: (j['unit'] ?? 'dona') as String,
        freePrice: j['freePrice'] == true,
        category: j['category'] as String?,
        stock: _d(j['stock']),
        image: j['image'] as String?,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'sku': sku,
        'barcode': barcode,
        'name': name,
        'price': price,
        'wholesale': wholesale,
        'unit': unit,
        'freePrice': freePrice,
        'category': category,
        'stock': stock,
        'image': image,
      };
}

class Customer {
  final String id;
  final String name;
  final String phone;
  final double bonus;
  late final String search;

  Customer({required this.id, required this.name, required this.phone, required this.bonus}) {
    search = '${name.toLowerCase()} ${phone.replaceAll(RegExp(r'\D'), '')}';
  }

  factory Customer.fromJson(Map<String, dynamic> j) =>
      Customer(id: j['id'] as String, name: (j['name'] ?? '') as String, phone: (j['phone'] ?? '') as String, bonus: _d(j['bonus']));

  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'phone': phone, 'bonus': bonus};
}

class CartLine {
  final Product product;
  double qty;
  double price;

  CartLine(this.product, {this.qty = 1, double? price}) : price = price ?? product.price;

  double get sum => qty * price;
}

class PayMethod {
  final String type;
  final String name;
  const PayMethod(this.type, this.name);
}

/// Telefonda saqlanadigan sotuv (navbat + tarix).
class Sale {
  final String clientId;
  final String createdAt;
  final String tillId;
  final String shiftId;
  final List<Map<String, dynamic>> items; // {product_id, name, quantity, price}
  final List<Map<String, dynamic>> payments; // {payment_type, name, amount}
  final String? customerId;
  final String? customerName;
  final double discount;
  final double bonusUsed;
  final double total;
  final bool offline;
  String status; // pending | synced | error
  String? orderNumber;
  String? error;

  Sale({
    required this.clientId,
    required this.createdAt,
    required this.tillId,
    required this.shiftId,
    required this.items,
    required this.payments,
    this.customerId,
    this.customerName,
    required this.discount,
    required this.bonusUsed,
    required this.total,
    required this.offline,
    this.status = 'pending',
    this.orderNumber,
    this.error,
  });

  factory Sale.fromJson(Map<String, dynamic> j) => Sale(
        clientId: j['clientId'] as String,
        createdAt: j['createdAt'] as String,
        tillId: j['tillId'] as String,
        shiftId: j['shiftId'] as String,
        items: (j['items'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList(),
        payments: (j['payments'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList(),
        customerId: j['customerId'] as String?,
        customerName: j['customerName'] as String?,
        discount: _d(j['discount']),
        bonusUsed: _d(j['bonusUsed']),
        total: _d(j['total']),
        offline: j['offline'] == true,
        status: (j['status'] ?? 'pending') as String,
        orderNumber: j['orderNumber'] as String?,
        error: j['error'] as String?,
      );

  Map<String, dynamic> toJson() => {
        'clientId': clientId,
        'createdAt': createdAt,
        'tillId': tillId,
        'shiftId': shiftId,
        'items': items,
        'payments': payments,
        'customerId': customerId,
        'customerName': customerName,
        'discount': discount,
        'bonusUsed': bonusUsed,
        'total': total,
        'offline': offline,
        'status': status,
        'orderNumber': orderNumber,
        'error': error,
      };

  Map<String, dynamic> toApi() => {
        'clientId': clientId,
        'tillId': tillId,
        'shiftId': shiftId,
        'items': items.map((i) => {'product_id': i['product_id'], 'quantity': i['quantity'], 'price': i['price']}).toList(),
        'payments': payments.map((p) => {'payment_type': p['payment_type'], 'amount': p['amount']}).toList(),
        'customerId': customerId,
        'discountAmount': discount,
        'bonusRedeemAmount': bonusUsed,
        'offline': offline,
        'createdAt': createdAt,
      };
}

String money(num v) {
  final neg = v < 0;
  final s = v.abs().round().toString();
  final b = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(' ');
    b.write(s[i]);
  }
  return '${neg ? '-' : ''}$b';
}

String qtyStr(double q) => q == q.roundToDouble() ? q.round().toString() : q.toStringAsFixed(2);
