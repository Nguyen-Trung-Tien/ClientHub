"use strict";
import ts from 'typescript';
import { defineConfig } from 'vitest/config';
function tsDecoratorMetadataPlugin() {
    return {
        name: 'ts-decorator-metadata',
        enforce: 'pre',
        transform(code, id) {
            if (!id.endsWith('.ts') || id.includes('node_modules')) {
                return null;
            }
            const result = ts.transpileModule(code, {
                fileName: id,
                compilerOptions: {
                    module: ts.ModuleKind.ESNext,
                    target: ts.ScriptTarget.ES2022,
                    experimentalDecorators: true,
                    emitDecoratorMetadata: true,
                    sourceMap: true,
                    inlineSources: true,
                },
            });
            return {
                code: result.outputText,
                map: result.sourceMapText ? JSON.parse(result.sourceMapText) : null,
            };
        },
    };
}
export default defineConfig({
    plugins: [tsDecoratorMetadataPlugin()],
    test: {
        environment: 'node',
        testTimeout: 20000,
        hookTimeout: 20000,
    },
});
//# sourceMappingURL=vitest.config.mjs.map