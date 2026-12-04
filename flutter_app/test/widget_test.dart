import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:healthcare_logging/app.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('Renders Community Care Logger login screen on mobile and web', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues({});

    // Mobile viewport
    await tester.binding.setSurfaceSize(const Size(390, 844));
    await tester.pumpWidget(const HealthcareApp());
    await tester.pumpAndSettle();

    expect(find.text('Community Care Logger'), findsOneWidget);
    expect(find.text('Phone number'), findsOneWidget);
    expect(find.text('Password'), findsOneWidget);
    expect(find.text('Powered by'), findsOneWidget);
    expect(find.text('IIIT Vadodara'), findsOneWidget);

    // Web desktop viewport
    await tester.binding.setSurfaceSize(const Size(1280, 800));
    await tester.pumpAndSettle();

    expect(find.text('Community Care Logger'), findsOneWidget);
  });
}
