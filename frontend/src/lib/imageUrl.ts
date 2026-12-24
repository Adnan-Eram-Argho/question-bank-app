/**
 * Question images are served through Vercel's image CDN instead of straight from Supabase.
 * Supabase then sends each image about once per size per month, not once per visitor, which keeps
 * us inside the free 5 GB egress. Allowed widths and qualities must match `images` in vercel.json.
 */
export type ImageSize = 'thumb' | 'full';

export const cdnImage = (url: string, size: ImageSize): string => {
    // The endpoint only exists on Vercel. Everything outside our storage is left untouched.
    if (!import.meta.env.PROD || !url.includes('.supabase.co/storage/v1/object/public/')) return url;
    const params = size === 'thumb' ? 'w=640&q=60' : 'w=1600&q=75';
    return `/_vercel/image?url=${encodeURIComponent(url)}&${params}`;
};
