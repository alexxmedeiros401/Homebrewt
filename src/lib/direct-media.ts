import { apiFetch } from './api';
import { mediaMatches, mediaTypes } from '../../shared/media';

function putPart(url: string, blob: Blob, onProgress: (bytes: number) => void) {
  return new Promise<{ etag: string; partNumber: number }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.responseType = 'json';
    xhr.timeout = 180000;
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.ontimeout = xhr.onerror = () => reject(new Error('Connection lost. Please retry your upload.'));
    xhr.onload = () => {
      if (xhr.status === 200 && xhr.response?.etag) resolve(xhr.response);
      else reject(new Error('Upload failed. Check the file type and try again.'));
    };
    xhr.send(blob);
  });
}

async function resize(source: HTMLImageElement | HTMLVideoElement, width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
}

async function preview(file: File) {
  const url = URL.createObjectURL(file);
  try {
    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(reject, 5000);
        video.onloadedmetadata = () => {
          video.currentTime = Math.min(0.5, video.duration / 2) || 0;
        };
        video.onseeked = () => {
          clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timer);
          reject();
        };
        video.src = url;
      });
      return await resize(video, video.videoWidth, video.videoHeight, 640);
    }
    if (file.type === 'image/gif' || file.type === 'image/webp' || file.size < 250000) return null;
    const image = new Image();
    image.src = url;
    await image.decode();
    return await resize(image, image.naturalWidth, image.naturalHeight, 2560);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function upload(blob: Blob, progress: (percent: number) => void) {
  const { partUrl, partBytes, name } = await apiFetch('/api/media-upload', {
    method: 'POST',
    body: JSON.stringify({ size: blob.size, type: blob.type }),
  });
  const parts = [];
  for (let offset = 0; offset < blob.size; offset += partBytes) {
    const part = blob.slice(offset, offset + partBytes, blob.type);
    const send = () =>
      putPart(partUrl + '&part=' + (parts.length + 1), part, (sent) =>
        progress(Math.floor(((offset + sent) / blob.size) * 100)),
      );
    parts.push(await send().catch(() => send()));
  }
  return apiFetch('/api/media-upload/' + name + '/finish', { method: 'POST', body: JSON.stringify({ parts }) });
}

export async function uploadDirect(file: File, progress: (percent: number) => void) {
  if (
    !mediaTypes.includes(file.type) ||
    !mediaMatches(new Uint8Array(await file.slice(0, 32).arrayBuffer()), file.type)
  ) {
    throw new Error('Unsupported file. Choose JPG, PNG, WebP, GIF, MP4, WebM or MOV.');
  }
  const video = file.type.startsWith('video/');
  const small = await preview(file).catch(() => null);
  const result = await upload(!video && small && small.size < file.size ? small : file, progress);
  if (video && small) {
    // A thumbnail is optional when a clip uses the last of the daily allowance.
    result.thumbnail_url = (await upload(small, () => {}).catch(() => null))?.url;
  }
  return { ...result, original_name: file.name };
}
