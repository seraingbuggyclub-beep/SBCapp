'use client';

import React, { useRef, useState } from 'react';
import { z } from 'zod';
import { Upload, Loader2, X } from 'lucide-react';
import { uploadBarItemImage } from '../actions';
import { barItemImageUrlSchema } from '../utils/beverage-branding';
import BarItemVisual from './BarItemVisual';

const clientFileSchema = z.object({
  size: z
    .number()
    .positive('Fichier vide.')
    .max(2 * 1024 * 1024, 'Image trop lourde (maximum 2 Mo).'),
  type: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'], {
    message: 'Format accepté : JPG, PNG, WebP ou SVG.',
  }),
});

interface BarImageUploaderProps {
  itemName: string;
  imageUrl: string | null | undefined;
  onChange: (url: string) => void;
}

export default function BarImageUploader({
  itemName,
  imageUrl,
  onChange,
}: BarImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    const parsed = clientFileSchema.safeParse({ size: file.size, type: file.type });
    if (!parsed.success) {
      setUploadError(parsed.error.issues[0]?.message || 'Fichier invalide.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await uploadBarItemImage(formData);
      if (res.error || !res.url) {
        setUploadError(res.error || "Échec de l'upload.");
      } else {
        onChange(res.url);
      }
    } finally {
      setUploading(false);
    }
  };

  const urlInvalid =
    Boolean(imageUrl && imageUrl.trim()) &&
    !barItemImageUrlSchema.safeParse(imageUrl).success;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-foreground/70 block">Visuel / Logo (optionnel) :</label>
        <div className="flex items-center gap-1.5">
          {imageUrl && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="px-2 py-1 rounded bg-surface border border-[#353535] text-[10px] text-foreground/60 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              title="Revenir au visuel SVG automatique"
            >
              <X className="w-3 h-3" />
              Reset
            </button>
          )}
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded bg-primary/15 hover:bg-primary/25 border border-primary/40 text-primary text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{uploading ? 'Envoi...' : 'Uploader une image'}</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/svg+xml"
        onChange={handleFileChange}
        className="hidden"
      />

      <input
        type="url"
        value={imageUrl || ''}
        onChange={(e) => {
          setUploadError(null);
          onChange(e.target.value);
        }}
        placeholder="https://... (laisser vide pour visuel SVG automatique)"
        className="w-full bg-surface border border-[#353535] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary text-xs"
      />

      {uploadError && (
        <p className="text-[10px] text-secondary font-mono">{uploadError}</p>
      )}
      {urlInvalid && (
        <p className="text-[10px] text-secondary font-mono">
          L&apos;URL doit commencer par http:// ou https://
        </p>
      )}

      <div className="pt-1">
        <span className="text-[10px] text-foreground/40 block mb-1">Aperçu carte :</span>
        <div className="max-w-44">
          <BarItemVisual name={itemName || 'Article'} imageUrl={imageUrl} />
        </div>
      </div>
    </div>
  );
}
