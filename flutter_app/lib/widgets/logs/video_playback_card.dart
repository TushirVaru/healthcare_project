import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../../utils/format_utils.dart';
import '../ui/app_button.dart';

class VideoPlaybackCard extends StatefulWidget {
  final String? uri;
  final String? localUri;
  final int durationMs;
  final int? sizeBytes;

  const VideoPlaybackCard({
    super.key,
    this.uri,
    this.localUri,
    required this.durationMs,
    this.sizeBytes,
  });

  @override
  State<VideoPlaybackCard> createState() => _VideoPlaybackCardState();
}

class _VideoPlaybackCardState extends State<VideoPlaybackCard> {
  VideoPlayerController? _controller;
  bool _initialized = false;
  bool _initializing = false;
  String? _loadError;

  String? get _effectiveUri {
    final u = widget.uri ?? widget.localUri;
    return (u != null && u.isNotEmpty) ? u : null;
  }

  @override
  void initState() {
    super.initState();
    _initController();
  }

  @override
  void didUpdateWidget(covariant VideoPlaybackCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.uri != widget.uri || oldWidget.localUri != widget.localUri) {
      _controller?.dispose();
      _controller = null;
      _initialized = false;
      _initController();
    }
  }

  Future<void> _initController() async {
    final src = _effectiveUri;
    if (src == null) return;
    if (mounted) {
      setState(() {
        _initializing = true;
        _loadError = null;
      });
    }
    final isRemote = kIsWeb ||
        src.startsWith('http://') ||
        src.startsWith('https://') ||
        src.startsWith('blob:') ||
        src.startsWith('content://');
    final uri = isRemote ? Uri.parse(src) : Uri.file(src);
    final ctrl = VideoPlayerController.networkUrl(uri);
    _controller = ctrl;
    try {
      await ctrl.initialize();
      if (mounted) {
        setState(() {
          _initialized = true;
          _initializing = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _initializing = false;
          _loadError = 'Unable to load video stream.';
        });
      }
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final src = _effectiveUri;
    if (src == null) {
      return Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: AppColors.surfaceAlt,
          borderRadius: BorderRadius.circular(AppRadius.md),
          border: Border.all(color: AppColors.borderSubtle),
        ),
        child: Row(
          children: [
            const Icon(Icons.videocam_outlined,
                size: 24, color: AppColors.textMuted),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Video note (${formatDurationMmSs(widget.durationMs)}'
                    '${widget.sizeBytes != null ? ' · ${formatBytes(widget.sizeBytes!)}' : ''})',
                    style: AppTypography.label,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  const Text(
                    'Video playback source is not available yet.',
                    style: AppTypography.caption,
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.surfaceAlt,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.borderSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(AppRadius.sm),
            child: Container(
              height: 200,
              color: Colors.black,
              alignment: Alignment.center,
              child: _initialized && _controller != null
                  ? AspectRatio(
                      aspectRatio: _controller!.value.aspectRatio,
                      child: VideoPlayer(_controller!),
                    )
                  : _initializing
                      ? const CircularProgressIndicator(color: Colors.white)
                      : _loadError != null
                          ? Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.error_outline,
                                  size: 32,
                                  color: Colors.white70,
                                ),
                                const SizedBox(height: AppSpacing.xs),
                                Text(
                                  _loadError!,
                                  style: const TextStyle(
                                    color: Colors.white70,
                                    fontSize: 12,
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.xs),
                                TextButton(
                                  onPressed: () {
                                    _controller?.dispose();
                                    _controller = null;
                                    _initController();
                                  },
                                  child: const Text('Retry'),
                                ),
                              ],
                            )
                          : const Icon(
                              Icons.videocam_outlined,
                              size: 40,
                              color: Colors.white54,
                            ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: [
              Expanded(
                child: AppButton(
                  label: 'Play',
                  variant: AppButtonVariant.secondary,
                  onPress: _initialized ? () => _controller?.play() : null,
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: AppButton(
                  label: 'Pause',
                  variant: AppButtonVariant.ghost,
                  onPress: _initialized ? () => _controller?.pause() : null,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            'Duration: ${formatDurationMmSs(widget.durationMs)}'
            '${widget.sizeBytes != null && widget.sizeBytes! > 0 ? ' · ${formatBytes(widget.sizeBytes!)}' : ''}',
            style: AppTypography.caption,
          ),
        ],
      ),
    );
  }
}
