import grammar from './glsl.tmLanguage.json' with { type: 'json' };

/**
 * 以 Shiki 使用的语言标识导出 shader-validator 的 MIT GLSL 语法。
 * TextMate 作用域仍为 source.glsl，供 C++ 等语法的嵌入规则使用。
 */
export default [{ ...grammar, name: 'glsl' }];
