import 'package:flutter/material.dart';
import 'package:shorebird_code_push/shorebird_code_push.dart';

String fvRunningPatchLabel(int? number) {
  if (number == null) return 'Settings · Base release';
  return 'Settings · OTA Patch ${number.toString().padLeft(3, '0')}';
}

Future<String> loadRunningPatchTitle() async {
  try {
    final updater = ShorebirdUpdater();
    if (!updater.isAvailable) return 'Settings · OTA unavailable';
    final patch = await updater.readCurrentPatch();
    return fvRunningPatchLabel(patch?.number);
  } catch (_) {
    return 'Settings · OTA unavailable';
  }
}

class FvRunningPatchTitle extends StatefulWidget {
  const FvRunningPatchTitle({
    this.loadTitle = loadRunningPatchTitle,
    super.key,
  });

  final Future<String> Function() loadTitle;

  @override
  State<FvRunningPatchTitle> createState() => _FvRunningPatchTitleState();
}

class _FvRunningPatchTitleState extends State<FvRunningPatchTitle> {
  late final Future<String> _title = widget.loadTitle();

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<String>(
      future: _title,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return const Text('Settings · OTA unavailable');
        }
        return Text(snapshot.data ?? 'Settings');
      },
    );
  }
}
