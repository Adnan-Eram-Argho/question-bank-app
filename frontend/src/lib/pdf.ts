import { cdnImage } from './imageUrl';

export interface JpegPage { bytes: Uint8Array; width: number; height: number }

/** Minimal PDF writer: one JPEG per A4 page. Avoids adding a large PDF library to the app. */
export const buildPdf = (pages: JpegPage[]): Blob => {
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    const offsets: number[] = [];
    let length = 0;
    const push = (data: string | Uint8Array) => {
        const bytes = typeof data === 'string' ? encoder.encode(data) : data;
        parts.push(bytes);
        length += bytes.length;
    };
    const object = (id: number, write: () => void) => {
        offsets[id] = length;
        push(`${id} 0 obj\n`);
        write();
        push('\nendobj\n');
    };

    push('%PDF-1.4\n');
    object(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    object(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
    pages.forEach((page, i) => {
        const id = 3 + i * 3;
        const landscape = page.width > page.height;
        const [pageW, pageH] = landscape ? [842, 595] : [595, 842];
        const scale = Math.min((pageW - 40) / page.width, (pageH - 40) / page.height);
        const [w, h] = [page.width * scale, page.height * scale];
        const content = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((pageW - w) / 2).toFixed(2)} ${((pageH - h) / 2).toFixed(2)} cm /Im0 Do Q`;
        object(id, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`));
        object(id + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
        object(id + 2, () => {
            push(`<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`);
            push(page.bytes);
            push('\nendstream');
        });
    });
    const xref = length;
    const count = 3 + pages.length * 3;
    push(`xref\n0 ${count}\n0000000000 65535 f \n`);
    for (let id = 1; id < count; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts as BlobPart[], { type: 'application/pdf' });
};

const loadImageBlob = async (url: string): Promise<Blob> => {
    for (const candidate of new Set([cdnImage(url, 'full'), url])) {
        try {
            const response = await fetch(candidate);
            const blob = await response.blob();
            if (response.ok && blob.type.startsWith('image/')) return blob;
        } catch { /* try the original */ }
    }
    throw new Error('An image could not be downloaded.');
};

const toJpeg = async (url: string): Promise<JpegPage> => {
    const bitmap = await createImageBitmap(await loadImageBlob(url));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('PDF is not supported in this browser.');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
    if (!jpeg) throw new Error('PDF could not be created.');
    return { bytes: new Uint8Array(await jpeg.arrayBuffer()), width: canvas.width, height: canvas.height };
};

export const downloadQuestionsPdf = async (imageUrls: string[], fileName: string): Promise<void> => {
    const pages: JpegPage[] = [];
    for (const url of imageUrls) pages.push(await toJpeg(url)); // one at a time: phones have little memory
    const link = document.createElement('a');
    link.href = URL.createObjectURL(buildPdf(pages));
    link.download = `${fileName.replace(/[^\w-]+/g, '-')}.pdf`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};
