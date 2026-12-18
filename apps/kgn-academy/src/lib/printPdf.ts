import { toast } from 'sonner';

export interface PrintPdfOptions {
  filename?: string;
  silent?: boolean;
}

function sanitizePdfFilename(name?: string): string {
  const base = (name || 'kgn-academy-document')
    .replace(/\.csv$/i, '')
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'kgn-academy-document'}.pdf`;
}

function findPrintSource(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('.print-area') ||
    document.querySelector<HTMLElement>('main.print-main')
  );
}

async function waitForImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 3000);
        });
      }
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );
}

export async function savePdf(options: PrintPdfOptions = {}): Promise<boolean> {
  const source = findPrintSource();
  if (!source) {
    toast.error('Nothing printable found on this page.');
    return false;
  }

  const isA5 = source.classList.contains('a5-doc');
  const captureWidth = isA5 ? 620 : 980;
  const filename = sanitizePdfFilename(options.filename);

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-16000px';
  host.style.top = '0';
  host.style.width = `${captureWidth}px`;
  host.style.background = '#ffffff';
  host.style.color = '#10203a';
  host.style.padding = isA5 ? '18px' : '24px';
  host.style.boxSizing = 'border-box';
  host.style.zIndex = '-1';

  try {
    const clone = source.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.no-print').forEach((el) => el.remove());
    clone.querySelectorAll<HTMLElement>('.print-only').forEach((el) => {
      el.style.display = 'block';
    });

    clone.style.maxWidth = 'none';
    clone.style.width = '100%';
    clone.style.margin = '0';
    clone.style.padding = '0';
    clone.style.border = 'none';
    clone.style.borderRadius = '0';
    clone.style.boxShadow = 'none';
    clone.style.background = '#ffffff';

    clone.querySelectorAll<HTMLElement>('.overflow-x-auto, .overflow-auto, .overflow-hidden').forEach((el) => {
      el.style.overflow = 'visible';
    });

    // Clear box-shadows on cloned tree so html2canvas renders cleanly on white paper
    clone.querySelectorAll<HTMLElement>('*').forEach((el) => {
      el.style.boxShadow = 'none';
    });

    host.appendChild(clone);
    document.body.appendChild(host);

    if (document.fonts?.ready) {
      await document.fonts.ready.catch(() => {});
    }
    await waitForImages(host);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf'),
    ]);

    const canvas = await html2canvas(host, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      width: host.scrollWidth,
      height: host.scrollHeight,
      windowWidth: host.scrollWidth,
    });

    const format = isA5 ? 'a5' : 'a4';
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format,
      compress: true,
    });

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = isA5 ? 6 : 8;
    const contentW = pageW - margin * 2;
    const contentH = pageH - margin * 2;

    const totalImgH = (canvas.height * contentW) / canvas.width;

    if (totalImgH <= contentH + 0.5) {
      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      pdf.addImage(imgData, 'JPEG', margin, margin, contentW, totalImgH, undefined, 'FAST');
    } else {
      const pxPerPage = Math.max(1, Math.floor((contentH / contentW) * canvas.width));
      let offsetY = 0;
      let pageIndex = 0;

      while (offsetY < canvas.height) {
        const sliceH = Math.min(pxPerPage, canvas.height - offsetY);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceH;
        const ctx = pageCanvas.getContext('2d');
        if (!ctx) break;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(canvas, 0, offsetY, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

        const sliceMmH = (sliceH * contentW) / canvas.width;
        if (pageIndex > 0) pdf.addPage(format, 'portrait');
        pdf.addImage(
          pageCanvas.toDataURL('image/jpeg', 0.96),
          'JPEG',
          margin,
          margin,
          contentW,
          sliceMmH,
          undefined,
          'FAST'
        );

        offsetY += sliceH;
        pageIndex += 1;
      }
    }

    pdf.save(filename);
    if (!options.silent) {
      toast.success(`Saved ${filename}`);
    }
    return true;
  } catch (err) {
    console.error('PDF generation failed:', err);
    toast.error('Could not generate PDF. Please try again.');
    return false;
  } finally {
    host.remove();
  }
}

export async function printDocument(options: PrintPdfOptions = {}): Promise<void> {
  let dialogOpened = false;
  const onBeforePrint = () => {
    dialogOpened = true;
  };
  window.addEventListener('beforeprint', onBeforePrint, { once: true });

  try {
    window.print();
  } catch {
    dialogOpened = false;
  }

  await new Promise((r) => setTimeout(r, 300));
  window.removeEventListener('beforeprint', onBeforePrint);

  // Inside sandboxed preview iframes, browser blocks window.print() silently without firing beforeprint.
  if (!dialogOpened) {
    const ok = await savePdf({ ...options, silent: true });
    if (ok) {
      toast.info('Print dialog is blocked in preview — PDF downloaded so you can open and print it.');
    }
  }
}
