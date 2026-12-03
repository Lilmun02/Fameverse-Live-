import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/fv_live_draft_saved.dart';
import '../../data/fv_live_preferences_repository.dart';
import 'account_security_screen.dart';

class LivePreferencesScreen extends StatefulWidget {
  const LivePreferencesScreen({
    required this.auth,
    required this.accountId,
    required this.repository,
    super.key,
  });

  final GoTrueClient auth;
  final String accountId;
  final FvLivePreferencesRepository repository;

  @override
  State<LivePreferencesScreen> createState() => _LivePreferencesScreenState();
}

class _LivePreferencesScreenState extends State<LivePreferencesScreen> {
  final _title = TextEditingController();
  final _goal = TextEditingController();
  final _form = GlobalKey<FormState>();
  bool _loading = false;
  bool _loaded = false;
  bool _saving = false;
  String? _error;

  bool get _sameAccount =>
      currentAccountSecurityUser(widget.auth, widget.accountId) != null;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _title.dispose();
    _goal.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (_loading || !_sameAccount) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final draft = await widget.repository.load(widget.accountId);
      if (!mounted || !_sameAccount) return;
      _title.text = draft.title;
      _goal.text = draft.goal;
      setState(() => _loaded = true);
    } catch (_) {
      if (mounted && _sameAccount) {
        setState(() => _error = 'Could not load your live draft.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    if (!_loaded ||
        _saving ||
        !_sameAccount ||
        _form.currentState?.validate() != true) {
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final accountId = widget.accountId;
    final auth = widget.auth;
    try {
      final saved = await widget.repository.save(
        accountId,
        FvLivePreferenceDraft(title: _title.text, goal: _goal.text),
      );
      if (currentAccountSecurityUser(auth, accountId) == null) return;
      notifyFvLiveDraftSaved((
        accountId: accountId,
        title: saved.title,
        goal: saved.goal,
      ));
      if (!mounted || !_sameAccount) return;
      _title.text = saved.title;
      _goal.text = saved.goal;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Live draft saved.')));
    } catch (_) {
      if (mounted && _sameAccount) {
        setState(() => _error = 'Could not save your live draft. Try again.');
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    key: const Key('build48-live-preferences-screen'),
    appBar: AppBar(title: const Text('Live preferences')),
    body: SafeArea(
      child: StreamBuilder<AuthState>(
        stream: widget.auth.onAuthStateChange,
        builder: (context, snapshot) {
          if (snapshot.hasError || !_sameAccount) {
            return const Padding(
              padding: EdgeInsets.all(18),
              child: Text('This session is unavailable. Reopen Settings.'),
            );
          }
          return ListView(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 34),
            children: [
              const Text(
                'Save the title and goal for your next Live setup. '
                'If Live setup is in use, your current changes are kept.',
              ),
              const SizedBox(height: 16),
              if (_loading) const LinearProgressIndicator(),
              if (_error != null) Text(_error!),
              if (!_loading && !_loaded)
                TextButton(onPressed: _load, child: const Text('Try again')),
              if (_loaded)
                Form(
                  key: _form,
                  child: Column(
                    children: [
                      TextFormField(
                        key: const Key('live-preferences-title'),
                        controller: _title,
                        enabled: !_saving,
                        maxLength: FvLivePreferenceDraft.titleLimit,
                        decoration: const InputDecoration(
                          labelText: 'Live title',
                        ),
                        validator: (value) =>
                            (value?.trim().length ?? 0) >
                                FvLivePreferenceDraft.titleLimit
                            ? 'Shorten your live title.'
                            : null,
                      ),
                      TextFormField(
                        key: const Key('live-preferences-goal'),
                        controller: _goal,
                        enabled: !_saving,
                        maxLength: FvLivePreferenceDraft.goalLimit,
                        decoration: const InputDecoration(
                          labelText: 'Live goal · Optional',
                        ),
                        validator: (value) =>
                            (value?.trim().length ?? 0) >
                                FvLivePreferenceDraft.goalLimit
                            ? 'Shorten your live goal.'
                            : null,
                      ),
                      FilledButton(
                        onPressed: _saving ? null : _save,
                        child: Text(_saving ? 'Saving…' : 'Save live draft'),
                      ),
                    ],
                  ),
                ),
            ],
          );
        },
      ),
    ),
  );
}
