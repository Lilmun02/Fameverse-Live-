part of 'native_camera_screen.dart';

extension _NativeCameraSetupView on _NativeCameraScreenState {
  Widget _buildSetup(BuildContext context) {
    return Scaffold(
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFF23102E), Color(0xFF0D0911)],
          ),
        ),
        child: SafeArea(
          child: _loadingDraft
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 120),
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'LIVE',
                                style: TextStyle(
                                  color: Color(0xFFFF315F),
                                  fontSize: 12,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: 1.4,
                                ),
                              ),
                              SizedBox(height: 4),
                              Text(
                                'Set up your live',
                                style: TextStyle(
                                  fontSize: 30,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                              SizedBox(height: 5),
                              Text(
                                'Give people a reason to join before the room opens.',
                                style: TextStyle(color: Color(0xFFBFB3C8)),
                              ),
                            ],
                          ),
                        ),
                        NativeProfileAvatar(
                          profile: widget.profile,
                          radius: 28,
                        ),
                      ],
                    ),
                    const SizedBox(height: 24),
                    Container(
                      key: const Key('native-live-camera-preview'),
                      height: 208,
                      clipBehavior: Clip.antiAlias,
                      decoration: BoxDecoration(
                        color: Colors.black,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: const Color(0xFF654580)),
                      ),
                      child: _previewController?.value.isInitialized == true
                          ? CameraPreview(_previewController!)
                          : const Center(
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.videocam_off_outlined, size: 32),
                                  SizedBox(height: 8),
                                  Text('Camera preview is off'),
                                ],
                              ),
                            ),
                    ),
                    if (_previewController?.value.isInitialized != true)
                      TextButton.icon(
                        key: const Key('native-enable-camera-preview'),
                        onPressed: _liveBusy
                            ? null
                            : () => unawaited(_startPreview()),
                        icon: const Icon(Icons.camera_front_rounded),
                        label: const Text('Preview camera'),
                      ),
                    if (_previewError != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Text(
                          _previewError!,
                          style: const TextStyle(color: Color(0xFFFFCFDF)),
                        ),
                      ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFF17101F),
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: Row(
                        children: [
                          NativeProfileAvatar(
                            profile: widget.profile,
                            radius: 20,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  widget.profile.displayName,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                                Text(
                                  widget.profile.handle,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: Color(0xFFAEA2B8),
                                    fontSize: 12,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 20),
                    TextField(
                      key: const Key('native-live-title'),
                      controller: _title,
                      maxLength: 80,
                      decoration: const InputDecoration(
                        labelText: 'Live title · Required',
                        hintText: 'What is this live about?',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      key: const Key('native-live-goal'),
                      controller: _goal,
                      maxLength: 60,
                      decoration: const InputDecoration(
                        labelText: 'Live goal · Optional',
                        hintText: 'Example: 1,000 likes or 20 gifts',
                      ),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: const Color(0xFF2D1827),
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Text(
                          _error!,
                          key: const Key('camera-error'),
                          style: const TextStyle(color: Color(0xFFFFCFDF)),
                        ),
                      ),
                    ],
                    const SizedBox(height: 18),
                    const Text(
                      'Camera and microphone permission is checked before your room opens. You will also confirm before Fameverse starts the broadcast.',
                      style: TextStyle(color: Color(0xFF9D92A6), fontSize: 11),
                    ),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      key: const Key('native-go-live'),
                      onPressed: _liveBusy ? null : _goLive,
                      icon: _liveBusy
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.wifi_tethering_rounded),
                      label: Text(_liveBusy ? 'Starting…' : 'Go Live'),
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFFFF315F),
                        minimumSize: const Size.fromHeight(54),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}

class _NativeLiveSummaryScreen extends StatelessWidget {
  const _NativeLiveSummaryScreen({required this.live});

  final FvCreatorLiveSummary live;

  String get _duration {
    final started = live.startedAt;
    final ended = live.endedAt;
    if (started == null || ended == null || ended.isBefore(started)) return '—';
    final elapsed = ended.difference(started);
    if (elapsed.inHours >= 1) {
      return '${elapsed.inHours}h ${elapsed.inMinutes.remainder(60)}m';
    }
    return '${elapsed.inMinutes}m ${elapsed.inSeconds.remainder(60)}s';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0D0911),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(22, 34, 22, 28),
          children: [
            const Text(
              'LIVE ENDED',
              style: TextStyle(
                color: Color(0xFFFF4D77),
                fontSize: 12,
                fontWeight: FontWeight.w900,
                letterSpacing: 1.5,
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Session summary',
              style: TextStyle(fontSize: 32, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 5),
            Text(
              live.title,
              style: const TextStyle(color: Color(0xFFC4B9CC), fontSize: 15),
            ),
            const SizedBox(height: 28),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              childAspectRatio: 1.55,
              children: [
                _SummaryStat(label: 'Duration', value: _duration),
                _SummaryStat(label: 'FameTaps', value: '${live.rawTaps}'),
                _SummaryStat(label: 'Gifts', value: '${live.giftCount}'),
                _SummaryStat(label: 'Gift coins', value: '${live.giftCoins}'),
              ],
            ),
            const SizedBox(height: 18),
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: const Color(0xFF17101F),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: Colors.white10),
              ),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Creator earnings',
                    style: TextStyle(
                      color: Color(0xFFB9ACC2),
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  SizedBox(height: 5),
                  Text(
                    '—',
                    style: TextStyle(fontSize: 28, fontWeight: FontWeight.w900),
                  ),
                  SizedBox(height: 5),
                  Text(
                    'Cash earnings are not calculated in beta because Fameverse payout conversion is not configured yet.',
                    style: TextStyle(color: Color(0xFF9E93A6), height: 1.35),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 28),
            FilledButton(
              onPressed: () => Navigator.of(context).pop(),
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(54),
                backgroundColor: const Color(0xFFC8A8F7),
                foregroundColor: const Color(0xFF2A163B),
              ),
              child: const Text(
                'Done',
                style: TextStyle(fontWeight: FontWeight.w900),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SummaryStat extends StatelessWidget {
  const _SummaryStat({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFF21172A),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              value,
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            label,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Color(0xFFA99EB0), fontSize: 11),
          ),
        ],
      ),
    );
  }
}
