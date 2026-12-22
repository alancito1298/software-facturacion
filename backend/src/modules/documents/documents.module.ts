import { Module } from '@nestjs/common';
import { DocumentTemplatesModule } from '../document-templates/document-templates.module.js';
import { FiscalConfigModule } from '../fiscal-config/fiscal-config.module.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { DocumentPdfService } from './services/document-pdf.service.js';

@Module({
  imports: [FiscalConfigModule, DocumentTemplatesModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentPdfService],
  exports: [DocumentsService, DocumentPdfService],
})
export class DocumentsModule {}
