import 'dart:async';

import 'package:flutter/material.dart';
import 'package:stream_video_flutter/stream_video_flutter.dart';

void showFvLiveStatsSheet({
  required BuildContext context,
  required Call call,
  required String hostUserId,
  required bool initialTaps,
  required int Function() readTaps,
}) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: const Color(0xFF17101F),
    builder: (context) => SafeArea(
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * .62,
        child: DefaultTabController(
          length: 2,
          initialIndex: initialTaps ? 0 : 1,
          child: Column(
            children: [
              const TabBar(
                tabs: [
                  Tab(text: 'FameTaps'),
                  Tab(text: 'Viewers'),
                ],
              ),
              Expanded(
                child: TabBarView(
                  children: [
                    FvLiveTapCountPage(readTaps: readTaps),
                    PartialCallStateBuilder<List<CallParticipantState>>(
                      call: call,
                      selector: (state) => state.callParticipants,
                      builder: (context, participants) {
                        final viewers = <String, CallParticipantState>{
                          for (final participant in participants)
                            if (participant.userId != hostUserId)
                              participant.userId: participant,
                        }.values.toList();
                        if (viewers.isEmpty) {
                          return const Center(child: Text('No viewers yet.'));
                        }
                        return ListView.separated(
                          itemCount: viewers.length,
                          separatorBuilder: (_, __) => const Divider(height: 1),
                          itemBuilder: (context, index) {
                            final viewer = viewers[index];
                            final name = viewer.name.trim();
                            final image = viewer.image?.trim();
                            return ListTile(
                              leading: CircleAvatar(
                                foregroundImage:
                                    image != null && image.isNotEmpty
                                    ? NetworkImage(image)
                                    : null,
                                child: Text(
                                  name.isEmpty ? 'F' : name[0].toUpperCase(),
                                ),
                              ),
                              title: Text(
                                name.isEmpty ? 'Fameverse viewer' : name,
                              ),
                              subtitle: const Text('Viewer'),
                            );
                          },
                        );
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

/// Read the already-synchronized counter, not a second tap ledger.
class FvLiveTapCountPage extends StatefulWidget {
  const FvLiveTapCountPage({required this.readTaps, super.key});

  final int Function() readTaps;

  @override
  State<FvLiveTapCountPage> createState() => _FvLiveTapCountPageState();
}

class _FvLiveTapCountPageState extends State<FvLiveTapCountPage> {
  Timer? _refresh;

  @override
  void initState() {
    super.initState();
    _refresh = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _refresh?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            '${widget.readTaps()}',
            style: const TextStyle(fontSize: 32, fontWeight: FontWeight.w900),
          ),
          const Text('Live FameTaps'),
        ],
      ),
    );
  }
}
