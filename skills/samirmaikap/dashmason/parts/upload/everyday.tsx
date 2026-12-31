import type { CSSProperties } from 'react';
import { shareOf } from './data';
import type { UploadProps, Words } from './data';
import { Choose, Item, Message, UploadCard, useUpload } from './shared';
import type { Upload } from './shared';
import './everyday.css';

const signs = { in: 'M5 12.5l4.5 4.5L19 7.5', sending: 'M12 19V6M6.5 11.5L12 6l5.5 5.5', failed: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0' };

type EverydayProps = {
  props: UploadProps;
  look: string;
  tooBig?: Parameters<Words['fact']>[1];
  /** How large the share of a photo on its way is, and how wide its line can be. `width` is the card without its margins. */
  big: number;
  room?: (width: number) => number;
};

/** What Soft, Sheet and Two-tone share: the place to drop is above the photos, and has the button in it. */
export function EverydayUpload({ props, look, tooBig = 'isOver', big, room }: EverydayProps) {
  const upload = useUpload(props, props.max);
  const { photos, stateOf, words } = upload;
  // These three keep their wide margins in a narrow card
  const width = upload.width - (upload.isNarrow ? 16 : 0);
  const current = photos.find((photo) => stateOf(photo) === 'sending');

  return (
    <UploadCard {...props} upload={upload} look={`upload-everyday ${look}`} footer={<Message upload={upload} />}>
      <Zone upload={upload} />
      {photos.length > 0 && (
        <ul className="upload-list">
          {photos.map((photo) => {
            const state = stateOf(photo);
            const share = shareOf(photo);
            const progress = { 'data-known': share !== undefined, style: { '--sent': share } as CSSProperties, 'aria-hidden': true };
            return (
              <Item
                key={photo.id}
                upload={upload}
                photo={photo}
                look={photo === current ? 'upload-current' : ''}
                fact={words.fact(photo, tooBig)}
                big={state !== 'sending' ? 14 : photo === current ? big : Math.min(big, 24)}
                room={state === 'sending' ? room?.(width) : undefined}
                hasPicture={state !== 'failed'}
              >
                <span className="upload-sign" {...progress}>
                  <Icon path={signs[state]} />
                </span>
                {state === 'sending' && <span className="upload-bar" {...progress} />}
              </Item>
            );
          })}
        </ul>
      )}
    </UploadCard>
  );
}

/** Where you drop. A press on it opens the file window as well. */
function Zone({ upload }: { upload: Upload }) {
  const { id, photos, held, shut, words, labels } = upload;
  const [place, more] = words.place(photos, held);
  const [title, text] = shut ?? [held ? place.full : words.fill(labels.drop), more.full];
  return (
    <div className="upload-zone">
      <label className="upload-zone-words" htmlFor={`${id}-files`}>
        <b>{title}</b>
        <span>{text}</span>
      </label>
      <Choose upload={upload}>
        <span className="upload-zone-plus">
          <Icon path="M5 12h14M12 5v14" />
        </span>
      </Choose>
    </div>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg className="upload-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
