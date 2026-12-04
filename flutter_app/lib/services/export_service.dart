import 'dart:convert';
import 'package:file_saver/file_saver.dart';
import 'package:file_selector/file_selector.dart';
import 'package:flutter/foundation.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import '../constants/codes.dart';
import '../models/models.dart';
import '../utils/format_utils.dart';
import '../utils/vital_flags.dart';

class WorkerWithPatients {
  final WorkerSummary worker;
  final List<PatientDto> patients;

  const WorkerWithPatients({
    required this.worker,
    required this.patients,
  });
}

class ExportService {
  ExportService._();

  static String _csvCell(Object? value) {
    final s = (value ?? '').toString();
    if (s.contains(',') ||
        s.contains('"') ||
        s.contains('\n') ||
        s.contains('\r')) {
      return '"${s.replaceAll('"', '""')}"';
    }
    return s;
  }

  static String _buildCsv(List<List<Object?>> rows) {
    return rows.map((row) => row.map(_csvCell).join(',')).join('\r\n');
  }

  /// Prompts the user for where to save the file (native Save As dialog on
  /// Desktop, SAF picker on Android/iOS, browser download on Web).
  /// Returns the saved path/filename, or `null` if the user cancelled.
  static Future<String?> _saveBytesWithPicker({
    required String baseName,
    required String extension,
    required Uint8List bytes,
    required MimeType mimeType,
  }) async {
    final suggested = '$baseName.$extension';

    if (kIsWeb) {
      return FileSaver.instance.saveFile(
        name: baseName,
        bytes: bytes,
        fileExtension: extension,
        mimeType: mimeType,
      );
    }

    final isDesktop = defaultTargetPlatform == TargetPlatform.windows ||
        defaultTargetPlatform == TargetPlatform.macOS ||
        defaultTargetPlatform == TargetPlatform.linux;

    if (isDesktop) {
      final location = await getSaveLocation(
        suggestedName: suggested,
        acceptedTypeGroups: [
          XTypeGroup(
            label: extension.toUpperCase(),
            extensions: [extension],
          ),
        ],
      );
      if (location == null) return null;
      final xfile = XFile.fromData(
        bytes,
        name: suggested,
        mimeType: mimeType.type,
      );
      await xfile.saveTo(location.path);
      return location.path;
    }

    return FileSaver.instance.saveAs(
      name: baseName,
      bytes: bytes,
      fileExtension: extension,
      mimeType: mimeType,
    );
  }

  static Future<String?> _saveCsv(String baseName, String csvContent) async {
    final bytes = Uint8List.fromList(utf8.encode('\uFEFF$csvContent'));
    return _saveBytesWithPicker(
      baseName: baseName,
      extension: 'csv',
      bytes: bytes,
      mimeType: MimeType.csv,
    );
  }

  static Future<String?> _savePdf(String baseName, Uint8List bytes) async {
    return _saveBytesWithPicker(
      baseName: baseName,
      extension: 'pdf',
      bytes: bytes,
      mimeType: MimeType.pdf,
    );
  }

  static Future<String?> exportPatientsCsv(List<PatientDto> patients) async {
    final rows = <List<Object?>>[
      [
        'ID',
        'Full Name',
        'Age',
        'Sex',
        'Phone',
        'Address',
        'Locality',
        'City',
        'Postal Code',
        'Assigned Worker',
        'Worker Phone',
        'Last Checkup',
      ],
      ...patients.map((p) => [
            p.id,
            p.fullName,
            p.ageYears,
            PatientSex.label(p.sex),
            p.phone ?? '',
            p.addressLine,
            p.locality,
            p.city,
            p.postalCode,
            p.assignedWorker?.fullName ?? 'Unassigned',
            p.assignedWorker?.phone ?? '',
            formatShortDateTime(p.lastLogAt),
          ]),
    ];

    final ts = DateTime.now().millisecondsSinceEpoch;
    return _saveCsv('patients_export_$ts', _buildCsv(rows));
  }

  static Future<String?> exportPatientsPdf(
    List<PatientDto> patients, {
    String filterSummary = 'All patients',
  }) async {
    final doc = pw.Document();

    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4.landscape,
        margin: const pw.EdgeInsets.all(24),
        build: (context) => [
          pw.Text(
            'Community Care Logger — Patients Report',
            style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Filter: $filterSummary · Total: ${patients.length} patient(s)',
            style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700),
          ),
          pw.SizedBox(height: 12),
          if (patients.isEmpty)
            pw.Text('No patients match the selected filters.')
          else
            pw.TableHelper.fromTextArray(
              headerStyle: pw.TextStyle(
                fontSize: 9,
                fontWeight: pw.FontWeight.bold,
                color: PdfColors.white,
              ),
              headerDecoration: const pw.BoxDecoration(
                color: PdfColor.fromInt(0xFF0F766E),
              ),
              cellStyle: const pw.TextStyle(fontSize: 8.5),
              cellPadding: const pw.EdgeInsets.symmetric(
                horizontal: 6,
                vertical: 4,
              ),
              headers: const [
                'Name',
                'Age / Sex',
                'Phone',
                'Address',
                'Assigned Worker',
                'Last Checkup',
              ],
              data: patients
                  .map((p) => [
                        p.fullName,
                        '${p.ageYears} yrs · ${PatientSex.label(p.sex)}',
                        p.phone ?? '—',
                        '${p.addressLine}, ${p.locality}, ${p.city} ${p.postalCode}',
                        p.assignedWorker?.fullName ?? 'Unassigned',
                        formatShortDateTime(p.lastLogAt),
                      ])
                  .toList(),
            ),
        ],
      ),
    );

    final bytes = await doc.save();
    final ts = DateTime.now().millisecondsSinceEpoch;
    return _savePdf('patients_export_$ts', bytes);
  }

  static Future<String?> exportWorkersCsv(
    List<WorkerWithPatients> items,
  ) async {
    final rows = <List<Object?>>[
      [
        'Worker Name',
        'Worker Phone',
        'Status',
        'Role',
        'Assigned Patients Count',
        'Total Logs',
        'Last Login',
        'Patient Name',
        'Patient Age',
        'Patient Sex',
        'Patient Phone',
        'Patient Address',
        'Patient Locality',
        'Patient City',
        'Patient Postal Code',
        'Attendance Status',
      ],
    ];

    for (final entry in items) {
      final w = entry.worker;
      if (entry.patients.isEmpty) {
        rows.add([
          w.fullName,
          w.phone,
          w.isActive ? 'Active' : 'Inactive',
          w.accessTitle,
          w.assignedPatientCount,
          w.logCount,
          formatShortDateTime(w.lastLoginAt),
          'No assigned patients',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]);
      } else {
        for (final p in entry.patients) {
          rows.add([
            w.fullName,
            w.phone,
            w.isActive ? 'Active' : 'Inactive',
            w.accessTitle,
            w.assignedPatientCount,
            w.logCount,
            formatShortDateTime(w.lastLoginAt),
            p.fullName,
            p.ageYears,
            PatientSex.label(p.sex),
            p.phone ?? '',
            p.addressLine,
            p.locality,
            p.city,
            p.postalCode,
            p.lastLogAt == null
                ? 'Assigned - Not attended yet'
                : 'Attended (${formatShortDateTime(p.lastLogAt)})',
          ]);
        }
      }
    }

    final ts = DateTime.now().millisecondsSinceEpoch;
    return _saveCsv('workers_export_$ts', _buildCsv(rows));
  }

  static Future<String?> exportWorkersPdf(
    List<WorkerWithPatients> items, {
    String filterSummary = 'All workers',
  }) async {
    final doc = pw.Document();

    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(24),
        build: (context) => [
          pw.Text(
            'Community Care Logger — Workers & Assigned Patients',
            style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Filter: $filterSummary · Workers: ${items.length}',
            style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700),
          ),
          pw.SizedBox(height: 14),
          if (items.isEmpty)
            pw.Text('No workers match the selected filters.')
          else
            ...items.expand((entry) {
              final w = entry.worker;
              return [
                pw.Container(
                  padding: const pw.EdgeInsets.all(10),
                  decoration: pw.BoxDecoration(
                    color: PdfColors.grey100,
                    border: pw.Border.all(color: PdfColors.grey400),
                    borderRadius: pw.BorderRadius.circular(6),
                  ),
                  child: pw.Column(
                    crossAxisAlignment: pw.CrossAxisAlignment.start,
                    children: [
                      pw.Row(
                        mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                        children: [
                          pw.Text(
                            w.fullName,
                            style: pw.TextStyle(
                              fontSize: 12,
                              fontWeight: pw.FontWeight.bold,
                            ),
                          ),
                          pw.Text(
                            w.isActive ? 'Active' : 'Inactive',
                            style: pw.TextStyle(
                              fontSize: 10,
                              fontWeight: pw.FontWeight.bold,
                              color: w.isActive
                                  ? PdfColors.green800
                                  : PdfColors.grey700,
                            ),
                          ),
                        ],
                      ),
                      pw.SizedBox(height: 4),
                      pw.Text(
                        'Phone: ${w.phone} · Role: ${w.accessTitle} · '
                        'Assigned: ${w.assignedPatientCount} · Logs: ${w.logCount} · '
                        'Last login: ${formatShortDateTime(w.lastLoginAt)}',
                        style: const pw.TextStyle(
                          fontSize: 9,
                          color: PdfColors.grey800,
                        ),
                      ),
                    ],
                  ),
                ),
                pw.SizedBox(height: 6),
                if (entry.patients.isEmpty)
                  pw.Padding(
                    padding: const pw.EdgeInsets.only(bottom: 12),
                    child: pw.Text(
                      'No patients currently assigned.',
                      style: const pw.TextStyle(
                        fontSize: 9,
                        color: PdfColors.grey600,
                      ),
                    ),
                  )
                else ...[
                  pw.TableHelper.fromTextArray(
                    headerStyle: pw.TextStyle(
                      fontSize: 8.5,
                      fontWeight: pw.FontWeight.bold,
                      color: PdfColors.white,
                    ),
                    headerDecoration: const pw.BoxDecoration(
                      color: PdfColor.fromInt(0xFF0F766E),
                    ),
                    cellStyle: const pw.TextStyle(fontSize: 8),
                    cellPadding: const pw.EdgeInsets.symmetric(
                      horizontal: 5,
                      vertical: 3,
                    ),
                    headers: const [
                      'Patient Name',
                      'Age / Sex',
                      'Phone',
                      'Address',
                      'Attendance',
                    ],
                    data: entry.patients
                        .map((p) => [
                              p.fullName,
                              '${p.ageYears} yrs · ${PatientSex.label(p.sex)}',
                              p.phone ?? '—',
                              '${p.addressLine}, ${p.locality}, ${p.city} ${p.postalCode}',
                              p.lastLogAt == null
                                  ? 'Assigned · Not attended yet'
                                  : 'Attended (${formatShortDateTime(p.lastLogAt)})',
                            ])
                        .toList(),
                  ),
                  pw.SizedBox(height: 14),
                ],
              ];
            }),
        ],
      ),
    );

    final bytes = await doc.save();
    final ts = DateTime.now().millisecondsSinceEpoch;
    return _savePdf('workers_export_$ts', bytes);
  }

  static Future<String?> exportCohortReportCsv(
    String categoryTitle,
    List<({String label, int patients, int logs, int redFlags})> rows,
  ) async {
    final csvRows = <List<Object?>>[
      [categoryTitle, 'Patients', 'Checkup Logs', 'Red Flags / Urgent'],
      ...rows.map((r) => [r.label, r.patients, r.logs, r.redFlags]),
    ];
    final ts = DateTime.now().millisecondsSinceEpoch;
    return _saveCsv(
      '${categoryTitle.toLowerCase().replaceAll(' ', '_')}_report_$ts',
      _buildCsv(csvRows),
    );
  }

  static Future<String?> exportCohortReportPdf(
    String categoryTitle,
    List<({String label, int patients, int logs, int redFlags})> rows,
  ) async {
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(24),
        build: (context) => [
          pw.Text(
            'Community Care Logger — $categoryTitle Report',
            style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 12),
          pw.TableHelper.fromTextArray(
            headerStyle: pw.TextStyle(
              fontSize: 9.5,
              fontWeight: pw.FontWeight.bold,
              color: PdfColors.white,
            ),
            headerDecoration: const pw.BoxDecoration(
              color: PdfColor.fromInt(0xFF0F766E),
            ),
            cellStyle: const pw.TextStyle(fontSize: 9),
            headers: [categoryTitle, 'Patients', 'Checkup Logs', 'Red Flags'],
            data: rows
                .map((r) => [
                      r.label,
                      '${r.patients}',
                      '${r.logs}',
                      '${r.redFlags}',
                    ])
                .toList(),
          ),
        ],
      ),
    );
    final bytes = await doc.save();
    final ts = DateTime.now().millisecondsSinceEpoch;
    return _savePdf(
      '${categoryTitle.toLowerCase().replaceAll(' ', '_')}_report_$ts',
      bytes,
    );
  }

  static Future<String?> exportLogsCsv(List<PatientLogDto> logs) async {
    final rows = <List<Object?>>[
      [
        'Log ID',
        'Patient Name',
        'Recorded By',
        'Time',
        'SpO2 (%)',
        'BP (mmHg)',
        'Heart Rate (bpm)',
        'Blood Glucose (mmol/L)',
        'Urgent',
        'Follow-up',
        'Red Flags',
        'Location Status',
        'Coordinates',
        'Notes',
      ],
      ...logs.map((l) {
        final flags = detectVitalRedFlags(l);
        return [
          l.id,
          l.patient?.fullName ?? l.patientId,
          l.healthWorkerName ?? l.healthWorkerId,
          formatFullDateTime(l.clientCreatedAt),
          l.spo2Percent?.toString() ?? '',
          (l.bpSystolicMmHg != null && l.bpDiastolicMmHg != null)
              ? '${l.bpSystolicMmHg}/${l.bpDiastolicMmHg}'
              : '',
          l.heartRateBpm?.toString() ?? '',
          l.bloodGlucoseMmolL?.toString() ?? '',
          l.isUrgent ? 'Yes' : 'No',
          l.followUpRequired ? (l.followUpDate ?? 'Yes') : 'No',
          flags.isEmpty ? 'None' : flags.join('; '),
          LocationStatus.label(l.locationStatus),
          (l.latitude != null && l.longitude != null)
              ? '${l.latitude!.toStringAsFixed(5)}, ${l.longitude!.toStringAsFixed(5)}'
              : '',
          l.notes ?? '',
        ];
      }),
    ];
    final ts = DateTime.now().millisecondsSinceEpoch;
    return _saveCsv('checkup_logs_export_$ts', _buildCsv(rows));
  }

  static Future<String?> exportLogsPdf(
    List<PatientLogDto> logs, {
    String filterSummary = 'All logs',
  }) async {
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4.landscape,
        margin: const pw.EdgeInsets.all(20),
        build: (context) => [
          pw.Text(
            'Community Care Logger — Checkup Logs Report',
            style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Filter: $filterSummary · Total: ${logs.length} log(s)',
            style: const pw.TextStyle(fontSize: 10, color: PdfColors.grey700),
          ),
          pw.SizedBox(height: 10),
          if (logs.isEmpty)
            pw.Text('No checkup logs match the selected filters.')
          else
            pw.TableHelper.fromTextArray(
              headerStyle: pw.TextStyle(
                fontSize: 8.5,
                fontWeight: pw.FontWeight.bold,
                color: PdfColors.white,
              ),
              headerDecoration: const pw.BoxDecoration(
                color: PdfColor.fromInt(0xFF0F766E),
              ),
              cellStyle: const pw.TextStyle(fontSize: 8),
              cellPadding: const pw.EdgeInsets.symmetric(
                horizontal: 5,
                vertical: 3,
              ),
              headers: const [
                'Patient',
                'Time',
                'Vitals',
                'Flags / Red Flags',
                'Notes',
              ],
              data: logs.map((l) {
                final vitals = formatVitalsSummary(l) ?? '—';
                final flags = [
                  if (l.isUrgent) 'Urgent',
                  if (l.followUpRequired)
                    'Follow-up ${l.followUpDate ?? ''}'.trim(),
                  ...detectVitalRedFlags(l),
                ];
                return [
                  l.patient?.fullName ?? l.patientId,
                  formatShortDateTime(l.clientCreatedAt),
                  vitals,
                  flags.isEmpty ? 'Routine' : flags.join(', '),
                  l.notes ?? '—',
                ];
              }).toList(),
            ),
        ],
      ),
    );
    final bytes = await doc.save();
    final ts = DateTime.now().millisecondsSinceEpoch;
    return _savePdf('checkup_logs_export_$ts', bytes);
  }
}
