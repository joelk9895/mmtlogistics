import React, { useEffect, useState } from 'react';
import { Image as ExpoImage, type ImageProps } from 'expo-image';
import { api } from '@/services/api';

interface StorageImageProps extends Omit<ImageProps, 'source'> {
  uri: string;
}

export function StorageImage({ uri, cachePolicy = 'memory-disk', ...rest }: StorageImageProps) {
  const [resolvedUri, setResolvedUri] = useState<string>(uri);

  useEffect(() => {
    let isMounted = true;

    if (!uri.includes('/api/storage') && !uri.startsWith('/uploads/')) {
      setResolvedUri(uri);
      return () => {
        isMounted = false;
      };
    }

    api
      .resolveStorageUrl(uri)
      .then((signedUri) => {
        if (isMounted) {
          setResolvedUri(signedUri);
        }
      })
      .catch(() => {
        if (isMounted) {
          setResolvedUri(uri);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [uri]);

  return <ExpoImage source={{ uri: resolvedUri }} cachePolicy={cachePolicy} {...rest} />;
}
