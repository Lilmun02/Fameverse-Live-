part of 'native_live_components.dart';

class NativeGiftTray extends StatefulWidget {
  const NativeGiftTray({
    required this.coins,
    required this.canRefill,
    required this.onSend,
    required this.onRefill,
    this.onBuyCoins,
    this.onExchange,
    this.recipientSelector,
    super.key,
  });

  final int coins;
  final bool canRefill;
  final Future<bool> Function(FvGiftDefinition gift, int quantity)? onSend;
  final Future<int> Function() onRefill;
  final VoidCallback? onBuyCoins;
  final VoidCallback? onExchange;
  final Widget? recipientSelector;

  @override
  State<NativeGiftTray> createState() => _NativeGiftTrayState();
}

class _NativeGiftTrayState extends State<NativeGiftTray> {
  static const _categories = <(String, String)>[
    ('trending', 'Trending'),
    ('support', 'Support'),
    ('fun', 'Fun'),
    ('luxury', 'Luxury'),
    ('fameverse', 'Fameverse'),
  ];

  static const _trendingIds = <String>{
    'rose',
    'heart',
    'fire',
    'star',
    'planet',
    'galaxy',
    'welcome-to-fameverse',
    'fame-burst',
  };

  String _category = 'trending';
  String _selectedId = 'rose';
  bool _sending = false;
  bool _refilling = false;
  late int _coins;

  bool _matchesCategory(FvGiftDefinition gift, String category) {
    switch (category) {
      case 'trending':
        return _trendingIds.contains(gift.id);
      case 'support':
        return gift.cost <= 10;
      case 'fun':
        return const <String>{
          'reactions',
          'snacks',
          'flowers',
          'celebrate',
          'creator',
          'sports',
          'animals',
        }.contains(gift.category);
      case 'luxury':
        return gift.cost >= 40 && gift.cost < 1000;
      case 'fameverse':
        return gift.category == 'fameverse';
      default:
        return false;
    }
  }

  List<FvGiftDefinition> get _visible =>
      fvGiftCatalog.where((gift) => _matchesCategory(gift, _category)).toList();

  FvGiftDefinition get _selected {
    final selected = fvGiftById(_selectedId);
    if (selected != null) return selected;
    final visible = _visible;
    return visible.isNotEmpty ? visible.first : fvGiftCatalog.first;
  }

  @override
  void initState() {
    super.initState();
    _coins = widget.coins;
  }

  @override
  void didUpdateWidget(covariant NativeGiftTray oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.coins != widget.coins && widget.coins != _coins) {
      _coins = widget.coins;
    }
  }

  Future<void> _send(int quantity) async {
    final send = widget.onSend;
    if (_sending || send == null) return;
    final gift = _selected;
    setState(() => _sending = true);
    final sent = await send(gift, quantity);
    if (!mounted) return;
    if (sent) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _sending = false);
  }

  Future<void> _refill() async {
    if (_refilling) return;
    setState(() => _refilling = true);
    try {
      final balance = await widget.onRefill();
      if (mounted) setState(() => _coins = balance);
    } finally {
      if (mounted) setState(() => _refilling = false);
    }
  }

  Future<void> _customAmount() async {
    if (widget.onSend == null) return;
    var quantity = 1;
    final accepted = await showModalBottomSheet<int>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF17101F),
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            void setQuantity(int value) {
              setModalState(() => quantity = value.clamp(1, 100000));
            }

            return SafeArea(
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  20,
                  16,
                  20,
                  20 + MediaQuery.viewInsetsOf(context).bottom,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 44,
                      height: 5,
                      decoration: BoxDecoration(
                        color: Colors.white24,
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        NativeGiftTrayVisual(gift: _selected, size: 50),
                        const SizedBox(width: 10),
                        Flexible(
                          child: Text(
                            _selected.label,
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 18),
                    Row(
                      children: [
                        IconButton.filledTonal(
                          onPressed: () => setQuantity(quantity - 1),
                          icon: const Icon(Icons.remove),
                        ),
                        Expanded(
                          child: TextFormField(
                            initialValue: '$quantity',
                            textAlign: TextAlign.center,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(
                              labelText: 'Quantity',
                            ),
                            onChanged: (value) {
                              final parsed = int.tryParse(value);
                              if (parsed != null) setQuantity(parsed);
                            },
                          ),
                        ),
                        IconButton.filledTonal(
                          onPressed: () => setQuantity(quantity + 1),
                          icon: const Icon(Icons.add),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      children: [5, 10, 25, 50]
                          .map(
                            (value) => ActionChip(
                              label: Text('×$value'),
                              onPressed: () => setQuantity(value),
                            ),
                          )
                          .toList(),
                    ),
                    const SizedBox(height: 18),
                    Row(
                      children: [
                        const Text('Total cost'),
                        const Spacer(),
                        Text(
                          '🪙 ${_selected.cost * quantity}',
                          style: const TextStyle(fontWeight: FontWeight.w900),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: () => Navigator.of(context).pop(quantity),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(52),
                      ),
                      child: Text('Send ×$quantity'),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
    if (accepted != null && mounted) await _send(accepted);
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 44,
              height: 5,
              decoration: BoxDecoration(
                color: Colors.white24,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'GIFTS',
                      style: TextStyle(
                        color: Color(0xFFB98CFF),
                        fontSize: 11,
                        fontWeight: FontWeight.w900,
                        letterSpacing: 1.2,
                      ),
                    ),
                    Text(
                      'Send a Gift',
                      style: TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ],
                ),
                const Spacer(),
                Chip(label: Text('🪙 $_coins')),
              ],
            ),
            const SizedBox(height: 8),
            if (widget.recipientSelector != null) ...[
              widget.recipientSelector!,
              const SizedBox(height: 8),
            ],
            SizedBox(
              height: 38,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _categories.length,
                separatorBuilder: (_, __) => const SizedBox(width: 7),
                itemBuilder: (context, index) {
                  final item = _categories[index];
                  return ChoiceChip(
                    key: Key('gift-category-${item.$1}'),
                    label: Text(item.$2),
                    selected: _category == item.$1,
                    onSelected: (_) {
                      final visible = fvGiftCatalog
                          .where((gift) => _matchesCategory(gift, item.$1))
                          .toList();
                      setState(() {
                        _category = item.$1;
                        if (visible.isNotEmpty &&
                            !visible.any((gift) => gift.id == _selectedId)) {
                          _selectedId = visible.first.id;
                        }
                      });
                    },
                  );
                },
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 220,
              child: GridView.builder(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 3,
                  childAspectRatio: .9,
                  crossAxisSpacing: 8,
                  mainAxisSpacing: 8,
                ),
                itemCount: _visible.length,
                itemBuilder: (context, index) {
                  final gift = _visible[index];
                  final selected = gift.id == _selectedId;
                  return InkWell(
                    key: Key('gift-tile-${gift.id}'),
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => setState(() => _selectedId = gift.id),
                    child: Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: selected
                            ? const Color(0xFF352148)
                            : const Color(0xFF21182A),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: selected
                              ? const Color(0xFFAD73FF)
                              : Colors.white10,
                        ),
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          NativeGiftTrayVisual(gift: gift, size: 44),
                          const SizedBox(height: 5),
                          Text(
                            gift.label,
                            textAlign: TextAlign.center,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          Text(
                            '🪙 ${gift.cost}',
                            style: const TextStyle(
                              fontSize: 10,
                              color: Color(0xFFCFC4D5),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            Row(
              children: [
                NativeGiftTrayVisual(gift: _selected, size: 38),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    _selected.label,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w900),
                  ),
                ),
                if (widget.onSend != null)
                  TextButton(
                    onPressed: _sending ? null : _customAmount,
                    child: const Text('Custom'),
                  ),
                if (widget.onSend != null)
                  FilledButton(
                    onPressed: _sending ? null : () => _send(1),
                    child: Text(
                      _sending ? 'Sending…' : 'Send · 🪙 ${_selected.cost}',
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            if (widget.onSend == null)
              const Text('Browse gifts while hosting.')
            else
              Row(
                children: [
                  const Text(
                    'Fame Coin balance',
                    style: TextStyle(color: Color(0xFFAFA4B6), fontSize: 12),
                  ),
                  const Spacer(),
                  if (widget.onBuyCoins != null)
                    TextButton(
                      key: const Key('gift-tray-buy-coins'),
                      onPressed: _sending ? null : widget.onBuyCoins,
                      child: const Text('Buy coins'),
                    ),
                  if (widget.onExchange != null)
                    TextButton(
                      key: const Key('gift-tray-coin-exchange'),
                      onPressed: _sending ? null : widget.onExchange,
                      child: const Text('Exchange earnings'),
                    ),
                  if (widget.canRefill)
                    TextButton(
                      onPressed: _sending || _refilling ? null : _refill,
                      child: Text(_refilling ? 'Adding…' : '+10K QA'),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
