import React, { useRef, useState } from 'react';
import { Film, Image as ImageIcon, Layers, Link2, Plus, Trash2, Upload } from 'lucide-react';
import { uploadMediaFile } from '../lib/api';
import { uploadDirect } from '../lib/direct-media';
import { allowance } from '../../shared/media';
import { useAuth } from '../context/AuthContext';
import type { MediaType } from '../../shared/types';

export interface PendingMediaAttachment {
  media_type: MediaType;
  url: string;
  secondary_url?: string;
  thumbnail_url?: string;
  title: string;
  caption: string;
  mime_type?: string;
}

export function MediaUploader({
  items,
  onChange,
  onBusy,
}: {
  items: PendingMediaAttachment[];
  onChange: (next: PendingMediaAttachment[]) => void;
  onBusy: (busy:boolean)=>void;
}) {
  const { toast, user, site } = useAuth();
  const [progress,setProgress]=useState(0);
  const rules=user ? allowance(user) : null;
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState<'upload' | 'embed' | 'compare'>('upload');
  const [extUrl, setExtUrl] = useState('');
  const [extTitle, setExtTitle] = useState('');
  const [beforeUrl, setBeforeUrl] = useState('');
  const [afterUrl, setAfterUrl] = useState('');

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || uploading || !rules) return;
    if (items.length+files.length>rules.attachments) return toast('Up to '+rules.attachments+' attachments per post.','error');
    setUploading(true);
    onBusy(true);
    try {
      const added: PendingMediaAttachment[] = [];
      for (const file of Array.from(files)) {
        setProgress(0);
        const max=file.type.startsWith('video/')?rules.video:rules.image;
        if (site.direct_media && file.size>max*1048576) throw new Error('This file exceeds your '+max+' MB limit.');
        const res = site.direct_media ? await uploadDirect(file,setProgress) : await uploadMediaFile(file);
        added.push({
          media_type: res.media_type,
          url: res.url,
          thumbnail_url: res.thumbnail_url,
          title: res.original_name.replace(/\.[^.]+$/, ''),
          caption: '',
          mime_type: res.mime_type,
        });
        onChange([...items, ...added]);
      }
      toast(`Uploaded ${added.length} media file(s)!`, 'success');
    } catch (e: any) {
      toast(e.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
      onBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const addExternal = () => {
    if (rules && items.length>=rules.attachments) return toast('Attachment limit reached.','error');
    const clean = extUrl.trim();
    if (!clean) return;
    const isVideoEmbed = /(youtube\.com|youtu\.be|vimeo\.com|loom\.com)/i.test(clean);
    const isDirectVideo = /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(clean);
    onChange([
      ...items,
      {
        media_type: isVideoEmbed ? 'embed' : isDirectVideo ? 'video' : 'image',
        url: clean,
        title: extTitle.trim() || 'Linked Media',
        caption: '',
      },
    ]);
    setExtUrl('');
    setExtTitle('');
  };

  const addBeforeAfter = () => {
    if (rules && items.length>=rules.attachments) return toast('Attachment limit reached.','error');
    if (!beforeUrl.trim() || !afterUrl.trim()) return;
    onChange([
      ...items,
      {
        media_type: 'before_after',
        url: beforeUrl.trim(),
        secondary_url: afterUrl.trim(),
        title: extTitle.trim() || 'Before / After AI Pipeline Comparison',
        caption: 'Drag slider to compare iterations',
      },
    ]);
    setBeforeUrl('');
    setAfterUrl('');
    setExtTitle('');
  };

  return (
    <fieldset disabled={uploading} className="rounded-lg border border-[#2f3342] bg-[#13151c] p-3 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Film className="w-3.5 h-3.5 text-[#c2f538]" /> Attach Screenshots, Videos & Sliders ({items.length})
        </div>
        <div className="flex items-center gap-1 rounded-md bg-[#1c1f2a] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-2 py-1 rounded cursor-pointer ${mode === 'upload' ? 'bg-[#c2f538] text-[#141518]' : 'text-slate-300'}`}
          >
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setMode('embed')}
            className={`px-2 py-1 rounded cursor-pointer ${mode === 'embed' ? 'bg-[#c2f538] text-[#141518]' : 'text-slate-300'}`}
          >
            Video / Image URL
          </button>
          <button
            type="button"
            onClick={() => setMode('compare')}
            className={`px-2 py-1 rounded cursor-pointer ${mode === 'compare' ? 'bg-[#c2f538] text-[#141518]' : 'text-slate-300'}`}
          >
            Before/After Slider
          </button>
        </div>
      </div>

      {mode === 'upload' && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileRef.current?.click()}
          className="border-2 border-dashed border-[#34394b] hover:border-[#c2f538]/60 rounded-lg p-4 text-center cursor-pointer transition-colors bg-[#171922]/60"
        >
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Upload className="w-6 h-6 mx-auto text-[#c2f538] mb-1.5" />
          <div className="text-xs font-semibold text-slate-200">
            {uploading ? 'Uploading... '+progress+'%' : 'Drop screenshots or gameplay videos here, or click to browse'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            PNG, JPG, WebP, GIF, MP4, WebM and MOV
            {site.direct_media && rules && <p>{rules.attachments} files per post · {rules.image} MB per image · {rules.video} MB per video · {rules.daily} MB per 24 hours including thumbnails</p>}
          </div>
        </div>
      )}

      {mode === 'embed' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            value={extUrl}
            onChange={(e) => setExtUrl(e.target.value)}
            placeholder="YouTube, Vimeo, Loom, MP4, or Image URL..."
            className="sm:col-span-2 rounded-md border border-[#323647] bg-[#181a23] px-3 py-1.5 text-xs text-white focus:border-[#c2f538] focus:outline-none"
          />
          <div className="flex gap-1.5">
            <input
              value={extTitle}
              onChange={(e) => setExtTitle(e.target.value)}
              placeholder="Title (optional)"
              className="flex-1 min-w-0 rounded-md border border-[#323647] bg-[#181a23] px-2.5 py-1.5 text-xs text-white focus:border-[#c2f538] focus:outline-none"
            />
            <button
              type="button"
              onClick={addExternal}
              className="rounded-md bg-[#c2f538] px-3 py-1.5 text-xs font-bold text-[#141518] hover:bg-[#d2ff57] cursor-pointer shrink-0 inline-flex items-center gap-1"
            >
              <Link2 className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
      )}

      {mode === 'compare' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={beforeUrl}
            onChange={(e) => setBeforeUrl(e.target.value)}
            placeholder="Before Image URL (e.g. /uploads/...)"
            className="rounded-md border border-[#323647] bg-[#181a23] px-3 py-1.5 text-xs text-white focus:border-[#c2f538] focus:outline-none"
          />
          <input
            value={afterUrl}
            onChange={(e) => setAfterUrl(e.target.value)}
            placeholder="After Image URL (e.g. /uploads/...)"
            className="rounded-md border border-[#323647] bg-[#181a23] px-3 py-1.5 text-xs text-white focus:border-[#c2f538] focus:outline-none"
          />
          <input
            value={extTitle}
            onChange={(e) => setExtTitle(e.target.value)}
            placeholder="Comparison Title (e.g. Raw Mesh → AI PBR Pass)"
            className="rounded-md border border-[#323647] bg-[#181a23] px-3 py-1.5 text-xs text-white focus:border-[#c2f538] focus:outline-none"
          />
          <button
            type="button"
            onClick={addBeforeAfter}
            className="rounded-md bg-[#c2f538] px-3 py-1.5 text-xs font-bold text-[#141518] hover:bg-[#d2ff57] cursor-pointer inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Before / After Slider
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {items.map((m, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2.5 rounded-lg border border-[#2d3140] bg-[#191b24] p-2"
            >
              <div className="w-14 h-12 rounded overflow-hidden bg-black shrink-0 flex items-center justify-center">
                {m.media_type === 'video' || m.media_type === 'embed' ? (
                  <Film className="w-5 h-5 text-[#c2f538]" />
                ) : (
                  <img src={m.url} alt="" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  {m.media_type === 'before_after' ? (
                    <Layers className="w-3 h-3 text-[#c2f538]" />
                  ) : m.media_type === 'video' || m.media_type === 'embed' ? (
                    <Film className="w-3 h-3 text-[#c2f538]" />
                  ) : (
                    <ImageIcon className="w-3 h-3 text-slate-400" />
                  )}
                  <input
                    value={m.title}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx] = { ...copy[idx], title: e.target.value };
                      onChange(copy);
                    }}
                    placeholder="Title"
                    className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none border-b border-transparent focus:border-[#c2f538]"
                  />
                </div>
                <input
                  value={m.caption}
                  onChange={(e) => {
                    const copy = [...items];
                    copy[idx] = { ...copy[idx], caption: e.target.value };
                    onChange(copy);
                  }}
                  placeholder="Optional caption..."
                  className="w-full bg-transparent text-[11px] text-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                title="Remove attachment"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </fieldset>
  );
}
