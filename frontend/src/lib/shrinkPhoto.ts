/** Scales a phone photo down before upload: less mobile data, and it stays below the 5 MB limit. */
export const shrinkPhoto = async (file: File, maxEdge = 2000): Promise<Blob> => {
    const bitmap = await createImageBitmap(file); // applies the photo's own rotation
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read this photo.'))), 'image/jpeg', 0.85);
    });
};
