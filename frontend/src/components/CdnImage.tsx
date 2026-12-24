import { useState } from 'react';
import type { ImgHTMLAttributes } from 'react';
import { cdnImage } from '../lib/imageUrl';
import type { ImageSize } from '../lib/imageUrl';

interface CdnImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> {
    src: string;
    alt: string;
    size: ImageSize;
}

/** Image from the CDN. If the CDN fails (for example its free quota is used up), shows the original. */
const CdnImage = ({ src, alt, size, ...rest }: CdnImageProps) => {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const url = failedSrc === src ? src : cdnImage(src, size);
    return <img {...rest} src={url} alt={alt} onError={() => setFailedSrc(src)} />;
};

export default CdnImage;
