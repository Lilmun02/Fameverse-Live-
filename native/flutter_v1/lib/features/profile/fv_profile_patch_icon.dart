import 'package:flutter/material.dart';

enum FvProfilePatchGlyph { flame, play, bookmark, bookmarkOutline }

/// Draws new profile symbols in Dart without adding release font glyphs.
class FvProfilePatchIcon extends StatelessWidget {
  const FvProfilePatchIcon(
    this.glyph, {
    required this.color,
    this.size = 24,
    super.key,
  });

  final FvProfilePatchGlyph glyph;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Align(
      widthFactor: 1,
      heightFactor: 1,
      child: SizedBox.square(
        dimension: size,
        child: CustomPaint(painter: _ProfileGlyphPainter(glyph, color)),
      ),
    );
  }
}

class _ProfileGlyphPainter extends CustomPainter {
  const _ProfileGlyphPainter(this.glyph, this.color);

  final FvProfilePatchGlyph glyph;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 24, size.height / 24);
    final fill = Paint()..color = color;
    final stroke = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.8
      ..strokeJoin = StrokeJoin.round;
    switch (glyph) {
      case FvProfilePatchGlyph.flame:
        final path = Path()
          ..moveTo(12, 1)
          ..cubicTo(15, 6, 13, 8, 17, 11)
          ..cubicTo(18, 9, 18, 7, 18, 7)
          ..cubicTo(24, 15, 20, 23, 12, 23)
          ..cubicTo(4, 23, 1, 17, 5, 10)
          ..cubicTo(6, 14, 8, 12, 8, 10)
          ..cubicTo(8, 6, 12, 4, 12, 1)
          ..close();
        canvas.drawPath(path, fill);
        break;
      case FvProfilePatchGlyph.play:
        canvas.drawCircle(const Offset(12, 12), 9, stroke);
        final triangle = Path()
          ..moveTo(10, 7)
          ..lineTo(17, 12)
          ..lineTo(10, 17)
          ..close();
        canvas.drawPath(triangle, fill);
        break;
      case FvProfilePatchGlyph.bookmark:
      case FvProfilePatchGlyph.bookmarkOutline:
        final bookmarkPath = Path()
          ..moveTo(6, 3)
          ..lineTo(18, 3)
          ..lineTo(18, 21)
          ..lineTo(12, 17)
          ..lineTo(6, 21)
          ..close();
        canvas.drawPath(
          bookmarkPath,
          glyph == FvProfilePatchGlyph.bookmark ? fill : stroke,
        );
        break;
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _ProfileGlyphPainter oldDelegate) {
    return oldDelegate.glyph != glyph || oldDelegate.color != color;
  }
}
