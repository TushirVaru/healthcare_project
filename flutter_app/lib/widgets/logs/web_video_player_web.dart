import 'dart:ui_web' as ui_web;
import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

class WebVideoPlayer extends StatefulWidget {
  final String url;

  const WebVideoPlayer({super.key, required this.url});

  @override
  State<WebVideoPlayer> createState() => _WebVideoPlayerState();
}

class _WebVideoPlayerState extends State<WebVideoPlayer> {
  static int _counter = 0;
  late final String _viewType;
  late final web.HTMLVideoElement _video;

  @override
  void initState() {
    super.initState();
    _counter++;
    _viewType = 'healthcare-video-$_counter';
    _video = (web.document.createElement('video') as web.HTMLVideoElement)
      ..src = widget.url
      ..controls = true
      ..playsInline = true
      ..preload = 'metadata';
    _video.style
      ..width = '100%'
      ..height = '100%'
      ..backgroundColor = 'black'
      ..objectFit = 'contain';

    ui_web.platformViewRegistry.registerViewFactory(
      _viewType,
      (int viewId) => _video,
    );
  }

  @override
  void didUpdateWidget(covariant WebVideoPlayer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.url != widget.url) {
      _video.src = widget.url;
      _video.load();
    }
  }

  @override
  void dispose() {
    _video.pause();
    _video.removeAttribute('src');
    _video.load();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return HtmlElementView(viewType: _viewType);
  }
}
