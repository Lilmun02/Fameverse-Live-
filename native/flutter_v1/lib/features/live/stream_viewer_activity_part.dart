part of 'stream_viewer_live_screen.dart';

mixin _ViewerActivity on _ViewerStateBase {
  @override
  void _receiveComment(Map<String, dynamic> payload) {
    final text = (payload['text'] as String?)?.trim() ?? '';
    if (text.isEmpty || !mounted || _leaving) return;
    if (!_commentGate.accept(payload['id']?.toString())) return;
    setState(() {
      _chat.add(
        FvLiveChatMessage(
          id:
              payload['id']?.toString() ??
              '${DateTime.now().microsecondsSinceEpoch}',
          user: (payload['user'] as String?) ?? 'Fameverse viewer',
          userId: payload['userId'] as String?,
          gifterLevel: (payload['gifterLevel'] as num?)?.toInt() ?? 1,
          text: text.length > 160 ? text.substring(0, 160) : text,
        ),
      );
    });
  }

  @override
  void _receiveGift(Map<String, dynamic> payload) {
    final gift = fvGiftById(payload['giftId'] as String?);
    if (gift == null || !mounted) return;
    if (!_giftEventGate.shouldRender(payload['id']?.toString())) return;
    final quantity = ((payload['quantity'] as num?)?.toInt() ?? 1).clamp(
      1,
      100000,
    );
    final sender = (payload['sender'] as String?) ?? 'Fameverse viewer';
    final level = (payload['gifterLevel'] as num?)?.toInt() ?? 1;
    final receipt = FvLiveChatMessage(
      id:
          payload['id']?.toString() ??
          '${DateTime.now().microsecondsSinceEpoch}',
      user: sender,
      userId: payload['senderId'] as String?,
      gifterLevel: level,
      kind: 'gift',
      giftId: gift.id,
      quantity: quantity,
      text: quantity > 1
          ? '${gift.symbol} ${gift.label} · ${quantity}x combo · ${gift.cost * quantity} coins'
          : '${gift.symbol} sent ${gift.label}',
    );
    if (quantity == 1) {
      setState(() => _chat.add(receipt));
    }
    _enqueueGift(
      FvGiftPlayback(
        gift: gift,
        quantity: quantity,
        sender: sender,
        completionMessage: quantity > 1 ? receipt : null,
      ),
    );
    _scheduleCohostGiftRefresh();
  }

  @override
  void _scheduleCohostGiftRefresh() {
    if (_activeCohostUserId == null) return;
    _cohostGiftRefreshTimer?.cancel();
    _cohostGiftRefreshTimer = Timer(
      const Duration(milliseconds: 400),
      () => unawaited(_refreshCohostGiftCoins()),
    );
  }

  Future<void> _refreshCohostGiftCoins() async {
    final userId = _activeCohostUserId;
    final backend = widget.liveBackend;
    if (userId == null || backend is! FvCohostGiftBackend) return;
    try {
      final coins = await backend.loadCohostGiftCoins(
        roomId: widget.room.id,
        cohostUserId: userId,
      );
      if (mounted && _activeCohostUserId == userId) {
        setState(() => _cohostGiftCoins = coins);
      }
    } catch (_) {
      // Never display a guessed total when the authoritative RPC fails.
    }
  }

  @override
  void _startCohostGiftLease() {
    _cohostGiftLeaseTimer?.cancel();
    _cohostGiftLeaseTimer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => unawaited(_renewCohostGiftLease()),
    );
  }

  Future<void> _renewCohostGiftLease() async {
    if (!mounted ||
        _cohostGiftLeaseRenewing ||
        !_selfIsCohost ||
        _selfCohostState != 'active') {
      return;
    }
    final backend = widget.liveBackend;
    if (backend is! FvCohostGiftBackend) return;
    _cohostGiftLeaseRenewing = true;
    try {
      await backend.renewCohostGiftSession(roomId: widget.room.id);
    } catch (_) {
      // Server-side lease expires after 60 seconds if this client cannot
      // confirm its active co-host session. Never extend credit in the UI.
    } finally {
      _cohostGiftLeaseRenewing = false;
    }
  }

  void _enqueueGift(FvGiftPlayback playback) {
    _giftQueue.addAll(fvExpandGiftVisualCombo(playback));
    if (_giftPlayback == null) _playNextGift();
  }

  @override
  void _playNextGift({int? expectedSerial}) {
    if (expectedSerial != null && expectedSerial != _giftSerial) return;
    _giftTimer?.cancel();
    final completedReceipt = _giftPlayback?.completionMessage;
    if (completedReceipt != null && mounted) {
      setState(() => _chat.add(completedReceipt));
    }
    if (_giftQueue.isEmpty) {
      if (mounted) setState(() => _giftPlayback = null);
      return;
    }
    final next = _giftQueue.removeAt(0);
    if (mounted) {
      setState(() {
        _giftPlayback = next;
        _giftSerial += 1;
      });
    }
    final serial = _giftSerial;
    _giftTimer = Timer(
      fvGiftPlaybackWatchdog(next),
      () => _playNextGift(expectedSerial: serial),
    );
  }

  @override
  Future<void> _postComment() async {
    final activity = _activity;
    final draft = _comment.text;
    final text = draft.trim();
    if (activity == null || text.isEmpty || _leaving) return;
    if (!_commentGate.beginSend()) {
      if (!_commentGate.isReady) {
        _showMessage('Chat is reconnecting. Your comment is saved.');
      }
      return;
    }
    final clean = text.length > 160 ? text.substring(0, 160) : text;
    final id =
        'comment-${widget.identity.id}-${DateTime.now().microsecondsSinceEpoch}';
    final payload = <String, dynamic>{
      'id': id,
      'user': widget.viewerProfile.displayName,
      'userId': widget.identity.id,
      'gifterLevel': _gifterLevel,
      'text': clean,
    };
    try {
      await activity.send('comment', payload);
      if (!mounted || _leaving) return;
      _receiveComment(payload);
      if (_comment.text == draft) {
        _comment.clear();
        FocusManager.instance.primaryFocus?.unfocus();
      }
    } catch (_) {
      if (mounted && !_leaving) {
        _showMessage('Comment could not send. Your draft is saved.');
      }
    } finally {
      _commentGate.finishSend();
    }
  }

  Future<void> _broadcastGiftReceipt(Map<String, dynamic> payload) async {
    final activity = _activity;
    if (activity == null) {
      if (mounted) {
        _showMessage('Gift sent. Live animation sync is reconnecting.');
      }
      return;
    }

    for (var attempt = 0; attempt < 3; attempt += 1) {
      try {
        await activity.send('gift', payload);
        return;
      } catch (_) {
        if (attempt < 2) {
          await Future<void>.delayed(
            Duration(milliseconds: 180 * (attempt + 1)),
          );
        }
      }
    }

    if (mounted) {
      _showMessage('Gift sent. Live animation sync is reconnecting.');
    }
  }

  Future<bool> _sendGift(
    FvGiftDefinition gift,
    int quantity, {
    String? recipientUserId,
  }) async {
    if (_giftSending) return false;
    FocusManager.instance.primaryFocus?.unfocus();
    if (!_walletReady) {
      _showMessage('Gift wallet is reconnecting.');
      return false;
    }
    if (widget.room.hostUserId == widget.identity.id) {
      _showMessage('You cannot gift your own live.');
      return false;
    }
    if (quantity < 1 || quantity > 100000) {
      _showMessage('Gift amount must be between 1 and 100,000.');
      return false;
    }
    if (recipientUserId != null &&
        (recipientUserId != _activeCohostUserId ||
            recipientUserId == widget.identity.id)) {
      _showMessage('That co-host is not available to receive gifts.');
      return false;
    }
    final total = gift.cost * quantity;
    if (_walletBalance < total) {
      _showMessage(
        _walletBalance == 0
            ? 'Your Fame Coin balance is empty.'
            : 'Your Fame Coin balance is too low for that gift.',
      );
      return false;
    }
    setState(() => _giftSending = true);
    try {
      final backend = widget.liveBackend;
      late final FvGiftSendResult result;
      if (recipientUserId == null) {
        result = await backend.recordGift(
          roomId: widget.room.id,
          giftId: gift.id,
          quantity: quantity,
        );
      } else if (backend is FvCohostGiftBackend) {
        result = await backend.recordGiftToCohost(
          roomId: widget.room.id,
          giftId: gift.id,
          quantity: quantity,
          cohostUserId: recipientUserId,
        );
      } else {
        throw StateError('Co-host gifting is unavailable.');
      }
      final eventId = 'gift-${DateTime.now().microsecondsSinceEpoch}';
      // This receipt is presented locally; do not replay its own echo.
      _giftEventGate.shouldRender(eventId);
      final message = FvLiveChatMessage(
        id: eventId,
        user: widget.viewerProfile.displayName,
        userId: widget.identity.id,
        gifterLevel: result.level,
        kind: 'gift',
        giftId: gift.id,
        quantity: quantity,
        text: quantity > 1
            ? '${gift.symbol} ${gift.label} · ${quantity}x combo · ${gift.cost * quantity} coins'
            : '${gift.symbol} sent ${gift.label}',
      );
      if (mounted) {
        setState(() {
          _walletBalance = result.walletBalance;
          _gifterLevel = result.level;
          if (quantity == 1) _chat.add(message);
        });
      }
      _enqueueGift(
        FvGiftPlayback(
          gift: gift,
          quantity: quantity,
          sender: widget.viewerProfile.displayName,
          completionMessage: quantity > 1 ? message : null,
        ),
      );
      await _broadcastGiftReceipt(<String, dynamic>{
        'id': eventId,
        'sender': widget.viewerProfile.displayName,
        'senderId': widget.identity.id,
        'gifterLevel': result.level,
        'giftId': gift.id,
        'quantity': quantity,
        'totalCoins': total,
        'recipientId': recipientUserId ?? widget.room.hostUserId,
      });
      _scheduleCohostGiftRefresh();
      return true;
    } catch (error) {
      final text = error.toString().toLowerCase();
      if (text.contains('insufficient beta coin balance')) {
        _showMessage('Your Fame Coin balance is too low for that gift.');
      } else if (text.contains('beta wallet unavailable')) {
        _showMessage('Your Fame Coin wallet is unavailable right now.');
      } else if (text.contains('self gifting')) {
        _showMessage('You cannot gift your own live.');
      } else {
        _showMessage('Gift could not be recorded. Try again.');
      }
      return false;
    } finally {
      if (mounted) setState(() => _giftSending = false);
    }
  }

  Future<int> _refillWallet() async {
    if (!_canRefill) return _walletBalance;
    try {
      final balance = await widget.liveBackend.refillBetaWallet();
      if (mounted) setState(() => _walletBalance = balance);
      return balance;
    } catch (_) {
      if (mounted) {
        _showMessage('Test-coin refill is limited to owner/admin accounts.');
      }
      return _walletBalance;
    }
  }

  Future<void> _openCoinStore() async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => FameCoinStoreScreen(
          userId: widget.identity.id,
          onBalanceChanged: (balance) {
            if (!mounted) return;
            setState(() {
              _walletBalance = balance;
              _walletReady = true;
            });
          },
        ),
      ),
    );
    try {
      final balance = await widget.liveBackend.loadWalletBalance(
        widget.identity.id,
      );
      if (mounted) {
        setState(() {
          _walletBalance = balance;
          _walletReady = true;
        });
      }
    } catch (_) {}
  }

  @override
  void _showGiftTray() {
    FocusManager.instance.primaryFocus?.unfocus();
    // The recipient selector lives inside the gift tray, never over Live.
    final cohostId = _activeCohostUserId == widget.identity.id
        ? null
        : _activeCohostUserId;
    String? recipientId;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF140D1B),
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, setSheetState) => NativeGiftTray(
          coins: _walletBalance,
          canRefill: _canRefill,
          recipientSelector: cohostId == null
              ? null
              : Row(
                  children: [
                    const Text('Gift to'),
                    const SizedBox(width: 8),
                    TextButton(
                      key: const Key('gift-recipient-host'),
                      onPressed: () => setSheetState(() => recipientId = null),
                      child: Text(
                        'Host',
                        style: TextStyle(
                          color: recipientId == null
                              ? const Color(0xFFAD73FF)
                              : Colors.white70,
                        ),
                      ),
                    ),
                    TextButton(
                      key: const Key('gift-recipient-cohost'),
                      onPressed: () {
                        setSheetState(() => recipientId = cohostId);
                      },
                      child: Text(
                        'Co-host',
                        style: TextStyle(
                          color: recipientId == cohostId
                              ? const Color(0xFFAD73FF)
                              : Colors.white70,
                        ),
                      ),
                    ),
                  ],
                ),
          onSend: (gift, quantity) =>
              _sendGift(gift, quantity, recipientUserId: recipientId),
          onRefill: _refillWallet,
          onBuyCoins: () {
            Navigator.of(sheetContext).pop();
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) unawaited(_openCoinStore());
            });
          },
        ),
      ),
    ).then((_) {
      if (mounted) setState(() {});
    });
  }
}
