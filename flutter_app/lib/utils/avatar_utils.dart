import 'package:flutter/material.dart';

const List<Color> _avatarColors = [
  Color(0xFF0F766E),
  Color(0xFF0369A1),
  Color(0xFF4338CA),
  Color(0xFF7C3AED),
  Color(0xFFBE185D),
  Color(0xFFB45309),
  Color(0xFF15803D),
  Color(0xFF334155),
];

String getPatientInitials(String fullName) {
  final parts = fullName
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) {
    final s = parts.first;
    return (s.length >= 2 ? s.substring(0, 2) : s).toUpperCase();
  }
  return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
}

Color getPatientAvatarColor(String patientId) {
  var hash = 0;
  for (var i = 0; i < patientId.length; i++) {
    hash = ((hash * 31) + patientId.codeUnitAt(i)) & 0xFFFFFFFF;
  }
  return _avatarColors[hash % _avatarColors.length];
}
