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
          WalletPanel(
            title: 'Fame Coins',
            amount: balance == null
                ? (_loading ? 'Loading coin balance…' : 'Balance unavailable')
                : '$balance coins',
            detail: 'Coin store · Purchases and gifting',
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
  final _controller = TextEditingController();
  String _search = '';

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _openTopic(SettingsTopic topic) {
    showSettingsTopic(
      context,
      topic,
      userId: widget.profile.id,
      onPolicies: widget.onPolicies,
    );
  }

  void _clearSearch() {
    _controller.clear();
    setState(() => _search = '');
  }

  bool _matches(String section, String label) {
    return _search.isEmpty ||
        section.toLowerCase().contains(_search) ||
        label.toLowerCase().contains(_search);
  }

  Widget? _section(String title, List<({String label, Widget child})> entries) {
    final visible = entries
        .where((entry) => _matches(title, entry.label))
        .map((entry) => entry.child)
        .toList();
    if (visible.isEmpty) return null;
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

    final sections = <Widget?>[
      _section('CREATOR & WALLET', [
        (
          label: 'Fame Coins wallet balance purchases gifts',
          child: _WalletCard(userId: profile.id),
        ),
        (
          label: 'Creator Studio My Creator Account earnings '
              'verification withdrawal payouts',
          child: SettingsEarnings(
            userId: profile.id,
            destination: isOwner ? 'My Creator Account' : 'Creator Studio',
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
          label: 'Account and security sign out other devices',
          child: _RowItem(
            label: 'Account & security',
            value: 'Manage signed-in devices',
            icon: Icons.lock_outline_rounded,
            onTap: () => _openTopic(SettingsTopic.security),
          ),
        ),
        (
          label: 'Privacy',
          child: _RowItem(
            label: 'Privacy',
            value: 'App permissions and privacy policy',
            icon: Icons.shield_outlined,
            onTap: () => _openTopic(SettingsTopic.privacy),
          ),
        ),
      ]),
      _section('PREFERENCES', [
        (
          label: 'Notifications',
          child: _RowItem(
            label: 'Notifications',
            value: 'Manage alerts on this device',
            icon: Icons.notifications_none_rounded,
            onTap: () => openDeviceControls(context, notifications: true),
          ),
        ),
        (
          label: 'Live preferences camera microphone permissions',
          child: _RowItem(
            label: 'Live preferences',
            value: 'Camera and microphone permissions',
            icon: Icons.tune_rounded,
            onTap: () => _openTopic(SettingsTopic.live),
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
          label: 'Help and support troubleshooting report',
          child: _RowItem(
            label: 'Help & support',
            value: 'Troubleshooting and beta feedback',
            icon: Icons.help_outline_rounded,
            onTap: () => _openTopic(SettingsTopic.help),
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
    ].whereType<Widget>().toList();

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
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: const EdgeInsets.fromLTRB(18, 10, 18, 34),
          children: [
            const Text(
              'Settings',
              style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 14),
            TextField(
              key: const Key('settings-search-field'),
              controller: _controller,
              autocorrect: false,
              onChanged: (value) {
                setState(() => _search = value.trim().toLowerCase());
              },
              decoration: InputDecoration(
                hintText: 'Search settings',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: _search.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Clear search',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: _clearSearch,
                      ),
                filled: true,
                fillColor: const Color(0xFF292331),
                border: OutlineInputBorder(
                  borderSide: BorderSide.none,
                  borderRadius: BorderRadius.circular(15),
                ),
              ),
            ),
            if (_search.isEmpty) ...[
              const SizedBox(height: 10),
              SettingsIdentity(
                name: profile.displayName,
                handle: profile.handle,
                initial: profile.initial,
                onEdit: widget.onEdit,
              ),
            ],
            const SizedBox(height: 16),
            if (sections.isEmpty)
              const Center(child: Text('No matching settings'))
            else
              ...sections,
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
