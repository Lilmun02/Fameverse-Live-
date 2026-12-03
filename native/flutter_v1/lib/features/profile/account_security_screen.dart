import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// This route only shows the session matching the profile that opened it.
User? currentAccountSecurityUser(GoTrueClient auth, String accountId) {
  final session = auth.currentSession;
  if (accountId.isEmpty ||
      session == null ||
      session.isExpired ||
      session.user.id != accountId) {
    return null;
  }
  return session.user;
}

class AccountSecurityScreen extends StatelessWidget {
  const AccountSecurityScreen({
    required this.auth,
    required this.accountId,
    required this.onSignOut,
    super.key,
  });

  final GoTrueClient auth;
  final String accountId;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      key: const Key('build48-account-security-screen'),
      appBar: AppBar(title: const Text('Account & security')),
      body: SafeArea(
        child: StreamBuilder<AuthState>(
          stream: auth.onAuthStateChange,
          builder: (context, snapshot) {
            final user = snapshot.hasError
                ? null
                : currentAccountSecurityUser(auth, accountId);
            if (user == null) {
              return const Padding(
                padding: EdgeInsets.all(18),
                child: Text(
                  'This session is unavailable. Return to your profile and try again.',
                ),
              );
            }

            final email = user.email?.trim() ?? '';
            return ListView(
              padding: const EdgeInsets.fromLTRB(18, 12, 18, 34),
              children: [
                ListTile(
                  title: const Text('Signed-in email'),
                  subtitle: Text(
                    email.isEmpty ? 'No email attached to this session' : email,
                  ),
                ),
                ListTile(
                  title: const Text('Sign out'),
                  leading: const Icon(Icons.logout_rounded),
                  onTap: onSignOut,
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
