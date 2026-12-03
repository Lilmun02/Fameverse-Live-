import 'package:flutter_test/flutter_test.dart';

import 'package:fameverse_live/data/fv_discover_viewer_counts.dart';

void main() {
  test('only nonnegative integral server counts are accepted', () {
    final counts = {'live': 7, 'empty': 0, 'bad': -1, 'text': '9'};
    final result = fvParseDiscoverViewerCounts({'counts': counts});
    expect(result, {'live': 7, 'empty': 0});
  });

  test('missing or malformed counts remain unavailable, not zero', () {
    expect(fvParseDiscoverViewerCounts(null), isEmpty);
    expect(fvParseDiscoverViewerCounts({'counts': []}), isEmpty);
    expect(
      fvParseDiscoverViewerCounts({
        'counts': {'x': 3.5},
      }),
      isEmpty,
    );
  });
}
