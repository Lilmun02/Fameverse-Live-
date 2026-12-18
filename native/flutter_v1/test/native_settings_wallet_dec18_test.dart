import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final settings = File(
    'lib/features/profile/native_profile_settings_part.dart',
  ).readAsStringSync();

  test('Native wallet keeps store and creator routes together', () {
    final start = settings.indexOf("_section('CREATOR & WALLET'");
    final end = settings.indexOf("_section('ACCOUNT'");
    expect(start, greaterThanOrEqualTo(0));
    expect(end, greaterThan(start));
    final group = settings.substring(start, end);
    expect(group, contains('_WalletCard(userId: profile.id)'));
    expect(group, contains('onTap: widget.onCreatorStudio'));
    expect(settings, contains('onTap: _loading ? null : _openStore'));
    expect(settings, contains('FameCoinStoreScreen('));
  });

  test('Missing balances stay unavailable and can be retried', () {
    final wallet = settings.split('class _Build23SettingsScreen').first;
    expect(wallet, isNot(contains('?? 0')));
    expect(wallet, contains('Balance unavailable'));
    expect(wallet, contains('onPressed: _load'));
    expect(wallet, contains('request != _request'));
    expect(wallet, contains('oldWidget.userId != widget.userId'));
  });
}
