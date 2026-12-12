import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { createObservation } from '../services/observationService';
import { ALLOWED_TYPES, MAX_UPLOAD_BYTES, uploadPhoto } from '../services/uploadService';
import { fieldErrorsFrom } from '../utils/forms';
import { todayISO } from '../utils/format';
import FormField from '../components/FormField';
import Alert from '../components/Alert';

const MAX_PHOTOS = 5;
// If any of these come back, the uploaded files can no longer be attached: they have to be uploaded again.
const STALE_UPLOAD_CODES = ['UPLOAD_EXPIRED', 'UPLOAD_NOT_FOUND', 'UPLOAD_ALREADY_USED', 'UPLOAD_MODIFIED', 'UPLOAD_NOT_COMPLETED', 'UPLOAD_REJECTED'];
const EMPTY = { title: '', description: '', location: '', observationDate: '' };

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function validate(values, files) {
  const e = {};
  const title = values.title.trim();
  if (title.length < 3) e.title = 'Give your sighting a title of at least 3 characters';
  else if (title.length > 150) e.title = 'The title must be at most 150 characters';
  const description = values.description.trim();
  if (description.length < 10) e.description = 'Describe what you saw in at least 10 characters';
  else if (description.length > 2000) e.description = 'The description must be at most 2000 characters';
  const location = values.location.trim();
  if (location.length < 2) e.location = 'Tell us where you saw it';
  else if (location.length > 200) e.location = 'The location must be at most 200 characters';
  if (!values.observationDate) e.observationDate = 'Choose the date of the sighting';
  else if (values.observationDate > todayISO()) e.observationDate = 'The date cannot be in the future';
  else if (values.observationDate < '1900-01-01') e.observationDate = 'Choose a date after 1900';
  if (files.length === 0) e.photos = 'Add at least one photograph';
  return e;
}

export default function SubmitObservationPage() {
  useDocumentTitle('Report a sighting');
  const [values, setValues] = useState(EMPTY);
  const [files, setFiles] = useState([]); // { id, file, preview, status: ready|uploading|uploaded|error, progress, uploadId, error }
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const previews = useRef(new Set());
  const nextId = useRef(1);
  const formRef = useRef(null);

  // Object URLs for local thumbnails hold memory until revoked.
  useEffect(() => {
    const urls = previews.current;
    return () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); };
  }, []);

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));
  const patchFile = (id, patch) => setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  const addFiles = (e) => {
    const picked = [...e.target.files];
    e.target.value = ''; // lets the same file be chosen again after removing it
    const problems = [];
    const accepted = [];
    for (const file of picked) {
      if (!ALLOWED_TYPES.includes(file.type)) problems.push(`${file.name}: only JPEG, PNG or WebP photographs are accepted.`);
      else if (file.size === 0) problems.push(`${file.name}: the file is empty.`);
      else if (file.size > MAX_UPLOAD_BYTES) problems.push(`${file.name}: ${mb(file.size)} is over the ${mb(MAX_UPLOAD_BYTES)} limit.`);
      else accepted.push(file);
    }
    const room = MAX_PHOTOS - files.length;
    if (accepted.length > room) problems.push(`You can add up to ${MAX_PHOTOS} photographs.`);
    const added = accepted.slice(0, Math.max(room, 0)).map((file) => {
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      return { id: nextId.current++, file, preview, status: 'ready', progress: 0, uploadId: null, error: '' };
    });
    setFiles((fs) => [...fs, ...added]);
    setErrors((er) => ({ ...er, photos: problems.join(' ') || undefined }));
  };

  const removeFile = (id) => {
    const target = files.find((f) => f.id === id);
    if (target) { URL.revokeObjectURL(target.preview); previews.current.delete(target.preview); }
    setFiles((fs) => fs.filter((f) => f.id !== id));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return; // no duplicate submissions
    const found = validate(values, files);
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) {
      formRef.current?.querySelector('[aria-invalid="true"], .field--invalid .field__control')?.focus();
      return;
    }
    setBusy(true);
    try {
      const uploadIds = [];
      for (const item of files) {
        if (item.status === 'uploaded') { uploadIds.push(item.uploadId); continue; } // already verified on an earlier attempt
        patchFile(item.id, { status: 'uploading', progress: 0, error: '' });
        try {
          const uploadId = await uploadPhoto(item.file, { onProgress: (p) => patchFile(item.id, { progress: p }) });
          patchFile(item.id, { status: 'uploaded', progress: 100, uploadId });
          uploadIds.push(uploadId);
        } catch (err) {
          patchFile(item.id, { status: 'error', error: err.message });
          throw Object.assign(new Error(`“${item.file.name}” could not be uploaded.`), { handled: true });
        }
      }
      const observation = await createObservation({
        title: values.title.trim(),
        description: values.description.trim(),
        location: values.location.trim(),
        observationDate: values.observationDate,
        uploadIds,
      });
      setCreated(observation);
    } catch (err) {
      if (err.handled) {
        setFormError(`${err.message} Check the photograph below and press “Submit sighting” to try again.`);
      } else {
        const fields = fieldErrorsFrom(err);
        if (fields.uploadIds) { fields.photos = fields.uploadIds; delete fields.uploadIds; }
        setErrors(fields);
        if (STALE_UPLOAD_CODES.includes(err.code)) {
          setFiles((fs) => fs.map((f) => ({ ...f, status: 'ready', progress: 0, uploadId: null })));
          setFormError('Your photographs need to be uploaded again. Press “Submit sighting” to retry.');
        } else {
          setFormError(Object.keys(fields).length ? 'Please fix the highlighted fields.' : err.message);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="container page page--narrow">
        <div className="auth-card" role="status">
          <h1>Thank you!</h1>
          <Alert variant="success">
            Your sighting “{created.title}” was submitted. It is <strong>pending review</strong>: an administrator will look at it soon, and until then only you can see it.
          </Alert>
          <p className="state__actions">
            <Link to="/observations?view=mine" className="btn btn--primary">See my submissions</Link>
            <button type="button" className="btn btn--ghost" onClick={() => { setCreated(null); setValues(EMPTY); setFiles([]); setErrors({}); }}>Report another</button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container page page--narrow">
      <header className="page__head">
        <h1>Report a sighting</h1>
        <p className="page__lead">Tell us about an animal you saw. Your photographs stay private; an administrator reviews every sighting before it is listed.</p>
      </header>
      {formError && <Alert variant="error">{formError}</Alert>}
      <form ref={formRef} onSubmit={onSubmit} noValidate className="form form--card" aria-busy={busy}>
        <FormField label="Title" name="title" value={values.title} onChange={set('title')} error={errors.title} maxLength={150} disabled={busy} />
        <FormField label="What did you see?" as="textarea" rows={5} name="description" value={values.description} onChange={set('description')} error={errors.description} maxLength={2000} disabled={busy} hint="Behaviour, numbers, surroundings: anything useful." />
        <FormField label="Location" name="location" value={values.location} onChange={set('location')} error={errors.location} maxLength={200} disabled={busy} hint="For example, a park, town or trail name." />
        <FormField label="Date of sighting" type="date" name="observationDate" value={values.observationDate} onChange={set('observationDate')} error={errors.observationDate} max={todayISO()} min="1900-01-01" disabled={busy} />

        <fieldset className={`field uploader${errors.photos ? ' field--invalid' : ''}`} disabled={busy}>
          <legend className="field__label">Photographs</legend>
          <p className="field__hint" id="photo-hint">1 to {MAX_PHOTOS} photographs. JPEG, PNG or WebP, up to {mb(MAX_UPLOAD_BYTES)} each.</p>
          <input id="photos" className="field__control" type="file" accept={ALLOWED_TYPES.join(',')} multiple aria-describedby="photo-hint" aria-label="Choose photographs" aria-invalid={errors.photos ? 'true' : undefined} onChange={addFiles} disabled={busy || files.length >= MAX_PHOTOS} />
          {errors.photos && <p className="field__error" role="alert">{errors.photos}</p>}
          {files.length > 0 && (
            <ul className="uploader__list">
              {files.map((f) => (
                <li key={f.id} className="uploader__item">
                  <img src={f.preview} alt="" className="uploader__thumb" />
                  <div className="uploader__info">
                    <span className="uploader__name">{f.file.name}</span>
                    <span className="uploader__size">{mb(f.file.size)}</span>
                    {f.status === 'uploading' && <progress max="100" value={f.progress} aria-label={`Uploading ${f.file.name}`}>{f.progress}%</progress>}
                    {f.status === 'uploaded' && <span className="uploader__ok">Uploaded and verified</span>}
                    {f.status === 'error' && <span className="field__error" role="alert">{f.error}</span>}
                  </div>
                  <button type="button" className="btn btn--light" onClick={() => removeFile(f.id)} disabled={busy} aria-label={`Remove ${f.file.name}`}>Remove</button>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? (files.some((f) => f.status === 'uploading') ? 'Uploading photographs…' : 'Submitting…') : 'Submit sighting'}
        </button>
      </form>
    </div>
  );
}
