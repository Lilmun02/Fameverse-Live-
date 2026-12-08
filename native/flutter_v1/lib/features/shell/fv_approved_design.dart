import 'package:flutter/material.dart';

// Source: owner-approved Dev Studio design-v1.json, 2026-12-06T04:27:41Z.
const fvApprovedHomeBackground = Color(0xFF241033);

// Source: Fameverse-Live-Layout-Studio.html saved 2026-12-04T18:26:57Z.
// Coordinates are percentages of the stage. Preserve the saved scale factors.
class FvSavedLivePlacement {
  const FvSavedLivePlacement(this.x, this.y, this.scale);

  final double x;
  final double y;
  final double scale;
}

const fvSavedLivePlacements = <String, FvSavedLivePlacement>{
  'host': FvSavedLivePlacement(0, 2, 0.9),
  'supporters': FvSavedLivePlacement(49.6, 2, 1),
  'taps': FvSavedLivePlacement(3.9, 10.6, 1),
  'viewers': FvSavedLivePlacement(66.6, 2, 1),
  'close': FvSavedLivePlacement(89.5, 2, 0.9),
  'notice': FvSavedLivePlacement(3.6, 58.1, 0.6),
  'chat': FvSavedLivePlacement(5.7, 52.4, 1.2),
  'composer': FvSavedLivePlacement(3.6, 92.7, 0.9),
  'rose': FvSavedLivePlacement(49.9, 92.9, 1),
  'gift': FvSavedLivePlacement(68.4, 92.9, 1),
  'menu': FvSavedLivePlacement(87.2, 92.9, 1),
};
