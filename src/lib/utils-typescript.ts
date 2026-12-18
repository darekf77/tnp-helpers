//#region imports
import {
  config,
  Replacement,
  spawn,
  UtilsFilesFoldersSync,
  UtilsI18n,
  UtilsSecretEnv,
} from 'tnp-core/src';
import { child_process, crossPlatformPath, fse, path } from 'tnp-core/src';
import { _, Utils } from 'tnp-core/src';
import { Helpers } from 'tnp-core/src';
import { randomBytes, randomUUID } from 'node:crypto'; // @backend @esmRemove
import { Script } from 'node:vm'; // @backend @esmRemove
import {
  createPrinter,
  createSourceFile,
  isShorthandPropertyAssignment,
  factory,
  getLeadingCommentRanges,
  isClassDeclaration,
  isSourceFile,
  NodeArray,
  ScriptKind,
  ScriptTarget,
  SourceFile,
  Statement,
  transform,
  TransformationContext,
  visitEachChild,
  Node,
  isFunctionDeclaration,
  isVariableStatement,
  isIdentifier,
  NodeFlags,
  isEnumDeclaration,
  isTypeAliasDeclaration,
  isInterfaceDeclaration,
  isModuleDeclaration,
  isExportAssignment,
  forEachChild,
  Declaration,
  getCombinedModifierFlags,
  ModifierFlags,
  SyntaxKind,
  isVariableDeclaration,
  isCallExpression,
  isPropertyAccessExpression,
  isObjectLiteralExpression,
  isPropertyAssignment,
  isStringLiteral,
  canHaveDecorators,
  getDecorators,
  visitNode,
  isExportDeclaration,
  isImportDeclaration,
  Expression,
  isNamedImports,
  isNamedExports,
  NewLineKind,
  TransformerFactory,
  isEmptyStatement,
  isExpressionStatement,
  isPropertyDeclaration,
  isMethodDeclaration,
  getTrailingCommentRanges,
  isArrayLiteralExpression,
  isExportSpecifier,
  flattenDiagnosticMessageText,
  DiagnosticCategory,
  createProgram,
  createCompilerHost,
  isModuleBlock,
  EmitHint,
  getModifiers,
  canHaveModifiers,
  isImportEqualsDeclaration,
  isGetAccessorDeclaration,
  SymbolFlags,
  ModuleKind,
  isQualifiedName,
  transpileModule,
  isExternalModuleReference,
  isNumericLiteral,
  isNoSubstitutionTemplateLiteral,
  createScanner,
  LanguageVariant,
  isTypeReferenceNode,
  isArrowFunction,
  isAsExpression,
  isTypeAssertionExpression,
  isParenthesizedExpression,
  isFunctionExpression,
  isSetAccessorDeclaration,
  isBlock,
  getJSDocTags,
  ExportAssignment,
  isSatisfiesExpression,
  isStringLiteralLike,
  isNonNullExpression,
  getTextOfJSDocComment,
  isReturnStatement,
  isComputedPropertyName,
  isSpreadAssignment,
} from 'typescript'; // @esmRemove
import type * as ts from 'typescript';

import {
  applicationConfigTemplate,
  ngMergeConfigTemplate,
  serverNgPartTemplates,
} from './utils-helpers/application-config-template';
import { readFileSync, writeFileSync } from 'fs-extra'; // @backend @esmRemove
//#endregion

export namespace UtilsTypescript {
  //#region refactor env.ts satified

  export function refactorEnvToSatisfies(content: string): string {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'env.ts',
      content,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const defaultExport = sourceFile.statements.find(
      (statement): statement is ExportAssignment =>
        isExportAssignment(statement) &&
        !statement.isExportEquals &&
        isIdentifier(statement.expression),
    );

    if (!defaultExport) {
      return content;
    }

    const exportedName = defaultExport.expression.getText(sourceFile);

    for (const statement of sourceFile.statements) {
      if (!isVariableStatement(statement)) {
        continue;
      }

      for (const declaration of statement.declarationList.declarations) {
        if (
          !isIdentifier(declaration.name) ||
          declaration.name.text !== exportedName ||
          !declaration.type ||
          !declaration.initializer ||
          !isObjectLiteralExpression(declaration.initializer)
        ) {
          continue;
        }

        const type = declaration.type.getText(sourceFile);

        if (type.replace(/\s+/g, '') !== 'Partial<EnvOptions>') {
          continue;
        }

        const nameEnd = declaration.name.getEnd();
        const typeEnd = declaration.type.getEnd();
        const initializerEnd = declaration.initializer.getEnd();

        return (
          content.slice(0, nameEnd) +
          content.slice(typeEnd, initializerEnd) +
          ' satisfies Partial<EnvOptions>' +
          content.slice(initializerEnd)
        );
      }
    }

    return content;
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region reset env.ts files variables

  export function resetEncryptedEnvValues(content: string): string {
    //#region @backendFunc
    //#region @esmRemove

    const sourceFile = createSourceFile(
      'env.ts',
      content,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const replacements: {
      start: number;
      end: number;
      value: string;
    }[] = [];

    const parseExpression = (text: string): ts.Expression | undefined => {
      const file = createSourceFile(
        'env-default.ts',
        text,
        ScriptTarget.Latest,
        true,
        ScriptKind.TS,
      );

      const statement = file.statements[0];

      if (
        file.statements.length !== 1 ||
        !statement ||
        !isExpressionStatement(statement) ||
        statement.getEnd() !== text.length
      ) {
        return undefined;
      }

      // Reject malformed expressions recovered by the TypeScript parser.
      const { diagnostics } = transpileModule(text, {
        fileName: 'env-default.ts',
        reportDiagnostics: true,
        compilerOptions: {
          target: ScriptTarget.ESNext,
          module: ModuleKind.ESNext,
        },
      });

      if (diagnostics?.some(d => d.category === DiagnosticCategory.Error)) {
        return undefined;
      }

      return statement.expression;
    };

    const executeDefault = (code: string, property: string): string => {
      let script: Script;

      try {
        // Supports expressions: exec('crypto.randomBytes(32).toString("hex")')
        script = new Script(`(${code}\n)`);
      } catch {
        try {
          // Also supports statements with an explicit return.
          script = new Script(`(() => {\n${code}\n})()`);
        } catch {
          throw new Error(`Invalid JavaScript @default for ${property}`);
        }
      }

      let result: unknown;

      try {
        // Only execute trusted project configuration. VM is not a security sandbox.
        result = script.runInNewContext(
          {
            crypto: { randomBytes, randomUUID },
          },
          {
            timeout: 1000,
            microtaskMode: 'afterEvaluate',
          },
        );
      } catch {
        // Avoid exposing code or generated secrets in error messages.
        throw new Error(`Cannot execute @default for ${property}`);
      }

      if (
        typeof result !== 'string' &&
        typeof result !== 'number' &&
        typeof result !== 'boolean' &&
        typeof result !== 'bigint'
      ) {
        throw new Error(
          `@default exec() for ${property} must return a string or another primitive value`,
        );
      }

      return String(result);
    };

    const resolveDefaultValue = (raw: string, property: string): string => {
      const value = raw.trim();

      if (/^exec\s*\(/.test(value)) {
        const expression = parseExpression(value);

        if (
          !expression ||
          !isCallExpression(expression) ||
          !isIdentifier(expression.expression) ||
          expression.expression.text !== 'exec' ||
          expression.arguments.length !== 1 ||
          !isStringLiteralLike(expression.arguments[0])
        ) {
          throw new Error(
            `Invalid @default for ${property}: expected exec('JavaScript')`,
          );
        }

        return executeDefault(expression.arguments[0].text, property);
      }

      // Preserve existing plain and quoted @default values.
      const quote = value[0];

      if (
        value.length >= 2 &&
        (quote === "'" || quote === '"' || quote === '`') &&
        value.endsWith(quote)
      ) {
        const expression = parseExpression(value);

        // Decode real TypeScript string escapes, such as \n and \t.
        if (expression && isStringLiteralLike(expression)) {
          return expression.text;
        }

        return value.slice(1, -1);
      }

      return value;
    };

    const toStringLiteral = (value: string): string => {
      // JSON escaping covers backslashes, newlines, tabs, control characters,
      // and lone surrogates. Keep Taon's single-quote style.
      const escaped = JSON.stringify(value)
        .slice(1, -1)
        .replaceAll("'", "\\'")
        .replaceAll('\u2028', '\\u2028')
        .replaceAll('\u2029', '\\u2029');

      return `'${escaped}'`;
    };

    const visit = (node: ts.Node): void => {
      if (isPropertyAssignment(node)) {
        const initializer = node.initializer;
        const defaultTag = getJSDocTags(node).find(
          tag => tag.tagName.text === 'default',
        );

        let expression = initializer;

        while (
          isParenthesizedExpression(expression) ||
          isAsExpression(expression) ||
          isSatisfiesExpression(expression) ||
          isNonNullExpression(expression) ||
          isTypeAssertionExpression(expression)
        ) {
          expression = expression.expression;
        }

        const isFunction =
          isArrowFunction(expression) || isFunctionExpression(expression);

        const isEncrypted =
          isFunction &&
          initializer
            .getText(sourceFile)
            .includes('$$$TAON_ENCRYPTED_START$$$');

        if (isEncrypted || defaultTag) {
          const defaultComment = getTextOfJSDocComment(defaultTag?.comment);
          const defaultValue = defaultTag
            ? resolveDefaultValue(
                defaultComment ?? '',
                node.name.getText(sourceFile),
              )
            : '';

          const value = toStringLiteral(defaultValue);

          replacements.push({
            start: initializer.getStart(sourceFile),
            end: initializer.getEnd(),
            value: isFunction ? `() => ${value}` : value,
          });

          return;
        }
      }

      forEachChild(node, visit);
    };

    visit(sourceFile);

    for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
      content =
        content.slice(0, replacement.start) +
        replacement.value +
        content.slice(replacement.end);
    }

    return content;
    //#endregion
    return void 0 as any;
    //#endregion
  }

  //#endregion

  //#region minify typescript source
  export function minifyTypescriptSource(content: string): string {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'source.ts',
      content,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const printer = createPrinter({
      newLine: NewLineKind.LineFeed,
      removeComments: true,
    });

    return printer.printFile(sourceFile);
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region wrap class namespaces methods and functions
  interface RegionReplacement {
    start: number;
    end: number;
    content: string;
  }

  export const wrapClassNamespacesMethodsAndFunctionsInFile = (
    absFilePath: string,
  ): void => {
    //#region @backendFunc
    //#region @esmRemove
    const fileContent = Helpers.readFile(absFilePath);
    const newContent = wrapClassNamespacesMethodsAndFunctions(fileContent);
    Helpers.writeFile(absFilePath, newContent);
    //#endregion
    //#endregion
  };

  export const wrapClassNamespacesMethodsAndFunctions = (
    fileContent: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'source.ts',
      fileContent,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const replacements: RegionReplacement[] = [];

    //#region helpers

    const nameToRegionText = (name: string): string => {
      return name
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .replace(/[-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    };

    const getIndent = (position: number): string => {
      const lineStart = fileContent.lastIndexOf('\n', position - 1) + 1;
      const beforeNode = fileContent.slice(lineStart, position);

      return beforeNode.match(/^[\t ]*/)?.[0] || '';
    };

    const hasModifier = (node: ts.Node, kind: ts.SyntaxKind): boolean => {
      // @ts-ignore
      return !!node.modifiers?.some(modifier => modifier.kind === kind);
    };

    const isPublicClassMethod = (node: ts.MethodDeclaration): boolean => {
      return hasModifier(node, SyntaxKind.PublicKeyword);
    };

    const isExported = (node: ts.Node): boolean => {
      return hasModifier(node, SyntaxKind.ExportKeyword);
    };

    const getNodeName = (
      name: ts.PropertyName | ts.BindingName | undefined,
    ): string | undefined => {
      if (!name) {
        return undefined;
      }

      if (isIdentifier(name)) {
        return name.text;
      }

      if (isStringLiteral(name) || isNumericLiteral(name)) {
        return name.text;
      }

      return undefined;
    };

    const isAlreadyWrapped = (node: ts.Node): boolean => {
      const start = node.getFullStart();
      const lineStart = fileContent.lastIndexOf('\n', start - 1) + 1;

      const textBefore = fileContent.slice(
        Math.max(0, lineStart - 300),
        node.getStart(sourceFile),
      );

      const lines = textBefore
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

      const previousLine = lines.at(-1);

      return previousLine?.startsWith(`//#${'reg' + 'ion'}`) ||
        previousLine?.startsWith(`// #${'reg' + 'ion'}`)
        ? true
        : false;
    };

    const addRegion = (node: ts.Node, regionName: string): void => {
      if (isAlreadyWrapped(node)) {
        return;
      }

      const start = node.getStart(sourceFile);
      const end = node.getEnd();
      const indent = getIndent(start);
      const originalContent = fileContent.slice(start, end);

      replacements.push({
        start,
        end,
        content: [
          `//#${'reg' + 'ion'} ${regionName}`,
          originalContent,
          `${indent}//#end${'reg' + 'ion'}`,
        ].join('\n'),
      });
    };

    //#endregion

    //#region class methods

    const processClass = (classDeclaration: ts.ClassDeclaration): void => {
      for (const member of classDeclaration.members) {
        if (!isMethodDeclaration(member)) {
          continue;
        }

        const methodName = getNodeName(member.name);

        if (!methodName) {
          continue;
        }

        const readableName = nameToRegionText(methodName);

        addRegion(
          member,
          isPublicClassMethod(member)
            ? `API / ${readableName}`
            : `methods / ${readableName}`,
        );
      }
    };

    //#endregion

    //#region namespace functions

    const processNamespaceBody = (body: ts.ModuleBody): void => {
      // Nested namespace:
      //
      // namespace A.B {
      // }
      //
      // eventually resolves to the actual ModuleBlock.
      if (isModuleDeclaration(body)) {
        if (body.body) {
          processNamespaceBody(body.body);
        }

        return;
      }

      if (!isModuleBlock(body)) {
        return;
      }

      // IMPORTANT:
      // only direct/first-level namespace statements.
      for (const statement of body.statements) {
        //
        // export function foo() {}
        //
        if (isFunctionDeclaration(statement)) {
          const functionName = statement.name?.text;

          if (!functionName) {
            continue;
          }

          const readableName = nameToRegionText(functionName);

          addRegion(
            statement,
            isExported(statement) ? readableName : `helpers / ${readableName}`,
          );

          continue;
        }

        //
        // export const foo = () => {};
        // const foo = function () {};
        //
        if (isVariableStatement(statement)) {
          for (const declaration of statement.declarationList.declarations) {
            if (
              !declaration.initializer ||
              (!isArrowFunction(declaration.initializer) &&
                !isFunctionExpression(declaration.initializer))
            ) {
              continue;
            }

            const functionName = getNodeName(declaration.name);

            if (!functionName) {
              continue;
            }

            const readableName = nameToRegionText(functionName);

            // Wrap the whole variable statement.
            //
            // Normally this assumes:
            // const foo = () => {};
            //
            // rather than:
            // const foo = () => {}, bar = () => {};
            addRegion(
              statement,
              isExported(statement)
                ? readableName
                : `helpers / ${readableName}`,
            );

            break;
          }
        }
      }
    };

    const processNamespace = (
      namespaceDeclaration: ts.ModuleDeclaration,
    ): void => {
      if (namespaceDeclaration.body) {
        processNamespaceBody(namespaceDeclaration.body);
      }
    };

    //#endregion

    //#region travel source file

    const visit = (node: Node): void => {
      if (isClassDeclaration(node)) {
        processClass(node);
      }

      if (isModuleDeclaration(node)) {
        processNamespace(node);

        // Don't recursively visit the namespace here because
        // processNamespace explicitly handles its first-level members.
        return;
      }

      forEachChild(node, visit);
    };

    visit(sourceFile);

    //#endregion

    //#region apply replacements

    replacements.sort((a, b) => b.start - a.start);

    let result = fileContent;

    for (const replacement of replacements) {
      result =
        result.slice(0, replacement.start) +
        replacement.content +
        result.slice(replacement.end);
    }

    return result;

    //#endregion

    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region wrap classes namespaces methods body with websql func

  interface BodyRegionReplacement {
    start: number;
    end: number;
    content: string;
  }

  export const wrapClassesNamespacesMethodsBodyWithWebsqlFuncInFile = (
    absFilePath: string,
  ): void => {
    //#region @backendFunc
    //#region @esmRemove
    const fileContent = Helpers.readFile(absFilePath);
    const newContent =
      wrapClassesNamespacesMethodsBodyWithWebsqlFunc(fileContent);

    Helpers.writeFile(absFilePath, newContent);
    //#endregion
    //#endregion
  };

  export const wrapClassesNamespacesMethodsBodyWithWebsqlFunc = (
    fileContent: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove

    const sourceFile = createSourceFile(
      'source.ts',
      fileContent,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const replacements: BodyRegionReplacement[] = [];

    //#region helpers

    const getIndent = (position: number): string => {
      const lineStart = fileContent.lastIndexOf('\n', position - 1) + 1;
      const beforeNode = fileContent.slice(lineStart, position);

      return beforeNode.match(/^[\t ]*/)?.[0] || '';
    };

    const getBodyContent = (body: ts.Block): string => {
      return fileContent.slice(
        body.getStart(sourceFile) + 1,
        body.getEnd() - 1,
      );
    };

    const isAlreadyWrapped = (body: ts.Block): boolean => {
      const bodyContent = getBodyContent(body);

      const firstMeaningfulLine = bodyContent
        .split(/\r?\n/)
        .map(line => line.trim())
        .find(Boolean);

      return (
        firstMeaningfulLine === `//#${'reg' + 'ion'} @web` + `sql` + `Func` ||
        firstMeaningfulLine === `// #${'reg' + 'ion'} @web` + `sql` + `Func`
      );
    };

    /**
     * Don't wrap bodies which already use Taon conditional regions.
     *
     * We don't want:
     *
     * //#region @websqlFunc
     * //#region @backendFunc
     * ...
     * //#endregion
     * //#endregion
     *
     * because these regions have transformation semantics.
     */
    const containsConditionalRegion = (body: ts.Block): boolean => {
      const bodyContent = getBodyContent(body);

      return new RegExp(
        `\\/\\/\\s*#${'reg' + 'ion'}\\s+@(` +
          [
            `${'back' + 'end' + 'Func'}`,
            `${'back' + 'end'}`,
            `${'brow' + 'ser'}`,
            `${'web' + 'sql' + 'Func'}`,
            `${'web' + 'sql'}`,
          ].join('|') +
          `)\\b`,
      ).test(bodyContent);
    };

    const wrapBody = (body: ts.Block): void => {
      if (isAlreadyWrapped(body)) {
        return;
      }

      const openBrace = body.getStart(sourceFile);
      const closeBrace = body.getEnd() - 1;

      const originalBody = fileContent.slice(openBrace + 1, closeBrace);

      const blockIndent = getIndent(openBrace);
      const contentIndent = `${blockIndent}  `;

      //
      // Empty body
      //
      if (!originalBody.trim()) {
        replacements.push({
          start: openBrace + 1,
          end: closeBrace,
          content: [
            '',
            `${contentIndent}//#${'reg' + 'ion'} @web` + `sql` + `Func`,
            `${contentIndent}//#end${'reg' + 'ion'}`,
            blockIndent,
          ].join('\n'),
        });

        return;
      }

      //
      // Opening region.
      //
      // Existing body already starts with:
      //
      // \n    firstStatement()
      //
      // so insert AFTER that first newline.
      //
      const firstNewLinePosition = openBrace + 1;

      replacements.push({
        start: firstNewLinePosition,
        end: firstNewLinePosition,
        content: `\n${contentIndent}//#${'reg' + 'ion'} @web` + `sql` + `Func`,
      });

      //
      // Closing region.
      //
      // IMPORTANT:
      //
      // original body normally ends with:
      //
      //     statement();
      //   ^ whitespace belonging to closing }
      //
      // We insert BEFORE that existing whitespace instead of adding
      // another contentIndent.
      //
      const bodyEndText = fileContent.slice(openBrace + 1, closeBrace);
      const trailingWhitespaceMatch = bodyEndText.match(/(\r?\n[\t ]*)$/);

      const closingRegionPosition = trailingWhitespaceMatch
        ? closeBrace - trailingWhitespaceMatch[0].length
        : closeBrace;

      replacements.push({
        start: closingRegionPosition,
        end: closingRegionPosition,
        content: `\n${contentIndent}//#end${'reg' + 'ion'}`,
      });
    };

    //#endregion

    //#region visitor

    const visit = (node: ts.Node): void => {
      //
      // Once we find a function-like node, wrap it and STOP traversal
      // into that node. Nested functions/arrows must not be wrapped.
      //

      if (isMethodDeclaration(node) && node.body) {
        wrapBody(node.body);
        return;
      }

      if (isGetAccessorDeclaration(node) && node.body) {
        wrapBody(node.body);
        return;
      }

      if (isSetAccessorDeclaration(node) && node.body) {
        wrapBody(node.body);
        return;
      }

      if (isFunctionDeclaration(node) && node.body) {
        wrapBody(node.body);
        return;
      }

      if (isFunctionExpression(node) && node.body) {
        wrapBody(node.body);
        return;
      }

      if (isArrowFunction(node) && isBlock(node.body)) {
        wrapBody(node.body);
        return;
      }

      forEachChild(node, visit);
    };

    visit(sourceFile);

    //#endregion

    //#region apply replacements

    replacements.sort((a, b) => b.start - a.start);

    let result = fileContent;

    for (const replacement of replacements) {
      result =
        result.slice(0, replacement.start) +
        replacement.content +
        result.slice(replacement.end);
    }

    return result;

    //#endregion

    //#endregion
    return void 0 as any;
    //#endregion
  };

  //#endregion

  //#region travel and modify function prop string
  export async function travelAndModifyFunctionsPropsString(options: {
    envFileContent: string;

    /**
     * Receives the complete function expression, for example:
     *
     * () => `super secret shit`
     * () => `s${'asd'}upe secret shit`
     */
    modify: (options: {
      contentPropFunction: string;
      stop: () => void;
    }) => string | Promise<string>;
  }): Promise<string> {
    //#region @backendFunc
    //#region @esmRemove
    const { envFileContent, modify } = options;

    const sourceFile = createSourceFile(
      'env.ts',
      envFileContent,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    interface FunctionProp {
      start: number;
      end: number;
      contentPropFunction: string;
    }

    interface Replacement {
      start: number;
      end: number;
      content: string;
    }

    const functionProps: FunctionProp[] = [];

    //#region type helpers

    const isEnvOptionsType = (type: ts.TypeNode | undefined): boolean => {
      if (!type || !isTypeReferenceNode(type) || !isIdentifier(type.typeName)) {
        return false;
      }

      // EnvOptions
      if (type.typeName.text === 'EnvOptions') {
        return true;
      }

      // Partial<EnvOptions>
      if (
        type.typeName.text === 'Partial' &&
        type.typeArguments?.length === 1
      ) {
        return isEnvOptionsType(type.typeArguments[0]);
      }

      return false;
    };

    /**
     * Unwraps expressions wrapped with:
     *
     * - satisfies
     * - as
     * - type assertions
     * - parentheses
     *
     * Also detects EnvOptions type information
     * declared inside these wrappers.
     */
    const unwrapExpression = (
      expression: ts.Expression,
    ): {
      expression: ts.Expression;
      hasEnvOptionsType: boolean;
    } => {
      let hasEnvOptionsType = false;

      while (true) {
        if (
          isSatisfiesExpression(expression) ||
          isAsExpression(expression) ||
          isTypeAssertionExpression(expression)
        ) {
          if (isEnvOptionsType(expression.type)) {
            hasEnvOptionsType = true;
          }

          expression = expression.expression;
          continue;
        }

        if (isParenthesizedExpression(expression)) {
          expression = expression.expression;
          continue;
        }

        break;
      }

      return {
        expression,
        hasEnvOptionsType,
      };
    };

    //#endregion

    //#region travel env object

    const travelEnvObject = (
      objectLiteral: ts.ObjectLiteralExpression,
    ): void => {
      for (const property of objectLiteral.properties) {
        if (!isPropertyAssignment(property)) {
          continue;
        }

        const { expression: initializer } = unwrapExpression(
          property.initializer,
        );

        // googleSecret: () => `...`
        if (isArrowFunction(initializer)) {
          functionProps.push({
            start: initializer.getStart(sourceFile),
            end: initializer.getEnd(),
            contentPropFunction: initializer.getText(sourceFile),
          });

          continue;
        }

        // config: { ... }
        if (isObjectLiteralExpression(initializer)) {
          travelEnvObject(initializer);
        }
      }
    };

    //#endregion

    //#region find EnvOptions roots

    const envObjects: ts.ObjectLiteralExpression[] = [];
    const fallbackObjects: ts.ObjectLiteralExpression[] = [];

    const visit = (node: ts.Node): void => {
      if (isVariableDeclaration(node) && node.initializer) {
        const { expression: initializer, hasEnvOptionsType } = unwrapExpression(
          node.initializer,
        );

        if (isObjectLiteralExpression(initializer)) {
          const isEnvOptions = isEnvOptionsType(node.type) || hasEnvOptionsType;

          if (isEnvOptions) {
            envObjects.push(initializer);
            return;
          }

          // Only consider top-level variables for fallback.
          const isTopLevel = node.parent?.parent?.parent === sourceFile;

          if (isTopLevel) {
            fallbackObjects.push(initializer);
          }
        }
      }

      forEachChild(node, visit);
    };

    visit(sourceFile);

    // Prefer explicitly typed environment objects.
    if (envObjects.length > 0) {
      envObjects.forEach(travelEnvObject);
    } else if (fallbackObjects.length === 1) {
      // Failsafe: exactly one untyped top-level object.
      travelEnvObject(fallbackObjects[0]);
    }

    //#endregion

    //#region create replacements

    const replacements: Replacement[] = [];

    let stopped = false;

    const stop = (): void => {
      stopped = true;
    };

    for (const functionProp of functionProps) {
      if (stopped) {
        break;
      }

      const content = await modify({
        contentPropFunction: functionProp.contentPropFunction,
        stop,
      });

      // If stop() was called during modify(), don't apply
      // the replacement that caused the stop.
      if (stopped) {
        break;
      }

      replacements.push({
        start: functionProp.start,
        end: functionProp.end,
        content,
      });
    }

    //#endregion

    // Important: backwards so earlier offsets don't change.
    replacements.sort((a, b) => b.start - a.start);

    let result = envFileContent;

    for (const replacement of replacements) {
      result =
        result.slice(0, replacement.start) +
        replacement.content +
        result.slice(replacement.end);
    }

    return result;
    //#endregion

    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region remove comments from ts file

  export const removeCommentsFromTsContent = (
    tsFileContent: string,
    opt?: {
      /**
       * By default false.
       */
      removeRegions?: boolean;

      /**
       * By default false.
       */
      removeImportTags?: boolean;
    },
  ): string => {
    //#region @backendFunc
    //#region @esmRemove

    if (!tsFileContent) {
      return tsFileContent;
    }

    opt = opt || {};

    const sourceFile = createSourceFile(
      'file.ts',
      tsFileContent,
      ScriptTarget.Latest,
      true,
    );

    const comments = new Map<
      string,
      {
        pos: number;
        end: number;
      }
    >();

    const addCommentRanges = (
      ranges:
        | readonly {
            pos: number;
            end: number;
          }[]
        | undefined,
    ): void => {
      for (const range of ranges || []) {
        comments.set(`${range.pos}:${range.end}`, {
          pos: range.pos,
          end: range.end,
        });
      }
    };

    const visit = (node: Node): void => {
      addCommentRanges(
        getLeadingCommentRanges(tsFileContent, node.getFullStart()),
      );

      addCommentRanges(getTrailingCommentRanges(tsFileContent, node.getEnd()));

      forEachChild(node, visit);
    };

    visit(sourceFile);

    // Comments before/after entire source file.
    addCommentRanges(getLeadingCommentRanges(tsFileContent, 0));
    addCommentRanges(
      getTrailingCommentRanges(tsFileContent, sourceFile.getEnd()),
    );

    const rangesToRemove = [...comments.values()]
      .filter(({ pos, end }) => {
        const comment = tsFileContent.slice(pos, end);

        const isRegion =
          new RegExp('^//\\s*#reg' + 'ion\\b', 'i').test(comment) ||
          new RegExp('^//\\s*#end' + 'reg' + 'ion\\b', 'i').test(comment);

        const isImportTag = /^\/\/\s*@[a-zA-Z0-9_-]+(?:\s|$)/.test(comment);

        if (isRegion && !opt.removeRegions) {
          return false;
        }

        if (isImportTag && !opt.removeImportTags) {
          return false;
        }

        return true;
      })
      .sort((a, b) => b.pos - a.pos);

    let result = tsFileContent;

    for (const range of rangesToRemove) {
      result = result.slice(0, range.pos) + result.slice(range.end);
    }

    return result;

    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region extract gettext

  export function extractGettextFromTs(
    sourceText: string,
    fileName = 'file.ts',
  ): UtilsI18n.GettextExtracted[] {
    //#region @backendFunc
    //#region @esmRemove
    const source = createSourceFile(
      fileName,
      sourceText,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const messages: UtilsI18n.GettextExtracted[] = [];

    function getStaticString(node: ts.Node | undefined): string | undefined {
      if (!node) return undefined;

      if (isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) {
        return node.text;
      }

      return undefined;
    }

    function extractParams(
      node: ts.Node | undefined,
    ): Record<string, string> | null {
      if (!node) return null;
      if (node.kind === SyntaxKind.NullKeyword) return null;
      if (!isObjectLiteralExpression(node)) return null;

      const params: Record<string, string> = {};

      for (const prop of node.properties) {
        // { a }
        if (isShorthandPropertyAssignment(prop)) {
          params[prop.name.text] = prop.name.text;
          continue;
        }

        // { a: something }
        if (isPropertyAssignment(prop)) {
          const key =
            isIdentifier(prop.name) ||
            isStringLiteral(prop.name) ||
            isNumericLiteral(prop.name)
              ? prop.name.text
              : undefined;

          if (!key) continue;

          params[key] = prop.initializer.getText(source);
        }
      }

      return Object.keys(params).length ? params : null;
    }

    function isGettextCall(node: ts.CallExpression): boolean {
      // gettext(...)
      if (isIdentifier(node.expression) && node.expression.text === 'gettext') {
        return true;
      }

      // this.gettext(...)
      if (
        isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'gettext'
      ) {
        return true;
      }

      return false;
    }

    function visit(node: ts.Node): void {
      if (isCallExpression(node) && isGettextCall(node)) {
        const [msgArg, paramsArg, contextArg] = node.arguments;

        const gettextString = getStaticString(msgArg);

        if (gettextString !== undefined) {
          const { line } = source.getLineAndCharacterOfPosition(
            node.getStart(source),
          );

          messages.push({
            lineNumber: line + 1,
            gettextString,
            // params: extractParams(paramsArg),
            context: getStaticString(contextArg),
          });
        }
      }

      forEachChild(node, visit);
    }

    visit(source);

    return messages;
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region remove region by name
  /**
   * Remove TypeScript region blocks by their name, including nested regions.
   *
   * @param sourceCode - The TypeScript source code as a string.
   * @param regionName - The name of the region to remove.
   * @returns Modified TypeScript code without the specified regions.
   */
  export const removeRegionByName = (
    sourceCode: string,
    regionName: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    // Create a source file using TypeScript's compiler API
    const sourceFile = createSourceFile(
      'temp.ts',
      sourceCode,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    // Prepare a printer to convert the modified AST back to code
    const printer = createPrinter();

    // Traverse the AST and remove specified //#reg ion blocks
    const transformer = <T extends Node>(context: TransformationContext) => {
      const visit = (node: T): T | undefined => {
        // @ts-ignore
        if (isSourceFile(node)) {
          const statements = removeRegions(node.statements, regionName);
          // @ts-ignore
          return factory.updateSourceFile(node, statements) as T;
        }
        // @ts-ignore
        return visitEachChild(node, visit, context);
      };

      return visit;
    };

    // Apply the transformation
    // @ts-ignore
    const result = transform(sourceFile, [transformer]);

    // Get the modified source file
    const transformedSourceFile = result.transformed[0] as SourceFile;

    // Print the transformed source file back to a string
    const modifiedCode = printer.printFile(transformedSourceFile);

    result.dispose();

    return modifiedCode;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  /**
   * Removes the specified region blocks and handles nested regions.
   *
   * @param statements - List of statements in the source file.
   * @param regionName - The name of the region to remove.
   * @returns Modified list of statements without the specified regions.
   */
  const removeRegions = (
    statements: ts.NodeArray<ts.Statement>,
    regionName: string,
  ): ts.Statement[] => {
    //#region @backendFunc
    //#region @esmRemove
    const result: Statement[] = [];
    const stack: { insideTargetRegion: boolean; level: number }[] = [];
    let currentLevel = 0;

    for (const statement of statements) {
      const commentRanges =
        getLeadingCommentRanges(statement.getFullText(), 0) || [];
      const commentText = statement.getFullText();

      for (const range of commentRanges) {
        const comment = commentText.slice(range.pos, range.end).trim();

        // Detect start of a region
        const regionMatch = comment.match(new RegExp('^//#reg' + 'ion (.*)'));
        if (regionMatch) {
          currentLevel++;
          const name = regionMatch[1].trim();

          // Push the current state of the stack
          stack.push({
            insideTargetRegion:
              stack.length > 0
                ? stack[stack.length - 1].insideTargetRegion
                : false,
            level: currentLevel,
          });

          // Check if this region matches the target
          if (name === regionName) {
            stack[stack.length - 1].insideTargetRegion = true;
          }

          continue;
        }

        // Detect end of a region
        if (comment.startsWith('//#end' + 'reg' + 'ion')) {
          if (
            stack.length > 0 &&
            stack[stack.length - 1].level === currentLevel
          ) {
            stack.pop();
          }
          currentLevel--;
          continue;
        }
      }

      // Check the top of the stack to see if we're inside the target region
      const insideTargetRegion =
        stack.length > 0 ? stack[stack.length - 1].insideTargetRegion : false;

      // Add statements that are not inside the target region
      if (!insideTargetRegion) {
        result.push(statement);
      }
    }

    return result;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region extract exports from a TypeScript file

  //#region helper function to check if a node is exported
  const isExported = (node: Node): boolean => {
    //#region @backendFunc
    //#region @esmRemove
    return (
      (getCombinedModifierFlags(node as Declaration) & ModifierFlags.Export) !==
        0 || node.parent?.kind === SyntaxKind.SourceFile // For top-level exports
    );
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region exports from file

  export interface ExportInfo {
    type:
      | 'class'
      | 'function'
      | 'const'
      | 'let'
      | 'var'
      | 'enum'
      | 'type'
      | 'interface'
      | 'default'
      | 'module'
      | 'namespace';
    name: string;
  }

  /**
   * Function to extract exports from a TypeScript file
   */
  export const exportsFromFile = (filePath: string): ExportInfo[] => {
    //#region @backendFunc
    //#region @esmRemove
    if (!filePath.endsWith('.ts')) {
      return [];
    }
    const file = Helpers.readFile(filePath);
    return exportsFromContent(file);
    //#endregion
    return void 0 as any;
    //#endregion
  };

  /**
   * Function to extract exports from a TypeScript file
   */
  export const exportsFromContent = (fileContent: string): ExportInfo[] => {
    //#region @backendFunc
    //#region @esmRemove
    // Read the content of the file
    const sourceCode = fileContent;

    // Create a SourceFile object using the TypeScript API
    const sourceFile = createSourceFile(
      'temp.ts',
      sourceCode,
      ScriptTarget.Latest,
      true,
    );

    // Array to hold the exports found
    const exports: {
      type:
        | 'class'
        | 'function'
        | 'const'
        | 'let'
        | 'var'
        | 'enum'
        | 'type'
        | 'interface'
        | 'default'
        | 'module'
        | 'namespace';
      name: string;
    }[] = [];

    //#region function to recursively check each node in the AST
    const checkNode = (node: Node) => {
      //#region @backendFunc
      // Determine the type and name of export based on node type
      if (isClassDeclaration(node) && node.name && isExported(node)) {
        exports.push({ type: 'class', name: node.name.text });
      } else if (isFunctionDeclaration(node) && node.name && isExported(node)) {
        exports.push({ type: 'function', name: node.name.text });
      } else if (isVariableStatement(node) && isExported(node)) {
        node.declarationList.declarations.forEach(declaration => {
          if (isIdentifier(declaration.name)) {
            exports.push({
              type:
                node.declarationList.flags & NodeFlags.Const
                  ? 'const'
                  : node.declarationList.flags & NodeFlags.Let
                    ? 'let'
                    : 'var',
              name: declaration.name.text,
            });
          }
        });
      } else if (isEnumDeclaration(node) && isExported(node)) {
        exports.push({ type: 'enum', name: node.name.text });
      } else if (isTypeAliasDeclaration(node) && isExported(node)) {
        exports.push({ type: 'type', name: node.name.text });
      } else if (isInterfaceDeclaration(node) && isExported(node)) {
        exports.push({ type: 'interface', name: node.name.text });
      } else if (isModuleDeclaration(node) && isExported(node)) {
        exports.push({ type: 'module', name: node.name.text });
      } else if (isExportAssignment(node)) {
        exports.push({ type: 'default', name: 'default' }); // `export default ...`
      }

      // Recursively check each child node
      forEachChild(node, checkNode);
      //#endregion
    };
    //#endregion

    // Start checking from the root node
    checkNode(sourceFile);

    return exports;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  export type RedefinedExportInfo = {
    exportedName: string; // CustomColumn
    originalName: string; // Column
    from: string | null; // 'taon-typeorm/src'
    isStarExport: boolean; // export * from '...'
  };

  /**
   * Extracts redefined exports like:
   *   export { Column as CustomColumn } from 'x';
   *   export { Foo } from 'y';
   *   export * from 'z';
   */
  export const exportsRedefinedFromContent = (
    fileContent: string,
  ): RedefinedExportInfo[] => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      fileContent,
      ScriptTarget.Latest,
      true,
    );

    const exports: RedefinedExportInfo[] = [];

    const visit = (node: Node) => {
      //#region @backendFunc
      if (isExportDeclaration(node)) {
        const from =
          node.moduleSpecifier && isStringLiteral(node.moduleSpecifier)
            ? node.moduleSpecifier.text
            : null;

        // export * from 'x'
        if (!node.exportClause) {
          exports.push({
            exportedName: '*',
            originalName: '*',
            from,
            isStarExport: true,
          });
        }

        // export { A as B } from 'x'
        if (node.exportClause && isNamedExports(node.exportClause)) {
          for (const element of node.exportClause.elements) {
            if (isExportSpecifier(element)) {
              const originalName = element.propertyName
                ? element.propertyName.text
                : element.name.text;

              const exportedName = element.name.text;

              exports.push({
                exportedName,
                originalName,
                from,
                isStarExport: false,
              });
            }
          }
        }
      }

      forEachChild(node, visit);
      //#endregion
    };

    visit(sourceFile);

    return exports;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  /**
   * Function to extract exports from a TypeScript file
   */
  export const exportsRedefinedFromFile = (
    filePath: string,
  ): RedefinedExportInfo[] => {
    //#region @backendFunc
    //#region @esmRemove
    if (!filePath.endsWith('.ts')) {
      return [];
    }
    const file = Helpers.readFile(filePath);
    return exportsRedefinedFromContent(file);
    //#endregion
    return void 0 as any;
    //#endregion
  };

  //#endregion

  //#region extract class names from ts file or source code

  export const extractDefaultClassNameFromString = (
    sourceCode: string,
  ): string | undefined => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      sourceCode,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    let defaultClassName = '';
    const checkNode = (node: Node) => {
      if (
        isClassDeclaration(node) &&
        node.modifiers?.find(m => m.kind === SyntaxKind.DefaultKeyword)
      ) {
        defaultClassName = node.name?.text || '';
      }
      forEachChild(node, checkNode);
    };
    checkNode(sourceFile);
    return defaultClassName;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const extractClassNameFromString = (sourceCode: string): string[] => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      sourceCode,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const classNames: string[] = [];
    const checkNode = (node: Node) => {
      if (isClassDeclaration(node)) {
        classNames.push(node.name?.text || '');
      }
      forEachChild(node, checkNode);
    };
    checkNode(sourceFile);
    return classNames;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const extractClassNamesFromFile = (
    absoluteFilePath: string,
  ): string[] => {
    //#region @backendFunc
    //#region @esmRemove
    if (!absoluteFilePath.endsWith('.ts')) {
      return [];
    }
    const sourceCode = Helpers.readFile(absoluteFilePath);
    return extractClassNameFromString(sourceCode);
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const extractDefaultClassNameFromFile = (absoluteFilePath: string) => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceCode = Helpers.readFile(absoluteFilePath);
    return extractDefaultClassNameFromString(sourceCode);
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region format file(s) with prettier
  export const formatFile = (absPathToFile: string | string[]): void => {
    //#region @backendFunc
    //#region @esmRemove
    absPathToFile = crossPlatformPath(absPathToFile);
    if (Helpers.exists(absPathToFile)) {
      Helpers.logInfo(`Formatting file: ${absPathToFile}`);
      try {
        child_process.execSync(
          `npx --yes prettier --write ${path.basename(absPathToFile)}`,
          {
            cwd: path.dirname(absPathToFile),
          },
        );
      } catch (error) {
        console.warn(`Not able to format file: ${absPathToFile}`);
      }
      Helpers.taskDone(`Formatting file done.`);
    }
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const formatAllFilesInsideFolder = (absPathToFolder: string): void => {
    //#region @backendFunc
    //#region @esmRemove
    if (Helpers.exists(absPathToFolder)) {
      if (!Helpers.isFolder(absPathToFolder)) {
        Helpers.error(`"${absPathToFolder}" is not a folder`);
      }

      try {
        child_process.execSync(`npx --yes prettier --write .`, {
          cwd: absPathToFolder,
        });
      } catch (error) {
        console.warn(`Not able to prettier all files in: ${absPathToFolder}`);
      }
    }
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region lint file(s) with eslint
  export const eslintFixFile = (absPathToFile: string | string[]): void => {
    //#region @backendFunc
    //#region @esmRemove
    absPathToFile = crossPlatformPath(absPathToFile);
    if (Helpers.exists(absPathToFile)) {
      Helpers.logInfo(`Fixing file with eslint: ${absPathToFile}`);

      try {
        // use local eslint first
        child_process.execSync(
          `npx --yes eslint --fix ${path.basename(absPathToFile as string)}`,
          {
            cwd: path.dirname(absPathToFile as string),
            stdio: 'inherit',
          },
        );
      } catch (error) {}

      Helpers.taskDone(`Eslint file fix done.`);
    }
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const eslintFixAllFilesInsideFolderAsync = async (
    absPathToFolder: string | string[],
  ): Promise<void> => {
    //#region @backendFunc
    //#region @esmRemove
    absPathToFolder = crossPlatformPath(absPathToFolder);

    if (!Helpers.exists(absPathToFolder)) {
      return;
    }

    Helpers.info(`Fixing files with eslint in: ${absPathToFolder}`);

    const runEslintFix = (): Promise<void> =>
      new Promise((resolve, reject) => {
        const child = spawn('npx', ['--yes', 'eslint', '--fix', '.'], {
          cwd: absPathToFolder,
          windowsHide: true, // 🔥 prevents black terminal on Windows
          shell: false,
          stdio: 'inherit',
        });

        child.once('error', reject);

        child.once('close', code => {
          if (code === 0) {
            resolve();
          } else {
            reject(new Error(`eslint exited with code ${code}`));
          }
        });
      });

    // sequential, real await
    try {
      await runEslintFix();
      await runEslintFix();
    } catch (error) {}

    Helpers.info(`Eslint fixing files done.`);
    //#endregion
    return void 0 as any;
    //#endregion
  };

  /**
   * @deprecated use eslintFixAllFilesInsideFolderAsync
   */
  export const eslintFixAllFilesInsideFolder = (
    absPathToFolder: string | string[],
  ): void => {
    //#region @backendFunc
    //#region @esmRemove
    absPathToFolder = crossPlatformPath(absPathToFolder);
    if (Helpers.exists(absPathToFolder)) {
      Helpers.info(`Fixing files with eslint in: ${absPathToFolder}`);
      const lintFixFn = () => {
        try {
          child_process.execSync(`npx --yes eslint --fix . `, {
            cwd: absPathToFolder,
            stdio: 'inherit',
          });
        } catch (error) {}
      };
      lintFixFn(); // TODO QUICK_FIX
      lintFixFn(); // sometimes it needs to be run twice
      Helpers.info(`Eslint fixing files done.`);
    }
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region extract Taon contexts from file
  export const getTaonContextFromContent = (fileContent: string): string[] => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'tempFile.ts',
      fileContent,
      ScriptTarget.Latest,
      true,
    );

    const contextNames: string[] = [];

    // Recursive function to walk through the AST
    const visitNode = (node: any) => {
      try {
        if (
          isVariableDeclaration(node) &&
          node.initializer &&
          isCallExpression(node.initializer)
        ) {
          let functionName = '';
          let objectName = '';

          if (isPropertyAccessExpression(node.initializer.expression)) {
            functionName = node.initializer.expression.name?.text || '';
            objectName =
              node.initializer.expression.expression?.getText() || '';
          } else if (isIdentifier(node.initializer.expression)) {
            functionName = node.initializer.expression.text;
          }

          if (
            functionName === 'createContext' &&
            (objectName === 'Taon' || objectName === '')
          ) {
            if (node.name && isIdentifier(node.name)) {
              contextNames.push(node.name.text);
            }
          }
        }

        forEachChild(node, visitNode);
      } catch (error) {
        console.error('Error processing node:', error);
      }
    };

    try {
      forEachChild(sourceFile, visitNode);
    } catch (error) {
      console.error('Error traversing AST:', error);
    }

    return contextNames;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const getTaonContextsNamesFromFile = (
    tsAbsFilePath: string,
  ): string[] => {
    //#region @backendFunc
    //#region @esmRemove
    return getTaonContextFromContent(Helpers.readFile(tsAbsFilePath));
    //#endregion
    return void 0 as any;
    //#endregion
  };

  //#endregion

  //#region extract selectors from Angular components class files
  export const extractAngularComponentSelectors = (
    fileAbsPath: string,
  ): { className: string; selector: string }[] => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      fileAbsPath,
      Helpers.readFile(fileAbsPath),
      ScriptTarget.Latest,
      true,
    );

    const selectors: { className: string; selector: string }[] = [];

    const visit = (node: any) => {
      if (isClassDeclaration(node) && node.name) {
        const decorators = canHaveDecorators(node)
          ? getDecorators(node)
          : undefined;
        if (decorators) {
          for (const decorator of decorators) {
            if (
              isCallExpression(decorator.expression) &&
              isIdentifier(decorator.expression.expression) &&
              decorator.expression.expression.text === 'Component'
            ) {
              const args = decorator.expression.arguments;
              if (args.length > 0 && isObjectLiteralExpression(args[0])) {
                for (const property of args[0].properties) {
                  if (
                    isPropertyAssignment(property) &&
                    isIdentifier(property.name) &&
                    property.name.text === 'selector' &&
                    isStringLiteral(property.initializer)
                  ) {
                    selectors.push({
                      className: node.name.text,
                      selector: property.initializer.text,
                    });
                  }
                }
              }
            }
          }
        }
      }
      forEachChild(node, visit);
    };

    visit(sourceFile);
    return selectors;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region wrap one line with comment
  export const wrapWithComment = (
    oneLineComment: string,
    absDestFilePath: string,
  ) => {
    //#region @backendFunc
    //#region @esmRemove
    const ext = path.extname(absDestFilePath).toLowerCase();
    let commentSyntax;

    switch (ext) {
      case '.ts':
      case '.js':
      case '.jsonc':
      case '.sh':
        commentSyntax = `// ${oneLineComment}`;
        break;
      case '.html':
        commentSyntax = `<!-- ${oneLineComment} -->`;
        break;
      case '.css':
      case '.scss':
      case '.sass':
        commentSyntax = `/* ${oneLineComment} */`;
        break;
      default:
        console.warn(`Unknown file extension: ${ext}`);
        commentSyntax = oneLineComment;
    }
    return commentSyntax;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region ser or add exported variable with AST
  // Helper to check if a node has 'export' in its modifiers
  // const hasExportModifier = (
  //   modifiers: ts.NodeArray<ts.Modifier> | undefined,
  // ) => {
  //   return (
  //     !!modifiers && modifiers.some(m => m.kind === SyntaxKind.ExportKeyword)
  //   );
  // };

  /** Replace the existing UtilsTypescript.setValueToVariableInTsFile export with this method.
   * objectPath is explicit so a missing env.config credential can never become
   * a top-level export by mistake. Existing calls without objectPath keep working.
   */
  export const setValueToVariableInTsFile = (
    tsAbsFilePath: string,
    variableName: string,
    valueOfVariable: any,
    options?: {
      skipAddIfNotExists?: boolean;
      useRawStringValue?: boolean;
      /** Example: ['env', 'config'] updates or adds env.config[variableName]. */
      objectPath?: readonly string[];
      /** Refuse to overwrite non-empty existing initializers (credential setup). */
      onlyIfEmpty?: boolean;
    },
  ): void => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceText = readFileSync(tsAbsFilePath, 'utf8');
    const parse = (content: string) => {
      const source = createSourceFile(
        tsAbsFilePath,
        content,
        ScriptTarget.Latest,
        true,
        ScriptKind.TS,
      );
      // Do not write an invalid TypeScript file, or expose source text in errors.
      if (
        (
          source as ts.SourceFile & {
            parseDiagnostics?: readonly ts.Diagnostic[];
          }
        ).parseDiagnostics?.length
      ) {
        throw new Error('Invalid TypeScript source or replacement expression');
      }
      return source;
    };
    const source = parse(sourceText);
    const eol = sourceText.includes('\r\n') ? '\r\n' : '\n';
    const raw =
      typeof valueOfVariable === 'string' && options?.useRawStringValue;
    const expression = raw
      ? valueOfVariable
      : (JSON.stringify(valueOfVariable) ?? 'undefined');
    // Validate that raw code is exactly one expression (not extra statements).
    const probe = parse(`const __taon_value = (${expression});`);
    if (
      probe.statements.length !== 1 ||
      !isVariableStatement(probe.statements[0]) ||
      probe.statements[0].declarationList.declarations.length !== 1
    ) {
      throw new Error('Expected a single replacement expression');
    }
    const propertyText = (name: string) =>
      /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
    const edits: Array<{ start: number; end: number; text: string }> = [];
    const edit = (start: number, end: number, text: string) =>
      edits.push({ start, end, text });
    const skipAdd = !!options?.skipAddIfNotExists;

    const unwrap = (node: ts.Expression): ts.Expression => {
      while (
        isParenthesizedExpression(node) ||
        isSatisfiesExpression(node) ||
        isAsExpression(node) ||
        isTypeAssertionExpression(node) ||
        isNonNullExpression(node)
      ) {
        node = node.expression;
      }
      return node;
    };
    const isEmpty = (node: ts.Expression): boolean => {
      node = unwrap(node);
      if (isArrowFunction(node) || isFunctionExpression(node)) {
        const body = node.body;
        if (!isBlock(body)) {
          return isEmpty(body);
        }
        if (
          body.statements.length === 1 &&
          isReturnStatement(body.statements[0])
        ) {
          return (
            !body.statements[0].expression ||
            isEmpty(body.statements[0].expression)
          );
        }
        return false;
      }
      return (
        ((isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) &&
          !node.text.trim()) ||
        node.kind === SyntaxKind.NullKeyword ||
        (isIdentifier(node) && node.text === 'undefined')
      );
    };
    const replaceInitializer = (initializer: ts.Expression) => {
      if (options?.onlyIfEmpty && !isEmpty(initializer)) {
        throw new Error(
          `Refusing to overwrite an existing TypeScript value: ${variableName}`,
        );
      }
      edit(initializer.getStart(source), initializer.getEnd(), expression);
    };
    const propertyName = (
      node: ts.ObjectLiteralElementLike,
    ): string | undefined => {
      if (!node.name) return undefined;
      if (
        isIdentifier(node.name) ||
        isStringLiteral(node.name) ||
        isNumericLiteral(node.name)
      ) {
        return node.name.text;
      }
      if (
        isComputedPropertyName(node.name) &&
        isStringLiteral(node.name.expression)
      ) {
        return node.name.expression.text;
      }
      return undefined;
    };
    const findProperty = (
      object: ts.ObjectLiteralExpression,
      name: string,
    ): ts.PropertyAssignment | undefined => {
      const matches = object.properties.filter(
        prop => propertyName(prop) === name,
      );

      if (matches.length > 1) {
        throw new Error(`Duplicate TypeScript property: ${name}`);
      }

      const property = matches[0];

      if (!property) {
        return undefined;
      }

      if (!isPropertyAssignment(property)) {
        throw new Error(`Expected a property assignment: ${name}`);
      }

      if (
        object.properties
          .slice(object.properties.indexOf(property) + 1)
          .some(
            prop =>
              isSpreadAssignment(prop) ||
              (!!prop.name &&
                isComputedPropertyName(prop.name) &&
                propertyName(prop) === undefined),
          )
      ) {
        throw new Error(
          `Ambiguous TypeScript property (later spread/computed member): ${name}`,
        );
      }

      return property;
    };

    const asObject = (
      initializer: ts.Expression | undefined,
      name: string,
    ): ts.ObjectLiteralExpression => {
      const object = initializer && unwrap(initializer);
      if (!object || !isObjectLiteralExpression(object)) {
        throw new Error(`Expected an object literal at ${name}`);
      }
      return object;
    };
    const addProperty = (
      object: ts.ObjectLiteralExpression,
      name: string,
      value: string,
    ) => {
      const close = object.getEnd() - 1;
      const lineStart = sourceText.lastIndexOf('\n', close - 1) + 1;
      const linePrefix = sourceText.slice(lineStart, close);
      const indent = /^[ \t]*/.exec(linePrefix)?.[0] ?? '';
      const onOwnLine = /^[ \t]*$/.test(linePrefix);
      const property = `${indent}  ${propertyText(name)}: ${value},${eol}`;
      edit(
        onOwnLine ? lineStart : close,
        onOwnLine ? lineStart : close,
        onOwnLine ? property : `${eol}${property}${indent}`,
      );
      const last = object.properties[object.properties.length - 1];
      if (last && !object.properties.hasTrailingComma) {
        edit(last.getEnd(), last.getEnd(), ',');
      }
    };

    if (options?.objectPath?.length) {
      const [rootName, ...nested] = options.objectPath;
      const roots = source.statements.flatMap(statement =>
        isVariableStatement(statement)
          ? statement.declarationList.declarations.filter(
              decl => isIdentifier(decl.name) && decl.name.text === rootName,
            )
          : [],
      );
      if (roots.length !== 1) {
        throw new Error(
          `Expected exactly one root object variable: ${rootName}`,
        );
      }
      let object = asObject(roots[0].initializer, rootName);
      let added = false;
      for (let i = 0; i < nested.length; i++) {
        const name = nested[i];
        const property = findProperty(object, name);
        if (!property) {
          if (skipAdd) return;
          // If a spread/computed field could already populate this path, don't
          // replace it blindly during credential setup.
          if (
            options.onlyIfEmpty &&
            object.properties.some(
              prop =>
                isSpreadAssignment(prop) ||
                (!!prop.name &&
                  isComputedPropertyName(prop.name) &&
                  propertyName(prop) === undefined),
            )
          ) {
            throw new Error(
              `Cannot safely add property to a dynamic object: ${name}`,
            );
          }
          let value = `{ ${propertyText(variableName)}: ${expression} }`;
          for (let j = nested.length - 1; j > i; j--) {
            value = `{ ${propertyText(nested[j])}: ${value} }`;
          }
          addProperty(object, name, value);
          added = true;
          break;
        }
        object = asObject(property.initializer, name);
      }
      if (!added) {
        const property = findProperty(object, variableName);
        if (property) {
          replaceInitializer(property.initializer);
        } else if (!skipAdd) {
          if (
            options.onlyIfEmpty &&
            object.properties.some(
              prop =>
                isSpreadAssignment(prop) ||
                (!!prop.name &&
                  isComputedPropertyName(prop.name) &&
                  propertyName(prop) === undefined),
            )
          ) {
            throw new Error(
              `Cannot safely add property to a dynamic object: ${variableName}`,
            );
          }
          addProperty(object, variableName, expression);
        }
      }
    } else {
      // Original variable-declaration behavior, including adding a missing export.
      let found = false;
      const visit = (node: ts.Node) => {
        if (isVariableStatement(node)) {
          for (const decl of node.declarationList.declarations) {
            if (isIdentifier(decl.name) && decl.name.text === variableName) {
              found = true;
              if (decl.initializer) replaceInitializer(decl.initializer);
              else edit(decl.getEnd(), decl.getEnd(), ` = ${expression}`);
            }
          }
          return;
        }
        forEachChild(node, visit);
      };
      visit(source);
      if (!found && !skipAdd) {
        if (!/^[A-Za-z_$][\w$]*$/.test(variableName))
          throw new Error('Invalid TypeScript variable name');
        edit(
          sourceText.length,
          sourceText.length,
          `${sourceText.endsWith(eol) ? '' : eol}export const ${variableName} = ${expression};${eol}`,
        );
      }
    }

    if (edits.length) {
      let updated = sourceText;
      for (const { start, end, text } of edits.sort(
        (a, b) => b.start - a.start,
      )) {
        updated = updated.slice(0, start) + text + updated.slice(end);
      }
      parse(updated);
      writeFileSync(tsAbsFilePath, updated, 'utf8');
    }
    //#endregion
    //#endregion
  };

  //#endregion

  //#region recognize imports from file

  //#region recognize imports from file / ts import export class
  export class TsImportExport {
    /**
     * for external modification
     */
    embeddedPathToFileResult: string;

    /**
     * for external modification
     */
    packageName: string;

    /**
     * for external modification
     */
    isIsomorphic?: boolean;

    //#region generated/readonly files
    readonly type: 'export' | 'import' | 'async-import' | 'require';

    /**
     * ORIGNAL
     * Name of the file that is being imported/exported
     * with parenthesis included , example
     * 'my-file' or "my-file" or `my-file`
     */
    readonly embeddedPathToFile: string;

    /**
     * same as cleanEmbeddedPathToFile but without quotes (parenthesis), example:
     * my-file or my-file or my-file
     */
    readonly cleanEmbeddedPathToFile: string;

    readonly startRow: number;

    readonly startCol: number;

    readonly endRow: number;

    readonly endCol: number;

    readonly parenthesisType: 'single' | 'double' | 'tics';

    public importElements: string[] = [];

    public markForDeletion: boolean = false;

    public markForDeletionImportElems: string[] = [];

    //#endregion

    //#region constructor
    constructor(
      type: 'export' | 'import' | 'async-import' | 'require',
      embeddedPathToFile: string,
      start: ts.LineAndCharacter,
      end: ts.LineAndCharacter,
      parenthesisType: 'single' | 'double' | 'tics',
      importElements: string[] = [],
    ) {
      this.type = type;
      this.isIsomorphic = false;
      this.embeddedPathToFile = embeddedPathToFile;
      this.cleanEmbeddedPathToFile =
        this.removeStartEndQuotes(embeddedPathToFile);
      this.embeddedPathToFileResult = embeddedPathToFile;
      this.startRow = start.line + 1; // TypeScript lines are zero-based
      this.startCol = start.character + 1;
      this.endRow = end.line + 1;
      this.endCol = end.character + 1;
      this.parenthesisType = parenthesisType;
      this.importElements = importElements;
    }
    //#endregion

    //#region remove quotes
    private removeStartEndQuotes(str: string): string {
      return str.replace(/^['"`]/, '').replace(/['"`]$/, '');
    }
    //#endregion

    //#region get string part
    /**
     * it will extract part of the file content
     * that is between startRow, startCol and endRow, endCol
     * and contains import/export/require statement
     */
    public getStringPartFrom(wholeContentOfFile: string): string {
      const lines = wholeContentOfFile.split('\n');

      // Convert 1-based row indices to 0-based
      const startRowIndex = this.startRow - 1;
      const endRowIndex = this.endRow - 1;

      // Ensure indices are within bounds
      if (startRowIndex >= lines.length || endRowIndex >= lines.length) {
        throw new Error('Row index out of bounds.');
      }

      let extractedLines: string[] = [];

      for (let i = startRowIndex; i <= endRowIndex; i++) {
        let line = lines[i];

        if (i === startRowIndex && i === endRowIndex) {
          // Same row: extract from startCol to endCol
          extractedLines.push(line.substring(this.startCol - 1, this.endCol));
        } else if (i === startRowIndex) {
          // First row: extract from startCol to end
          extractedLines.push(line.substring(this.startCol - 1));
        } else if (i === endRowIndex) {
          // Last row: extract from beginning to endCol
          extractedLines.push(line.substring(0, this.endCol));
        } else {
          // Whole row in between
          extractedLines.push(line);
        }
      }

      return extractedLines.join('\n');
    }
    //#endregion

    //#region wrap in current parenthesis
    public wrapInParenthesis(str: string): string {
      return this.parenthesisType === 'single'
        ? `'${str}'`
        : this.parenthesisType === 'double'
          ? `"${str}"`
          : `\`${str}\``;
      //#endregion
    }
  }
  //#endregion

  //#region recognize imports from file / get quote type
  const getQuoteType = (text: string): 'single' | 'double' | 'tics' => {
    //#region @websqlFunc
    //#region @esmRemove
    if (text.startsWith('`')) return 'tics';
    if (text.startsWith("'")) return 'single';
    return 'double';
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region recognize imports from file / extract import export elements
  const extractImportExportElements = (node: ts.Node): string[] => {
    //#region @websqlFunc
    //#region @esmRemove
    const elements: string[] = [];

    if (isImportDeclaration(node) && node.importClause) {
      // Check if there are named imports inside { }
      if (
        node.importClause.namedBindings &&
        isNamedImports(node.importClause.namedBindings)
      ) {
        elements.push(
          ...node.importClause.namedBindings.elements.map(el => el.name.text),
        );
      }
    } else if (isExportDeclaration(node) && node.exportClause) {
      // Check if there are named exports inside { }
      if (isNamedExports(node.exportClause)) {
        elements.push(...node.exportClause.elements.map(el => el.name.text));
      }
    }

    return elements;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region recognize imports from file / recognize imports from file
  export const recognizeImportsFromFile = (
    fileAbsPAth: string,
  ): TsImportExport[] => {
    //#region @backendFunc
    //#region @esmRemove
    const content = Helpers.readFile(fileAbsPAth);
    return recognizeImportsFromContent(content);
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region recognize imports from file / recognize imports from content
  export const recognizeImportsFromContent = (
    fileContent: string,
  ): TsImportExport[] => {
    //#region @esmRemove
    if (!fileContent) {
      return [];
    }

    const sourceFile = createSourceFile(
      'file.ts', // a name for the file
      fileContent,
      ScriptTarget.Latest,
      true,
    );

    const results: TsImportExport[] = [];

    const visit = (node: Node) => {
      // Check for dynamic import expressions specifically
      if (
        isCallExpression(node) &&
        node.expression.kind === SyntaxKind.ImportKeyword
      ) {
        const args = node.arguments;
        if (args.length) {
          const arg = args[0];
          const specifier = arg.getText(sourceFile);
          const parenthesisType = getQuoteType(specifier);
          results.push(
            new TsImportExport(
              'async-import',
              specifier,
              sourceFile.getLineAndCharacterOfPosition(node.getStart()),
              sourceFile.getLineAndCharacterOfPosition(node.getEnd()),
              parenthesisType,
            ),
          );
        }
      }

      if (isImportDeclaration(node) || isExportDeclaration(node)) {
        const specifier = node.moduleSpecifier
          ? (node.moduleSpecifier as Expression).getText(sourceFile)
          : '';
        const parenthesisType = getQuoteType(specifier);
        const type =
          node.kind === SyntaxKind.ImportDeclaration ? 'import' : 'export';
        const importExportElements = extractImportExportElements(node);
        results.push(
          new TsImportExport(
            type,
            specifier,
            sourceFile.getLineAndCharacterOfPosition(node.getStart()),
            sourceFile.getLineAndCharacterOfPosition(node.getEnd()),
            parenthesisType,
            importExportElements,
          ),
        );
      }

      if (
        isCallExpression(node) &&
        node.expression.getText(sourceFile) === 'require'
      ) {
        const args = node.arguments;
        if (args.length > 0) {
          const arg = args[0];
          const specifier = arg.getText(sourceFile);
          const parenthesisType = getQuoteType(specifier);
          results.push(
            new TsImportExport(
              'require',
              specifier,
              sourceFile.getLineAndCharacterOfPosition(arg.getStart()),
              sourceFile.getLineAndCharacterOfPosition(arg.getEnd()),
              parenthesisType,
            ),
          );
        }
      }

      forEachChild(node, visit);
    };

    forEachChild(sourceFile, visit);

    return results;
    //#endregion
    return void 0 as any;
  };
  //#endregion

  //#endregion

  //#region extract renamed imports or exports
  export type RenamedImportOrExport = {
    elementName: string; // original/imported/exported-from name
    renamedAs: string; // local/exported-as name
    packageName?: string; // module specifier text without quotes (if any)
  };

  export const extractRenamedImportsOrExport = (
    content: string,
  ): RenamedImportOrExport[] => {
    //#region @backendFunc
    //#region @esmRemove
    if (!content?.trim()) return [];

    const sf = createSourceFile(
      'file.ts',
      content,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const out: RenamedImportOrExport[] = [];

    const pushIfRenamed = (
      elementName: string,
      renamedAs: string,
      packageName?: string,
    ) => {
      if (!elementName || !renamedAs) return;
      if (elementName === renamedAs) return; // only renamed ones
      out.push({ elementName, renamedAs, packageName });
    };

    const visit = (node: ts.Node): void => {
      // import { A as B } from 'pkg'
      if (isImportDeclaration(node)) {
        const pkg =
          node.moduleSpecifier && isStringLiteral(node.moduleSpecifier)
            ? node.moduleSpecifier.text
            : undefined;

        const clause = node.importClause;
        const named = clause?.namedBindings;
        if (named && isNamedImports(named)) {
          for (const el of named.elements) {
            if (!el.propertyName) continue; // not renamed
            pushIfRenamed(el.propertyName.text, el.name.text, pkg);
          }
        }
      }

      // export { A as B } [from 'pkg']
      if (isExportDeclaration(node)) {
        const pkg =
          node.moduleSpecifier && isStringLiteral(node.moduleSpecifier)
            ? node.moduleSpecifier.text
            : undefined;

        const clause = node.exportClause;
        if (clause && isNamedExports(clause)) {
          for (const el of clause.elements) {
            if (!el.propertyName) continue; // not renamed
            pushIfRenamed(el.propertyName.text, el.name.text, pkg);
          }
        }
      }

      forEachChild(node, visit);
    };

    visit(sf);
    return out;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  //#endregion

  //#region transform Angular component standalone option
  /**
   * Transition methods ng18 => ng19
   * Adds standalone: false if not exists in component decorator
   */
  export function transformComponentStandaloneOption(
    sourceText: string,
  ): string {
    //#region @backendFunc
    //#region @esmRemove
    return sourceText.replace(
      /@Component\s*\(\s*\{([\s\S]*?)\}\s*\)/g,
      (full, propsBlock) => {
        let props = propsBlock;

        // 1. Remove standalone: true
        // props = props.replace(/\s*standalone\s*:\s*true\s*,?/g, '');

        // 2. Check if standalone exists after removal
        const hasStandalone = /standalone\s*:/.test(props);

        // 3. Insert standalone: false if missing
        if (hasStandalone) {
          // do nothing
        } else {
          const hasImports = /imports\s*:/.test(props);
          if (!hasImports) {
            // If block is empty or only whitespace
            if (/^\s*$/.test(props)) {
              props = `\n  standalone: false\n`;
            } else {
              props += `\n  standalone: false`;
            }
          }
        }

        return `@Component({${props}})`;
      },
    );
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region escape @ in html text
  const escapeAtInHtmlText = (fileContent: string): string => {
    return fileContent.replace(
      />([^<@]*?)@([^<]*)</g,
      (_match, before, after) => {
        return `>${before}&#64;${after}<`;
      },
    );
  };

  export const fixHtmlTemplatesInDir = (directoryPath: string): void => {
    //#region @backendFunc
    //#region @esmRemove
    Helpers.taskStarted(`(before prettier) Fixing HTML templates in`);
    const files = Helpers.filesFrom(directoryPath, true, false);

    for (const fullPath of files) {
      const file = path.basename(fullPath);
      if (Helpers.exists(fullPath)) {
        const stat = fse.statSync(fullPath);

        if (file.endsWith('.html')) {
          const original = Helpers.readFile(fullPath);
          const fixed = escapeAtInHtmlText(original);
          if (fixed !== original) {
            Helpers.writeFile(fullPath, fixed);
            console.log(`Html fixed @ -> &#64: ${fullPath}`);
          }
        }
      }
    }
    Helpers.taskDone(`(before prettier) Fixing HTML templates done.`);
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region remove tagged imports/exports
  export function removeTaggedImportExport(
    tsFileContent: string,
    tags: Replacement[],
    replaceWithEmptyLine: boolean = false,
    // debug = false,
  ): string {
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      tsFileContent,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const lines = tsFileContent.split(/\r?\n/);
    const tagRegex = new RegExp(
      tags
        .map(t => (Array.isArray(t) ? t[0] : t))
        .filter(Boolean)
        .map(t => Utils.escapeStringForRegEx(t))
        .join('|'),
      'i',
    );

    let a = 0;
    for (const statement of sourceFile.statements) {
      // debug && console.log('processing line ' + a++);
      if (!isImportDeclaration(statement) && !isExportDeclaration(statement)) {
        continue;
      }

      const start = statement.getStart();
      const end = statement.getEnd();

      const startLine = sourceFile.getLineAndCharacterOfPosition(start).line;
      const endLine = sourceFile.getLineAndCharacterOfPosition(end).line;

      // get full text including trailing comments
      const endLineText = lines[endLine]; // ← get real line content from file

      if (!tagRegex.test(endLineText)) continue;

      for (let i = startLine; i <= endLine; i++) {
        const original = lines[i];
        if (replaceWithEmptyLine) {
          lines[i] = '';
        } else {
          lines[i] = '/* */' + ' '.repeat(Math.max(0, original.length - 4));
        }
      }
    }

    const result = lines.join('\n');
    return result;
    //#endregion
    return void 0 as any;
  }
  //#endregion

  //#region remove tagged array objects
  export function removeTaggedArrayObjects(
    tsFileContent: string,
    tags: string[],
    replaceWithEmptyLine: boolean = false,
  ): string {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      tsFileContent,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const lines = tsFileContent.split(/\r?\n/);

    const tagRegex = new RegExp(
      tags.map(t => Utils.escapeStringForRegEx(t)).join('|'),
      'i',
    );

    function hasTag(node: ts.Node): boolean {
      const fullText = sourceFile.getFullText();

      // comments BEFORE object
      const leading =
        getLeadingCommentRanges(fullText, node.getFullStart()) ?? [];
      for (const c of leading) {
        const text = fullText.slice(c.pos, c.end);
        if (tagRegex.test(text)) return true;
      }

      // comments AFTER `{` (same-line)
      const trailing =
        getTrailingCommentRanges(fullText, node.getStart()) ?? [];
      for (const c of trailing) {
        const text = fullText.slice(c.pos, c.end);
        if (tagRegex.test(text)) return true;
      }

      return false;
    }

    function commentOutNode(node: ts.Node) {
      const startLine = sourceFile.getLineAndCharacterOfPosition(
        node.getStart(),
      ).line;
      const endLine = sourceFile.getLineAndCharacterOfPosition(
        node.getEnd(),
      ).line;

      for (let i = startLine; i <= endLine; i++) {
        const original = lines[i];
        if (replaceWithEmptyLine) {
          lines[i] = '';
        } else {
          lines[i] = '/* */' + ' '.repeat(Math.max(0, original.length - 4));
        }
      }
    }

    function visit(node: ts.Node) {
      if (isArrayLiteralExpression(node)) {
        for (const element of node.elements) {
          if (isObjectLiteralExpression(element) && hasTag(element)) {
            commentOutNode(element);
          }
        }
      }

      forEachChild(node, visit);
    }

    visit(sourceFile);

    return lines.join('\n');
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region remove tagged lines
  export function removeTaggedLines(
    tsFileContent: string,
    tags: string[],
    replaceWithEmptyLine: boolean = false,
  ): string {
    //#region @backendFunc
    //#region @esmRemove
    const lines = tsFileContent.split(/\r?\n/);

    const tagRegex = new RegExp(
      tags
        .filter(Boolean)
        .map(t => Utils.escapeStringForRegEx(t))
        .join('|'),
      'i',
    );

    for (let i = 0; i < lines.length; i++) {
      const original = lines[i];

      if (!tagRegex.test(original)) continue;

      // preserve line length
      if (replaceWithEmptyLine) {
        lines[i] = '';
      } else {
        lines[i] = '/* */' + ' '.repeat(Math.max(0, original.length - 4));
      }
    }

    return lines.join('\n');
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region add content below placeholder
  export function addBelowPlaceholder(
    tsFileContent: string,
    placeholderTag: string,
    contentToAdd: string,
  ): string {
    //#region @backendFunc
    //#region @esmRemove
    const lines = tsFileContent.split(/\r?\n/);
    const insertLines = contentToAdd.split(/\r?\n/);

    const placeholderRegex = new RegExp(
      Utils.escapeStringForRegEx(placeholderTag),
      'i',
    );

    for (let i = 0; i < lines.length; i++) {
      if (!placeholderRegex.test(lines[i])) continue;

      // insert directly BELOW the placeholder line
      lines.splice(i + 1, 0, ...insertLines);
      break;
    }

    return lines.join('\n');
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region wrap first imports in region
  export const wrapFirstImportsInImportsRegion = (
    fileContent: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    const importRegion = `//#re` + `gion`;
    const importRegionStart = `${importRegion} impo` + `rts`;
    const importRegionEnd = `//#end` + `reg` + `ion`;

    if (fileContent.startsWith(importRegionStart)) {
      return fileContent; // already wrapped
    }

    let firstRegionLine: string | undefined = undefined;
    if (fileContent.startsWith(importRegion)) {
      const lines = fileContent.split(/\r?\n/);

      if (lines[0].includes('@notF' + 'orNpm')) {
        firstRegionLine = lines[0];
        fileContent = lines.slice(1).join('\n');
      }
    }

    const sourceFile = createSourceFile(
      'temp.ts',
      fileContent,
      ScriptTarget.Latest,
      true,
    );
    const lines = fileContent.split(/\r?\n/);

    const importDeclarations: ts.ImportDeclaration[] = [];

    for (const statement of sourceFile.statements) {
      if (isImportDeclaration(statement)) {
        importDeclarations.push(statement);
      } else if (
        isEmptyStatement(statement) ||
        (isExpressionStatement(statement) &&
          statement.getFullText(sourceFile).trim() === '')
      ) {
        // skip empty lines or empty statements
        continue;
      } else {
        break; // stop at first non-import statement
      }
    }

    if (importDeclarations.length === 0) {
      return fileContent + (firstRegionLine ? `\n${firstRegionLine}` : ''); // nothing to wrap
    }

    const firstImportStart = importDeclarations[0].getFullStart();
    const lastImportEnd =
      importDeclarations[importDeclarations.length - 1].getEnd();

    // Get the line numbers (1-based)
    const startLine =
      sourceFile.getLineAndCharacterOfPosition(firstImportStart).line;
    const endLine =
      sourceFile.getLineAndCharacterOfPosition(lastImportEnd).line;

    const before = lines.slice(0, startLine);
    const importBlock = lines.slice(startLine, endLine + 1);
    const after = lines.slice(endLine + 1);

    return [
      ...before,
      firstRegionLine,
      importRegionStart,
      ...importBlock,
      importRegionEnd,
      ...after,
    ]
      .filter(f => f !== undefined)
      .join('\n');
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region wrap entities class fields with region
  const applyEdits = (
    original: string,
    edits: { pos: number; text: string }[],
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    edits.sort((a, b) => b.pos - a.pos); // apply from end to start
    let result = original;
    for (const edit of edits) {
      result = result.slice(0, edit.pos) + edit.text + result.slice(edit.pos);
    }
    return result;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  /**
   * wrap class field with decorators
   * wrap class methods with decorators
   */
  export function wrapContentClassMembersDecoratorsWithRegion(
    classFileContent: string,
    wrapTag = '@web' + 'sql',
  ): string {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      classFileContent,
      ScriptTarget.Latest,
      true,
    );

    const edits: { pos: number; text: string }[] = [];

    const isAlreadyWrapped = (decorator: ts.Decorator): boolean => {
      const text = decorator.getFullText(sourceFile);
      return (
        text.includes(`//#reg` + `ion ${wrapTag}`) ||
        text.includes(`//#end` + `reg` + `ion`)
      );
    };

    const visit = (node: ts.Node) => {
      if (isClassDeclaration(node)) {
        for (const member of node.members) {
          if (!isPropertyDeclaration(member) && !isMethodDeclaration(member))
            continue;

          const decorators = canHaveDecorators(member)
            ? getDecorators(member)
            : undefined;

          if (!decorators || decorators.length === 0) continue;

          for (const decorator of decorators) {
            if (isAlreadyWrapped(decorator)) continue;

            const start = decorator.getStart();
            const end = decorator.getEnd();

            edits.push({ pos: start, text: `\n//#reg` + `ion ${wrapTag}\n` });
            edits.push({ pos: end, text: `\n//#end` + `reg` + `ion` }); // No extra newline
          }
        }
      }

      forEachChild(node, visit);
    };

    visit(sourceFile);
    return applyEdits(classFileContent, edits);
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region transform flat imports
  export type FlattenMapping = {
    [modulePath: string]: {
      [oldQualifiedName: string]: string; // new identifier
    };
  };

  const buildQualifiedRegex = (qualifiedName: string): RegExp => {
    //#region @backendFunc
    //#region @esmRemove
    const parts = qualifiedName.split('.');

    const escapedParts = parts.map(p =>
      p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    );

    const pattern = '\\b' + escapedParts.join('\\s*\\.\\s*') + '\\b';

    return new RegExp(pattern, 'g');
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export function transformFlatImports(
    sourceText: string,
    mapping: FlattenMapping,
  ): string {
    //#region @backendFunc
    //#region @esmRemove
    let transformed = sourceText;

    const importsToAdd = new Map<string, Set<string>>();

    // 1. Replace qualified usages
    for (const [modulePath, entries] of Object.entries(mapping)) {
      for (const [oldName, newName] of Object.entries(entries)) {
        const usageRegex = buildQualifiedRegex(oldName);

        if (usageRegex.test(transformed)) {
          transformed = transformed.replace(usageRegex, newName);

          if (!importsToAdd.has(modulePath)) {
            importsToAdd.set(modulePath, new Set());
          }
          importsToAdd.get(modulePath)!.add(newName);
        }
      }
    }

    // 2. Parse existing imports
    const existingImports = new Map<string, Set<string>>();

    const importRegex = /import\s*{\s*([^}]+)\s*}\s*from\s*['"]([^'"]+)['"]/g;

    for (const match of transformed.matchAll(importRegex)) {
      const [, imports, modulePath] = match;
      const names = imports.split(',').map(s => s.trim());
      existingImports.set(modulePath, new Set(names));
    }

    // 3. Build missing import statements
    const newImportLines: string[] = [];

    for (const [modulePath, names] of importsToAdd) {
      const alreadyImported = existingImports.get(modulePath) ?? new Set();

      const missing = [...names].filter(n => !alreadyImported.has(n));
      if (missing.length === 0) continue;

      newImportLines.push(
        `import { ${missing.join(', ')} } from '${modulePath}';`,
      );
    }

    // 4. Inject imports (after last import or at top)
    if (newImportLines.length > 0) {
      const lastImportMatch = [
        ...transformed.matchAll(/import .*?;\n?/g),
      ].pop();

      if (lastImportMatch?.index != null) {
        const insertPos = lastImportMatch.index + lastImportMatch[0].length;

        transformed =
          transformed.slice(0, insertPos) +
          '\n' +
          newImportLines.join('\n') +
          '\n' +
          transformed.slice(insertPos);
      } else {
        transformed = newImportLines.join('\n') + '\n\n' + transformed;
      }
    }

    return transformed;
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region clear require cache recursive
  export const clearRequireCacheRecursive = (
    modulePath: string,
    seen = new Set<string>(),
  ): void => {
    //#region @backendFunc
    //#region @esmRemove
    const resolvedPath = require.resolve(modulePath);
    const mod = require.cache[resolvedPath];

    if (!mod || seen.has(resolvedPath)) return;

    seen.add(resolvedPath);

    // Recursively clear children
    for (const child of mod.children) {
      clearRequireCacheRecursive(child.id, seen);
    }

    delete require.cache[resolvedPath];
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region deep writable interface
  /**
   * Make all properties of T and its nested objects writable (non-readonly).
   */
  export type DeepWritable<T> = {
    -readonly [P in keyof T]: T[P] extends object
      ? T[P] extends Function
        ? T[P]
        : DeepWritable<T[P]>
      : T[P];
  };
  //#endregion

  //#region add or update import if not exists
  export const addOrUpdateImportIfNotExists = (
    tsFileContent: string,
    identifiers: string | string[],
    fromModule: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    const idents = Array.isArray(identifiers) ? identifiers : [identifiers];

    const impRegex = new RegExp(
      `${'imp' + 'ort'}\\s*\\{([^}]*)\\}\\s*from\\s*['"]${fromModule}['"];?`,
      'm',
    );

    const match = tsFileContent.match(impRegex);

    // ----------------------------------------------------
    // 1. Import exists → merge identifiers
    // ----------------------------------------------------
    if (match) {
      const existing = match[1]
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const merged = Array.from(new Set([...existing, ...idents])).sort();

      const updatedImport = `import { ${merged.join(
        ', ',
      )} } from '${fromModule}';`;

      return tsFileContent.replace(match[0], updatedImport);
    }

    // ----------------------------------------------------
    // 2. Import does NOT exist → insert into //#reg ion imports
    // ----------------------------------------------------
    const newImport = `${'imp' + 'ort'} { ${idents.join(', ')} } from '${fromModule}';\n`;

    const regRegex = new RegExp(
      `\\/\\/\\#${'reg' + 'ion'} impo` +
        `rts\\s*\\n([\\s\\S]*?)\\/\\/\\#${'endr' + 'egion'}`,
      'm',
    );

    const regMatch = tsFileContent.match(regRegex);

    if (regMatch) {
      const regStart = regMatch.index! + regMatch[0].indexOf('\n') + 1;

      return (
        tsFileContent.slice(0, regStart) +
        newImport +
        tsFileContent.slice(regStart)
      );
    }

    // ----------------------------------------------------
    // 3. Fallback → insert at very top (after 'use strict')
    // ----------------------------------------------------
    const useStrictMatch = tsFileContent.match(/^(['"])use strict\1;\s*/m);

    if (useStrictMatch) {
      const idx = useStrictMatch.index! + useStrictMatch[0].length;

      return tsFileContent.slice(0, idx) + newImport + tsFileContent.slice(idx);
    }

    return newImport + tsFileContent;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region migrate from ng modules to standalone v21
  export const migrateFromNgModulesToStandaloneV21 = (
    tsFileContent: string,
    projectName: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'app.ts',
      tsFileContent,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    let text = tsFileContent;

    const appClassOld = `${projectName}Component`;
    const appClassNew = `${projectName}App`;
    const startFnOld = `start`;
    const startFnNew = `${projectName}StartFunction`;
    const routesOld = `routes`;
    const routesNew = `${projectName}ClientRoutes`;

    let ngModuleNode: ts.ClassDeclaration | undefined;
    let ngModuleDecorator: ts.Decorator | undefined;

    // ------------------------------------------------------------------
    // 1. Locate NgModule and extract metadata
    // ------------------------------------------------------------------
    const printer = createPrinter({ newLine: NewLineKind.LineFeed });

    let extractedProviders = '';
    let extractedImports = '';

    sourceFile.forEachChild(node => {
      if (isClassDeclaration(node)) {
        const decorators = canHaveDecorators(node)
          ? getDecorators(node)
          : undefined;
        if (!decorators) {
          return;
        }
        for (const d of decorators) {
          if (
            isCallExpression(d.expression) &&
            d.expression.expression.getText() === 'NgModule'
          ) {
            ngModuleNode = node;
            ngModuleDecorator = d;

            const arg = d.expression.arguments[0];
            if (arg && isObjectLiteralExpression(arg)) {
              for (const prop of arg.properties) {
                if (isPropertyAssignment(prop) && isIdentifier(prop.name)) {
                  if (prop.name.text === 'providers') {
                    extractedProviders = printer.printNode(
                      EmitHint.Unspecified,
                      prop.initializer,
                      sourceFile,
                    );
                  }
                  if (prop.name.text === 'imports') {
                    extractedImports = printer.printNode(
                      EmitHint.Unspecified,
                      prop.initializer,
                      sourceFile,
                    );
                  }
                }
              }
            }
          }
        }
      }
    });

    // ------------------------------------------------------------------
    // 2. Comment out NgModule decorator + class
    // ------------------------------------------------------------------
    // if (ngModuleNode && ngModuleDecorator) {
    //   const start = ngModuleDecorator.getStart();
    //   const end = ngModuleNode.getEnd();

    //   const commented = text.slice(start, end).replace(/^/gm, '// ');
    //   text = text.slice(0, start) + commented + text.slice(end);
    // }

    // ------------------------------------------------------------------
    // 3. Rename root component class
    // ------------------------------------------------------------------
    text = text.replace(
      new RegExp(`class\\s+${appClassOld}\\b`, 'g'),
      `class ${appClassNew}`,
    );

    text = text.replace(new RegExp(appClassOld, 'g'), appClassNew);

    // ------------------------------------------------------------------
    // 4. Rename start() → ProjectStartFunction
    // ------------------------------------------------------------------
    text = text.replace(
      new RegExp(`async function\\s+${startFnOld}\\b`, 'g'),
      `async function ${startFnNew}`,
    );

    text = text.replace(
      new RegExp(`export default\\s+${startFnOld}\\b`, 'g'),
      `export default ${startFnNew}`,
    );

    // ------------------------------------------------------------------
    // 5. Rename routes constant
    // ------------------------------------------------------------------
    text = text.replace(
      new RegExp(`const\\s+${routesOld}\\s*:\\s*Routes`, 'g'),
      `export const ${routesNew}: Routes`,
    );

    text = text.replace(new RegExp(routesOld, 'g'), routesNew);

    // ------------------------------------------------------------------
    // 6. Inject NgModule providers/imports into ApplicationConfig
    // ------------------------------------------------------------------
    // if (extractedProviders || extractedImports) {
    //   text = text.replace(/providers\s*:\s*\[/, match => {
    //     let extra = '';
    //     if (extractedProviders) {
    //       extra +=
    //         extractedProviders.replace(/^\[/, '').replace(/\]$/, '') + ',';
    //     }
    //     if (extractedImports) {
    //       extra += extractedImports.replace(/^\[/, '').replace(/\]$/, '') + ',';
    //     }
    //     return match + '\n' + extra;
    //   });
    // }

    // ------------------------------------------------------------------
    // 7. Ensure ServerConfig exists
    // ------------------------------------------------------------------

    if (!text.includes(`${projectName}ServerConfig`)) {
      text += applicationConfigTemplate(projectName);
    }

    if (!text.includes(`${projectName}ServerConfig`)) {
      text += serverNgPartTemplates(projectName);
    }

    if (!text.includes(`${projectName}Config`)) {
      text += ngMergeConfigTemplate(projectName);
    }

    return text;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region calculate relative import path function
  /**
   * Calculate relative import path between two project-relative files.
   *
   * @example
   * calculateRelativeImportPath(
   *   'mypath/to/file/here.ts',
   *   'mypath/to/other/file/there.ts'
   * )
   * => '../other/file/there'
   */
  export const calculateRelativeImportPath = (
    fileRelativePathFrom: string,
    fileRelativePathTo: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    // normalize to posix (important on Windows)
    const from = fileRelativePathFrom.replace(/\\/g, '/');
    const to = fileRelativePathTo.replace(/\\/g, '/');

    // dirname of source file
    const fromDir = path.posix.dirname(from);

    // relative path
    let relative = path.posix.relative(fromDir, to);

    // remove extension for TS/JS imports
    relative = relative.replace(/\.(ts|tsx|js|jsx)$/, '');

    // TS imports must start with ./ or ../
    if (!relative.startsWith('.')) {
      relative = './' + relative;
    }

    return relative;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region inject imports into imports region function
  export const injectImportsIntoImportsRegion = (
    content: string,
    importsToAdd: string[],
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    if (!importsToAdd.length) {
      return content;
    }

    const importsBlock = importsToAdd.join('\n') + '\n';
    // optional comments / empty lines
    const regionHeaderRegex = new RegExp(
      '^' +
        '(\\/\\/\\#reg' +
        'ion\\s+imports\\s*\\r?\\n' +
        '(?:\\/\\/.*\\r?\\n|\\s*\\r?\\n)*)', // comments or empty lines
      'i',
    );

    const match = content.match(regionHeaderRegex);

    if (match) {
      // Inject directly after region header + comments
      return match[1] + importsBlock + content.slice(match[1].length);
    }

    // Fallback: prepend to file
    return importsBlock + content;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region parse ts diagnostic
  export interface ParsedTsDiagnostic {
    code?: number | string;
    category?: string;
    message: string;
    file?: string;
    line?: number;
    character?: number;
  }

  function categoryToString(cat?: number) {
    //#region @backendFunc
    //#region @esmRemove
    return cat === DiagnosticCategory.Error
      ? 'error'
      : cat === DiagnosticCategory.Warning
        ? 'warning'
        : cat === DiagnosticCategory.Suggestion
          ? 'suggestion'
          : cat === DiagnosticCategory.Message
            ? 'message'
            : 'unknown';
    //#endregion
    return void 0 as any;
    //#endregion
  }

  export function parseTsDiagnostic(
    diagnostic: ts.Diagnostic | any,
  ): ParsedTsDiagnostic[] {
    //#region @backendFunc
    //#region @esmRemove
    const out: ParsedTsDiagnostic[] = [];

    const visit = (d: any) => {
      if (!d) return;

      // --- extract message ---
      const message =
        typeof d.messageText === 'string'
          ? d.messageText
          : flattenDiagnosticMessageText(d.messageText, '\n');

      let file: string | undefined;
      let line: number | undefined;
      let character: number | undefined;

      if (d.file && typeof d.start === 'number') {
        const pos = d.file.getLineAndCharacterOfPosition(d.start);
        file = d.file.fileName;
        line = pos.line + 1;
        character = pos.character + 1;
      }

      out.push({
        code: d.code,
        category: categoryToString(d.category),
        message,
        file,
        line,
        character,
      });

      // 🔴 THIS IS THE IMPORTANT PART
      if (Array.isArray(d.relatedInformation)) {
        for (const r of d.relatedInformation) {
          visit(r);
        }
      }
    };

    visit(diagnostic);
    return out;
    //#endregion
    return void 0 as any;
    //#endregion
  }
  //#endregion

  //#region spliting namespaces
  export const NSSPLITNAMESAPCE = '__NS__';

  //#region spliting namespaces / normalize content
  export const hoistTrailingChainComments = (code: string): string => {
    return code.replace(
      /(.*?)(\/\/[^\n]*?)\n(\s*\.)/g,
      (_m, expr, comment, dot) => `${comment}\n${expr.trim()}\n${dot}`,
    );
  };

  export const normalizeBrokenLines = (code: string): string => {
    //#region @backendFunc
    //#region @esmRemove
    code = hoistTrailingChainComments(code);

    const sourceFile = createSourceFile(
      'file.ts',
      code,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const transformer: TransformerFactory<ts.SourceFile> = context => {
      const { factory } = context;

      const visit = (node: ts.Node): ts.Node => {
        // ---- CallExpression: rebuild callee + args
        if (isCallExpression(node)) {
          const newExpression = visitNode(
            node.expression,
            visit,
          ) as ts.Expression;

          const newArguments = node.arguments.map(
            arg => visitNode(arg, visit) as ts.Expression,
          );

          const newTypeArguments = node.typeArguments?.map(
            ta => visitNode(ta, visit) as ts.TypeNode,
          );

          return factory.updateCallExpression(
            node,
            newExpression,
            newTypeArguments,
            newArguments,
          );
        }

        // ---- PropertyAccessExpression: rebuild chain
        if (isPropertyAccessExpression(node)) {
          const newExpression = visitNode(
            node.expression,
            visit,
          ) as ts.Expression;

          return factory.updatePropertyAccessExpression(
            node,
            newExpression,
            node.name,
          );
        }

        return visitEachChild(node, visit, context);
      };

      return (sf: ts.SourceFile): ts.SourceFile => {
        return visitEachChild(sf, visit, context);
      };
    };

    const result = transform(sourceFile, [transformer]);
    const transformedSourceFile = result.transformed[0] as ts.SourceFile;

    const printer = createPrinter({
      newLine: NewLineKind.LineFeed,
      removeComments: false,
    });

    let output = printer.printFile(transformedSourceFile);
    result.dispose();

    output = collapseFluentChains(output);
    return output;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const collapseFluentChains = (code: string): string => {
    return code.replace(/(\S)\n\s*\./g, '$1.');
  };
  //#endregion

  //#region spliting namespaces / result interface
  export interface SplitNamespaceResult {
    content?: string;
    /**
     * EXAMPLE:
     *  namespacesMapObj: {
     *  'Utils.wait': 'Utils_wait',
     *  'Utils.waitMilliseconds': 'Utils_waitMilliseconds',
     * }
     */
    namespacesMapObj: { [namespaceDotPath: string]: string };
    /**
     * namespacesReplace: {
     *  Utils: [
     *  'Utils_DbBinaryFormat',
     *  'Utils_DbBinaryFormatEnum',
     *  ],
     *  UtilsCliClassMethod: [
     *  'UtilsCliClassMethod_CLI_METHOD_KEY',
     *  'UtilsCliClassMethod_argsToParse',
     *  ]
     * }
     */
    namespacesReplace: { [rootNamespace: string]: string[] };
    /**
     * Everything from namespacesMapObj except types, interfaces etc.
     */
    namespacesMapObjJS?: { [namespaceDotPath: string]: string };
    /**
     * Everything from namespacesReplace except types, interfaces etc.
     */
    namespacesReplaceJS?: { [rootNamespace: string]: string[] };
  }
  //#endregion

  //#region spliting namespaces / split for content
  export const splitNamespaceForContent = (
    content: string,
  ): SplitNamespaceResult => {
    //#region @backendFunc
    //#region @esmRemove
    const getRootQualifiedName = (qn: ts.QualifiedName): ts.QualifiedName => {
      let current = qn;
      while (isQualifiedName(current.parent)) {
        current = current.parent;
      }
      return current;
    };

    const getRootPropertyAccess = (
      node: ts.PropertyAccessExpression,
    ): ts.Expression => {
      let current: ts.Expression = node;
      while (isPropertyAccessExpression(current.parent)) {
        current = current.parent;
      }
      return current;
    };

    type Range = { start: number; end: number };
    type Edit = { start: number; end: number; text: string };

    const namespacesMapObj: { [k: string]: string } = {};
    const namespacesReplace: { [k: string]: string[] } = {};
    const namespacesMapObjJS: { [k: string]: string } = {};
    const namespacesReplaceJS: { [k: string]: string[] } = {};

    const inAnyRange = (pos: number, ranges: Range[]) =>
      ranges.some(r => pos >= r.start && pos <= r.end);

    const isRuntimeSymbol = (symbol: ts.Symbol): boolean => {
      // Resolve aliases (import/export aliases etc.)
      if (symbol.flags & SymbolFlags.Alias) {
        symbol = checker.getAliasedSymbol(symbol);
      }

      const decls = symbol.getDeclarations() ?? [];

      for (const d of decls) {
        // Type-only
        if (isInterfaceDeclaration(d) || isTypeAliasDeclaration(d)) {
          continue;
        }

        // Runtime
        if (isFunctionDeclaration(d)) return true;
        if (isClassDeclaration(d)) return true;

        if (isEnumDeclaration(d)) {
          // const enum has no runtime
          const isConst =
            canHaveModifiers(d) &&
            (getModifiers(d)?.some(m => m.kind === SyntaxKind.ConstKeyword) ??
              false);
          if (!isConst) return true;
          continue;
        }

        if (isVariableDeclaration(d)) return true;

        // `export import X = require("...")` or `export import X = Y`
        if (isImportEqualsDeclaration(d)) {
          // if it’s a require() import => runtime
          if (
            isExternalModuleReference(d.moduleReference) &&
            isStringLiteral(d.moduleReference.expression)
          ) {
            return true;
          }
          // otherwise could be alias to value or type; try to resolve:
          const aliased = checker.getAliasedSymbol(symbol);
          if (aliased !== symbol) {
            return isRuntimeSymbol(aliased);
          }
        }
      }

      return false;
    };

    // const intersectsAnyRange = (
    //   spanStart: number,
    //   spanEnd: number,
    //   ranges: Range[],
    // ) =>
    //   ranges.some(
    //     r => Math.max(spanStart, r.start) <= Math.min(spanEnd, r.end),
    //   );

    const applyEdits = (text: string, edits: Edit[]): string => {
      edits.sort((a, b) => b.start - a.start);
      let out = text;
      for (const e of edits) {
        out = out.slice(0, e.start) + e.text + out.slice(e.end);
      }
      return out;
    };

    const regionRanges = [{ start: 0, end: content.length }];

    // ---------------------------------------------
    // Phase 1: Parse + TypeChecker
    // ---------------------------------------------
    const sourceFile = createSourceFile(
      'file.ts',
      content,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const program = createProgram({
      rootNames: ['file.ts'],
      options: { target: ScriptTarget.ESNext } as any,
      host: {
        ...createCompilerHost({}),
        getSourceFile: fileName =>
          fileName === 'file.ts' ? sourceFile : (undefined as any),
        readFile: () => content,
        fileExists: () => true,
        writeFile: () => {},
        getCanonicalFileName: f => f,
        getCurrentDirectory: () => '',
        getNewLine: () => '\n',
      },
    });

    const checker = program.getTypeChecker();

    type NsCtx = { fullPrefix: string; dotPrefix: string };
    const nsStack: NsCtx[] = [];
    const symbolRename = new Map<ts.Symbol, string>();

    // ---------------------------------------------
    // Phase 2: Collect namespace API
    // ---------------------------------------------
    const collect = (node: ts.Node): void => {
      const nodePos = node.getStart(sourceFile, false);

      if (isModuleDeclaration(node) && isIdentifier(node.name)) {
        const parent = nsStack[nsStack.length - 1];
        const fullPrefix = parent
          ? `${parent.fullPrefix}${NSSPLITNAMESAPCE}${node.name.text}`
          : node.name.text;
        const dotPrefix = parent
          ? `${parent.dotPrefix}.${node.name.text}`
          : node.name.text;

        nsStack.push({ fullPrefix, dotPrefix });

        if (node.body && isModuleBlock(node.body)) {
          node.body.statements.forEach(collect);
        } else {
          forEachChild(node, collect);
        }

        nsStack.pop();
        return;
      }

      const inNamespace = nsStack.length > 0;
      const inRegion = inAnyRange(nodePos, regionRanges);

      const hasExportModifier = (n: ts.Node): boolean =>
        !!(canHaveModifiers(n)
          ? getModifiers(n)?.some(m => m.kind === SyntaxKind.ExportKeyword)
          : false);

      const isExportedVarInNamespace = (n: ts.Node): boolean => {
        if (!isVariableDeclaration(n)) return false;
        const stmt = n.parent?.parent;
        return !!stmt && isVariableStatement(stmt) && hasExportModifier(stmt);
      };

      if (inNamespace && inRegion) {
        if (
          (isFunctionDeclaration(node) ||
            isClassDeclaration(node) ||
            isInterfaceDeclaration(node) ||
            isTypeAliasDeclaration(node) ||
            isEnumDeclaration(node) ||
            isImportEqualsDeclaration(node)) &&
          hasExportModifier(node)
        ) {
          const name = (node as any).name;
          if (name && isIdentifier(name)) {
            const symbol = checker.getSymbolAtLocation(name);
            const isJS = symbol && isRuntimeSymbol(symbol);
            const ctx = nsStack.at(-1);
            if (symbol && ctx) {
              const newName = `${ctx.fullPrefix}${NSSPLITNAMESAPCE}${name.text}`;
              symbolRename.set(symbol, newName);
              namespacesMapObj[`${ctx.dotPrefix}.${name.text}`] = newName;
              (namespacesReplace[ctx.fullPrefix.split(NSSPLITNAMESAPCE)[0]] ||=
                []).push(newName);

              if (isJS) {
                namespacesMapObjJS[`${ctx.dotPrefix}.${name.text}`] = newName;
                (namespacesReplaceJS[
                  ctx.fullPrefix.split(NSSPLITNAMESAPCE)[0]
                ] ||= []).push(newName);
              }
            }
          }
        }

        if (isExportedVarInNamespace(node)) {
          const decl = node as ts.VariableDeclaration;
          const name = decl.name;

          if (isIdentifier(name)) {
            const symbol = checker.getSymbolAtLocation(name);
            const isJS = symbol && isRuntimeSymbol(symbol);
            const ctx = nsStack.at(-1);

            if (symbol && ctx) {
              const newName = `${ctx.fullPrefix}${NSSPLITNAMESAPCE}${name.text}`;
              symbolRename.set(symbol, newName);
              namespacesMapObj[`${ctx.dotPrefix}.${name.text}`] = newName;
              (namespacesReplace[ctx.fullPrefix.split(NSSPLITNAMESAPCE)[0]] ||=
                []).push(newName);
              if (isJS) {
                namespacesMapObjJS[`${ctx.dotPrefix}.${name.text}`] = newName;
                (namespacesReplaceJS[
                  ctx.fullPrefix.split(NSSPLITNAMESAPCE)[0]
                ] ||= []).push(newName);
              }
            }
          }
        }
      }

      forEachChild(node, collect);
    };

    collect(sourceFile);

    Object.keys(namespacesReplace).forEach(k => {
      namespacesReplace[k] = Array.from(new Set(namespacesReplace[k])).sort();
    });

    // ---------------------------------------------
    // Phase 3: Rename usages (FINAL FIX)
    // ---------------------------------------------
    const renameEdits: Edit[] = [];

    const collectIdentifierEdits = (node: ts.Node): void => {
      if (!inAnyRange(node.getStart(sourceFile, false), regionRanges)) {
        forEachChild(node, collectIdentifierEdits);
        return;
      }

      if (isPropertyAccessExpression(node)) {
        const symbol = checker.getSymbolAtLocation(node.name);
        const newName = symbol && symbolRename.get(symbol);

        if (newName) {
          const root = getRootPropertyAccess(node);

          renameEdits.push({
            start: root.getStart(sourceFile, false),
            end: root.getEnd(),
            text: newName,
          });

          return; // 🚨 do NOT recurse
        }
      }

      // 🔥 TYPE-ONLY namespace access (A.B.C.Type)
      if (isQualifiedName(node)) {
        const symbol = checker.getSymbolAtLocation(node.right);
        const newName = symbol && symbolRename.get(symbol);

        if (newName) {
          const root = getRootQualifiedName(node);

          renameEdits.push({
            start: root.getStart(sourceFile, false),
            end: root.getEnd(),
            text: newName,
          });

          return; // 🚨 CRITICAL: stop traversal
        }
      }

      // Fallback: plain identifiers (non-property access)
      if (isIdentifier(node)) {
        if (node.text === 'this' || node.text === 'super') return;

        const symbol = checker.getSymbolAtLocation(node);
        const newName = symbol && symbolRename.get(symbol);
        if (!newName || node.text === newName) return;

        renameEdits.push({
          start: node.getStart(sourceFile, false),
          end: node.getEnd(),
          text: newName,
        });
        return;
      }

      forEachChild(node, collectIdentifierEdits);
    };

    collectIdentifierEdits(sourceFile);

    const renamedContent = applyEdits(content, renameEdits);

    // ---------------------------------------------
    // Phase 4: Replace namespaces → regions
    // ---------------------------------------------
    const sf2 = createSourceFile(
      'file.ts',
      renamedContent,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    type NsReplace = {
      openStart: number;
      openEnd: number;
      closeStart: number;
      closeEnd: number;
      fullPrefix: string;
    };

    const nsReplaces: NsReplace[] = [];
    const nsStack2: { fullPrefix: string }[] = [];

    const collectNamespaceReplaces = (node: ts.Node): void => {
      if (isModuleDeclaration(node) && isIdentifier(node.name)) {
        const parent = nsStack2.at(-1);
        const fullPrefix = parent
          ? `${parent.fullPrefix}${NSSPLITNAMESAPCE}${node.name.text}`
          : node.name.text;

        nsStack2.push({ fullPrefix });

        if (node.body && isModuleBlock(node.body)) {
          const openBrace = node.body.getStart(sf2, false);
          const closeBrace = node.body.getEnd() - 1;

          nsReplaces.push({
            openStart: node.getStart(sf2, false),
            openEnd: openBrace + 1,
            closeStart: closeBrace,
            closeEnd: closeBrace + 1,
            fullPrefix,
          });

          node.body.statements.forEach(collectNamespaceReplaces);
        }

        nsStack2.pop();
        return;
      }

      forEachChild(node, collectNamespaceReplaces);
    };

    collectNamespaceReplaces(sf2);

    const nsEdits: Edit[] = [];
    nsReplaces.sort((a, b) => b.openStart - a.openStart);

    for (const ns of nsReplaces) {
      nsEdits.push({
        start: ns.openStart,
        end: ns.openEnd,
        text: `//namespace ${ns.fullPrefix}\n`,
      });
      nsEdits.push({
        start: ns.closeStart,
        end: ns.closeEnd,
        text: `\n//end of namespace ${ns.fullPrefix}\n`,
      });
    }

    return {
      content: applyEdits(renamedContent, nsEdits),
      namespacesMapObj,
      namespacesReplace,
      namespacesMapObjJS,
      namespacesReplaceJS,
    };

    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region spliting namespaces / split for file
  export const splitNamespaceForFile = (fileAbsPath: string): string => {
    //#region @backendFunc
    //#region @esmRemove
    return splitNamespaceForContent(UtilsFilesFoldersSync.readFile(fileAbsPath))
      .content;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region spliting namespaces / replace namespaces with long names
  export const replaceNamespaceWithLongNames = (
    content: string,
    namespacesMapObj: SplitNamespaceResult['namespacesMapObj'],
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    if (!content || Object.keys(namespacesMapObj || {}).length === 0) {
      return content;
    }
    const keyPaths = Object.keys(namespacesMapObj).sort((a, b) => {
      const aParts = a.split('.').length;
      const bParts = b.split('.').length;

      // 1) deeper first (more dots)
      if (aParts !== bParts) return bParts - aParts;

      // 2) longer first
      if (a.length !== b.length) return b.length - a.length;

      // 3) stable fallback
      return a.localeCompare(b);
    });

    for (const keyPath of keyPaths) {
      content = content.replace(
        new RegExp(`\\b${Utils.escapeStringForRegEx(keyPath)}\\b`, 'g'),
        namespacesMapObj[keyPath],
      );
    }
    return content;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region spliting namespaces / replace import namepspace with exploaded ns
  export const replaceImportNamespaceWithWithExplodedNamespace = (
    content: string,
    namespacesReplace: SplitNamespaceResult['namespacesReplace'],
    renamedImportsOrExports: RenamedImportOrExport[],
    currentPackageName: string,
    replaceInAllImports = false,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    if (
      !content ||
      !namespacesReplace ||
      Object.keys(namespacesReplace).length === 0
    ) {
      return content;
    }

    // ------------------------------------------------------------
    // Source filtering
    // ------------------------------------------------------------

    const isRelative = (spec?: ts.Expression): boolean =>
      !!spec &&
      isStringLiteral(spec) &&
      (spec.text.startsWith('./') || spec.text.startsWith('../'));

    const isAllowedImportSource = (
      moduleSpecifier?: ts.Expression,
    ): boolean => {
      if (!moduleSpecifier || !isStringLiteral(moduleSpecifier)) return false;

      const spec = moduleSpecifier.text;

      // always allow current package (and subpaths)
      if (
        spec === currentPackageName ||
        spec.startsWith(currentPackageName + '/')
      ) {
        return true;
      }

      // allow relative traversal only when explicitly enabled
      if (replaceInAllImports && isRelative(moduleSpecifier)) {
        return true;
      }

      return false;
    };

    const aliasMap = new Map<string, string>();

    for (const r of renamedImportsOrExports) {
      if (!r?.elementName || !r?.renamedAs) continue;
      if (r.packageName && r.packageName !== currentPackageName) continue;

      aliasMap.set(r.elementName, r.renamedAs);
    }

    // ------------------------------------------------------------
    // Setup
    // ------------------------------------------------------------

    type Edit = { start: number; end: number; text: string };
    const edits: Edit[] = [];

    const sf = createSourceFile(
      'file.ts',
      content,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    const trim = (s: string) => s.trim();
    const uniq = <T>(arr: T[]) => Array.from(new Set(arr));
    const sortStable = (arr: string[]) =>
      [...arr].sort((a, b) => a.localeCompare(b));
    const getText = (n: ts.Node) =>
      content.slice(n.getStart(sf, false), n.getEnd());

    // ------------------------------------------------------------
    // Precompute namespace explosion tables
    // ------------------------------------------------------------

    // root namespace -> exploded symbols
    const nsToExploded = new Map<string, string[]>();

    // exploded symbol -> root namespace
    const explodedToRootNs = new Map<string, string>();

    for (const [rootNs, explodedRaw] of Object.entries(namespacesReplace)) {
      const exploded = sortStable(
        uniq((explodedRaw || []).map(trim).filter(Boolean)),
      );
      if (exploded.length === 0) continue;

      nsToExploded.set(rootNs, exploded);
      for (const ex of exploded) {
        if (!explodedToRootNs.has(ex)) {
          explodedToRootNs.set(ex, rootNs);
        }
      }
    }

    // ------------------------------------------------------------
    // Specifier rewrite (imports + exports)
    // ------------------------------------------------------------

    type Spec = ts.ImportSpecifier | ts.ExportSpecifier;

    const rewriteNamedSpecifiers = (
      named: ts.NamedImports | ts.NamedExports,
      elements: readonly Spec[],
    ) => {
      /**
       * LOCAL name -> metadata
       * - imported: original exported name
       * - local: identifier used in this file
       */
      const existing = new Map<
        string,
        { imported: string; local: string; text: string }
      >();

      for (const el of elements) {
        const imported = el.propertyName ? el.propertyName.text : el.name.text;
        const local = el.name.text;
        existing.set(local, { imported, local, text: getText(el) });
      }

      /**
       * Which LOCAL namespaces should be exploded
       * (important: explosion is driven by local alias!)
       */
      const localsToExplode = new Set<string>();

      if (!replaceInAllImports) {
        // explode only if namespace symbol itself is present
        for (const { imported, local } of existing.values()) {
          if (nsToExploded.has(imported)) {
            localsToExplode.add(local);
          }
        }
      } else {
        // explode if:
        // - namespace itself is present, OR
        // - any exploded symbol from that namespace is present
        for (const { imported, local } of existing.values()) {
          if (nsToExploded.has(imported)) {
            localsToExplode.add(local);
            continue;
          }

          const rootNs = explodedToRootNs.get(imported);
          if (rootNs) {
            localsToExplode.add(local);
          }
        }
      }

      if (localsToExplode.size === 0) return;

      // ------------------------------------------------------------
      // Build replacement
      // ------------------------------------------------------------

      const toRemove = new Set<string>(); // LOCAL names
      const toAdd: string[] = [];

      for (const localNs of localsToExplode) {
        const meta = existing.get(localNs);
        if (!meta) continue;

        const rootNs = meta.imported;

        // remove the namespace specifier itself
        toRemove.add(localNs);

        const exploded = nsToExploded.get(rootNs) || [];

        // rewrite exploded symbol to use LOCAL alias
        // const localEx = ex.startsWith(rootNs + '_')
        //   ? localNs + '_' + ex.slice(rootNs.length + 1)
        //   : ex;

        // if (!existing.has(localEx)) {
        //   toAdd.push(localEx);
        // }

        const aliasLocalNs = aliasMap.get(rootNs); // Models → ModelsNg2Rest

        for (const ex of exploded) {
          if (!ex.startsWith(rootNs + NSSPLITNAMESAPCE)) continue;

          const localName = aliasLocalNs
            ? aliasLocalNs +
              NSSPLITNAMESAPCE +
              ex.slice(rootNs.length + NSSPLITNAMESAPCE.length)
            : ex;
          const finalImport = aliasLocalNs
            ? `${ex} as ${localName}` // 🔥 THIS IS THE FIX
            : localName;

          if (!existing.has(localName)) {
            toAdd.push(finalImport);
          }
        }
      }

      // keep all non-removed specifiers (preserve formatting)
      const keptTexts: string[] = [];
      for (const el of elements) {
        const local = el.name.text;
        if (!toRemove.has(local)) {
          keptTexts.push(getText(el));
        }
      }

      const finalParts = [...keptTexts, ...sortStable(uniq(toAdd))];
      if (finalParts.length === 0) return;

      const newNamed = `{ ${finalParts.join(', ')} }`;

      edits.push({
        start: named.getStart(sf, false),
        end: named.getEnd(),
        text: newNamed,
      });
    };

    // ------------------------------------------------------------
    // AST traversal
    // ------------------------------------------------------------

    const visit = (node: ts.Node): void => {
      // ----- imports -----
      if (isImportDeclaration(node)) {
        if (!isAllowedImportSource(node.moduleSpecifier)) return;

        const clause = node.importClause;
        if (clause?.namedBindings && isNamedImports(clause.namedBindings)) {
          rewriteNamedSpecifiers(
            clause.namedBindings,
            clause.namedBindings.elements,
          );
        }
      }

      // ----- exports -----
      if (isExportDeclaration(node)) {
        if (!isAllowedImportSource(node.moduleSpecifier)) return;

        if (node.exportClause && isNamedExports(node.exportClause)) {
          rewriteNamedSpecifiers(node.exportClause, node.exportClause.elements);
        }
      }

      forEachChild(node, visit);
    };

    visit(sf);

    if (edits.length === 0) return content;

    // ------------------------------------------------------------
    // Apply edits back-to-front
    // ------------------------------------------------------------

    edits.sort((a, b) => b.start - a.start);
    let out = content;
    for (const e of edits) {
      out = out.slice(0, e.start) + e.text + out.slice(e.end);
    }

    return out;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region spliting namespaces / update result with renames
  export const updateSplitNamespaceResultMapReplaceObj = (
    result: SplitNamespaceResult,
    renamedList: RenamedImportOrExport[],
  ): SplitNamespaceResult => {
    //#region @backendFunc
    //#region @esmRemove
    if (!result) {
      return { namespacesMapObj: {}, namespacesReplace: {} };
    }
    if (!Array.isArray(renamedList) || renamedList.length === 0) {
      return result;
    }

    // shallow clone once
    const next: SplitNamespaceResult = {
      namespacesMapObj: { ...result.namespacesMapObj },
      namespacesReplace: { ...result.namespacesReplace },
      content: result.content,
    };

    const uniqSorted = (arr: string[]) => Array.from(new Set(arr)).sort();

    const applyOne = (renamed: RenamedImportOrExport) => {
      const elementName = renamed?.elementName?.trim();
      const renamedAs = renamed?.renamedAs?.trim();

      if (!elementName || !renamedAs || elementName === renamedAs) return;

      const prefixDot = `${elementName}.`;
      const prefixUnder = `${elementName}${NSSPLITNAMESAPCE}`;
      const newPrefixDot = `${renamedAs}.`;
      const newPrefixUnder = `${renamedAs}${NSSPLITNAMESAPCE}`;

      // ---------- 1️⃣ namespacesReplace (CLONE, do NOT delete original)
      const srcReplace = next.namespacesReplace[elementName];
      if (srcReplace) {
        const dst = next.namespacesReplace[renamedAs] || [];
        next.namespacesReplace[renamedAs] = uniqSorted([
          ...dst,
          ...srcReplace.map(v =>
            v.startsWith(prefixUnder)
              ? newPrefixUnder + v.slice(prefixUnder.length)
              : v,
          ),
        ]);
      }

      // ---------- 2️⃣ namespacesMapObj (CLONE entries)
      const additions: SplitNamespaceResult['namespacesMapObj'] = {};

      for (const [k, v] of Object.entries(next.namespacesMapObj)) {
        if (k === elementName) {
          additions[renamedAs] = renamedAs;
          continue;
        }

        if (k.startsWith(prefixDot)) {
          const newK = newPrefixDot + k.slice(prefixDot.length);
          const newV = v.replace(
            new RegExp(`^${Utils.escapeStringForRegEx(prefixUnder)}`),
            newPrefixUnder,
          );
          additions[newK] = newV;
        }
      }

      // merge additions (do NOT replace whole object)
      next.namespacesMapObj = {
        ...next.namespacesMapObj,
        ...additions,
      };
    };

    // Apply in order (important if multiple aliases chain)
    for (const r of renamedList) applyOne(r);

    // Final dedupe/sort for all replace lists (in case merges happened)
    for (const k of Object.keys(next.namespacesReplace)) {
      next.namespacesReplace[k] = uniqSorted(next.namespacesReplace[k] || []);
    }

    return next;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region pliting namespaces / update split namespaces re exports
  export const updateSplitNamespaceReExports = (
    splitNamespacesForPackages: Map<string, SplitNamespaceResult>,
    reExports: Map<string, GatheredExportsMap>,
  ): void => {
    //#region @backendFunc
    //#region @esmRemove
    for (const [pkgName, exportedMap] of reExports.entries()) {
      const targetSplit = splitNamespacesForPackages.get(pkgName);
      if (!targetSplit) continue;

      for (const [sourcePkg, exported] of Object.entries(exportedMap)) {
        const sourceSplit = splitNamespacesForPackages.get(sourcePkg);
        if (!sourceSplit) continue;

        const namespacesToImport =
          exported === '*'
            ? Object.keys(sourceSplit.namespacesReplace)
            : exported;

        for (const ns of namespacesToImport) {
          // ---------- namespacesReplace ----------
          const sourceReplaceArr =
            (sourceSplit.namespacesReplace || {})[ns] || [];
          if (sourceReplaceArr?.length) {
            targetSplit.namespacesReplace[ns] ??= [];
            targetSplit.namespacesReplace[ns].push(...sourceReplaceArr);
          }

          // ---------- namespacesMapObj ----------
          for (const [dotPath, flatName] of Object.entries(
            sourceSplit.namespacesMapObj || {},
          )) {
            if (dotPath === ns || dotPath.startsWith(ns + '.')) {
              targetSplit.namespacesMapObj[dotPath] ??= flatName;
            }
          }
        }
      }
    }

    // ---- dedupe namespacesReplace arrays
    for (const split of splitNamespacesForPackages.values()) {
      split.namespacesReplace = split.namespacesReplace || {};
      for (const ns of Object.keys(split.namespacesReplace)) {
        split.namespacesReplace[ns] = [...new Set(split.namespacesReplace[ns])];
      }
    }
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region spliting namespaces / gather exported third-party namespaces
  type PackageName = string;

  export type ExportedThirdPartyNamespaces = '*' | string[];

  export type GatheredExportsMap = {
    [packageName: string]: ExportedThirdPartyNamespaces;
  };

  const gatherPackageExportedThirdPartyNamespaces = (
    program: ts.Program,
    entryFilePath: string,
    onlyConsideThisIsomorphicImport: Map<PackageName, SplitNamespaceResult>,
  ): GatheredExportsMap => {
    //#region @backendFunc
    //#region @esmRemove
    const checker = program.getTypeChecker();
    const result: GatheredExportsMap = {};

    const entrySourceFile = program.getSourceFile(entryFilePath);
    if (!entrySourceFile) return result;

    const entrySymbol = checker.getSymbolAtLocation(entrySourceFile);
    if (!entrySymbol) return result;

    const exportedSymbols = checker.getExportsOfModule(entrySymbol);

    for (const symbol of exportedSymbols) {
      // 🔑 DO NOT resolve alias here
      for (const decl of symbol.declarations ?? []) {
        if (!isExportSpecifier(decl) && !isExportDeclaration(decl)) {
          continue;
        }

        const exportDecl = isExportSpecifier(decl) ? decl.parent.parent : decl;

        if (!isExportDeclaration(exportDecl)) continue;
        if (!exportDecl.moduleSpecifier) continue;

        const pkgName = getCleanImport(
          (exportDecl.moduleSpecifier as ts.StringLiteral).text,
        );
        const split = onlyConsideThisIsomorphicImport.get(pkgName);
        if (!split) continue;

        // export * from 'pkg'
        if (!exportDecl.exportClause) {
          result[pkgName] = '*';
          continue;
        }

        // export { Models } from 'pkg'
        if (isNamedExports(exportDecl.exportClause)) {
          const names = exportDecl.exportClause.elements
            .map(e => e.name.text)
            .filter(n => split.namespacesReplace[n]);

          if (!names.length) continue;
          if (result[pkgName] === '*') continue;

          result[pkgName] ??= [];
          (result[pkgName] as string[]).push(...names);
        }
      }
    }

    // dedupe
    for (const k in result) {
      if (Array.isArray(result[k])) {
        result[k] = [...new Set(result[k])];
      }
    }

    return result;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const gatherExportsMapFromIndex = (
    pathToIndexTs: string,
    isomorphicImportsMap: Map<PackageName, SplitNamespaceResult>,
  ): GatheredExportsMap => {
    //#region @backendFunc
    //#region @esmRemove
    const program = createProgram({
      rootNames: [pathToIndexTs],
      options: {
        target: ScriptTarget.ESNext,
        module: ModuleKind.ESNext,
      },
    });

    const exportsMap = gatherPackageExportedThirdPartyNamespaces(
      program,
      pathToIndexTs,
      isomorphicImportsMap,
    );

    return exportsMap;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  //#endregion

  //#endregion

  //#region get clean import
  export const getCleanImport = (importName: string): string | undefined => {
    //#region @backendFunc
    //#region @esmRemove
    if (!importName) {
      return importName;
    }
    return importName
      .replace(
        new RegExp(Utils.escapeStringForRegEx(`/browser-prod`) + '$'),
        '',
      )
      .replace(new RegExp(Utils.escapeStringForRegEx(`/websql-prod`) + '$'), '')
      .replace(new RegExp(Utils.escapeStringForRegEx(`/lib-prod`) + '$'), '')
      .replace(new RegExp(Utils.escapeStringForRegEx(`/browser`) + '$'), '')
      .replace(new RegExp(Utils.escapeStringForRegEx(`/websql`) + '$'), '')
      .replace(new RegExp(Utils.escapeStringForRegEx(`/lib`) + '$'), '');
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region refactor classses into namespaces

  export const refactorClassToNamespace = (sourceText: string): string => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      sourceText,
      ScriptTarget.Latest,
      true,
    );

    const printer = createPrinter({ newLine: NewLineKind.LineFeed });
    const statements: ts.Statement[] = [];

    const capitalize = (str: string) =>
      str.charAt(0).toUpperCase() + str.slice(1);

    /**
     * Rewrites `this.x` → `x`
     */
    const rewriteThis = (block?: ts.Block): ts.Block | undefined => {
      //#region @backendFunc
      //#region @esmRemove
      if (!block) return block;

      const transformer: ts.TransformerFactory<ts.Node> = context => root => {
        const visit = (node: ts.Node): ts.Node => {
          if (
            isPropertyAccessExpression(node) &&
            node.expression.kind === SyntaxKind.ThisKeyword
          ) {
            return factory.createIdentifier(node.name.text);
          }
          return visitEachChild(node, visit, context);
        };
        return visitNode(root, visit);
      };

      const result = transform(block, [transformer]);
      return result.transformed[0] as ts.Block;
      //#endregion
      return void 0 as any;
      //#endregion
    };

    /**
     * Creates: export const name = () => { ... }
     */
    const createExportedArrowFunction = (
      name: string,
      parameters: readonly ts.ParameterDeclaration[],
      type: ts.TypeNode | undefined,
      body: ts.Block | undefined,
    ): ts.Statement => {
      //#region @backendFunc
      //#region @esmRemove
      return factory.createVariableStatement(
        [factory.createModifier(SyntaxKind.ExportKeyword)],
        factory.createVariableDeclarationList(
          [
            factory.createVariableDeclaration(
              name,
              undefined,
              undefined,
              factory.createArrowFunction(
                undefined,
                undefined,
                parameters,
                type,
                factory.createToken(SyntaxKind.EqualsGreaterThanToken),
                body ?? factory.createBlock([], true),
              ),
            ),
          ],
          NodeFlags.Const,
        ),
      );
      //#endregion
      return void 0 as any;
      //#endregion
    };

    sourceFile.forEachChild(node => {
      if (!isClassDeclaration(node) || !node.name) {
        statements.push(node as ts.Statement);
        return;
      }

      const namespaceMembers: ts.Statement[] = [];

      for (const member of node.members) {
        // ===== Fields =====
        if (isPropertyDeclaration(member) && member.name) {
          const name = member.name as ts.Identifier;
          const isPublic =
            !member.modifiers ||
            member.modifiers.some(m => m.kind === SyntaxKind.PublicKeyword);

          namespaceMembers.push(
            factory.createVariableStatement(
              isPublic
                ? [factory.createModifier(SyntaxKind.ExportKeyword)]
                : undefined,
              factory.createVariableDeclarationList(
                [
                  factory.createVariableDeclaration(
                    name.text,
                    undefined,
                    undefined,
                    member.initializer,
                  ),
                ],
                NodeFlags.Const,
              ),
            ),
          );
        }

        // ===== Getter → export const getX = () => {} =====
        if (isGetAccessorDeclaration(member) && member.name) {
          const name = member.name as ts.Identifier;

          namespaceMembers.push(
            createExportedArrowFunction(
              `get${capitalize(name.text)}`,
              [],
              undefined,
              rewriteThis(member.body),
            ),
          );
        }

        // ===== Methods → export const fn = () => {} =====
        if (isMethodDeclaration(member) && member.name) {
          const name = member.name as ts.Identifier;

          namespaceMembers.push(
            createExportedArrowFunction(
              name.text,
              member.parameters,
              member.type,
              rewriteThis(member.body),
            ),
          );
        }
      }

      statements.push(
        factory.createModuleDeclaration(
          [factory.createModifier(SyntaxKind.ExportKeyword)],
          factory.createIdentifier(node.name.text),
          factory.createModuleBlock(namespaceMembers),
          NodeFlags.Namespace,
        ),
      );
    });

    const newFile = factory.updateSourceFile(sourceFile, statements);
    return printer.printFile(newFile);
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region strip ts from js
  /**
   * @param tsContent TypeScript file content
   * @param absTsFile needed for debugging
   * @returns js content
   */
  export const stripTsTypesIntoJsFromContent = (
    tsContent: string,
    absTsFile: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    const jsContent = transpileModule(tsContent, {
      compilerOptions: {
        // 🔥 ONLY syntax stripping
        target: ScriptTarget.ES2022,
        module: ModuleKind.ESNext,

        noEmitHelpers: true,
        experimentalDecorators: true,
        emitDecoratorMetadata: false,
        useDefineForClassFields: false,

        // no emit tricks
        removeComments: false,
        importHelpers: false,
        sourceMap: false,

        // critical: no lib, no types, no checking
        noLib: true,
        isolatedModules: true,
      },
      fileName: absTsFile,
      reportDiagnostics: false,
    }).outputText;
    return jsContent;
    //#endregion
    return void 0 as any;
    //#endregion
  };

  export const stripTsTypesIntoJs = async (
    entrypointFolderAbsPathWithIndexTs: string,
    outFolderWithIndexJS: string,
  ): Promise<void> => {
    //#region @backendFunc
    //#region @esmRemove
    const srcRoot = crossPlatformPath(entrypointFolderAbsPathWithIndexTs);
    const outRoot = crossPlatformPath(outFolderWithIndexJS);

    const tsFiles = UtilsFilesFoldersSync.getFilesFrom(srcRoot, {
      recursive: true,
    }).filter(f => f.endsWith('.ts') || f.endsWith('.tsx'));

    for (const absTsFile of tsFiles) {
      const relPath = crossPlatformPath(path.relative(srcRoot, absTsFile));
      const outJsFile = crossPlatformPath(path.join(outRoot, relPath))
        .replace(/\.ts$/, '.js')
        .replace(/\.tsx$/, '.js');

      Helpers.mkdirp(path.dirname(outJsFile));

      const tsContent = Helpers.readFile(absTsFile);
      const jsContent = stripTsTypesIntoJsFromContent(tsContent, absTsFile);
      UtilsFilesFoldersSync.writeFile(outJsFile, jsContent);
    }
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region check if file has default export
  export const fileHasDefaultExport = (absFilePath: string): boolean => {
    //#region @backendFunc
    //#region @esmRemove
    return hasDefaultExport(UtilsFilesFoldersSync.readFile(absFilePath));
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region check if content has default export
  export const hasDefaultExport = (sourceText: string): boolean => {
    //#region @backendFunc
    //#region @esmRemove
    const sourceFile = createSourceFile(
      'temp.ts',
      sourceText,
      ScriptTarget.Latest,
      true,
      ScriptKind.TS,
    );

    let found = false;

    const visit = (node: ts.Node) => {
      // 1️⃣ export default X;
      if (isExportAssignment(node) && !node.isExportEquals) {
        found = true;
        return;
      }

      // 2️⃣ export { something as default }
      if (isExportDeclaration(node) && node.exportClause) {
        if (isNamedExports(node.exportClause)) {
          for (const element of node.exportClause.elements) {
            if (element.name.text === 'default') {
              found = true;
              return;
            }
          }
        }
      }

      // 3️⃣ export default class/function/interface/etc
      if (
        isClassDeclaration(node) ||
        isFunctionDeclaration(node) ||
        isInterfaceDeclaration(node) ||
        isTypeAliasDeclaration(node) ||
        isEnumDeclaration(node)
      ) {
        if (node.modifiers?.some(m => m.kind === SyntaxKind.DefaultKeyword)) {
          found = true;
          return;
        }
      }

      forEachChild(node, visit);
    };

    visit(sourceFile);

    return found;
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region remove all first level regions in file
  export const removeFirstLevelRegionsInFile = (filePath: string): void => {
    //#region @backendFunc
    //#region @esmRemove
    if (!Helpers.exists(filePath)) {
      return;
    }
    const content = UtilsFilesFoldersSync.readFile(filePath);
    UtilsFilesFoldersSync.writeFile(
      filePath,
      removeFirstLevelRegions(content || ''),
    );
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region remove all first level regions from content
  export const removeFirstLevelRegions = (content: string): string => {
    //#region @backendFunc
    //#region @esmRemove
    const lines = content.split('\n');

    const regionStartRegex = new RegExp('^\\s*\\/\\/#reg' + 'ion\\b');
    const regionEndRegex = new RegExp('^\\s*\\/\\/#end' + 'reg' + 'ion\\b');

    const result: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const current = lines[i];

      const isRegionStart = regionStartRegex.test(current);
      const isRegionEnd = (line: string) => regionEndRegex.test(line);

      if (isRegionStart) {
        let j = i + 1;

        // skip empty (whitespace-only) lines
        while (j < lines.length && lines[j].trim() === '') {
          j++;
        }

        // if next non-empty line is #endregion → empty region
        if (j < lines.length && isRegionEnd(lines[j])) {
          // replace region start
          result.push(' ');

          // replace intermediate lines
          for (let k = i + 1; k < j; k++) {
            result.push(' ');
          }

          // replace region end
          result.push(' ');

          i = j; // jump to endregion
          continue;
        }
      }

      result.push(current);
    }

    return result.join('\n');
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region add export to not exported first level symbols in file
  export const addExportToNotExportedFirstLevelSymbolsInFile = (
    filePath: string,
  ): void => {
    //#region @backendFunc
    //#region @esmRemove
    if (!Helpers.exists(filePath)) {
      return;
    }
    const content = UtilsFilesFoldersSync.readFile(filePath);
    UtilsFilesFoldersSync.writeFile(
      filePath,
      addExportToNotExportedFirstLevelSymbolsInContent(content || ''),
    );
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion

  //#region add export to not exported first level symbols in content
  export const addExportToNotExportedFirstLevelSymbolsInContent = (
    content: string,
  ): string => {
    //#region @backendFunc
    //#region @esmRemove
    const regex = new RegExp(
      '^(class\\s+[A-Za-z_$][\\w$]*\\b|function\\s+[A-Za-z_$][\\w$]*\\b|const' +
        '\\s+[A-Za-z_$][\\w$]*\\b|let\\s+[A-Za-z_$][\\w$]*\\b|var\\s+[A-Za-z_$][\\w$]*\\b)',
      'gm',
    );

    return content.replace(regex, 'export $1');
    //#endregion
    return void 0 as any;
    //#endregion
  };
  //#endregion
}
