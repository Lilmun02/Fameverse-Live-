import 'package:flutter/material.dart';

/// The approved small purple/gold heart-and-spark recognition.
class ProfileAppreciationMark extends StatelessWidget {
  const ProfileAppreciationMark({super.key});

  @override
  Widget build(BuildContext context) {
    return const Tooltip(
      message: 'Appreciation Badge',
      child: Padding(
        padding: EdgeInsets.only(left: 6),
        child: CustomPaint(
          key: Key('appreciation-profile-badge'),
          size: Size.square(23),
          painter: _AppreciationMarkPainter(),
        ),
      ),
    );
  }
}

class _AppreciationMarkPainter extends CustomPainter {
  const _AppreciationMarkPainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 40, size.height / 40);
    const bounds = Rect.fromLTWH(2, 2, 36, 36);
    const center = Offset(20, 20);
    canvas.drawCircle(
      center,
      18,
      Paint()
        ..shader = const RadialGradient(
          colors: [Color(0xFF9828D8), Color(0xFF38066B)],
        ).createShader(bounds),
    );
    canvas.drawCircle(
      center,
      18,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..shader = const LinearGradient(
          colors: [Color(0xFFFFF0A0), Color(0xFFC88A17), Color(0xFFFFE182)],
        ).createShader(bounds),
    );
    final heart = Path()
      ..moveTo(20, 29)
      ..lineTo(10, 19)
      ..quadraticBezierTo(5, 9, 15, 11)
      ..quadraticBezierTo(19, 11, 20, 15)
      ..quadraticBezierTo(24, 8, 30, 13)
      ..quadraticBezierTo(36, 19, 20, 29)
      ..close();
    canvas.drawPath(
      heart,
      Paint()
        ..color = const Color(0xFFFFDC70)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.8,
    );
    final spark = Path()
      ..moveTo(30, 7)
      ..lineTo(32, 12)
      ..lineTo(37, 14)
      ..lineTo(32, 16)
      ..lineTo(30, 21)
      ..lineTo(28, 16)
      ..lineTo(23, 14)
      ..lineTo(28, 12)
      ..close();
    canvas.drawPath(spark, Paint()..color = const Color(0xFFFFF0A0));
    canvas.restore();
  }

  @override
  bool shouldRepaint(_AppreciationMarkPainter oldDelegate) => false;
}
