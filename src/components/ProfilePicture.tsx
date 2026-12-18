import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { AVATAR_SIZE } from '../../shared/avatar';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { UserAvatar } from './UserBadge';

async function crop(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG or WebP image up to 10 MB.');
  }
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d')!;
    const { naturalWidth: w, naturalHeight: h } = image;
    const side = Math.min(w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const rgba = ctx.getImageData(0, 0, AVATAR_SIZE, AVATAR_SIZE).data;
    let binary = '';
    for (let i = 0; i < rgba.length; i += 4096) binary += String.fromCharCode(...rgba.subarray(i, i + 4096));
    return { preview: canvas.toDataURL(), pixels: btoa(binary) };
  } catch {
    throw new Error('This image could not be opened. Try another picture.');
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

export function ProfilePicture() {
  const { user, refreshMe, toast } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof crop>> | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user) return null;

  async function choose(file: File) {
    setBusy(true);
    setError('');
    try { setDraft(await crop(file)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/auth/avatar', { method: 'PATCH', body: JSON.stringify({ pixels: draft?.pixels ?? null }) });
      await refreshMe();
      setDraft(undefined);
      toast(draft ? 'Profile picture saved.' : 'Profile picture removed.', 'success');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const url = draft === undefined ? user.avatar_url : draft?.preview;
  return (
    <fieldset disabled={busy} className="flex items-center gap-4 min-w-0 border-b border-white/10 pb-4">
      <UserAvatar username={user.username} role={user.role} size="xl" url={url} />
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-white">Profile picture</h2>
        <p className="text-xs text-slate-400">JPG, PNG or WebP up to 10 MB. Cropped to the center.</p>
        <input hidden type="file" ref={input} aria-label="Profile picture file" accept="image/jpeg,image/png,image/webp"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void choose(file);
          }} />
        <div className="flex flex-wrap items-center gap-x-4 text-xs font-bold">
          {draft === undefined ? <>
            <button type="button" onClick={() => input.current?.click()} className="inline-flex gap-2 items-center py-3 text-[#c2f538]">
              <Camera size={16} /> {url ? 'Change picture' : 'Choose picture'}
            </button>
            {url && <button type="button" className="py-3 text-slate-300" onClick={() => { setError(''); setDraft(null); }}>Remove</button>}
          </> : <>
            <button type="button" className="rounded-lg bg-[#c2f538] text-black px-3 py-2.5" onClick={save}>
              {busy ? 'Saving...' : draft ? 'Save picture' : 'Confirm removal'}
            </button>
            <button type="button" className="py-3 text-slate-300" onClick={() => { setError(''); setDraft(undefined); }}>Cancel</button>
          </>}
        </div>
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      </div>
    </fieldset>
  );
}
