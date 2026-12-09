// pdf.js in the settings page. Loaded only when the user picks a PDF (it is
// about 1.7 MB with its worker), and run in a worker so the page stays usable.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { pdfText, type PdfText } from '@/core/pdf';

export const MAX_PDF_BYTES = 10 * 1024 * 1024;

export async function readPdf(file: File): Promise<PdfText> {
  if (file.size > MAX_PDF_BYTES) throw new Error('the file is larger than 10 MB');
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  // The worker is a file of the extension: extension pages may only run their own scripts.
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // Nothing fetched and no fonts installed: reading text needs neither.
    disableFontFace: true,
    useWorkerFetch: false,
    verbosity: 0, // errors only: a broken file is reported in the page, not the console
  });
  try {
    return await pdfText(await task.promise);
  } finally {
    await task.destroy();
  }
}
