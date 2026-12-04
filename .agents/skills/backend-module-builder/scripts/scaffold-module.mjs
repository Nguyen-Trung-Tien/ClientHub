#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const rawName = process.argv[2];
if (!rawName || !/^[a-z][a-z0-9-]+$/.test(rawName)) {
  console.error('Usage: node scaffold-module.mjs <kebab-case-module-name>');
  process.exit(1);
}

const pascal = rawName
  .split('-')
  .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
  .join('');

const targetDir = path.resolve(process.cwd(), 'backend', 'src', 'modules', rawName);
if (fs.existsSync(targetDir)) {
  console.error(`Module directory already exists: ${targetDir}`);
  process.exit(1);
}

fs.mkdirSync(path.join(targetDir, 'dto'), { recursive: true });

fs.writeFileSync(
  path.join(targetDir, `${rawName}.module.ts`),
  `import { Module } from '@nestjs/common';\nimport { ${pascal}Controller } from './${rawName}.controller';\nimport { ${pascal}Service } from './${rawName}.service';\n\n@Module({\n  controllers: [${pascal}Controller],\n  providers: [${pascal}Service],\n  exports: [${pascal}Service],\n})\nexport class ${pascal}Module {}\n`,
);

fs.writeFileSync(
  path.join(targetDir, `${rawName}.controller.ts`),
  `import { Controller, UseGuards } from '@nestjs/common';\nimport { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';\nimport { RolesGuard } from '../../common/guards/roles.guard';\nimport { ${pascal}Service } from './${rawName}.service';\n\n@Controller('api/v1/${rawName}')\n@UseGuards(JwtAuthGuard, RolesGuard)\nexport class ${pascal}Controller {\n  constructor(private readonly service: ${pascal}Service) {}\n}\n`,
);

fs.writeFileSync(
  path.join(targetDir, `${rawName}.service.ts`),
  `import { Inject, Injectable } from '@nestjs/common';\nimport { DRIZZLE, type DrizzleDb } from '../../database/database.module';\n\n@Injectable()\nexport class ${pascal}Service {\n  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}\n}\n`,
);

console.log(`Scaffolded NestJS module "${rawName}" at ${targetDir}`);
