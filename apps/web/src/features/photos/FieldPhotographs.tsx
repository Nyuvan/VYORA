import React from 'react';
import type { ApiPhotograph } from '../../data/apiClient';
import { L, formatDateTime, useLanguage } from '../../i18n';

interface FieldPhotographsProps {
  photographs: ApiPhotograph[];
  resolveUrl: (url: string | null | undefined) => string | null;
  onRefresh?: () => void;
}

export const FieldPhotographs: React.FC<FieldPhotographsProps> = ({ photographs, resolveUrl, onRefresh }) => {
  const { language } = useLanguage();
  if (photographs.length === 0) return null;
  return (
    <section className="vyora-card vyora-photo-gallery" aria-labelledby="vyora-photos-heading">
      <div className="vyora-panel-header">
        <div>
          <h2 id="vyora-photos-heading" className="vyora-heading-sm">
            {L(language, 'Field photographs', 'खेत की फ़ोटो')}
          </h2>
          <p className="vyora-muted-text">
            {L(
              language,
              'Stored privately in VYORA Storage. Access links are short-lived signed URLs. Photographs are visual records only — not analyzed by AI and never proof of underground conditions.',
              'VYORA Storage में निजी रूप से संग्रहीत। पहुँच लिंक थोड़ी देर के हस्ताक्षरित URL हैं। फ़ोटो केवल दृश्य रिकॉर्ड हैं — AI द्वारा विश्लेषित नहीं और ज़मीन के नीचे की स्थिति का प्रमाण नहीं।',
            )}
          </p>
        </div>
        {onRefresh && (
          <button type="button" className="vyora-btn vyora-btn-ghost" onClick={onRefresh}>
            {L(language, 'Refresh photo links', 'फ़ोटो लिंक रीफ़्रेश करें')}
          </button>
        )}
      </div>
      <ul className="vyora-photo-list vyora-photo-gallery-list">
        {photographs.map((photo) => {
          const resolved = resolveUrl(photo.url);
          return (
            <li key={photo.id} className="vyora-photo-gallery-item">
              {resolved ? (
                <img
                  src={resolved}
                  alt={L(language, `Field photograph: ${photo.fileName}`, `खेत की फ़ोटो: ${photo.fileName}`)}
                  className="vyora-photo-gallery-image"
                  loading="lazy"
                />
              ) : (
                <p className="vyora-alert vyora-alert-warn" role="status">
                  {L(language, 'Photo preview unavailable. Refresh photo links.', 'फ़ोटो पूर्वावलोकन उपलब्ध नहीं। फ़ोटो लिंक रीफ़्रेश करें।')}
                </p>
              )}
              <strong>{photo.fileName}</strong>
              <p className="vyora-muted-text">
                {photo.mimeType} · {(photo.sizeBytes / 1024).toFixed(0)} KB ·{' '}
                {formatDateTime(photo.capturedAt, language)}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
