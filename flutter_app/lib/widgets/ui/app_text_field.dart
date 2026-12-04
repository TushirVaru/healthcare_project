import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

class AppTextField extends StatefulWidget {
  final String label;
  final TextEditingController? controller;
  final String? value;
  final ValueChanged<String>? onChanged;
  final String? placeholder;
  final String? helperText;
  final String? errorText;
  final bool obscureText;
  final TextInputType keyboardType;
  final bool multiline;
  final int? maxLength;
  final bool enabled;
  final Widget? rightElement;

  const AppTextField({
    super.key,
    required this.label,
    this.controller,
    this.value,
    this.onChanged,
    this.placeholder,
    this.helperText,
    this.errorText,
    this.obscureText = false,
    this.keyboardType = TextInputType.text,
    this.multiline = false,
    this.maxLength,
    this.enabled = true,
    this.rightElement,
  });

  @override
  State<AppTextField> createState() => _AppTextFieldState();
}

class _AppTextFieldState extends State<AppTextField> {
  late final TextEditingController _internalController;
  bool _hideText = false;

  TextEditingController get _effectiveController =>
      widget.controller ?? _internalController;

  @override
  void initState() {
    super.initState();
    _hideText = widget.obscureText;
    _internalController = TextEditingController(text: widget.value ?? '');
  }

  @override
  void didUpdateWidget(covariant AppTextField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.controller == null &&
        widget.value != null &&
        widget.value != _internalController.text) {
      _internalController.text = widget.value!;
    }
  }

  @override
  void dispose() {
    _internalController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final hasError = widget.errorText != null && widget.errorText!.isNotEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(widget.label, style: AppTypography.label),
        const SizedBox(height: AppSpacing.xs),
        Container(
          constraints: BoxConstraints(minHeight: widget.multiline ? 96 : 48),
          decoration: BoxDecoration(
            color: widget.enabled ? AppColors.surface : AppColors.surfaceAlt,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(
              color: hasError ? AppColors.danger : AppColors.border,
              width: 1,
            ),
          ),
          padding: EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: widget.multiline ? AppSpacing.sm : 0,
          ),
          child: Row(
            crossAxisAlignment: widget.multiline
                ? CrossAxisAlignment.start
                : CrossAxisAlignment.center,
            children: [
              Expanded(
                child: TextField(
                  controller: _effectiveController,
                  onChanged: widget.onChanged,
                  obscureText: _hideText,
                  keyboardType: widget.multiline
                      ? TextInputType.multiline
                      : widget.keyboardType,
                  maxLines: widget.multiline ? 4 : 1,
                  minLines: widget.multiline ? 3 : 1,
                  maxLength: widget.maxLength,
                  enabled: widget.enabled,
                  style: const TextStyle(
                    fontSize: 15,
                    color: AppColors.textPrimary,
                  ),
                  decoration: InputDecoration(
                    hintText: widget.placeholder,
                    hintStyle: const TextStyle(color: AppColors.muted),
                    border: InputBorder.none,
                    isDense: true,
                    counterText: '',
                    contentPadding: const EdgeInsets.symmetric(
                      vertical: AppSpacing.sm,
                    ),
                  ),
                ),
              ),
              if (widget.obscureText)
                IconButton(
                  icon: Icon(
                    _hideText
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined,
                    size: 20,
                    color: AppColors.textMuted,
                  ),
                  onPressed: () => setState(() => _hideText = !_hideText),
                  tooltip: _hideText ? 'Show password' : 'Hide password',
                ),
              if (widget.rightElement != null) ...[
                const SizedBox(width: AppSpacing.sm),
                widget.rightElement!,
              ],
            ],
          ),
        ),
        if (hasError) ...[
          const SizedBox(height: AppSpacing.xs),
          Text(
            widget.errorText!,
            style: const TextStyle(fontSize: 13, color: AppColors.danger),
          ),
        ] else if (widget.helperText != null) ...[
          const SizedBox(height: AppSpacing.xs),
          Text(widget.helperText!, style: AppTypography.caption),
        ],
      ],
    );
  }
}
