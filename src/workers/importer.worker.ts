import { expose } from "comlink";
import { installImportErrorTransfer } from "./import-error-transfer.ts";
import { createImporterJobs } from "./run-importer.ts";

installImportErrorTransfer();
expose(createImporterJobs());
