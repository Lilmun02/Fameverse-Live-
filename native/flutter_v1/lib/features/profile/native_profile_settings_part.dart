part of 'native_profile_build23.dart';

class _WalletCard extends StatefulWidget {
  const _WalletCard({required this.userId});
  final String userId;

  @override
  State<_WalletCard> createState() => _WalletCardState();
}

class _WalletCardState extends State<_WalletCard> {
  int? _balance;
  bool _loading = true;
  bool _failed = false;

  @override
  void didUpdateWidget(_WalletCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.userId != widget.userId) {
      _balance = null;
      _load();
    }
  }

  int _request = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final row = await Supabase.instance.client
          .from('beta_coin_wallets')
          .select('balance')
          .eq('user_id', widget.userId)
          .maybeSingle();
      if (!mounted || request != _request) return;
      final balance = row?['balance'];
      if (balance is! num) throw const FormatException();
      setState(() {
        _balance = balance.toInt();
        _loading = false;
      });
    } catch (_) {
      if (!mounted || request != _request) return;
      setState(() {
        _loading = false;
        _failed = true;
      });
    }
  }

  Future<void> _openStore() async {
    final userId = widget.userId;
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => FameCoinStoreScreen(
          userId: widget.userId,
          onBalanceChanged: (balance) {
            if (mounted && widget.userId == userId) {
              setState(() => _balance = balance);
            }
          },
        ),
      ),
    );
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    final balance = _balance;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        gradient: const LinearGradient(
          colors: [Color(0xFF452361), Color(0xFF241732)],
        ),
      ),
      child: Column(
        children: [
          _RowItem(
            label: 'Fame Coins',
            value: balance == null
                ? (_loading ? 'Loading coin balance…' : 'Balance unavailable')
                : '$balance coins · Purchases and gifting',
            icon: Icons.toll_rounded,
            onTap: _loading ? null : _openStore,
          ),
          if (_failed)
            TextButton.icon(
              onPressed: _load,
              icon: const Icon(Icons.refresh_rounded),
              label: Text(
                balance == null ? 'Retry balance' : 'Last known · Retry',
              ),
            ),
        ],
      ),
    );
  }
}

class _Build23SettingsScreen extends StatefulWidget {
  const _Build23SettingsScreen({
    required this.profile,
    required this.isOwner,
    required this.betaStatus,
    required this.onEdit,
    required this.onCreatorStudio,
    required this.onFirstVerse,
    required this.onPolicies,
    required this.onSignOut,
  });

  final FvProfile profile;
  final bool isOwner;
  final FvBetaProgramStatus betaStatus;
  final VoidCallback onEdit;
  final VoidCallback onCreatorStudio;
  final VoidCallback? onFirstVerse;
  final VoidCallback onPolicies;
  final Future<void> Function() onSignOut;

  @override
  State<_Build23SettingsScreen> createState() => _Build23SettingsScreenState();
}

class _Build23SettingsScreenState extends State<_Build23SettingsScreen> {
  String _search = '';

  bool _matches(String section, String label) {
    return _search.isEmpty ||
        section.toLowerCase().contains(_search) ||
        label.toLowerCase().contains(_search);
  }

  Widget _section(String title, List<({String label, Widget child})> entries) {
    final visible = entries
        .where((entry) => _matches(title, entry.label))
        .map((entry) => entry.child)
        .toList();
    if (visible.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 22),
      child: _Section(title: title, children: visible),
    );
  }

  Future<void> _signOut() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Sign out?'),
        content: const Text('You can sign back in to Fameverse at any time.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Sign out'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await widget.onSignOut();
    if (mounted) {
      Navigator.of(context).popUntil((route) => route.isFirst);
    }
  }

  @override
  Widget build(BuildContext context) {
    final profile = widget.profile;
    final isOwner = widget.isOwner;
    final showFirstVerse =
        !isOwner &&
        widget.onFirstVerse != null &&
        _matches('FIRST VERSE', 'First Verse');

    return Scaffold(
      key: const Key('build23-settings-screen'),
      backgroundColor: const Color(0xFF100D16),
      appBar: AppBar(
        backgroundColor: const Color(0xFF100D16),
        title: const FvRunningPatchTitle(),
        centerTitle: true,
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 10, 18, 34),
          children: [
            const Text(
              'Settings',
              style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 14),
            TextField(
              key: const Key('settings-search-field'),
              autocorrect: false,
              onChanged: (value) {
                setState(() => _search = value.trim().toLowerCase());
              },
              decoration: InputDecoration(
                hintText: 'Search settings',
                prefixIcon: const Icon(Icons.search_rounded),
                filled: true,
                fillColor: const Color(0xFF292331),
                border: OutlineInputBorder(
                  borderSide: BorderSide.none,
                  borderRadius: BorderRadius.circular(15),
                ),
              ),
            ),
            const SizedBox(height: 18),
            Row(
              children: [
                CircleAvatar(
                  backgroundColor: const Color(0xFF423052),
                  child: Text(profile.initial),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        profile.displayName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontWeight: FontWeight.w900),
                      ),
                      Text(
                        profile.handle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Color(0xFFAFA0BA),
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 22),
            _section('CREATOR & WALLET', [
              (
                label: 'Fame Coins wallet balance purchases gifts',
                child: _WalletCard(userId: profile.id),
              ),
              (
                label: 'Creator Studio My Creator Account earnings '
                    'verification withdrawal payouts',
                child: _RowItem(
                  label: isOwner ? 'My Creator Account' : 'Creator Studio',
                  value: 'Earnings, verification and payouts',
                  icon: Icons.workspace_premium_outlined,
                  onTap: widget.onCreatorStudio,
                ),
              ),
            ]),
            _section('ACCOUNT', [
              (
                label: 'Edit profile name username photo bio',
                child: _RowItem(
                  label: 'Edit profile',
                  value: 'Name, photo, username and bio',
                  icon: Icons.person_outline_rounded,
                  onTap: widget.onEdit,
                ),
              ),
              (
                label: 'Account and security',
                child: const _RowItem(
                  label: 'Account & security',
                  value: 'Coming soon · Account protection',
                  icon: Icons.lock_outline_rounded,
                  onTap: null,
                ),
              ),
              (
                label: 'Privacy',
                child: const _RowItem(
                  label: 'Privacy',
                  value: 'Coming soon · Account privacy controls',
                  icon: Icons.shield_outlined,
                  onTap: null,
                ),
              ),
            ]),
            _section('PREFERENCES', [
              (
                label: 'Notifications',
                child: const _RowItem(
                  label: 'Notifications',
                  value: 'Coming soon · Alert preferences',
                  icon: Icons.notifications_none_rounded,
                  onTap: null,
                ),
              ),
              (
                label: 'Live preferences camera microphone co-host chat',
                child: const _RowItem(
                  label: 'Live preferences',
                  value: 'Coming soon · Hosting and chat controls',
                  icon: Icons.tune_rounded,
                  onTap: null,
                ),
              ),
            ]),
            if (showFirstVerse) ...[
              const Padding(
                padding: EdgeInsets.only(left: 4),
                child: Text(
                  'FIRST VERSE',
                  style: TextStyle(
                    color: Color(0xFF8D8191),
                    fontSize: 11,
                    fontWeight: FontWeight.w900,
                    letterSpacing: 1.15,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              _FirstVerseSettingsCard(
                status: widget.betaStatus,
                onTap: widget.onFirstVerse,
              ),
              const SizedBox(height: 22),
            ],
            _section('SAFETY & ACCOUNT', [
              (
                label: 'Safety and legal policy terms community guidelines',
                child: _RowItem(
                  label: 'Safety & legal',
                  value: 'Terms, privacy, community and creator rules',
                  icon: Icons.shield_outlined,
                  onTap: widget.onPolicies,
                ),
              ),
              (
                label: 'Help and support',
                child: const _RowItem(
                  label: 'Help & support',
                  value: 'Coming soon · Support center',
                  icon: Icons.help_outline_rounded,
                  onTap: null,
                ),
              ),
              (
                label: 'Sign out',
                child: _RowItem(
                  label: 'Sign out',
                  value: 'Sign out of this Fameverse account',
                  icon: Icons.logout_rounded,
                  danger: true,
                  onTap: _signOut,
                ),
              ),
            ]),
          ],
        ),
      ),
    );
  }
}

class _FirstVerseSettingsCard extends StatelessWidget {
  const _FirstVerseSettingsCard({required this.status, required this.onTap});

  final FvBetaProgramStatus status;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final complete = status.completedRequired;
    final total = status.requiredTotal;
    final label = !status.enrolled
        ? 'Not enrolled'
        : status.badgeUnlocked
        ? 'First Verse unlocked'
        : '$complete of $total required missions complete';

    return InkWell(
      key: const Key('settings-first-verse-entry'),
      onTap: onTap,
      borderRadius: BorderRadius.circular(22),
      child: Ink(
        padding: const EdgeInsets.all(17),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: const Color(0xFF684285)),
          gradient: const LinearGradient(
            colors: [Color(0xFF2D173A), Color(0xFF130E17)],
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  status.badgeUnlocked
                      ? Icons.auto_awesome_rounded
                      : Icons.stars_outlined,
                  color: const Color(0xFFD59CFF),
                ),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text(
                    'First Verse',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                  ),
                ),
                if (onTap != null) const Icon(Icons.chevron_right_rounded),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              label,
              style: const TextStyle(color: Color(0xFFB8ABBd), fontSize: 12),
            ),
            if (status.enrolled) ...[
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  key: const Key('settings-first-verse-progress'),
                  minHeight: 8,
                  value: status.progress,
                  backgroundColor: const Color(0xFF33273A),
                  color: const Color(0xFFB661F3),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                '${(status.progress * 100).round()}% complete',
                style: const TextStyle(
                  color: Color(0xFF9E91A5),
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
