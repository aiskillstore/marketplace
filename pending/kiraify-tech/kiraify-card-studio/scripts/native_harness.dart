import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kiraify/common/widgets/card_editor/json_card_editor_adapter.dart';
import 'package:kiraify/generated/l10n.dart';
import 'package:kiraify/models/kiracard/card_model.dart';
import 'package:kiraify/models/kiracard/json_card_design.dart';
import 'package:kiraify/pages/kiracard/services/card_preview_image_service.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('render external skill JSON through production card renderer', (
    tester,
  ) async {
    final env = Platform.environment;
    final source = File(env['KIRAIFY_SKILL_JSON']!);
    final out = Directory(env['KIRAIFY_SKILL_OUT']!)
      ..createSync(recursive: true);
    final width = double.parse(env['KIRAIFY_SKILL_WIDTH']!);
    final raw = jsonDecode(source.readAsStringSync()) as Map;
    final items = raw['items'] is List
        ? (raw['items'] as List).cast<Map>()
        : [
            <String, dynamic>{'design': raw['design'] ?? raw},
          ];
    final profilePath = env['KIRAIFY_SKILL_PROFILE'];
    final profile = profilePath == null
        ? <String, dynamic>{}
        : Map<String, dynamic>.from(
            jsonDecode(File(profilePath).readAsStringSync()) as Map,
          );
    await S.load(const Locale('zh', 'CN'));
    for (final family in ['Noto Sans SC', 'Roboto', 'Ahem']) {
      await (FontLoader(
        family,
      )..addFont(rootBundle.load('assets/fonts/core/noto-sans-sc.ttf'))).load();
    }
    await (FontLoader(
      'Noto Serif SC',
    )..addFont(rootBundle.load('assets/fonts/core/noto-serif-sc.ttf'))).load();
    await (FontLoader(
      'ChillRoundF',
    )..addFont(rootBundle.load('assets/fonts/core/chill-round.ttf'))).load();
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: SizedBox())),
    );
    final context = tester.element(find.byType(SizedBox).first);
    String? localAsset(dynamic value) {
      if (value is! String || value.isEmpty) return null;
      final assetMap = profile['assetMap'] as Map? ?? {};
      final mapped = (assetMap[value] ?? value).toString();
      if (mapped.startsWith('https:') ||
          mapped.startsWith('http:') ||
          mapped.startsWith('assets/')) {
        // A task's assets/ directory takes priority over App bundled assets/.
        final taskAsset = File('${source.parent.path}/$mapped');
        if (taskAsset.existsSync()) return taskAsset.absolute.path;
        return mapped;
      }
      return mapped.startsWith('/') ? mapped : '${source.parent.path}/$mapped';
    }

    final results = <Map<String, dynamic>>[];
    for (final item in items) {
      final json =
          jsonDecode(jsonEncode(item['design'])) as Map<String, dynamic>;
      for (final side in ['front', 'back']) {
        final scene = json[side] as Map;
        if (scene['backgroundImageUrl'] != null)
          scene['backgroundImageUrl'] = localAsset(scene['backgroundImageUrl']);
        for (final e in scene['elements'] as List) {
          if (e['type'] == 'image' && e['fallback'] != null)
            e['fallback'] = localAsset(e['fallback']);
        }
      }
      final design = JsonCardDesign.tryParse(jsonEncode(json));
      expect(design, isNotNull, reason: 'App must accept the skill JSON');
      final model = design!;
      final editor = JsonCardEditorAdapter.fromDesign(model);
      final restored = JsonCardEditorAdapter.toDesign(
        templateId: editor.templateId,
        variables: editor.variables,
        front: editor.front,
        back: editor.back,
      );
      final idsPreserved =
          [(model.front, restored.front), (model.back, restored.back)].every(
            (p) => p.$1.elements
                .map((e) => e.id)
                .toSet()
                .difference(p.$2.elements.map((e) => e.id).toSet())
                .isEmpty,
          );
      expect(
        idsPreserved,
        isTrue,
        reason: 'Editor must preserve editable element IDs',
      );
      final contacts = [
        for (final type in ['phone', 'email', 'website', 'address'])
          if (profile[type] is String && (profile[type] as String).isNotEmpty)
            ContactInfo(
              type: type,
              value: profile[type] as String,
              label: type,
            ),
      ];
      final card = BaseCard(
        id: profile['id']?.toString() ?? '11111111-1111-4111-8111-111111111111',
        customId: profile['customId']?.toString(),
        name: profile['name']?.toString() ?? '',
        title: profile['title']?.toString(),
        company: profile['company']?.toString(),
        description: profile['description']?.toString(),
        avatar: localAsset(profile['avatar']),
        frontImageUrl: localAsset(profile['frontImageUrl']),
        backImageUrl: localAsset(profile['backImageUrl']),
        modules: contacts.isEmpty
            ? []
            : [
                CardModule(
                  id: 'skill_contact',
                  title: '联系方式',
                  moduleType: 'contact',
                  contacts: contacts,
                ),
              ],
        isVertical: model.front.canvasHeight > model.front.canvasWidth,
        cardDesign: model.encode(),
      );
      final key = model.templateId.replaceAll(RegExp('[^a-zA-Z0-9_-]'), '_');
      final files = <String, String>{};
      for (final side in ['front', 'back']) {
        final png = (await tester.runAsync(
          () => CardPreviewImageService.captureFace(
            card,
            showBack: side == 'back',
            width: width / 3,
            context: context,
          ),
        ))!;
        final file = File('${out.path}/$key-$side.png');
        file.writeAsBytesSync(png);
        files[side] = file.path;
      }
      results.add({
        'templateId': model.templateId,
        'files': files,
        'editorIdsPreserved': idsPreserved,
      });
    }
    File('${out.path}/native-report.json').writeAsStringSync(
      const JsonEncoder.withIndent('  ').convert({
        'renderer': 'kiraify-flutter-production',
        'appPixelParity': true,
        'renderedOriginalDesign': true,
        'items': results,
        'notes': [
          'QR/shareUrl use the App card identity; portable profile qrValue is not an override.',
        ],
      }),
    );
  }, timeout: const Timeout(Duration(minutes: 3)));
}
