'use client';

import {
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  Laptop,
  Plus,
  Smartphone,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { signInPath } from '@/domain/auth/next-path';
import { MAX_HOME_PHOTOS } from '@/domain/lettings/photos';
import { tourLink } from '@/domain/lettings/more-facts';
import { tourError, videoTour } from '@/domain/lettings/video-tour';
import { Button } from '@/ui/Button';
import { PhotoUploader, type GalleryPicker, type UploadedPhoto } from '@/ui/PhotoUploader';
import { Menu, MenuItem } from '@/ui/Menu';
import { Sheet } from '@/ui/Sheet';
import {
  uploadPhotoAction,
  startPhotoUploadAction,
  finishPhotoUploadAction,
  reorderPhotosAction,
  removePhotoAction,
} from '../../_flow/actions';
import { draftPhotos } from './actions';
import s from './media.module.css';

export function VideoTour({
  value,
  change,
  submitted,
}: {
  value: string;
  change: (url: string) => void;
  submitted: boolean;
}) {
  const [touched, touch] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const tour = tourLink({ tourUrl: videoTour(value) });
  const invalid = !!value.trim() && !tour && (submitted || touched);
  return (
    <div className={s.tour}>
      <label htmlFor="video-tour">
        Video tour <span>(optional)</span>
      </label>
      <div className={s.url}>
        <Video size={20} aria-hidden="true" />
        <input
          id="video-tour"
          type="url"
          ref={input}
          value={value}
          maxLength={2048}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Paste a YouTube or Vimeo link"
          onBlur={() => touch(true)}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'invalid-tour' : undefined}
          onChange={(event) => {
            touch(false);
            change(event.target.value);
          }}
        />
        {value && (
          <button
            aria-label="Clear video tour"
            onClick={() => {
              change('');
              input.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>
      {invalid && (
        <span id="invalid-tour" role="alert" className={s.problem}>
          {tourError}
        </span>
      )}
      {tour && (
        <a className={s.previewLink} href={tour.href} target="_blank" rel="noopener noreferrer">
          Preview on {tour.host}
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      )}
    </div>
  );
}

// Limit peak memory on phones when a full camera roll selection is being previewed.
let thumbnailQueue = Promise.resolve();

function Thumbnail({ file, index }: { file: File; index: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = canvas.current!;
    let active = true;
    async function draw() {
      if (!active || typeof createImageBitmap !== 'function') return;
      const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
      try {
        if (!active) return;
        const scale = Math.min(1, 520 / Math.max(image.width, image.height));
        target.width = Math.max(1, Math.round(image.width * scale));
        target.height = Math.max(1, Math.round(image.height * scale));
        const context = target.getContext('2d');
        if (!context) return;
        context.drawImage(image, 0, 0, target.width, target.height);
        target.hidden = false;
      } finally {
        image.close();
      }
    }
    // A mobile format that cannot be decoded here can still be uploaded.
    thumbnailQueue = thumbnailQueue.then(draw).catch(() => {});
    return () => {
      active = false;
    };
  }, [file]);
  return (
    <>
      <span>{file.name}</span>
      <canvas ref={canvas} hidden role="img" aria-label={'Selected photo ' + (index + 1)} />
    </>
  );
}

function PhoneTransfer({
  id,
  receive,
  close,
}: {
  id: string;
  receive: GalleryPicker['receive'];
  close: () => void;
}) {
  const [count, setCount] = useState<number>();
  const [error, setError] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const href = window.location.origin + signInPath('/lettings/new/photos/' + id);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const items = await draftPhotos(id);
        if (!active) return;
        receive(items);
        setCount(items.length);
        setError(false);
        if (finishing) {
          close();
          return;
        }
      } catch {
        if (active) {
          setError(true);
          setFinishing(false);
        }
      }
      if (active) timer = setTimeout(refresh, 3000);
    }
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, receive, finishing, close]);
  return (
    <Sheet
      open
      onClose={close}
      title="Add from phone"
      footer={
        <Button variant="primary" fullWidth disabled={finishing} onClick={() => setFinishing(true)}>
          Done
        </Button>
      }
    >
      <div className={s.transfer}>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open this draft’s photos in a new tab"
        >
          <QRCodeSVG
            value={href}
            size={208}
            marginSize={4}
            title="Open this draft’s photos on your phone"
          />
        </a>
        <p>
          Scan with your phone’s camera and sign in to the same Gaff account. Keep this window open
          until your photos appear here.
        </p>
        <span role="status">
          {error
            ? 'Couldn’t refresh your photos. Retrying…'
            : count === undefined
              ? 'Checking photos…'
              : count === 0
                ? 'Waiting for photos…'
                : count === 1
                  ? '1 photo in your draft'
                  : count + ' photos in your draft'}
        </span>
      </div>
    </Sheet>
  );
}

function AddPhotos({
  tile = false,
  busy,
  mobile,
  browse,
  transfer,
}: {
  tile?: boolean;
  busy: boolean;
  mobile: boolean;
  browse: () => void;
  transfer: () => void;
}) {
  const icon = <Plus size={tile ? 32 : 22} strokeWidth={1.6} aria-hidden="true" />;
  const content = tile ? <>{icon}Add more</> : icon;
  const label = tile ? 'Add more' : 'Add photos';
  return (
    <div className={tile ? s.addTile : s.addIcon} inert={busy}>
      {!mobile && (
        <div className={s.desktop}>
          <Menu label={label} trigger={content}>
            <MenuItem icon={Laptop} onSelect={browse}>
              Add from computer
            </MenuItem>
            <MenuItem icon={Smartphone} onSelect={transfer}>
              Add from phone
            </MenuItem>
          </Menu>
        </div>
      )}
      <button
        type="button"
        className={mobile ? undefined : s.handset}
        aria-label={label}
        onClick={browse}
      >
        {content}
      </button>
    </div>
  );
}

function Picker({
  heading,
  renderGrid,
  room,
  busy,
  add,
  receive,
  id,
  count,
  mobile,
}: { heading?: ReactNode; id: string; count: number; mobile: boolean } & GalleryPicker) {
  const [selected, setSelected] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [phone, setPhone] = useState(false);
  const [problem, setProblem] = useState('');
  const closePhone = useCallback(() => setPhone(false), []);
  const input = useRef<HTMLInputElement>(null);
  function cancel() {
    setSelected([]);
    setProblem('');
  }
  function choose(files: File[]) {
    if (busy || !files.length) return;
    const valid = files.filter(
      (file) => file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name),
    );
    const remaining = room - selected.length;
    const items = valid.slice(0, remaining);
    setSelected([...selected, ...items]);
    setProblem(
      valid.length > remaining
        ? 'You can add up to ' +
            MAX_HOME_PHOTOS +
            ' photos. Only the first ' +
            remaining +
            ' were added to this selection.'
        : valid.length !== files.length
          ? 'Only photos can be uploaded. Use a link for a video tour.'
          : '',
    );
  }
  const drop = {
    onDragOver: (event: DragEvent) => {
      if (event.dataTransfer.types.includes('Files')) {
        event.preventDefault();
        setOver(true);
      }
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      choose(Array.from(event.dataTransfer.files));
    },
  };
  const browse = () => input.current?.click();
  const full = room <= 0;
  const canAdd = count > 0 && !full;
  const source = { busy, mobile, browse, transfer: () => setPhone(true) };
  const fileInput = (
    <input
      ref={input}
      type="file"
      multiple
      hidden
      aria-label="Choose photos"
      accept="image/*,.heic,.heif"
      onChange={(event) => {
        choose(Array.from(event.currentTarget.files ?? []));
        event.currentTarget.value = '';
      }}
    />
  );
  return (
    <>
      {!selected.length && fileInput}
      {heading && (
        <div className={s.heading}>
          {heading}
          {canAdd && <AddPhotos {...source} />}
        </div>
      )}
      {!count && !busy && (
        <div className={s.drop} data-over={over} {...drop}>
          <div className={s.art} aria-hidden="true">
            <Camera size={36} strokeWidth={1.6} />
          </div>
          <div className={s.actions}>
            <Button variant="primary" onClick={browse}>
              {mobile ? (
                'Choose photos'
              ) : (
                <>
                  <span className={s.desktop}>Add from computer</span>
                  <span className={s.handset}>Choose photos</span>
                </>
              )}
            </Button>
            {!mobile && (
              <div className={s.desktop}>
                <Button fullWidth onClick={source.transfer}>
                  <Smartphone size={17} aria-hidden="true" /> Add from phone
                </Button>
              </div>
            )}
          </div>
          {!mobile && <span className={s.desktop}>or drag and drop photos here</span>}
        </div>
      )}
      {busy && (
        <span className="visually-hidden" role="status">
          Saving photos…
        </span>
      )}
      {full && !busy && <span role="status">Photo limit reached</span>}
      {renderGrid(
        canAdd && (
          <div data-over={over} {...drop}>
            <AddPhotos tile {...source} />
          </div>
        ),
      )}
      {!selected.length && problem && (
        <span className={s.problem} role="alert">
          {problem}
        </span>
      )}
      {phone && <PhoneTransfer id={id} close={closePhone} receive={receive} />}
      {selected.length > 0 && (
        <Sheet
          open
          wide
          onClose={cancel}
          title="Upload photos"
          description={
            selected.length === 1 ? '1 photo selected' : selected.length + ' photos selected'
          }
          footer={
            <>
              <Button
                variant="primary"
                onClick={() => {
                  void add(selected);
                  cancel();
                }}
              >
                Upload
              </Button>
              <Button variant="quiet" onClick={cancel}>
                Cancel
              </Button>
            </>
          }
        >
          {fileInput}
          {problem && (
            <span className={s.problem} role="alert">
              {problem}
            </span>
          )}
          <div className={s.selection} data-over={over} {...drop}>
            {selected.map((file, index) => (
              <div className={s.preview} key={index + '-' + file.name}>
                <Thumbnail file={file} index={index} />
                <button
                  aria-label={'Remove selected photo ' + (index + 1)}
                  onClick={() => {
                    setProblem('');
                    setSelected(selected.filter((_, i) => i !== index));
                  }}
                >
                  <Trash2 size={19} />
                </button>
              </div>
            ))}
            {room > selected.length && (
              <button className={s.more} onClick={browse}>
                <ImagePlus size={26} aria-hidden="true" />
                Add more
              </button>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}

export function Media({
  heading,
  id,
  direct,
  photos,
  onPhotos,
  mobile = false,
}: {
  heading?: ReactNode;
  id: string;
  direct: boolean;
  photos: UploadedPhoto[];
  onPhotos: (photos: UploadedPhoto[], busy: boolean) => void;
  mobile?: boolean;
}) {
  return (
    <PhotoUploader
      photos={photos}
      max={MAX_HOME_PHOTOS}
      upload={uploadPhotoAction.bind(null, id)}
      direct={
        direct
          ? {
              start: startPhotoUploadAction.bind(null, id),
              finish: finishPhotoUploadAction.bind(null, id),
            }
          : undefined
      }
      remove={removePhotoAction.bind(null, id)}
      reorder={reorderPhotosAction.bind(null, id)}
      onPhotos={onPhotos}
      galleryPicker={(options) => (
        <Picker {...options} heading={heading} count={photos.length} id={id} mobile={mobile} />
      )}
    />
  );
}

export function PhonePhotos({
  id,
  direct,
  initial,
}: {
  id: string;
  direct: boolean;
  initial: UploadedPhoto[];
}) {
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Media
        mobile
        id={id}
        photos={photos}
        direct={direct}
        onPhotos={(items, saving) => {
          setPhotos(items);
          setBusy(saving);
        }}
      />
      {!busy && photos.length > 0 && (
        <p className={s.saved} role="status">
          <Check size={18} /> Saved to your draft. You can return to your computer.
        </p>
      )}
    </>
  );
}
