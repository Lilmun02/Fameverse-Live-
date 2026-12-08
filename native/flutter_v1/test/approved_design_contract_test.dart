import 'package:fameverse_live/features/shell/fv_approved_design.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Home background matches the approved Dev Studio export', () {
    expect(fvApprovedHomeBackground, const Color(0xFF241033));
  });

  test('Saved HTML geometry is retained without moving components', () {
    expect(fvSavedLivePlacements.length, 11);
    expect(fvSavedLivePlacements['host']!.x, 0);
    expect(fvSavedLivePlacements['chat']!.x, 5.7);
    expect(fvSavedLivePlacements['chat']!.y, 52.4);
    expect(fvSavedLivePlacements['chat']!.scale, 1.2);
    expect(fvSavedLivePlacements['menu']!.x, 87.2);
    expect(fvSavedLivePlacements['menu']!.y, 92.9);
  });
}
